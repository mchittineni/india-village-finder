import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadTemplate } from "./load.mjs";

const { VF_I18N: I18N } = loadTemplate("i18n.js");
const { VF_SOIL: SOIL } = loadTemplate("soil.js");
const { VF_WEATHER: WX } = loadTemplate("weather.js");
const { VF_MANDI: MANDI } = loadTemplate("mandi.js");
const { VF_SCHEMES: SCHEMES } = loadTemplate("schemes.js");
const { VF_RECENT: RECENT } = loadTemplate("recent.js");

/** Every i18n key a helper can emit must have an English string. */
function assertKnownKey(key) {
  assert.notEqual(I18N.t("en", key), key, `missing i18n key: ${key}`);
}

describe("i18n", () => {
  it("ships the eight UI languages with Urdu right-to-left", () => {
    assert.deepEqual(
      Array.from(I18N.LANGS, (l) => l.code),
      ["en", "te", "kn", "ta", "ml", "mr", "hi", "ur"]
    );
    assert.equal(I18N.dirOf("ur"), "rtl");
    assert.equal(I18N.dirOf("te"), "ltr");
  });

  it("falls back to English, then to the raw key", () => {
    assert.equal(I18N.t("xx", "wx_clear"), I18N.t("en", "wx_clear"));
    assert.equal(I18N.t("te", "__no_such_key__"), "__no_such_key__");
  });

  it("expands known placeholders and keeps unknown ones", () => {
    const key = "__probe__";
    // Unknown keys come back verbatim, so we can exercise interpolation on them.
    assert.equal(I18N.t("en", "{a}-{b}", { a: 1 }), "1-{b}");
    assert.equal(I18N.t("en", key, { a: 1 }), key);
  });

  it("transliterates into the target script", () => {
    const ranges = {
      te: [0x0c00, 0x0c7f],
      kn: [0x0c80, 0x0cff],
      ta: [0x0b80, 0x0bff],
      mr: [0x0900, 0x097f]
    };
    for (const [lang, [lo, hi]] of Object.entries(ranges)) {
      const out = I18N.translit(lang, "Ramapuram");
      assert.ok(out.length > 0, lang);
      const inScript = [...out].filter((c) => c.codePointAt(0) >= lo && c.codePointAt(0) <= hi);
      assert.ok(inScript.length / [...out].length > 0.8, `${lang}: ${out}`);
    }
  });
});

describe("Marathi transliteration", () => {
  it("uses shared Devanagari suffixes when Marathi has no override", () => {
    assert.equal(I18N.translit("mr", "Rajupalem"), "रजुपालेम");
    assert.equal(I18N.translit("mr", "Kothagudem"), "कोथगूडेम");
    assert.equal(I18N.translit("mr", "Malegaon").slice(-3), "गाव");
  });

  for (const [word, native] of [
    ["Wadi", "वाडी"],
    ["Khed", "खेड"],
    ["Peth", "पेठ"],
    ["Gaon", "गाव"]
  ]) {
    it(`uses the place spelling for ${word} alone and in a longer name`, () => {
      assert.equal(I18N.translit("mr", word), native);
      assert.equal(I18N.translit("mr", word + " Khurd"), native + " खुर्द");
    });
  }

  it("uses Marathi suffixes and word spellings, not the Hindi ones", () => {
    assert.equal(I18N.translit("mr", "Kolhapur").slice(-3), "पूर");
    assert.equal(I18N.translit("mr", "Malegaon").slice(-3), "गाव");
    assert.equal(I18N.translit("hi", "Malegaon").slice(-4), "गांव");
    assert.equal(I18N.translit("mr", "Khurd"), "खुर्द");
    assert.equal(I18N.translit("mr", "Budruk"), "बुद्रुक");
  });

  it("preserves vowel length before a Marathi suffix", () => {
    assert.equal(I18N.translit("mr", "Deegaon"), "दीगाव");
    assert.equal(I18N.translit("mr", "Doogaon"), "दूगाव");
    assert.equal(I18N.translit("mr", "Digaon"), "दिगाव");
    assert.equal(I18N.translit("mr", "Shirpur"), "शिरपूर");
  });

  it("writes a word-final i long and has no nukta letters", () => {
    assert.ok(I18N.translit("mr", "Ratnagiri").endsWith("री"));
    assert.doesNotMatch(I18N.translit("mr", "Faizpur"), /\u093c|[\u0958-\u095f]/);
  });
});

