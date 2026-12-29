// How the on-demand lookups turn server replies into the data the village panel
// shows: nearby services (Overpass), soil (SoilGrids) and weather (Open-Meteo).
// Every reply comes from a fake fetch, so nothing here uses the network.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadTemplate } from "./load.mjs";

/** A copy made of this realm's objects, so deepEqual can compare what the VM returns. */
const plain = (value) => JSON.parse(JSON.stringify(value));

/** A successful JSON reply. */
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
/** A server error. */
const down = { ok: false, status: 504 };

/**
 * Load a template with a fetch that records each URL and answers from `reply`.
 * @param {string} file  Template file name.
 * @param {(url: string, call: number) => object} reply  Gets the URL and the call number from 1.
 * @param {object} [extra]  Extra globals (e.g. a fake `Date`).
 */
function withFetch(file, reply, extra = {}) {
  const urls = [];
  const window = loadTemplate(file, {
    ...extra,
    fetch: async (url) => {
      urls.push(url);
      return reply(url, urls.length);
    }
  });
  return { window, urls };
}

describe("nearby services", () => {
  const LAT = 17;
  const LNG = 79;
  let nextId = 1;
  /** An Overpass node `north` degrees north of the village (0.01° is about 1.1 km). */
  const node = (north, tags) => ({
    type: "node",
    id: nextId++,
    lat: LAT + north,
    lon: LNG,
    tags
  });
  const lookup = (elements, opts) => {
    const { window } = withFetch("nearby.js", () => ok({ elements }));
    return window.VF_NEARBY.fetch(LAT, LNG, opts).then(plain);
  };

  it("sorts places into health, government and civic groups", async () => {
    const got = await lookup([
      node(0.01, { amenity: "hospital", name: "Area Hospital" }),
      node(0.02, { amenity: "doctors", name: "Dr Rao" }),
      node(0.01, { amenity: "townhall", name: "Town Hall" }),
      node(0.02, { office: "government", name: "MRO Office" }),
      node(0.01, { amenity: "police", name: "Police Station" }),
      node(0.02, { amenity: "post_office", name: "Post Office" }),
      node(0.01, { amenity: "restaurant", name: "Not a service" })
    ]);
    const names = (group) => group.map((p) => [p.name, p.type]);
    assert.deepEqual(names(got.health), [
      ["Area Hospital", "hospital"],
      ["Dr Rao", "clinic"]
    ]);
    assert.deepEqual(names(got.government), [
      ["Town Hall", "townhall"],
      ["MRO Office", "government"]
    ]);
    assert.deepEqual(names(got.civic), [
      ["Police Station", "police"],
      ["Post Office", "post_office"]
    ]);
  });

  it("lists the nearest first, with the distance in km, up to the limit", async () => {
    const clinics = [0.03, 0.01, 0.02].map((north) =>
      node(north, { amenity: "clinic", name: `Clinic ${north}` })
    );
    const { health } = await lookup(clinics, { perGroup: 2 });
    assert.deepEqual(
      health.map((p) => p.name),
      ["Clinic 0.01", "Clinic 0.02"]
    );
    assert.ok(Math.abs(health[0].dist - 1.112) < 0.001, String(health[0].dist));
  });

  it("lists a place once when it is mapped twice at the same spot", async () => {
    const { health } = await lookup([
      node(0.01, { amenity: "hospital", name: "PHC" }),
      node(0.01, { amenity: "clinic", name: "PHC" }),
      node(0.02, { amenity: "hospital", name: "PHC" })
    ]);
    assert.equal(health.length, 2);
  });

  it("keeps a place without a name, and uses the English name when that is all there is", async () => {
    const { civic } = await lookup([
      node(0.01, { amenity: "police" }),
      node(0.02, { amenity: "police", "name:en": "Rural Police Station" })
    ]);
    assert.deepEqual(
      civic.map((p) => p.name),
      ["", "Rural Police Station"]
    );
  });

  it("places a building outline at its center, and skips one without a position", async () => {
    const tags = { amenity: "hospital", name: "District Hospital" };
    const { health } = await lookup([
      { type: "way", id: 42, center: { lat: LAT + 0.01, lon: LNG }, tags },
      { type: "relation", id: 43, tags }
    ]);
    assert.equal(health.length, 1);
    assert.equal(health[0].lat, LAT + 0.01);
    assert.equal(health[0].osm, "https://www.openstreetmap.org/way/42");
  });

  it("asks the second server when the first fails", async () => {
    const { window, urls } = withFetch("nearby.js", (_url, call) =>
      call === 1 ? down : ok({ elements: [node(0.01, { amenity: "police", name: "PS" })] })
    );
    const got = await window.VF_NEARBY.fetch(LAT, LNG);
    assert.equal(got.civic[0].name, "PS");
    assert.equal(new Set(urls.map((url) => new URL(url).host)).size, 2);
  });

  it("fails when both servers fail, and asks again next time", async () => {
    const { window, urls } = withFetch("nearby.js", (_url, call) =>
      call <= 2 ? down : ok({ elements: [] })
    );
    await assert.rejects(window.VF_NEARBY.fetch(LAT, LNG), /504/);
    await window.VF_NEARBY.fetch(LAT, LNG);
    assert.equal(urls.length, 3);
  });

  it("asks the second server when the first returns an Overpass runtime error remark", async () => {
    const timedOut = ok({
      elements: [],
      remark: 'runtime error: Query timed out in "query" at line 1 after 1 seconds.'
    });
    const { window, urls } = withFetch("nearby.js", (_url, call) =>
      call === 1 ? timedOut : ok({ elements: [node(0.01, { amenity: "hospital", name: "PHC" })] })
    );
    const got = await window.VF_NEARBY.fetch(LAT, LNG);
    assert.equal(got.health[0].name, "PHC");
    assert.equal(new Set(urls.map((url) => new URL(url).host)).size, 2);
  });

  it("fails without caching when every server returns a runtime error remark", async () => {
    const timedOut = ok({
      elements: [],
      remark: 'runtime error: Query timed out in "query" at line 1 after 1 seconds.'
    });
    const { window, urls } = withFetch("nearby.js", (_url, call) =>
      call <= 2 ? timedOut : ok({ elements: [node(0.01, { amenity: "police", name: "PS" })] })
    );
    await assert.rejects(window.VF_NEARBY.fetch(LAT, LNG), /runtime error/i);
    const got = await window.VF_NEARBY.fetch(LAT, LNG);
    assert.equal(got.civic[0].name, "PS");
    assert.equal(urls.length, 3);
  });

  /**
   * Load nearby.js with servers that answer from `reply`, or never answer when it
   * gives nothing. As in a browser, a request rejects once its signal is aborted.
   * Time limits run out after a few milliseconds instead of seconds.
   */
  function withSlowServers(reply) {
    const requests = [];
    const limits = [];
    const window = loadTemplate("nearby.js", {
      setTimeout: (fn, ms) => {
        limits.push(ms);
        return setTimeout(fn, 5);
      },
      fetch: (url, { signal, body }) =>
        new Promise((resolve, reject) => {
          requests.push({ host: new URL(url).host, signal, body });
          const stop = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          if (signal.aborted) return stop();
          signal.addEventListener("abort", stop);
          const answer = reply(requests.length);
          if (answer) resolve(answer);
        })
    });
    return { window, requests, limits };
  }

  it("cancels a server that never answers and asks the second", async () => {
    const { window, requests, limits } = withSlowServers((call) =>
      call === 1 ? null : ok({ elements: [node(0.01, { amenity: "police", name: "PS" })] })
    );
    const got = await window.VF_NEARBY.fetch(LAT, LNG);
    assert.equal(got.civic[0].name, "PS");
    assert.equal(new Set(requests.map((r) => r.host)).size, 2);
    assert.deepEqual(
      requests.map((r) => r.signal.aborted),
      [true, false]
    );
    // Overpass is asked to stop when the app does.
    assert.deepEqual(limits, [10000, 10000]);
    assert.match(decodeURIComponent(requests[0].body), /\[timeout:10\]/);
  });

  it("fails when neither server answers, with both requests cancelled", async () => {
    const { window, requests } = withSlowServers(() => null);
    await assert.rejects(window.VF_NEARBY.fetch(LAT, LNG), { name: "AbortError" });
    assert.deepEqual(
      requests.map((r) => r.signal.aborted),
      [true, true]
    );
  });

  it("does not ask the second server when the caller cancels", async () => {
    const ctl = new AbortController();
    const { window, requests } = withSlowServers(() => {
      ctl.abort();
      return null;
    });
    await assert.rejects(window.VF_NEARBY.fetch(LAT, LNG, { signal: ctl.signal }), {
      name: "AbortError"
    });
    assert.equal(requests.length, 1);
  });
});

