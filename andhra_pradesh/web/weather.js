/** =====================================================================
   Village Finder — village agromet weather lookup
   Fetches the current conditions and a 7-day agricultural forecast for a
   village pin from the Open-Meteo forecast API (free, keyless, CORS-enabled).

   Exposes window.VF_WEATHER.fetch(lat, lng) -> Promise resolving to:
     { current: { tempC, humidityPct, precipMm, windKmh, code },
       days: [{ date, minC, maxC, rainMm, rainProbPct, code }...] }
   Any of those values can be missing (null/undefined) if the reply leaves
   it out; view(wx) turns the data into display strings with "—" for those.
   A reply with nothing usable rejects, like a failed request.

   Results are cached per ~1 km grid cell for 30 minutes. The next lookup
   after that fetches fresh conditions and a new forecast.

   Weather data by Open-Meteo.com (CC BY 4.0).

   @module web/weather
   @file On-demand Open-Meteo forecast lookup for a point, shaped for the
   village popup's agromet panel and exposed as `window.VF_WEATHER`.
   ===================================================================== */
/**
 * @typedef {Object} WeatherNow  Current conditions at the point.
 * @property {number} tempC        Air temperature, °C.
 * @property {number} humidityPct  Relative humidity, %.
 * @property {number} precipMm     Precipitation in the last interval, mm.
 * @property {number} windKmh      10 m wind speed, km/h.
 * @property {number} code         WMO weather interpretation code.
 */
/**
 * @typedef {Object} WeatherDay  One forecast day.
 * @property {string} date         ISO date (local to the village, IST).
 * @property {number} minC         Daily minimum temperature, °C.
 * @property {number} maxC         Daily maximum temperature, °C.
 * @property {number} rainMm       Precipitation sum, mm.
 * @property {number} rainProbPct  Maximum precipitation probability, %.
 * @property {number} code         WMO weather interpretation code.
 */