describe("soil helpers", () => {
  it("classifies texture by clay/sand thresholds", () => {
    assert.equal(SOIL.texture(null, 10), "");
    assert.equal(SOIL.texture(45, 10), "soil_tex_clay");
    assert.equal(SOIL.texture(30, 10), "soil_tex_clayloam");
    assert.equal(SOIL.texture(10, 70), "soil_tex_sandy");
    assert.equal(SOIL.texture(10, 50), "soil_tex_sandyloam");
    assert.equal(SOIL.texture(10, 30), "soil_tex_loam");
  });

  it("classifies pH at the 6.0 / 7.5 boundaries", () => {
    assert.equal(SOIL.phClass(undefined), "");
    assert.equal(SOIL.phClass(5.9), "soil_ph_acidic");
    assert.equal(SOIL.phClass(6.0), "soil_ph_neutral");
    assert.equal(SOIL.phClass(7.5), "soil_ph_neutral");
    assert.equal(SOIL.phClass(7.6), "soil_ph_alkaline");
  });

  it("prioritises alkalinity, then acidity, then sandiness in the nutrient note", () => {
    assert.equal(SOIL.noteKey(8.2, 80), "soil_note_alk");
    assert.equal(SOIL.noteKey(5.0, 80), "soil_note_acid");
    assert.equal(SOIL.noteKey(6.5, 70), "soil_note_sandy");
    assert.equal(SOIL.noteKey(null, null), "");
    assert.equal(SOIL.noteKey(null, 40), "");
    assert.equal(SOIL.noteKey(null, 70), "soil_note_sandy");
    assert.equal(SOIL.noteKey(6.5, null), "soil_note_ok");
  });

  it("keeps the pH label and nutrient note in agreement at every threshold", () => {
    const expected = [
      [5.4, "soil_ph_acidic", "soil_note_acid"],
      [5.5, "soil_ph_acidic", "soil_note_acid"],
      [5.9, "soil_ph_acidic", "soil_note_acid"],
      [6.0, "soil_ph_neutral", "soil_note_ok"],
      [7.5, "soil_ph_neutral", "soil_note_ok"],
      [7.6, "soil_ph_alkaline", "soil_note_alk"]
    ];
    for (const [ph, label, note] of expected) {
      assert.equal(SOIL.phClass(ph), label, "label at pH " + ph);
      assert.equal(SOIL.noteKey(ph, 0), note, "note at pH " + ph);
    }
  });

  it("maps WRB groups to Indian common names", () => {
    assert.equal(SOIL.groupKey("Vertisols"), "soil_grp_black");
    assert.equal(SOIL.groupKey("Luvisols"), "soil_grp_red");
    assert.equal(SOIL.groupKey("Podzols"), "");
  });

  it("only emits keys that exist in the English dictionary", () => {
    const keys = [
      SOIL.texture(45, 0),
      SOIL.texture(30, 0),
      SOIL.texture(0, 70),
      SOIL.texture(0, 50),
      SOIL.texture(0, 0),
      SOIL.phClass(5),
      SOIL.phClass(7),
      SOIL.phClass(8),
      SOIL.noteKey(8, 0),
      SOIL.noteKey(5, 0),
      SOIL.noteKey(7, 70),
      SOIL.noteKey(7, 0),
      ...["Vertisols", "Luvisols", "Fluvisols", "Arenosols", "Calcisols", "Leptosols"].map(
        SOIL.groupKey
      )
    ];
    keys.forEach(assertKnownKey);
  });
});

describe("weather.describe", () => {
  it("maps WMO weather codes to a key + icon", () => {
    assert.equal(WX.describe(0).key, "wx_clear");
    assert.equal(WX.describe(2).key, "wx_cloudy");
    assert.equal(WX.describe(3).key, "wx_overcast");
    assert.equal(WX.describe(45).key, "wx_fog");
    assert.equal(WX.describe(53).key, "wx_drizzle");
    assert.equal(WX.describe(63).key, "wx_rain");
    assert.equal(WX.describe(95).key, "wx_storm");
  });

  it("covers every WMO code with a known i18n key", () => {
    for (let code = 0; code <= 99; code++) assertKnownKey(WX.describe(code).key);
  });
});