describe("soil reply", () => {
  /** One SoilGrids layer with its two depth means, in mapped units. */
  const layer = (name, d_factor, ...means) => ({
    name,
    unit_measure: { d_factor },
    depths: means.map((mean) => ({ values: { mean } }))
  });
  const LAYERS = [
    layer("clay", 10, 300, 320),
    layer("sand", 10, 400, 420),
    layer("phh2o", 10, 64, 66),
    layer("soc", 10, 80, 60)
  ];
  const EMPTY = LAYERS.map((l) => layer(l.name, 10, null, null));
  /** Answer the two SoilGrids requests; a missing one is a server error. */
  const soil = ({ wrb, layers }) =>
    withFetch("soil.js", (url) => {
      if (url.includes("/classification/")) return wrb ? ok({ wrb_class_name: wrb }) : down;
      return layers ? ok({ properties: { layers } }) : down;
    });

  it("averages the two depths and converts the units", async () => {
    const { window } = soil({ wrb: "Vertisols", layers: LAYERS });
    assert.deepEqual(plain(await window.VF_SOIL.fetch(17, 79)), {
      wrb: "Vertisols",
      clayPct: 31,
      sandPct: 41,
      ph: 6.5,
      ocPct: 0.7 // SoilGrids sends dg/kg: 70 is 7 g/kg, so 0.7 %
    });
  });

  it("uses the one depth that has a value", async () => {
    const { window } = soil({ wrb: "Vertisols", layers: [layer("phh2o", 10, null, 70)] });
    assert.equal((await window.VF_SOIL.fetch(17, 79)).ph, 7);
  });

  it("still gives a profile when one of the two requests fails", async () => {
    const onlyType = soil({ wrb: "Luvisols" }).window.VF_SOIL;
    const noNumbers = { clayPct: null, sandPct: null, ph: null, ocPct: null };
    assert.deepEqual(plain(await onlyType.fetch(17, 79)), { wrb: "Luvisols", ...noNumbers });

    const onlyNumbers = await soil({ layers: LAYERS }).window.VF_SOIL.fetch(17, 79);
    assert.equal(onlyNumbers.wrb, "");
    assert.equal(onlyNumbers.ph, 6.5);
  });

  it("shows no numbers for a city pixel, which has a soil type but empty values", async () => {
    const { window } = soil({ wrb: "Vertisols", layers: EMPTY });
    const got = await window.VF_SOIL.fetch(17, 79);
    assert.equal(got.wrb, "Vertisols");
    assert.deepEqual([got.clayPct, got.sandPct, got.ph, got.ocPct], [null, null, null, null]);
  });

  it("fails when nothing is usable, and asks again next time", async () => {
    const { window, urls } = soil({ layers: EMPTY });
    await assert.rejects(window.VF_SOIL.fetch(17, 79), /no soil data/);
    await assert.rejects(window.VF_SOIL.fetch(17, 79));
    assert.equal(urls.length, 4); // two requests each time
  });

  it("asks once for the same place", async () => {
    const { window, urls } = soil({ wrb: "Vertisols", layers: LAYERS });
    await window.VF_SOIL.fetch(17, 79);
    await window.VF_SOIL.fetch(17, 79);
    assert.equal(urls.length, 2);
  });
});