window.VF_WEATHER = (function () {
  "use strict";

  var ENDPOINT = "https://api.open-meteo.com/v1/forecast";
  var cache = {}; // "lat,lng" (2dp ≈ 1 km) -> { promise, expiresAt }
  var WEATHER_TTL_MS = 30 * 60 * 1000;
  var WEATHER_TIMEOUT_MS = 10000; // cancel a request that never answers (#179)

  /**
   * Group a WMO weather-interpretation code into one of the app's i18n label
   * buckets (wx_clear, wx_cloudy, wx_overcast, wx_fog, wx_drizzle, wx_rain,
   * wx_storm) plus a display emoji.
   * @param {number} code  WMO weather code (0-99).
   * @returns {{key: string, icon: string}} Label bucket and emoji.
   */
  function describe(code) {
    if (code === 0) return { key: "wx_clear", icon: "☀️" };
    if (code <= 2) return { key: "wx_cloudy", icon: "🌤️" };
    if (code === 3) return { key: "wx_overcast", icon: "☁️" };
    if (code <= 48) return { key: "wx_fog", icon: "🌫️" };
    if (code <= 57) return { key: "wx_drizzle", icon: "🌦️" };
    if (code <= 82) return { key: "wx_rain", icon: "🌧️" };
    if (code <= 86) return { key: "wx_rain", icon: "🌨️" }; // snow: unlikely here
    return { key: "wx_storm", icon: "⛈️" };
  }

  /**
   * A reply value as a number, or null when the reply left it out.
   * @param {*} v  Raw value (Open-Meteo sends null for a missing one).
   * @returns {?number} The finite number, or null.
   */
  function num(v) {
    return typeof v === "number" && isFinite(v) ? v : null;
  }

  /**
   * Whether a reply value is there.
   * @param {*} v  Raw value.
   * @returns {boolean} True for a finite number.
   */
  function present(v) {
    return num(v) !== null;
  }

  /**
   * A value rounded for display, or "—" when it is missing.
   * @param {*} v  Raw value.
   * @returns {string} Rounded number, or "—".
   */
  function whole(v) {
    var n = num(v);
    return n === null ? "—" : String(Math.round(n));
  }

  /**
   * Label bucket and icon for a weather code, or none when the code is missing.
   * @param {*} code  Raw WMO weather code.
   * @returns {{key: string, icon: string}} Label bucket and emoji ("" when missing).
   */
  function describeIf(code) {
    var n = num(code);
    return n === null ? { key: "", icon: "" } : describe(n);
  }

  /**
   * Turn forecast data into display strings for the agromet panel. Missing
   * numbers show as "—" (never NaN or a made-up 0), a half-missing temperature
   * range shows the known extreme with "↑"/"↓" so it cannot read as a negative
   * number, a missing weather code gives no icon or label, and days with no
   * values at all are left out. A dry day still has a 0 mm rain string, while
   * `rain` is null when both rain amount and chance are missing.
   * @param {{current: WeatherNow, days: WeatherDay[]}} wx  Forecast data.
   * @returns {{now: ?{icon: string, key: string, temp: string, humidity: string, wind: string},
   *            days: Array<{date: string, icon: string, key: string, temp: string,
   *                         rain: ?{mm: string, prob: string}}>}}
   *   `now` is null when the current block has no values.
   */
  function view(wx) {
    var c = (wx && wx.current) || {};
    var now = null;
    if ([c.tempC, c.humidityPct, c.windKmh, c.code].some(present)) {
      var nd = describeIf(c.code);
      now = {
        icon: nd.icon,
        key: nd.key,
        temp: num(c.tempC) === null ? "—" : whole(c.tempC) + "°C",
        humidity: whole(c.humidityPct),
        wind: whole(c.windKmh)
      };
    }
    var days = [];
    ((wx && wx.days) || []).forEach(function (dy) {
      if (![dy.minC, dy.maxC, dy.rainMm, dy.rainProbPct, dy.code].some(present)) return;
      var min = num(dy.minC);
      var max = num(dy.maxC);
      var mm = num(dy.rainMm);
      var prob = num(dy.rainProbPct);
      var dd = describeIf(dy.code);
      var temp =
        min === null && max === null
          ? "—"
          : min === null
            ? "↑ " + whole(max) + "°C"
            : max === null
              ? "↓ " + whole(min) + "°C"
              : whole(min) + "–" + whole(max) + "°C";
      days.push({
        date: dy.date,
        icon: dd.icon,
        key: dd.key,
        temp: temp,
        rain:
          mm === null && prob === null
            ? null
            : { mm: mm === null ? "—" : String(Math.round(mm * 10) / 10), prob: whole(prob) }
      });
    });
    return { now: now, days: days };
  }

  /**
   * Fetch current conditions + 7-day daily forecast for a point (cached).
   * @param {number} lat  Latitude.
   * @param {number} lng  Longitude.
   * @returns {Promise<{current: WeatherNow, days: WeatherDay[]}>}
   */
  function fetchWeather(lat, lng) {
    var key = lat.toFixed(2) + "," + lng.toFixed(2);
    var entry = cache[key];
    if (entry && (entry.expiresAt === null || Date.now() <= entry.expiresAt)) {
      return entry.promise;
    }
    var url =
      ENDPOINT +
      "?latitude=" +
      lat.toFixed(4) +
      "&longitude=" +
      lng.toFixed(4) +
      "&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum," +
      "precipitation_probability_max,weather_code" +
      "&timezone=Asia%2FKolkata&forecast_days=7";
    // Share an in-flight request. Start the clock only when a usable reply arrives.
    entry = { expiresAt: null };
    entry.promise = window.VF_LOOKUP.fetchWithLimit(url, WEATHER_TIMEOUT_MS)
      .then(function (j) {
        var c = j.current || {};
        var d = j.daily || {};
        var days = (d.time || []).map(function (date, i) {
          return {
            date: date,
            minC: (d.temperature_2m_min || [])[i],
            maxC: (d.temperature_2m_max || [])[i],
            rainMm: (d.precipitation_sum || [])[i],
            rainProbPct: (d.precipitation_probability_max || [])[i],
            code: (d.weather_code || [])[i]
          };
        });
        return {
          current: {
            tempC: c.temperature_2m,
            humidityPct: c.relative_humidity_2m,
            precipMm: c.precipitation,
            windKmh: c.wind_speed_10m,
            code: c.weather_code
          },
          days: days
        };
      })
      .then(function (wx) {
        var v = view(wx);
        if (!v.now && !v.days.length) throw new Error("No weather values in the reply");
        entry.expiresAt = Date.now() + WEATHER_TTL_MS;
        return wx;
      })
      .catch(function (e) {
        delete cache[key]; // don't cache failures — allow retry
        throw e;
      });
    cache[key] = entry;
    return entry.promise;
  }

  return { fetch: fetchWeather, describe: describe, view: view };
})();