describe("weather replies with missing values", () => {
  /** Load weather.js with a fetch that answers every request with `reply`, counting calls. */
  function withReply(reply) {
    const calls = [];
    const fetch = (url) => {
      calls.push(url);
      return Promise.resolve({ ok: true, json: () => Promise.resolve(reply) });
    };
    return { WX: loadTemplate("weather.js", { fetch }).VF_WEATHER, calls };
  }

  /** The view as plain objects (the sandbox's objects have their own prototypes). */
  const plain = (v) => JSON.parse(JSON.stringify(v));

  it("rejects a reply with an empty current block and only null days, and does not cache it", async () => {
    const { WX, calls } = withReply({
      current: {},
      daily: {
        time: ["2026-12-22", "2026-12-23"],
        temperature_2m_max: [null, null],
        temperature_2m_min: [null, null],
        precipitation_sum: [null, null],
        precipitation_probability_max: [null, null],
        weather_code: [null, null]
      }
    });
    await assert.rejects(WX.fetch(17.4, 78.5));
    await assert.rejects(WX.fetch(17.4, 78.5));
    assert.equal(calls.length, 2, "a failed reply is fetched again on retry");
  });

  it("rejects an empty reply", async () => {
    const { WX } = withReply({});
    await assert.rejects(WX.fetch(17.4, 78.5));
  });

  it("shows a dash for missing numbers and no icon or label without a weather code", async () => {
    const { WX } = withReply({
      current: { temperature_2m: 31.6, relative_humidity_2m: null, wind_speed_10m: null },
      daily: {
        time: ["2026-12-22", "2026-12-23", "2026-12-24"],
        temperature_2m_max: [33.2, null, null],
        temperature_2m_min: [null, null, null],
        precipitation_sum: [null, null, null],
        precipitation_probability_max: [40, null, null],
        weather_code: [null, 61, null]
      }
    });
    const v = plain(WX.view(await WX.fetch(17.4, 78.5)));

    assert.deepEqual(v.now, { icon: "", key: "", temp: "32°C", humidity: "—", wind: "—" });
    assert.equal(v.days.length, 2, "a day with no values at all is left out");
    assert.deepEqual(v.days[0], {
      date: "2026-12-22",
      icon: "",
      key: "",
      temp: "↑ 33°C",
      rain: { mm: "—", prob: "40" }
    });
    assert.deepEqual(v.days[1], {
      date: "2026-12-23",
      icon: WX.describe(61).icon,
      key: "wx_rain",
      temp: "—",
      rain: null
    });
    assert.doesNotMatch(JSON.stringify(v), /NaN|undefined|\{n\}|(^|[^0-9.])0°C/);
  });

  it("leaves out the current conditions when the reply has none, but keeps the days", async () => {
    const { WX } = withReply({
      daily: {
        time: ["2026-12-22"],
        temperature_2m_max: [30],
        temperature_2m_min: [21],
        precipitation_sum: [0],
        precipitation_probability_max: [10],
        weather_code: [0]
      }
    });
    const v = plain(WX.view(await WX.fetch(17.4, 78.5)));
    assert.equal(v.now, null);
    assert.deepEqual(v.days, [
      {
        date: "2026-12-22",
        icon: "☀️",
        key: "wx_clear",
        temp: "21–30°C",
        rain: { mm: "0", prob: "10" }
      }
    ]);
  });

  it("shows an arrow when only one temperature is known, never a doubled dash", () => {
    const { WX } = withReply({});
    const v = plain(
      WX.view({
        days: [
          { date: "2026-12-22", minC: null, maxC: 33.2, code: 0 },
          { date: "2026-12-23", minC: 21, maxC: null, code: 0 },
          { date: "2026-12-24", minC: null, maxC: null, code: 0 },
          { date: "2026-12-25", minC: 21.4, maxC: 33.2, code: 0 }
        ]
      })
    );
    assert.deepEqual(
      v.days.map((d) => d.temp),
      ["↑ 33°C", "↓ 21°C", "—", "21–33°C"]
    );
    assert.doesNotMatch(JSON.stringify(v), /—–|–—/);
  });

  it("shows a dry day as 0 mm but leaves missing rain as a dash", () => {
    const { WX } = withReply({});
    const v = plain(
      WX.view({
        days: [
          { date: "2026-12-22", rainMm: 0, rainProbPct: 5, code: 0 },
          { date: "2026-12-23", rainMm: null, rainProbPct: null, code: 0 },
          { date: "2026-12-24", rainMm: 4.26, rainProbPct: 70, code: 63 }
        ]
      })
    );
    assert.deepEqual(v.days[0].rain, { mm: "0", prob: "5" });
    assert.equal(v.days[1].rain, null);
    assert.deepEqual(v.days[2].rain, { mm: "4.3", prob: "70" });
    assert.equal(I18N.t("en", "wx_mm", { n: v.days[0].rain.mm }), "0 mm");
    for (const lang of I18N.LANGS) {
      assert.ok(I18N.t(lang.code, "wx_mm", { n: v.days[0].rain.mm }).includes("0"), lang.code);
    }
  });

  it("keeps full replies as before", () => {
    const { WX } = withReply({});
    const v = plain(
      WX.view({
        current: { tempC: 28.4, humidityPct: 61, precipMm: 0, windKmh: 9.6, code: 2 },
        days: [
          { date: "2026-12-22", minC: 20.6, maxC: 31.2, rainMm: 4.26, rainProbPct: 70, code: 63 }
        ]
      })
    );
    assert.deepEqual(v.now, {
      icon: "🌤️",
      key: "wx_cloudy",
      temp: "28°C",
      humidity: "61",
      wind: "10"
    });
    assert.deepEqual(v.days[0].rain, { mm: "4.3", prob: "70" });
    assert.equal(v.days[0].temp, "21–31°C");
  });
});

