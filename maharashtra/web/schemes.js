/** =====================================================================
   Village Finder — government schemes for farmers
   Loads the state's weekly myScheme snapshot, published by the
   farmer-schemes job of update-data.yml to the repo's `data/farmer-schemes` branch
   as one compact JSON per state (state + Central schemes in the
   "Agriculture,Rural & Environment" category, with names localized in every
   UI language), and serves it filtered for the schemes panel.

   Exposes window.VF_SCHEMES:
     load(url)               -> Promise<SchemesData> (cached per session)
     filter(data, q, lang)   -> schemes whose name (any language), tags or
                                brief match the query
     name(scheme, lang)      -> localized scheme name (falls back to English)
     brief(scheme, lang)     -> localized brief description (falls back to
                                English; briefs ship only in en + the state's
                                own language to keep the payload small)
     link(scheme)            -> the scheme's page on myscheme.gov.in

   Scheme data: myScheme (myscheme.gov.in), Digital India / NeGD — the
   national scheme discovery platform. Coverage varies by state (some state
   agriculture schemes are not yet onboarded there).

   @module web/schemes
   @file Weekly myScheme farmer-schemes snapshot loader/filter, exposed as
   `window.VF_SCHEMES`.
   ===================================================================== */
/**
 * @typedef {Object} Scheme  One government scheme.
 * @property {string} slug      myScheme slug (page id on myscheme.gov.in).
 * @property {string} level     "Central" or "State".
 * @property {string} ministry  Nodal ministry ("" for most state schemes).
 * @property {string[]} tags    Topic tags ("Crop Insurance").
 * @property {Object<string, string>} name   Scheme name by language code.
 * @property {Object<string, string>} brief  Short description by language.
 */
/**
 * @typedef {Object} SchemesData  Parsed state snapshot.
 * @property {string} updated   ISO timestamp the snapshot was fetched.
 * @property {Scheme[]} schemes All schemes for the state (Central + State).
 */
window.VF_SCHEMES = (function () {
  "use strict";

  var cache = {}; // url -> Promise<SchemesData>

  /**
   * Load and parse a state's schemes snapshot (cached per session).
   * @param {string} url  Snapshot JSON URL.
   * @returns {Promise<SchemesData>}
   */
  function load(url) {
    if (cache[url]) return cache[url];
    cache[url] = fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (j) {
        return { updated: j.updated || "", schemes: j.schemes || [] };
      })
      .catch(function (e) {
        delete cache[url]; // don't cache failures — allow retry
        throw e;
      });
    return cache[url];
  }

  /**
   * Localized scheme name, falling back to English.
   * @param {Scheme} s  Scheme.
   * @param {string} lang  UI language code.
   * @returns {string} Name.
   */
  function name(s, lang) {
    return (s.name && (s.name[lang] || s.name.en)) || s.slug;
  }

  /**
   * Localized brief description, falling back to English ("" when absent).
   * @param {Scheme} s  Scheme.
   * @param {string} lang  UI language code.
   * @returns {string} Brief description.
   */
  function brief(s, lang) {
    return (s.brief && (s.brief[lang] || s.brief.en)) || "";
  }

  /**
   * The scheme's detail page ("how to apply") on myscheme.gov.in.
   * @param {Scheme} s  Scheme.
   * @returns {string} URL.
   */
  function link(s) {
    return "https://www.myscheme.gov.in/schemes/" + encodeURIComponent(s.slug);
  }

  /**
   * Filter schemes by a free-text query against the name in every shipped
   * language, the tags and the (en + native) briefs.
   * @param {SchemesData} data  Parsed snapshot.
   * @param {string} q  Query ("" returns everything).
   * @param {string} lang  UI language code (unused for matching — all
   *   languages are searched — kept for future ranking).
   * @returns {Scheme[]} Matching schemes, snapshot order preserved.
   */
  function filter(data, q, lang) {
    var needle = String(q || "")
      .trim()
      .toLowerCase();
    if (!needle) return data.schemes;
    return data.schemes.filter(function (s) {
      var hay = [s.slug];
      Object.keys(s.name || {}).forEach(function (k) {
        hay.push(s.name[k]);
      });
      Object.keys(s.brief || {}).forEach(function (k) {
        hay.push(s.brief[k]);
      });
      (s.tags || []).forEach(function (tg) {
        hay.push(tg);
      });
      return hay.join(" ").toLowerCase().indexOf(needle) !== -1;
    });
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var IST_OFFSET_MS = 330 * 60 * 1000;

  /**
   * Format an ISO YYYY-MM-DD date as "31 Mar 2027".
   * Returns "" when the input is missing or not a valid calendar date.
   * @param {string|null|undefined} isoDate
   * @returns {string}
   */
  function formatValidUntil(isoDate) {
    if (typeof isoDate !== "string") return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!m) return "";
    var year = Number(m[1]),
      month = Number(m[2]),
      day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return "";
    var check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return "";
    }
    return day + " " + MONTHS[month - 1] + " " + year;
  }

  /**
   * Return true once the current date in Indian Standard Time (UTC+5:30) is
   * strictly past `validUntil` (YYYY-MM-DD). Returns false when `validUntil`
   * is missing or malformed.
   * @param {string|null|undefined} validUntil
   * @param {number|Date} [now]
   * @returns {boolean}
   */
  function farmExpired(validUntil, now) {
    if (!formatValidUntil(validUntil)) return false;
    var ms = now instanceof Date ? now.getTime() : typeof now === "number" ? now : Date.now();
    if (!isFinite(ms)) return false;
    var ist = new Date(ms + IST_OFFSET_MS);
    var y = ist.getUTCFullYear();
    var mo = String(ist.getUTCMonth() + 1).padStart(2, "0");
    var d = String(ist.getUTCDate()).padStart(2, "0");
    return y + "-" + mo + "-" + d > validUntil.trim();
  }

  return {
    load: load,
    filter: filter,
    name: name,
    brief: brief,
    link: link,
    formatValidUntil: formatValidUntil,
    farmExpired: farmExpired
  };
})();