describe("weather reply", () => {
  const REPLY = {
    current: {
      temperature_2m: 31.4,
      relative_humidity_2m: 62,
      precipitation: 0,
      wind_speed_10m: 9,
      weather_code: 1
    },
    daily: {
      time: ["2026-12-24", "2026-12-25"],
      temperature_2m_min: [18, 17],
      temperature_2m_max: [31, 30],
      precipitation_sum: [0, 4.2],
      precipitation_probability_max: [5, 80],
      weather_code: [1, 61]
    }
  };

  it("gives the current conditions and one entry for each day", async () => {
    const { window } = withFetch("weather.js", () => ok(REPLY));
    assert.deepEqual(plain(await window.VF_WEATHER.fetch(17, 79)), {
      current: { tempC: 31.4, humidityPct: 62, precipMm: 0, windKmh: 9, code: 1 },
      days: [
        { date: "2026-12-24", minC: 18, maxC: 31, rainMm: 0, rainProbPct: 5, code: 1 },
        { date: "2026-12-25", minC: 17, maxC: 30, rainMm: 4.2, rainProbPct: 80, code: 61 }
      ]
    });
  });

  it("keeps the other values when the reply leaves some out", async () => {
    const { window } = withFetch("weather.js", () =>
      ok({
        current: { ...REPLY.current, wind_speed_10m: null },
        daily: { time: ["2026-12-24"], temperature_2m_max: [31] }
      })
    );
    const wx = await window.VF_WEATHER.fetch(17, 79);
    assert.equal(wx.current.windKmh, null);
    assert.equal(wx.current.tempC, 31.4);
    assert.deepEqual(plain(wx.days), [{ date: "2026-12-24", maxC: 31 }]);
  });

  it("does not cache a failed request or a reply without values", async () => {
    const { window, urls } = withFetch("weather.js", (_url, call) =>
      call === 1 ? down : ok(call === 2 ? {} : REPLY)
    );
    await assert.rejects(window.VF_WEATHER.fetch(17, 79), /HTTP 504/);
    await assert.rejects(window.VF_WEATHER.fetch(17, 79), /No weather values/);
    await window.VF_WEATHER.fetch(17, 79);
    await window.VF_WEATHER.fetch(17, 79);
    assert.equal(urls.length, 3); // the good reply is cached
  });

  describe("age of the saved reply", () => {
    const MINUTE = 60 * 1000;
    /** The weather lookup with a clock the test moves; each reply is one degree warmer. */
    const withClock = (failOn) => {
      const clock = { now: Date.UTC(2026, 11, 24) };
      const { window, urls } = withFetch(
        "weather.js",
        (_url, call) =>
          call === failOn
            ? down
            : ok({ ...REPLY, current: { ...REPLY.current, temperature_2m: 19 + call } }),
        { Date: { now: () => clock.now } }
      );
      const temp = async () => (await window.VF_WEATHER.fetch(17, 79)).current.tempC;
      return { clock, urls, temp };
    };

    it("is used again for 30 minutes, then the weather is asked for again", async () => {
      const { clock, urls, temp } = withClock();
      assert.equal(await temp(), 20);
      clock.now += 30 * MINUTE;
      assert.equal(await temp(), 20);
      assert.equal(urls.length, 1);
      clock.now += 1;
      assert.equal(await temp(), 21);
      clock.now += 30 * MINUTE; // the new reply gets its own 30 minutes
      assert.equal(await temp(), 21);
      assert.equal(urls.length, 2);
    });

    it("can be retried when the second request fails", async () => {
      const { clock, urls, temp } = withClock(2);
      assert.equal(await temp(), 20);
      clock.now += 48 * 60 * MINUTE;
      await assert.rejects(temp(), /HTTP 504/); // not the reply from two days ago
      assert.equal(await temp(), 22);
      assert.equal(urls.length, 3);
    });

    it("sends one request when the panel is opened twice at once", async () => {
      const { urls, temp } = withClock();
      assert.deepEqual(await Promise.all([temp(), temp()]), [20, 20]);
      assert.equal(urls.length, 1);
    });
  });
});