describe("mandi.matchDistrict", () => {
  const data = {
    byDistrict: {
      Anantapur: [],
      "East Godavari": [],
      "West Godavari": [],
      "Dr. B.R. Ambedkar Konaseema": [],
      Kurnool: []
    }
  };

  it("matches exact names regardless of case and punctuation", () => {
    assert.equal(MANDI.matchDistrict(data, "KURNOOL"), "Kurnool");
    assert.equal(MANDI.matchDistrict(data, "east-godavari"), "East Godavari");
  });

  it("matches renamed/respelled LGD districts to the Agmarknet name", () => {
    assert.equal(MANDI.matchDistrict(data, "Ananthapuramu"), "Anantapur");
    assert.equal(MANDI.matchDistrict(data, "Dr.B.R.A.Konaseema"), "Dr. B.R. Ambedkar Konaseema");
  });

  it("returns empty for blank input", () => {
    assert.equal(MANDI.matchDistrict(data, ""), "");
  });

  it("lists districts alphabetically", () => {
    assert.deepEqual(
      Array.from(MANDI.districts(data), (d) => d.name),
      Object.keys(data.byDistrict).sort()
    );
  });
});

describe("schemes", () => {
  const data = {
    schemes: [
      {
        slug: "pm-kisan",
        name: { en: "PM-KISAN", te: "పీఎం-కిసాన్" },
        brief: { en: "Income support to farmers" },
        tags: ["income"]
      },
      { slug: "ysr-rythu-bharosa", name: { en: "Rythu Bharosa" }, tags: ["investment"] }
    ]
  };

  it("localises names and briefs with English fallback", () => {
    assert.equal(SCHEMES.name(data.schemes[0], "te"), "పీఎం-కిసాన్");
    assert.equal(SCHEMES.name(data.schemes[1], "te"), "Rythu Bharosa");
    assert.equal(SCHEMES.brief(data.schemes[0], "kn"), "Income support to farmers");
    assert.equal(SCHEMES.brief(data.schemes[1], "en"), "");
    assert.equal(SCHEMES.name({ slug: "x" }, "en"), "x");
  });

  it("searches across names in every language, briefs, tags and slug", () => {
    const slugs = (q) => Array.from(SCHEMES.filter(data, q, "en"), (s) => s.slug);
    assert.deepEqual(slugs(""), ["pm-kisan", "ysr-rythu-bharosa"]);
    assert.deepEqual(slugs("కిసాన్"), ["pm-kisan"]);
    assert.deepEqual(slugs("  INCOME "), ["pm-kisan"]);
    assert.deepEqual(slugs("ysr"), ["ysr-rythu-bharosa"]);
    assert.deepEqual(slugs("nothing"), []);
  });

  it("builds an encoded myScheme link", () => {
    assert.equal(SCHEMES.link({ slug: "a b" }), "https://www.myscheme.gov.in/schemes/a%20b");
  });
});

describe("recent villages", () => {
  it("parses stored JSON and drops rows without an LGD code", () => {
    assert.equal(RECENT.parse("").length, 0);
    assert.equal(RECENT.parse("not json").length, 0);
    assert.equal(RECENT.parse("{}").length, 0);
    assert.deepEqual(
      Array.from(
        RECENT.parse('[{"code":11,"name":"A"},{"name":"no-code"},{"code":11,"name":"dup"}]'),
        (r) => r.code
      ),
      [11]
    );
  });

  it("puts a reopened village first and keeps the latest 8", () => {
    let list = [];
    for (let code = 1; code <= 9; code++) list = RECENT.remember(list, { code, name: "V" + code });
    assert.deepEqual(
      Array.from(list, (r) => r.code),
      [9, 8, 7, 6, 5, 4, 3, 2]
    );
    list = RECENT.remember(list, { code: 5, name: "V5" });
    assert.equal(list[0].code, 5);
    assert.equal(list.length, 8);
    assert.equal(Array.from(list).filter((r) => r.code === 5).length, 1);
  });
});

describe("mandi.ageDays", () => {
  const now = Date.parse("2026-12-15T12:00:00Z");

  it("counts whole days since the snapshot", () => {
    assert.equal(MANDI.ageDays("2026-12-15T02:00:00Z", now), 0);
    assert.equal(MANDI.ageDays("2026-12-13T11:00:00Z", now), 2);
    assert.equal(MANDI.ageDays("2026-09-25T11:58:05Z", now), 81);
  });

  it("returns null for a missing or bad timestamp", () => {
    assert.equal(MANDI.ageDays("", now), null);
    assert.equal(MANDI.ageDays("not a date", now), null);
  });

  it("never goes negative for a clock-skewed snapshot", () => {
    assert.equal(MANDI.ageDays("2026-12-16T00:00:00Z", now), 0);
  });
});

describe("farm input expiry (IST)", () => {
  it("formats valid_until as D Mon YYYY and rejects missing or invalid dates", () => {
    assert.equal(SCHEMES.formatValidUntil("2027-03-31"), "31 Mar 2027");
    assert.equal(SCHEMES.formatValidUntil("2027-04-01"), "1 Apr 2027");
    assert.equal(SCHEMES.formatValidUntil(null), "");
    assert.equal(SCHEMES.formatValidUntil(""), "");
    assert.equal(SCHEMES.formatValidUntil("2027-02-30"), "");
    assert.equal(SCHEMES.formatValidUntil("not-a-date"), "");
  });

  it("is not expired the day before or on valid_until in IST, and expires the day after", () => {
    // Day before (30 Mar 2027 IST)
    assert.equal(SCHEMES.farmExpired("2027-03-31", Date.UTC(2027, 2, 30, 12, 0, 0)), false);
    // Last second of valid_until in IST: 2027-03-31 23:59:59 IST = 2027-03-31 18:29:59 UTC
    assert.equal(SCHEMES.farmExpired("2027-03-31", Date.UTC(2027, 2, 31, 18, 29, 59)), false);
    // First second of the day after in IST: 2027-04-01 00:00:00 IST = 2027-03-31 18:30:00 UTC
    assert.equal(SCHEMES.farmExpired("2027-03-31", Date.UTC(2027, 2, 31, 18, 30, 0)), true);
    // Day after (1 Apr 2027 IST)
    assert.equal(SCHEMES.farmExpired("2027-03-31", Date.UTC(2027, 3, 1, 6, 0, 0)), true);
    // Missing or invalid dates never report expired
    assert.equal(SCHEMES.farmExpired(null, Date.UTC(2027, 5, 15)), false);
    assert.equal(SCHEMES.farmExpired("", Date.UTC(2027, 5, 15)), false);
  });

  it("ships farm_valid_until and farm_expired in all seven languages", () => {
    for (const lang of I18N.LANGS) {
      const valid = I18N.t(lang.code, "farm_valid_until", { date: "31 Mar 2027" });
      assert.ok(valid.includes("31 Mar 2027"), `${lang.code} missing date in farm_valid_until`);
      assert.notEqual(valid, "farm_valid_until");
      const expired = I18N.t(lang.code, "farm_expired", { season: "Rabi 2026-27" });
      assert.ok(expired.includes("Rabi 2026-27"), `${lang.code} missing season in farm_expired`);
      assert.notEqual(expired, "farm_expired");
    }
  });
});
