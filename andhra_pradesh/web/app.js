/** =====================================================================
   Village Finder — map application (one build, any state)
   Single-state app: config.js (window.VF_CONFIG) selects the state.
   Data: data/{regions,villages,meta,coords,names,names_translit,regions_native}.json
         + data/{districts,mandals}.geojson
   UI text + place-name transliteration: i18n.js (window.VF_I18N)

   @module web/app
   @file Leaflet map application that renders a single state's districts,
   sub-districts (mandals/taluks) and villages from the LGD open data,
   with search, drill-down panels, i18n place names and on-demand nearby
   civic services.
   ===================================================================== */
/**
 * @typedef {Array<(string|number)>} VillageRow
 * A village record from `villages.json` → `rows`:
 * `[name, mandalIndex, lgdCode, category (0 = rural, 1 = urban), pincode?]`.
 */
/**
 * @typedef {Object} District  A district from `regions.json` → `districts`.
 * @property {number} c   LGD district code.
 * @property {string} n   English name.
 * @property {number} i   Index into `regions.districts`.
 * @property {number} vc  Village count.
 */
/**
 * @typedef {Object} Mandal  A sub-district (mandal/taluk) from `regions.json` → `mandals`.
 * @property {number} c   LGD sub-district code.
 * @property {string} n   English name.
 * @property {number} i   Index into `regions.mandals`.
 * @property {number} d   Parent district index (into `regions.districts`).
 * @property {number} vc  Village count.
 */
/**
 * @typedef {Object} Regions  Parsed `regions.json`.
 * @property {District[]} districts
 * @property {Mandal[]} mandals
 */
/**
 * @typedef {Object} VFConfig  Per-state config injected as `window.VF_CONFIG` (config.js).
 * @property {string}  state         Display name of the state.
 * @property {string}  [slug]        State slug (andhra_pradesh | telangana | karnataka | tamil_nadu |
 *   kerala | maharashtra).
 * @property {string}  [accent]      Accent colour (hex).
 * @property {string}  [accentSoft]  Soft accent colour (hex).
 * @property {string}  [nativeLang]  The state's own language code (te | kn | ta).
 * @property {("mandal"|"taluk")} [division]  Sub-district term.
 * @property {{url: string}} [source]         Data-source link.
 * @property {Array<{name: string, url: string}>} [siblings]  Other state apps.
 * @property {Object} [counts]       Legacy headline counts (meta.json wins).
 * @property {string} [sourceDate]   Legacy LGD dump date (meta.json wins).
 * @property {CadastreConfig} [cadastre]  Optional land-parcel (cadastral) vector layer.
 */
/**
 * @typedef {Object} CadastreConfig  Optional PMTiles land-parcel layer config.
 * @property {string} url          PMTiles URL (served via HTTP range requests).
 * @property {string} sourceLayer  Vector layer id inside the PMTiles.
 * @property {number} minZoom      Leaflet zoom at which parcels become visible.
 * @property {number} tileMaxZoom  PMTiles maxzoom (display overzooms beyond this).
 * @property {CadastreFields} [fields]  Tile-property key map (per source agency).
 * @property {string} [attribution]  HTML attribution string for the parcel source.
 */
/**
 * @typedef {Object} CadastreFields  Maps this source's tile keys onto the roles
 *   the app reads. Defaults to the APSAC (Andhra Pradesh) schema.
 * @property {string} survey       Key holding the survey/parcel number.
 * @property {string} [village]    Key holding the village name (name-match highlight).
 * @property {string} [villageCode]  Key holding the LGD village code (code-match
 *   highlight, for sources whose tiles carry no place names, e.g. Karnataka KGIS).
 * @property {string} [mandal]     Key holding the mandal/taluk name.
 * @property {string} [district]   Key holding the district name.
 * @property {string} [area]       Key holding the parcel area (m²).
 * @property {string[]} [id]       Candidate keys for a stable feature id (dedup).
 */
(function () {
  "use strict";
  var CFG = window.VF_CONFIG || {};
  var DATA = "data/";

  // ---- i18n ------------------------------------------------------------
  var I18N = window.VF_I18N || {
    LANGS: [{ code: "en", name: "English", dir: "ltr" }],
    t: function (l, k) {
      return k;
    },
    translit: function (l, n) {
      return n;
    },
    dirOf: function () {
      return "ltr";
    }
  };
  var LANG = (function () {
    try {
      var saved = localStorage.getItem("vf_lang");
      if (
        saved &&
        I18N.LANGS.some(function (L) {
          return L.code === saved;
        })
      )
        return saved;
    } catch (e) {}
    return "en";
  })();
  /**
   * Translate a UI string for the current language.
   * @param {string} key  Dictionary key.
   * @param {Object} [params]  `{n}`-style placeholder values.
   * @returns {string} Localised text.
   */
  function t(key, params) {
    return I18N.t(LANG, key, params);
  } // UI string
  /**
   * Transliterate a Roman place name into the current language's script.
   * @param {string} name  English place name.
   * @returns {string} Native-script (or unchanged) name.
   */
  function nm(name) {
    return I18N.translit(LANG, name);
  } // place name
  /**
   * Village display name, in preference order when the chosen language is the state's
   * official one: (1) the authoritative LGD native spelling, (2) a neural
   * transliteration precomputed offline (names_translit.json, IndicXlit), (3) the
   * rule-based UI transliteration. Anything else falls back to (3).
   * @param {VillageRow} row  The village record.
   * @returns {string} Display name.
   */
  function vname(row) {
    if (CFG.nativeLang && LANG === CFG.nativeLang) {
      var loc = localNames[row[2]];
      if (loc) return loc;
      var nt = translitNames[row[2]];
      if (nt) return nt;
    }
    return nm(row[0]);
  }
  /**
   * District / sub-district / state names: prefer the committed native name
   * (regions_native.json) when the chosen language is the state's own, else fall back
   * to rule-based transliteration. (LGD publishes no local-script name for these.)
   * @param {number} code  LGD code.
   * @param {string} english  English name.
   * @param {("districts"|"mandals")} tier  Which native-name map to consult.
   * @returns {string} Display name.
   */
  function rn(code, english, tier) {
    if (CFG.nativeLang && LANG === CFG.nativeLang) {
      var map = regionNative[tier];
      if (map && map[code]) return map[code];
    }
    return nm(english);
  }
  /**
   * District display name.
   * @param {District} d  The district.
   * @returns {string} Display name.
   */
  function rdist(d) {
    return rn(d.c, d.n, "districts");
  }
  /**
   * Sub-district display name.
   * @param {Mandal} m  The mandal/taluk.
   * @returns {string} Display name.
   */
  function rmand(m) {
    return rn(m.c, m.n, "mandals");
  }
  /**
   * State display name (native when the chosen language is the state's own).
   * @returns {string} Display name.
   */
  function sname() {
    if (CFG.nativeLang && LANG === CFG.nativeLang && regionNative.state) return regionNative.state;
    return nm(CFG.state || "");
  }
  // Sub-district tier term: "mandal" (AP/Telangana) or "taluk" (Karnataka).
  // The data still stores this tier under regions.mandals; only the label changes.
  var DIV = CFG.division === "taluk" ? "taluk" : "mandal";
  /**
   * Plural sub-district label ("Mandals"/"Taluks").
   * @param {Object} [params]  Placeholder values.
   * @returns {string} Localised label.
   */
  function tdivs(params) {
    return t(DIV + "s", params);
  } // plural label
  /**
   * "{n} mandals/taluks" label.
   * @param {Object} [params]  Placeholder values (expects `n`).
   * @returns {string} Localised label.
   */
  function tdivN(params) {
    return t("n_" + DIV + "s", params);
  } // "{n} mandals/taluks"

  // ---- tiny DOM helpers ------------------------------------------------
  /**
   * `querySelector` shorthand.
   * @param {string} s  CSS selector.
   * @param {(Element|Document)} [r]  Root to search within (defaults to document).
   * @returns {(Element|null)} First match.
   */
  function $(s, r) {
    return (r || document).querySelector(s);
  }
  /**
   * Create an element with an optional class and inner HTML.
   * @param {string} tag  Tag name.
   * @param {string} [cls]  Class name.
   * @param {string} [html]  Inner HTML.
   * @returns {HTMLElement} The new element.
   */
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  /**
   * Format a number with Indian digit grouping.
   * @param {number} n  The number.
   * @returns {string} Grouped string.
   */
  function fmt(n) {
    return (n || 0).toLocaleString("en-IN");
  }
  /**
   * Normalise a string for case/whitespace-insensitive sorting & matching.
   * @param {string} s  Input.
   * @returns {string} Lowercased, collapsed-whitespace, trimmed string.
   */
  function norm(s) {
    return (s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  /**
   * HTML-escape a string for safe interpolation.
   * @param {string} s  Input.
   * @returns {string} Escaped string.
   */
  function esc(s) {
    return (s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var CACHE_NAME = "vf-data-cache-v1";
  /**
   * Fetch and parse a JSON data file, with high-performance Cache API caching
   * and background revalidation.
   * @param {string} name  File name under `data/`.
   * @param {boolean} [refresh]  Bypass a potentially invalid cached response on retry.
   * @returns {Promise<*>} Parsed JSON.
   */
  async function fetchJSON(name, refresh) {
    var url = DATA + name;
    if ("caches" in window) {
      try {
        var cache = await caches.open(CACHE_NAME);
        var cached = !refresh && (await cache.match(url));
        if (cached) {
          // Revalidate in background without blocking current execution
          fetch(url)
            .then(function (netRes) {
              if (netRes && netRes.ok) cache.put(url, netRes);
            })
            .catch(function () {});
          return cached.json();
        }
      } catch (cacheErr) {
        // Only cache access falls back. Do not repeat a failed network request.
        cache = null;
      }
    }
    var r = await fetch(url);
    if (!r.ok) throw new Error("Failed to load " + name + " (" + r.status + ")");
    if (cache) cache.put(url, r.clone()).catch(function () {});
    return r.json();
  }

  // ---- colour ramp from the state accent -------------------------------
  /**
   * Parse a `#rrggbb` hex colour into RGB components.
   * @param {string} h  Hex colour.
   * @returns {number[]} `[r, g, b]`.
   */
  function hexToRgb(h) {
    h = h.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  var ACCENT = CFG.accent || "#1f6feb";
  var ACC_RGB = hexToRgb(ACCENT);
  /**
   * Interpolate the accent colour towards white.
   * @param {number} t2  0 → white, 1 → accent.
   * @returns {string} CSS `rgb(...)` colour.
   */
  function tint(t2) {
    // t2=0 -> white, t2=1 -> accent
    var r = ACC_RGB.map(function (c) {
      return Math.round(255 + (c - 255) * t2);
    });
    return "rgb(" + r[0] + "," + r[1] + "," + r[2] + ")";
  }
  var RAMP = [0.1, 0.26, 0.44, 0.62, 0.8, 1.0].map(tint);
  var NODATA = "#e9edf2";

  /**
   * Compute `n-1` quantile break points over the positive values.
   * @param {number[]} values  Raw values (zeros ignored).
   * @param {number} n  Number of classes (returns `n-1` breaks).
   * @returns {number[]} Ascending break values.
   */
  function quantileBreaks(values, n) {
    var v = values
      .filter(function (x) {
        return x > 0;
      })
      .sort(function (a, b) {
        return a - b;
      });
    if (!v.length) return [];
    var breaks = [];
    for (var i = 1; i < n; i++) {
      var pos = (v.length - 1) * (i / n);
      var lo = Math.floor(pos),
        hi = Math.ceil(pos);
      breaks.push(Math.round(v[lo] + (v[hi] - v[lo]) * (pos - lo)));
    }
    return breaks;
  }
  /**
   * Pick a ramp colour for a count given quantile breaks.
   * @param {number} count  Village count (0 → no-data colour).
   * @param {number[]} breaks  Break points from {@link quantileBreaks}.
   * @returns {string} CSS colour string.
   */
  function colorFor(count, breaks) {
    if (!count) return NODATA;
    for (var i = 0; i < breaks.length; i++) if (count <= breaks[i]) return RAMP[i];
    return RAMP[RAMP.length - 1];
  }

  // ---- state -----------------------------------------------------------
  var regions,
    villages,
    geoD,
    geoM,
    meta,
    coords = {},
    localNames = {},
    translitNames = {};
  var regionNative = {}; // { state, districts:{code:native}, mandals:{code:native} }
  var parcelIndex = {}; // { lgdCode: [minLat, minLng, maxLat, maxLng] } — parcel extents
  var villagePoints = {}; // { lgdCode: [lat, lng] } — centroids derived from parcels
  var dByCode = {},
    mByCode = {};
  var villagesByMandal = [];
  var villageByCode = {}; // { lgdCode: VillageRow } — for deep links + "Near me"
  var meMarker = null; // "you are here" dot from the Near-me lookup
  // A shared #v=<code> link, captured before the first render resets the hash.
  var pendingHash = location.hash;
  var dBreaks = [],
    fuse = null;
  var map, dLayer, mLayer, marker, baseLayers;
  var cadLayer = null, // MapLibre-GL cadastral (land-parcel) overlay, or null
    cadOn = false, // whether the parcel layer is currently toggled on
    cadPopup = null, // Leaflet popup for a clicked parcel
    cadToggleBtn = null; // the "land parcels" toggle control button
  // Tile-property key map for the cadastre (CFG.cadastre.fields), defaulting to
  // the APSAC schema so a config without `fields` still works. Each source agency
  // names its fields differently — see config.py cadastre blocks.
  var CAD_FIELDS = (CFG.cadastre && CFG.cadastre.fields) || {
    survey: "parcel_num",
    village: "v_name",
    mandal: "m_name",
    district: "d_name",
    area: "shape_area",
    id: ["objectid", "objectid_1"]
  };
  // Whether the cadastre tiles can identify a village (by name or LGD code).
  // Some sources carry only the survey number (e.g. Bhuvan Kerala) — the layer
  // still renders with tap popups, but per-village highlight/zoom is hidden.
  var CAD_MATCHABLE = !!(CAD_FIELDS.village || CAD_FIELDS.villageCode);
  // First present candidate id key for a parcel feature (falls back to survey).
  function parcelId(p) {
    var ids = CAD_FIELDS.id || [];
    for (var i = 0; i < ids.length; i++) if (p[ids[i]] != null) return p[ids[i]];
    return CAD_FIELDS.survey ? p[CAD_FIELDS.survey] : null;
  }
  var dLayerByCode = {},
    mLayerByCode = {};
  // Vector-tile boundary mode (see initBoundaryTiles): btLayer is the GL overlay,
  // btBounds the per-region bbox lookup that replaces layer.getBounds(), btTipEl
  // a reusable hover tooltip. BT_CFG null -> classic GeoJSON boundaries.
  var BT_CFG = btConfig();
  var btLayer = null,
    btBounds = null,
    btTipEl = null,
    btHoverCode = null;
  var view = { level: "state", d: null, m: null }; // d,m = region objects
  var mandalsReady, sidecarsReady, villagesReady;
  var villageState = "loading";

  init();

  /**
   * Bootstrap: apply theme/i18n chrome, load essential district files for instant
   * first paint (~100ms), then stream the large mandals/villages in the background.
   * @returns {Promise<void>}
   */
  async function init() {
    applyTheme();
    buildLangSwitch();
    buildSwitch();
    applyI18n();
    try {
      var EMPTY_FC = { type: "FeatureCollection", features: [] };
      // Stage 1: Load only regions, district boundaries and meta for immediate map paint
      var res = await Promise.all([
        fetchJSON("regions.json"),
        BT_CFG ? Promise.resolve(EMPTY_FC) : fetchJSON("districts.geojson"),
        fetchJSON("meta.json").catch(function () {
          return null;
        }),
        BT_CFG
          ? fetchJSON("boundary_bounds.json").catch(function () {
              return null;
            })
          : Promise.resolve(null)
      ]);
      regions = res[0];
      geoD = res[1];
      meta = res[2];
      btBounds = res[3];
      if (BT_CFG && !btBounds) {
        BT_CFG = null;
        geoD = await fetchJSON("districts.geojson");
      }
    } catch (e) {
      $("#map-loading").textContent = "Could not load data: " + e.message;
      return;
    }
    indexDistricts();
    initMap();
    showDistrictView(true);
    setFreshness();
    wireSearch();
    wireChrome();
    wireCadastre();
    wirePanels();
    wireMandi();
    wireSchemes();

    // Districts only need the shapes. A failed village list must not discard them.
    mandalsReady = loadMandalShapes();
    sidecarsReady = loadVillageSidecars();
    villagesReady = loadVillages();
  }

  async function loadMandalShapes() {
    if (BT_CFG) return;
    try {
      geoM = await fetchJSON("mandals.geojson");
    } catch (e) {
      console.warn("Could not load mandal boundaries:", e);
    }
  }

  // Retry only the village list. Keep optional files already loaded or in flight.
  async function loadVillageSidecars() {
    function optional(name) {
      return fetchJSON(name).catch(function () {
        return {};
      });
    }
    var res = await Promise.all([
      optional("coords.json"),
      optional("names.json"),
      optional("names_translit.json"),
      optional("regions_native.json"),
      CFG.cadastre ? optional("parcels_index.json") : {},
      CFG.cadastre ? optional("village_points.json") : {}
    ]);
    coords = res[0] || {};
    localNames = res[1] || {};
    translitNames = res[2] || {};
    regionNative = res[3] || {};
    parcelIndex = res[4] || {};
    villagePoints = res[5] || {};
  }

  async function loadVillages() {
    var retry = villageState === "failed";
    villageState = "loading";
    $("#village-retry").classList.add("hidden");
    if (retry) refreshVillagePanel();
    try {
      var data = await fetchJSON("villages.json", retry);
      if (!data || !Array.isArray(data.rows)) throw new Error("Invalid village list");
      await sidecarsReady;
      villages = data;
      indexVillages();
    } catch (e) {
      villageState = "failed";
      $("#village-retry").classList.remove("hidden");
      announce(t("villages_err"));
      console.warn("Could not load the village list:", e);
      refreshVillagePanel();
      return;
    }
    villageState = "ready";
    if ("requestIdleCallback" in window) requestIdleCallback(buildFuse);
    else setTimeout(buildFuse, 120);
    if (!openFromHash()) refreshVillagePanel();
  }

  // Refresh once per attempt, using the current view and query. Never chain
  // another render onto an already settled request.
  function refreshVillagePanel() {
    var q = $("#search").value.trim();
    if (q.length >= 2) runSearch(q);
    else if (view.level === "mandal") renderMandalPanel(view.m);
  }

  // ---- theming + chrome ------------------------------------------------
  /**
   * Set the brand CSS custom properties from the state accent colours.
   * @returns {void}
   */
  function applyTheme() {
    var s = document.documentElement.style;
    s.setProperty("--brand", CFG.accent || "#1f6feb");
    s.setProperty("--brand-soft", CFG.accentSoft || "#eaf2ff");
  }

  /**
   * Apply all language-dependent chrome (text direction, static labels, brand).
   * @returns {void}
   */
  function applyI18n() {
    document.documentElement.setAttribute("lang", LANG);
    var dir = I18N.dirOf(LANG);
    var sb = $("#sidebar");
    if (sb) sb.setAttribute("dir", dir);

    var h1 = $(".brand h1");
    if (h1) h1.textContent = t("village_finder");
    var bh = $("#brand-home");
    if (bh) {
      bh.title = t("home");
      bh.setAttribute("aria-label", t("home"));
    }
    var sub = $(".brand-sub");
    if (sub) sub.textContent = sname();
    document.title = sname() + " " + t("village_finder");
    var srcHref = $("#src-link");
    if (srcHref && CFG.source) srcHref.href = CFG.source.url;

    var mapEl = $("#map");
    if (mapEl) mapEl.setAttribute("aria-label", t("map_label", { name: sname() }));
    var skip = $(".skip-link");
    if (skip) skip.textContent = t("skip_link");

    var s = $("#search");
    if (s) {
      s.placeholder = t("search_ph");
      s.setAttribute("aria-label", t("search_ph"));
    }
    $("#village-retry").textContent = t("villages_err");
    var cb = $("#collapse-btn");
    if (cb) {
      cb.title = t($("#app").classList.contains("collapsed") ? "show_panel" : "hide_panel");
      cb.setAttribute("aria-label", cb.title);
    }
    var ss = $("#show-sidebar");
    if (ss) ss.title = t("show_panel");
    var cs = $("#clear-search");
    if (cs) cs.title = t("clear");
    var srcL = $("#src-link");
    if (srcL) srcL.textContent = t("data_lgd");
    var issL = $("#issue-link");
    if (issL) issL.textContent = t("report_issue");
    var srcLink = $("#source-link");
    if (srcLink) srcLink.textContent = t("source");
    var nb = $("#near-me-label");
    if (nb) nb.textContent = t("near_me");
    var lw = $("#lang-wrap");
    if (lw) lw.title = t("language");
    var ml = $("#map-loading");
    if (ml && !ml.classList.contains("hidden")) ml.textContent = t("loading_map");
  }

  /**
   * Populate the language `<select>` from `I18N.LANGS` and wire its change handler.
   * @returns {void}
   */
  function buildLangSwitch() {
    var sel = $("#lang-select");
    if (!sel) return;
    sel.innerHTML = "";
    I18N.LANGS.forEach(function (L) {
      var o = document.createElement("option");
      o.value = L.code;
      o.textContent = L.name;
      if (L.code === LANG) o.selected = true;
      sel.appendChild(o);
    });
    sel.onchange = function () {
      setLang(sel.value);
    };
  }

  /**
   * Switch the active language, persist it, and re-render all chrome and views.
   * @param {string} code  New language code.
   * @returns {void}
   */
  function setLang(code) {
    if (code === LANG) return;
    LANG = code;
    try {
      localStorage.setItem("vf_lang", code);
    } catch (e) {}
    applyI18n();
    buildSwitch();
    setFreshness();
    refreshView(); // re-render panel, breadcrumb, legend and map tooltips
  }

  /**
   * Re-render whatever drill level we're on so all text/tooltips pick up LANG.
   * @returns {void}
   */
  function refreshView() {
    if (!regions) return;
    var inSearch = $("#search") && $("#search").value.trim().length >= 2;
    if (inSearch) {
      runSearch($("#search").value);
    }
    if (view.level === "mandal" && view.m) selectMandal(view.m, view.v ? view.v[2] : undefined);
    else if (view.level === "district" && view.d) selectDistrict(view.d);
    else showDistrictView(false);
    if (inSearch) runSearch($("#search").value);
  }

  /**
   * Build the current-state button plus links to sibling state apps.
   * @returns {void}
   */
  function buildSwitch() {
    var box = $("#state-switch");
    if (!box) return;
    box.innerHTML = "";
    var cur = el("button", "active", esc(sname()));
    cur.title = t("currently_viewing", { state: CFG.state });
    box.appendChild(cur);
    (CFG.siblings || []).forEach(function (sib) {
      var a = document.createElement("a");
      a.href = sib.url;
      a.textContent = nm(sib.name);
      a.title = sib.name;
      a.className = "seg-link";
      box.appendChild(a);
    });
  }
  /**
   * Render the "Updated &lt;date&gt; · N villages" freshness line.
   * @returns {void}
   */
  function setFreshness() {
    // meta.json ships with every data refresh; config.js only changes with
    // scraper/config.py, so its old date/counts (if any) are just a backup.
    var c = (meta && meta.counts) || CFG.counts || {};
    var date = (meta && meta.source_date) || CFG.sourceDate || "";
    $("#freshness").innerHTML =
      esc(t("updated")) +
      " <b>" +
      esc(date) +
      "</b> · " +
      esc(t("n_villages", { n: fmt(c.villages) }));
  }
  /**
   * Wire the sidebar collapse / show toggles (with a deferred map resize).
   * @returns {void}
   */
  function wireChrome() {
    // On phones the same button toggles between "map + list" and "big map",
    // since the panel never fully disappears there (the header stays docked).
    $("#collapse-btn").onclick = function () {
      setCollapsed(!$("#app").classList.contains("collapsed"));
      if (!isCompact()) $("#show-sidebar").focus({ preventScroll: true });
    };
    $("#show-sidebar").onclick = function () {
      setCollapsed(false);
      $("#collapse-btn").focus({ preventScroll: true });
    };
    var nb = $("#near-me");
    if (nb) {
      if (!("geolocation" in navigator)) nb.classList.add("hidden");
      nb.onclick = nearMe;
    }
    window.addEventListener("hashchange", openFromHash);
  }
  /**
   * Collapse / expand the side panel and keep the toggle's label in sync.
   * @param {boolean} on  Whether the panel should be collapsed.
   * @returns {void}
   */
  function setCollapsed(on) {
    $("#app").classList.toggle("collapsed", on);
    $("#show-sidebar").classList.toggle("hidden", !on);
    var cb = $("#collapse-btn");
    cb.title = t(on ? "show_panel" : "hide_panel");
    cb.setAttribute("aria-label", cb.title);
    cb.setAttribute("aria-expanded", on ? "false" : "true");
    setTimeout(resizeMap, 320);
  }
  /**
   * True on the phone layout (map on top, panel below).
   * @returns {boolean}
   */
  function isCompact() {
    return window.matchMedia("(max-width: 820px)").matches;
  }
  /**
   * Tell Leaflet to recompute its size (after a layout change).
   * @returns {void}
   */
  function resizeMap() {
    if (map) map.invalidateSize();
  }

  // ---- indexing --------------------------------------------------------
  /**
   * Build code→district/mandal lookups and compute district colour breaks.
   * Runs in Stage 1 for instant first paint.
   * @returns {void}
   */
  function indexDistricts() {
    regions.districts.forEach(function (d) {
      dByCode[d.c] = d;
    });
    regions.mandals.forEach(function (m) {
      mByCode[m.c] = m;
    });
    dBreaks = quantileBreaks(
      regions.districts.map(function (d) {
        return d.vc;
      }),
      RAMP.length
    );
  }

  /**
   * Group village rows by mandal once villages.json arrives in Stage 2.
   * @returns {void}
   */
  function indexVillages() {
    if (!villages || !villages.rows) return;
    villagesByMandal = regions.mandals.map(function () {
      return [];
    });
    villages.rows.forEach(function (row) {
      // row: [name, mandalIdx, code, cat, pin]
      var mi = row[1];
      if (villagesByMandal[mi]) villagesByMandal[mi].push(row);
      villageByCode[row[2]] = row;
    });
  }

  var fuseBuilding = false;
  /**
   * Build the Fuse.js index lazily / on idle. Search always indexes the canonical
   * English names + PIN (most reliable), regardless of the chosen display language.
   * @returns {void}
   */
  function buildFuse() {
    if (fuse || fuseBuilding || !villages || !villages.rows || !regions) return;
    fuseBuilding = true;
    try {
      var items = [];
      regions.districts.forEach(function (d) {
        items.push({ t: "d", name: d.n, ref: d });
      });
      regions.mandals.forEach(function (m) {
        items.push({ t: "m", name: m.n, ref: m });
      });
      villages.rows.forEach(function (row) {
        items.push({ t: "v", name: row[0], pin: row[4] || "", ref: row });
      });
      fuse = new Fuse(items, {
        keys: [
          { name: "name", weight: 0.85 },
          { name: "pin", weight: 0.15 }
        ],
        threshold: 0.3,
        ignoreLocation: true,
        minMatchCharLength: 2,
        getFn: function (obj, path) {
          var v = obj[path] || "";
          return [v, v.replace(/\s+/g, "")];
        }
      });
    } finally {
      fuseBuilding = false;
    }
  }

  // ---- map -------------------------------------------------------------
  /**
   * Create the Leaflet map, base tile layer and the regions pane.
   * @returns {void}
   */
  function initMap() {
    // maxZoom is 18 (not 13) so users can zoom in far enough to read individual
    // land parcels when the cadastral layer is present; region choropleths simply
    // stay at their last resolution above 13.
    // Zoom buttons live on the right so they don't collide with the sidebar toggle.
    map = L.map("map", { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 18 });
    L.control.zoom({ position: "topright" }).addTo(map);
    // Base maps: OpenStreetMap (village/road names in the local script) and
    // Esri satellite imagery, so people can recognise their own fields.
    // (CARTO's keyless basemaps now return an "API key required" tile.)
    baseLayers = {
      street: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }),
      satellite: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          maxNativeZoom: 18,
          attribution:
            'Imagery &copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics'
        }
      )
    };
    var base = "street";
    try {
      if (localStorage.getItem("vf_base") === "satellite") base = "satellite";
    } catch (e) {}
    baseLayers[base].addTo(map);
    map.on("baselayerchange", function (e) {
      try {
        localStorage.setItem("vf_base", e.layer === baseLayers.satellite ? "satellite" : "street");
      } catch (err) {}
    });
    map.createPane("regions");
    map.getPane("regions").style.zIndex = 410;
    // The cadastral canvas needs its own pane ABOVE the region choropleth (410),
    // otherwise the ~0.85-opacity district/mandal fills paint over the parcels
    // and hide them. Below the marker pane (600) so village pins stay on top.
    map.createPane("cadastre");
    map.getPane("cadastre").style.zIndex = 420;
    map.getPane("cadastre").style.pointerEvents = "none";
    initCadastre();
    initBoundaryTiles();
    initOverlays();
  }

  /**
   * Optional agri overlays (groundwater prospects, soil class) from
   * `CFG.overlays` — plain WMS raster layers in a Leaflet layers control.
   * Raster img tiles need no CORS, keys or tokens; entries are defined once in
   * scraper/config.py (MAP_OVERLAYS). Overlays default to OFF.
   * @returns {void}
   */
  function initOverlays() {
    var defs = CFG.overlays || [];
    var bases = {};
    bases[esc(t("map_street"))] = baseLayers.street;
    bases[esc(t("map_satellite"))] = baseLayers.satellite;
    if (!defs.length) {
      L.control.layers(bases, null, { position: "topright", collapsed: true }).addTo(map);
      return;
    }
    // Between the region choropleth (410) and the cadastre (420): overlays
    // should paint over the district fills but never hide land parcels.
    map.createPane("overlays");
    map.getPane("overlays").style.zIndex = 415;
    var entries = {};
    defs.forEach(function (o) {
      var params = {};
      Object.keys(o.wms || {}).forEach(function (k) {
        params[k] = o.wms[k];
      });
      params.pane = "overlays";
      params.opacity = o.opacity != null ? o.opacity : 0.6;
      if (o.maxZoom) params.maxZoom = o.maxZoom;
      if (o.attribution) params.attribution = o.attribution;
      entries[esc(t(o.labelKey || o.id))] = L.tileLayer.wms(o.url, params);
    });
    L.control.layers(bases, entries, { position: "topright", collapsed: true }).addTo(map);
  }

  /**
   * Set up the optional cadastral (land-parcel) vector layer as a MapLibre-GL
   * overlay inside the Leaflet map, driven by `CFG.cadastre`. Parcels are drawn
   * from a PMTiles archive streamed via HTTP range requests, so only the tiles
   * for the current view are fetched. The layer defaults to OFF and is added on
   * demand by the toggle control; clicks are identified in `wireCadastre()`.
   * No-op when the state has no `cadastre` config or the libraries are missing.
   * @returns {void}
   */
  function initCadastre() {
    var C = CFG.cadastre;
    if (!C || !window.maplibregl || !window.pmtiles || !L.maplibreGL) return;
    // Register the pmtiles:// protocol once so MapLibre can read range requests.
    if (!initCadastre._proto) {
      initCadastre._proto = new pmtiles.Protocol();
      maplibregl.addProtocol("pmtiles", initCadastre._proto.tile);
    }
    var accent = CFG.accent || "#1f6feb";
    // maplibre-gl-leaflet renders one zoom level behind Leaflet (256 vs 512 px
    // tiles), so a GL layer minzoom of N shows at Leaflet zoom N+1. Subtract 1 so
    // parcels actually appear at the configured Leaflet minZoom.
    var mz = (C.minZoom || 11) - 1;
    // Dev/testing override: `?cad=<url>` points the parcel layer at an alternate
    // tile host (e.g. a local same-origin file, or a CORS mirror under test)
    // without editing the generated config. Falls back to the configured URL.
    var url = C.url;
    try {
      var override = new URLSearchParams(location.search).get("cad");
      if (override) url = override;
    } catch (e) {}
    cadLayer = L.maplibreGL({
      // Draw into the dedicated high pane (above the region choropleth); Leaflet
      // keeps pointer control and we query the GL map manually on click.
      pane: "cadastre",
      interactive: false,
      attribution: C.attribution || "",
      style: {
        version: 8,
        sources: {
          cad: { type: "vector", url: "pmtiles://" + url, maxzoom: C.tileMaxZoom || 13 }
        },
        layers: [
          {
            id: "cad-fill",
            type: "fill",
            source: "cad",
            "source-layer": C.sourceLayer,
            // Rendered wherever lines are (very faint) so click-to-identify works
            // at any parcel zoom; too light to muddy the map.
            minzoom: mz,
            paint: { "fill-color": accent, "fill-opacity": 0.04 }
          },
          {
            id: "cad-line",
            type: "line",
            source: "cad",
            "source-layer": C.sourceLayer,
            minzoom: mz,
            // Dark neutral outline so parcels read on any state accent / basemap.
            paint: {
              "line-color": "#3f3f46",
              "line-opacity": 0.85,
              "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.2, 16, 1.1]
            }
          },
          {
            // Highlight layer for the currently selected village's parcels.
            id: "cad-sel",
            type: "line",
            source: "cad",
            "source-layer": C.sourceLayer,
            minzoom: mz,
            filter: ["boolean", false], // nothing until a village is picked
            paint: { "line-color": accent, "line-opacity": 1, "line-width": 2 }
          }
        ]
      }
    });
  }

  /**
   * Wire the "land parcels" toggle control, click-to-identify and zoom hint for
   * the cadastral layer. No-op when the layer is unavailable.
   * @returns {void}
   */
  function wireCadastre() {
    if (!cadLayer) return;
    try {
      cadOn = localStorage.getItem("vf_parcels") === "1";
    } catch (e) {}

    var Ctl = L.Control.extend({
      options: { position: "topright" },
      onAdd: function () {
        var b = L.DomUtil.create("button", "icon-btn cad-toggle");
        b.type = "button";
        b.title = t("parcels_toggle");
        b.setAttribute("aria-label", t("parcels_toggle"));
        b.innerHTML = "▦";
        L.DomEvent.disableClickPropagation(b);
        L.DomEvent.on(b, "click", function () {
          setParcels(!cadOn);
        });
        cadToggleBtn = b;
        return b;
      }
    });
    map.addControl(new Ctl());
    if (cadOn) setParcels(true);

    // Identify the parcel under a click by querying the embedded GL map.
    map.on("click", function (e) {
      if (!cadOn || map.getZoom() < (CFG.cadastre.minZoom || 14)) return;
      var gl = cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
      if (!gl) return;
      var pt = gl.project([e.latlng.lng, e.latlng.lat]);
      var hits = gl.queryRenderedFeatures(pt, { layers: ["cad-fill"] });
      if (hits && hits.length) showParcel(hits[0].properties, e.latlng);
    });

    map.on("zoomend", function () {
      updateRegionDim();
      if (cadOn && map.getZoom() < (CFG.cadastre.minZoom || 14)) toast(t("parcels_zoom_hint"));
    });

    // Parcel-list panel: localise chrome, wire survey-no filter + close.
    var plTitle = $(".pl-title", $("#parcel-list"));
    if (plTitle) plTitle.textContent = t("parcels_toggle");
    var plSearch = $("#pl-search");
    if (plSearch) {
      plSearch.placeholder = t("pl_search_ph");
      plSearch.addEventListener("input", function () {
        renderParcelList(plSearch.value);
      });
    }
    var plClose = $("#pl-close");
    if (plClose) plClose.onclick = dismissPanel;
  }

  /**
   * Fade the region choropleth back while parcels are shown at parcel zoom, so
   * the land-parcel outlines aren't washed out by the district/mandal fills.
   * @returns {void}
   */
  function updateRegionDim() {
    var pane = map.getPane("regions");
    if (!pane) return;
    var dim = cadOn && cadLayer && map.getZoom() >= (CFG.cadastre.minZoom || 14);
    pane.style.opacity = dim ? "0.15" : "";
  }

  /**
   * Turn the parcel layer on/off, persist the choice and reflect it on the toggle.
   * @param {boolean} on  Desired state.
   * @returns {void}
   */
  function setParcels(on) {
    cadOn = !!on;
    if (cadOn) {
      cadLayer.addTo(map);
    } else {
      clearParcelHighlight();
      hideParcelList();
      if (map.hasLayer(cadLayer)) map.removeLayer(cadLayer);
      if (cadPopup) map.closePopup(cadPopup);
    }
    if (cadToggleBtn) {
      cadToggleBtn.classList.toggle("active", cadOn);
      cadToggleBtn.setAttribute("aria-pressed", cadOn ? "true" : "false");
    }
    try {
      localStorage.setItem("vf_parcels", cadOn ? "1" : "0");
    } catch (e) {}
    updateRegionDim();
    if (cadOn && map.getZoom() < (CFG.cadastre.minZoom || 14)) toast(t("parcels_zoom_hint"));
  }

  /**
   * Show a popup describing a clicked land parcel.
   * @param {Object} props   Vector-tile feature properties (parcel_num, v_name, …).
   * @param {Object} latlng  Leaflet LatLng of the click.
   * @returns {void}
   */
  function showParcel(props, latlng) {
    props = props || {};
    var F = CAD_FIELDS;
    var survey = (F.survey && props[F.survey] != null ? String(props[F.survey]) : "").trim();
    var place = [
      F.village && props[F.village],
      F.mandal && props[F.mandal],
      F.district && props[F.district]
    ]
      .filter(Boolean)
      .join(" · ");
    var area = F.area && props[F.area] ? Math.round(Number(props[F.area])) : null;
    // The parcel's coordinates come from its polygon geometry, surfaced here via
    // the clicked/centroid point Leaflet hands us. There is no lat/lng attribute.
    var lat = latlng && latlng.lat != null ? Number(latlng.lat) : null;
    var lng = latlng && latlng.lng != null ? Number(latlng.lng) : null;
    var coordStr = lat != null ? lat.toFixed(6) + ", " + lng.toFixed(6) : "";
    var wrap = el("div", "vpop cad-pop");
    wrap.setAttribute("dir", I18N.dirOf(LANG));
    wrap.addEventListener("click", function (ev) {
      ev.stopPropagation();
    });
    wrap.innerHTML =
      '<div class="vpop-name">' +
      esc(t("parcel_title")) +
      "</div>" +
      (survey
        ? '<div class="vpop-tags"><span class="vpop-code">' +
          esc(t("survey_no")) +
          " " +
          esc(survey) +
          "</span></div>"
        : "") +
      (place ? '<div class="vpop-meta">' + esc(place) + "</div>" : "") +
      (area != null
        ? '<div class="vpop-meta">' + esc(t("parcel_area", { n: fmt(area) })) + "</div>"
        : "") +
      (coordStr
        ? '<div class="vpop-coord">' +
          esc(t("coordinates")) +
          " <b>" +
          esc(coordStr) +
          "</b></div>" +
          '<div class="vpop-actions">' +
          '<a class="vpop-act" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' +
          lat.toFixed(6) +
          "," +
          lng.toFixed(6) +
          '">' +
          esc(t("open_in_maps")) +
          "</a>" +
          '<button type="button" class="vpop-act vpop-copy">' +
          esc(t("copy_coords")) +
          "</button>" +
          "</div>"
        : "") +
      '<div class="vpop-note">' +
      esc(t("cad_snapshot_note")) +
      "</div>";
    // Sub-survey numbers / FMB ladder live only on the state land-records
    // portal, and none of them accepts URL prefill (NIC form wizards, some
    // captcha-gated) — so the button opens the portal and copies the parcel
    // identifiers for the user to re-enter there.
    var fmb = CFG.cadastre && CFG.cadastre.fmb;
    if (fmb && fmb.url && survey) {
      var fmbBtn = el("button", "vpop-nb-btn vpop-fmb-btn", "🔍 " + esc(t("fmb_btn")));
      wrap.appendChild(fmbBtn);
      fmbBtn.addEventListener("click", function () {
        var details = [
          t("survey_no") + " " + survey,
          place, // village · mandal · district where the tiles carry them
          coordStr
        ]
          .filter(Boolean)
          .join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(details).then(
            function () {
              toast(t("fmb_copied", { portal: fmb.name || "" }));
            },
            function () {}
          );
        }
        window.open(fmb.url, "_blank", "noopener");
      });
    }
    var copyBtn = coordStr && wrap.querySelector(".vpop-copy");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(coordStr).then(
            function () {
              toast(t("coords_copied"));
            },
            function () {}
          );
        }
      });
    }
    if (cadPopup) map.closePopup(cadPopup);
    cadPopup = L.popup({ className: "village-popup", maxWidth: 280 })
      .setLatLng(latlng)
      .setContent(wrap)
      .openOn(map);
  }

  var CAD_HIDE_FILTER = ["boolean", false]; // matches nothing

  /**
   * Drill into a single village's land parcels: enable the layer, move to the
   * village and highlight its plots. Only 16% of villages have a point coord, so
   * we locate the village from the cadastral data itself — highlight by name,
   * bring the mandal into view so its parcels render, then fit tight to the
   * highlighted parcels. All parcels stay visible (a name miss never blanks the
   * map); the selected village's outline is emphasised.
   * @param {VillageRow} row  The village record.
   * @param {Mandal} m  The parent mandal.
   * @param {Object} [center]  Leaflet LatLng of the village (from coords), if known.
   * @returns {void}
   */
  function showVillageParcels(row, m, center) {
    if (!cadLayer) return;
    if (!cadOn) setParcels(true);
    highlightVillageParcels(row);
    var box = parcelIndex[row[2]];
    if (box) {
      // Precomputed parcel extent for this exact village (LGD code): fit directly.
      map.fitBounds(
        [
          [box[0], box[1]],
          [box[2], box[3]]
        ],
        { padding: [40, 40], maxZoom: 17 }
      );
    } else if (center) {
      // Known point coordinate: go there, then fit to the rendered parcels.
      map.setView(center, Math.max(CFG.cadastre.minZoom || 11, 16), { animate: true });
      fitToVillageParcels(row, 0);
    } else {
      // No index entry and no coordinate: show the mandal so its parcels render,
      // then tighten onto this village's plots (best-effort name match).
      var lyr = mLayerByCode[m.c];
      var mfb = lyr ? lyr.getBounds() : btBoundsOf("m", m.c);
      if (mfb) map.fitBounds(mfb, { padding: [20, 20] });
      fitToVillageParcels(row, 0);
    }
    refreshParcelList(row, 0);
  }

  // ---- corner panels: keyboard focus -----------------------------------
  // Panel id -> the village tile that opens it. The tile is looked up when the
  // panel closes, because a language change or a search draws the tiles again.
  var PANEL_TILES = {
    "mandi-panel": "mandi",
    "schemes-panel": "schemes",
    "parcel-list": "parcels"
  };

  /**
   * Show a corner panel and move focus to its title. Focus stays put when the
   * user is already inside the panel (its list only refreshed) or has moved on to
   * something else while the parcels were loading.
   * @param {string} id  Panel element id, a key of PANEL_TILES.
   * @returns {void}
   */
  function showPanel(id) {
    var panel = $("#" + id);
    var at = document.activeElement;
    panel.classList.remove("hidden");
    if (panel.contains(at)) return;
    var fromTile = at && at.getAttribute("data-tile") === PANEL_TILES[id];
    // The body has focus when the focused element was hidden, and after a click
    // on a button in Safari.
    if (!at || at === document.body || fromTile || at.closest(".parcel-list"))
      $(".pl-title", panel).focus({ preventScroll: true });
  }

  /**
   * Close the open corner panel for the user (close button or Escape) and give
   * focus back to its tile, or to the side-panel toggle when the tile is not on
   * screen. Focus that is already outside the panel stays where it is.
   * @returns {void}
   */
  function dismissPanel() {
    var id = Object.keys(PANEL_TILES).filter(function (key) {
      var p = $("#" + key);
      return p && !p.classList.contains("hidden");
    })[0];
    if (!id) return;
    var at = document.activeElement;
    var giveBack = !at || at === document.body || $("#" + id).contains(at);
    hideParcelList();
    closeMandi();
    closeSchemes();
    if (!giveBack) return;
    var target = [
      $('[data-tile="' + PANEL_TILES[id] + '"]'),
      $("#show-sidebar"),
      $("#collapse-btn")
    ].filter(function (node) {
      return node && node.getClientRects().length;
    })[0];
    if (target) target.focus();
  }

  /**
   * Close the open corner panel on Escape, unless something else used the key
   * (the search box clears itself first) or an input method is composing.
   * @returns {void}
   */
  function wirePanels() {
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) dismissPanel();
    });
  }

  // ---- parcel list (right panel) --------------------------------------
  var parcelRows = []; // [{ id, survey, area, props, bounds }]
  var parcelTimer = null; // next try while the parcels are still loading

  /**
   * Populate the right-hand parcel list with the selected village's plots by
   * querying the highlighted (cad-sel) features once tiles have rendered.
   * @param {VillageRow} row  The village record.
   * @param {number} tries  Current attempt count.
   * @returns {void}
   */
  function refreshParcelList(row, tries) {
    var gl = cadLayer && cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
    if (!gl || !$("#parcel-list")) return;
    var feats = gl.getLayer("cad-sel") ? gl.queryRenderedFeatures({ layers: ["cad-sel"] }) : [];
    clearTimeout(parcelTimer);
    if (!feats.length && tries < 6) {
      parcelTimer = setTimeout(function () {
        refreshParcelList(row, tries + 1);
      }, 450);
      return;
    }
    var seen = {};
    var F = CAD_FIELDS;
    parcelRows = [];
    feats.forEach(function (f) {
      var p = f.properties || {};
      var id = parcelId(p);
      if (id == null || seen[id]) return;
      seen[id] = 1;
      var b = L.latLngBounds([]);
      eachCoord(f.geometry, function (lng, lat) {
        b.extend([lat, lng]);
      });
      parcelRows.push({
        id: id,
        survey: F.survey && p[F.survey] != null ? String(p[F.survey]).trim() : "",
        area: F.area && p[F.area] ? Math.round(Number(p[F.area])) : null,
        props: p,
        bounds: b.isValid() ? b : null
      });
    });
    parcelRows.sort(function (a, b) {
      return a.survey.localeCompare(b.survey, undefined, { numeric: true });
    });
    $("#pl-sub").textContent = vname(row) + " · " + t("n_parcels", { n: fmt(parcelRows.length) });
    var input = $("#pl-search");
    if (input) input.value = "";
    renderParcelList("");
    closeMandi(); // the corner panels are exclusive — one at a time
    closeSchemes();
    showPanel("parcel-list");
  }

  /**
   * Render (a filtered view of) the parcel list.
   * @param {string} q  Survey-number filter substring.
   * @returns {void}
   */
  function renderParcelList(q) {
    var box = $("#pl-items");
    if (!box) return;
    box.innerHTML = "";
    var needle = (q || "").trim().toLowerCase();
    var shown = 0;
    parcelRows.forEach(function (r) {
      if (needle && r.survey.toLowerCase().indexOf(needle) === -1) return;
      shown++;
      var li = el("li", "pl-item");
      li.innerHTML =
        '<span class="pl-sv">' +
        esc(t("survey_no")) +
        " " +
        esc(r.survey || "—") +
        "</span>" +
        (r.area != null ? '<span class="pl-area">' + esc(fmt(r.area)) + " m²</span>" : "");
      li.onclick = function () {
        selectParcelFromList(r);
      };
      box.appendChild(li);
    });
    if (!shown) {
      var empty = el("li", "pl-empty", esc(t("pl_empty")));
      box.appendChild(empty);
    }
  }

  /**
   * Zoom to a parcel picked from the list and open its info popup.
   * @param {Object} r  A parcelRows entry.
   * @returns {void}
   */
  function selectParcelFromList(r) {
    if (r.bounds) {
      map.fitBounds(r.bounds, { padding: [80, 80], maxZoom: 18 });
      showParcel(r.props, r.bounds.getCenter());
    }
  }

  /**
   * Hide and clear the parcel list, and stop waiting for parcels still loading,
   * so a late list cannot replace a panel opened since.
   * @returns {void}
   */
  function hideParcelList() {
    clearTimeout(parcelTimer);
    var panel = $("#parcel-list");
    if (panel) panel.classList.add("hidden");
    parcelRows = [];
  }

  /**
   * After the highlight is applied, query the rendered highlighted parcels and
   * fit the map tightly to them — this pinpoints the village precisely even with
   * no point coordinate. Retries a few times while tiles stream in; toasts if the
   * village has no matching parcels (missing cadastre or a name-spelling drift).
   * @param {VillageRow} row  The village record.
   * @param {number} tries  Current attempt count.
   * @returns {void}
   */
  function fitToVillageParcels(row, tries) {
    var gl = cadLayer && cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
    if (!gl) return;
    var run = function () {
      var feats = gl.getLayer("cad-sel") ? gl.queryRenderedFeatures({ layers: ["cad-sel"] }) : [];
      if (feats && feats.length) {
        var b = L.latLngBounds([]);
        feats.forEach(function (f) {
          eachCoord(f.geometry, function (lng, lat) {
            b.extend([lat, lng]);
          });
        });
        if (b.isValid()) map.fitBounds(b, { padding: [40, 40], maxZoom: 17 });
      } else if (tries < 6) {
        setTimeout(function () {
          fitToVillageParcels(row, tries + 1);
        }, 450);
      } else {
        toast(t("parcels_none", { name: vname(row) }));
      }
    };
    if (gl.isStyleLoaded()) run();
    else gl.once("idle", run);
  }

  /**
   * Walk every [lng, lat] position in a GeoJSON geometry.
   * @param {Object} geom  GeoJSON geometry.
   * @param {function(number, number):void} fn  Called with (lng, lat).
   * @returns {void}
   */
  function eachCoord(geom, fn) {
    if (!geom) return;
    (function walk(c) {
      if (typeof c[0] === "number") fn(c[0], c[1]);
      else for (var i = 0; i < c.length; i++) walk(c[i]);
    })(geom.coordinates || []);
  }

  /**
   * Set the cadastral highlight filter to the given village. When the tiles carry
   * the LGD village code (CAD_FIELDS.villageCode, e.g. Karnataka KGIS) we match on
   * that code exactly; otherwise we match the LGD English name against the parcel
   * village-name field case-insensitively, tolerating the (U)/(R) urban/rural
   * suffixes the parcel data appends.
   * @param {VillageRow} row  The village record (row[0] = name, row[2] = LGD code).
   * @returns {void}
   */
  function highlightVillageParcels(row) {
    var gl = cadLayer && cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
    if (!gl || !CAD_MATCHABLE) return;
    var F = CAD_FIELDS;
    var filter;
    if (F.villageCode) {
      var code = row[2];
      // Tiles may store the code as a number or a string — match either form.
      filter = [
        "any",
        ["==", ["get", F.villageCode], code],
        ["==", ["to-string", ["get", F.villageCode]], String(code)]
      ];
    } else {
      var vk = F.village || "v_name";
      var n = (row[0] || "").toLowerCase();
      filter = ["in", ["downcase", ["get", vk]], ["literal", [n, n + " (u)", n + " (r)"]]];
    }
    var apply = function () {
      if (gl.getLayer("cad-sel")) gl.setFilter("cad-sel", filter);
    };
    if (gl.isStyleLoaded()) apply();
    else gl.once("load", apply);
  }

  /**
   * Clear the cadastral highlight (no village emphasised).
   * @returns {void}
   */
  function clearParcelHighlight() {
    var gl = cadLayer && cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
    if (gl && gl.getLayer && gl.getLayer("cad-sel")) gl.setFilter("cad-sel", CAD_HIDE_FILTER);
  }

  /**
   * Leaflet style function for a district feature (choropleth by village count).
   * @param {Object} f  GeoJSON feature.
   * @returns {Object} Leaflet path style.
   */
  function styleDistrict(f) {
    var d = dByCode[f.properties.c];
    return {
      pane: "regions",
      color: "#ffffff",
      weight: 1.2,
      fillOpacity: 0.85,
      fillColor: colorFor(d ? d.vc : 0, dBreaks)
    };
  }
  /**
   * Leaflet style function for a mandal feature (choropleth by village count).
   * @param {Object} f  GeoJSON feature.
   * @param {number[]} breaks  Quantile breaks for this district's mandals.
   * @returns {Object} Leaflet path style.
   */
  function styleMandal(f, breaks) {
    var m = mByCode[f.properties.c];
    return {
      pane: "regions",
      color: "#ffffff",
      weight: 1,
      fillOpacity: 0.82,
      fillColor: colorFor(m ? m.vc : 0, breaks)
    };
  }

  /**
   * Remove all region layers and the village marker from the map.
   * @returns {void}
   */
  function clearLayers() {
    if (dLayer) {
      map.removeLayer(dLayer);
      dLayer = null;
    }
    if (mLayer) {
      map.removeLayer(mLayer);
      mLayer = null;
    }
    if (marker) {
      map.removeLayer(marker);
      marker = null;
    }
    dLayerByCode = {};
    mLayerByCode = {};
    if (BT_CFG) btReset();
  }

  // ---- vector-tile boundaries (optional, replaces the GeoJSON layers) ---
  /**
   * Resolve the boundary-tiles config: the `?bt=` dev override (1 = default
   * same-origin archive, 0 = force off, else a URL) beats the generated
   * config. Returns null — meaning "use classic GeoJSON boundaries" — when
   * neither is present or the GL libraries failed to load.
   * @returns {?Object} Boundary-tiles config, or null.
   */
  function btConfig() {
    var qs = null;
    try {
      qs = new URLSearchParams(location.search).get("bt");
    } catch (e) {}
    if (qs === "0") return null;
    var cfg = qs
      ? { url: qs === "1" ? "../../tiles/boundaries.pmtiles" : qs }
      : CFG.boundaryTiles || null;
    if (!cfg) return null;
    if (!window.maplibregl || !window.pmtiles || !L.maplibreGL) return null;
    return {
      url: cfg.url,
      districtsLayer: cfg.districtsLayer || "districts",
      mandalsLayer: cfg.mandalsLayer || "mandals"
    };
  }

  /**
   * Create the GL boundary overlay in the "regions" pane: district + mandal
   * fills/outlines streamed from the shared PMTiles archive, filtered to this
   * state. Choropleth colours are data-driven from regions.json at runtime, so
   * the tiles carry geometry only. Interactions stay on the Leaflet map (same
   * pattern as the cadastre): clicks/hover query the GL map by point.
   * @returns {void}
   */
  function initBoundaryTiles() {
    if (!BT_CFG) return;
    if (!initCadastre._proto) {
      initCadastre._proto = new pmtiles.Protocol();
      maplibregl.addProtocol("pmtiles", initCadastre._proto.tile);
    }
    var ST = ["==", ["get", "state"], CFG.slug];
    btLayer = L.maplibreGL({
      pane: "regions",
      interactive: false,
      attribution: "",
      style: {
        version: 8,
        sources: { bt: { type: "vector", url: "pmtiles://" + BT_CFG.url } },
        layers: [
          {
            id: "bt-d-fill",
            type: "fill",
            source: "bt",
            "source-layer": BT_CFG.districtsLayer,
            filter: ST,
            paint: {
              "fill-color": btMatchColor(regions.districts, dBreaks),
              "fill-opacity": 0.85
            }
          },
          {
            id: "bt-d-line",
            type: "line",
            source: "bt",
            "source-layer": BT_CFG.districtsLayer,
            filter: ST,
            paint: { "line-color": "#ffffff", "line-width": 1.2 }
          },
          {
            id: "bt-d-hover",
            type: "line",
            source: "bt",
            "source-layer": BT_CFG.districtsLayer,
            filter: ["all", ST, ["==", ["get", "c"], -1]],
            paint: { "line-color": "#334155", "line-width": 2.4 }
          },
          {
            id: "bt-m-fill",
            type: "fill",
            source: "bt",
            "source-layer": BT_CFG.mandalsLayer,
            layout: { visibility: "none" },
            filter: ST,
            paint: { "fill-color": RAMP[0], "fill-opacity": 0.82 }
          },
          {
            id: "bt-m-line",
            type: "line",
            source: "bt",
            "source-layer": BT_CFG.mandalsLayer,
            layout: { visibility: "none" },
            filter: ST,
            paint: { "line-color": "#ffffff", "line-width": 1 }
          },
          {
            id: "bt-m-hover",
            type: "line",
            source: "bt",
            "source-layer": BT_CFG.mandalsLayer,
            layout: { visibility: "none" },
            filter: ["all", ST, ["==", ["get", "c"], -1]],
            paint: { "line-color": "#334155", "line-width": 2.4 }
          },
          {
            id: "bt-m-sel",
            type: "line",
            source: "bt",
            "source-layer": BT_CFG.mandalsLayer,
            layout: { visibility: "none" },
            filter: ["all", ST, ["==", ["get", "c"], -1]],
            paint: { "line-color": "#0f172a", "line-width": 2.6 }
          }
        ]
      }
    }).addTo(map);
    map.on("click", btOnClick);
    map.on("mousemove", btOnMove);
    map.on("mouseout", btClearHover);
  }

  /**
   * Run `fn(gl)` against the boundary GL map once its style is usable.
   * @param {Function} fn  Receives the MapLibre map.
   * @returns {void}
   */
  function btGL(fn) {
    if (!btLayer) return;
    var gl = btLayer.getMaplibreMap && btLayer.getMaplibreMap();
    if (!gl) return;
    if (gl.isStyleLoaded()) fn(gl);
    else
      gl.once("idle", function () {
        fn(gl);
      });
  }

  /**
   * Build a data-driven fill-color: LGD code -> choropleth colour, so tiles
   * stay geometry-only and daily count changes never require a tile rebuild.
   * @param {Array<{c:number,vc:number}>} list  Regions with codes + counts.
   * @param {number[]} breaks  Quantile breaks.
   * @returns {Array} MapLibre match expression.
   */
  function btMatchColor(list, breaks) {
    var expr = ["match", ["get", "c"]];
    list.forEach(function (r) {
      expr.push(r.c, colorFor(r.vc, breaks));
    });
    expr.push(RAMP[0]); // fallback for codes the data doesn't know
    return expr;
  }

  /**
   * bbox -> LatLngBounds for a region from boundary_bounds.json.
   * @param {"d"|"m"} kind  District or mandal lookup.
   * @param {number} code  LGD code.
   * @returns {?Object} L.LatLngBounds, or null when unknown.
   */
  function btBoundsOf(kind, code) {
    var b = btBounds && btBounds[kind] && btBounds[kind][code];
    return b ? L.latLngBounds([b[0], b[1]], [b[2], b[3]]) : null;
  }

  /**
   * Union bounds across a list of region objects (by their bbox entries).
   * @param {"d"|"m"} kind  Lookup table to use.
   * @param {Array<{c:number}>} list  Regions.
   * @returns {?Object} Combined L.LatLngBounds, or null if none found.
   */
  function btUnionBounds(kind, list) {
    var out = null;
    list.forEach(function (r) {
      var b = btBoundsOf(kind, r.c);
      if (b) out = out ? out.extend(b) : L.latLngBounds(b.getSouthWest(), b.getNorthEast());
    });
    return out;
  }

  /**
   * State view: show district layers, hide mandal layers, clear highlights.
   * @returns {void}
   */
  function btShowState() {
    btGL(function (gl) {
      var ST = ["==", ["get", "state"], CFG.slug];
      ["bt-d-fill", "bt-d-line", "bt-d-hover"].forEach(function (id) {
        gl.setLayoutProperty(id, "visibility", "visible");
      });
      ["bt-m-fill", "bt-m-line", "bt-m-hover", "bt-m-sel"].forEach(function (id) {
        gl.setLayoutProperty(id, "visibility", "none");
      });
      gl.setFilter("bt-d-hover", ["all", ST, ["==", ["get", "c"], -1]]);
      gl.setPaintProperty("bt-d-fill", "fill-color", btMatchColor(regions.districts, dBreaks));
    });
  }

  /**
   * District view: hide district layers (mirroring the Leaflet path, which
   * removes them), show this district's mandals with their own choropleth.
   * @param {District} d  Selected district.
   * @param {number[]} breaks  Quantile breaks for its mandals.
   * @returns {void}
   */
  function btShowDistrict(d, breaks) {
    btGL(function (gl) {
      var ST = ["==", ["get", "state"], CFG.slug];
      var IN_D = ["all", ST, ["==", ["get", "d"], d.c]];
      ["bt-d-fill", "bt-d-line", "bt-d-hover"].forEach(function (id) {
        gl.setLayoutProperty(id, "visibility", "none");
      });
      ["bt-m-fill", "bt-m-line", "bt-m-hover", "bt-m-sel"].forEach(function (id) {
        gl.setLayoutProperty(id, "visibility", "visible");
      });
      gl.setFilter("bt-m-fill", IN_D);
      gl.setFilter("bt-m-line", IN_D);
      gl.setFilter("bt-m-hover", ["all", IN_D, ["==", ["get", "c"], -1]]);
      gl.setFilter("bt-m-sel", ["all", IN_D, ["==", ["get", "c"], -1]]);
      var mList = regions.mandals.filter(function (m) {
        return m.d === d.i;
      });
      gl.setPaintProperty("bt-m-fill", "fill-color", btMatchColor(mList, breaks));
      gl.setPaintProperty("bt-m-fill", "fill-opacity", 0.82);
    });
  }

  /**
   * Emphasise the selected mandal and fade its siblings (GL analogue of the
   * per-layer setStyle loop in finishMandal).
   * @param {Mandal} m  Selected mandal.
   * @returns {void}
   */
  function btHighlightMandal(m) {
    btGL(function (gl) {
      var ST = ["==", ["get", "state"], CFG.slug];
      var IN_D = ["all", ST, ["==", ["get", "d"], regions.districts[m.d].c]];
      gl.setFilter("bt-m-sel", ["all", IN_D, ["==", ["get", "c"], m.c]]);
      gl.setPaintProperty("bt-m-fill", "fill-opacity", [
        "case",
        ["==", ["get", "c"], m.c],
        0.9,
        0.35
      ]);
    });
  }

  /**
   * Clear hover/selection state (called from clearLayers on view changes).
   * @returns {void}
   */
  function btReset() {
    btClearHover();
    btGL(function (gl) {
      var ST = ["==", ["get", "state"], CFG.slug];
      gl.setFilter("bt-m-sel", ["all", ST, ["==", ["get", "c"], -1]]);
    });
  }

  /**
   * Top boundary feature under a Leaflet mouse event: the layer that matches
   * the current drill level (mandals when inside a district, else districts).
   * @param {Object} e  Leaflet mouse event.
   * @returns {?{kind:string, props:Object}} Hit info, or null.
   */
  function btPick(e) {
    if (!btLayer) return null;
    var gl = btLayer.getMaplibreMap && btLayer.getMaplibreMap();
    if (!gl || !gl.isStyleLoaded()) return null;
    var pt = gl.project([e.latlng.lng, e.latlng.lat]);
    var id = view.level === "state" ? "bt-d-fill" : "bt-m-fill";
    if (!gl.getLayer(id)) return null;
    var hits = gl.queryRenderedFeatures(pt, { layers: [id] });
    if (!hits.length) return null;
    return { kind: id === "bt-d-fill" ? "d" : "m", props: hits[0].properties || {} };
  }

  /**
   * Whether a rendered land parcel sits under the event point — parcel clicks
   * are handled by wireCadastre and must win over boundary drill-down.
   * @param {Object} e  Leaflet mouse event.
   * @returns {boolean} True when a parcel is hit.
   */
  function parcelAt(e) {
    if (!cadOn || !cadLayer || map.getZoom() < (CFG.cadastre.minZoom || 14)) return false;
    var gl = cadLayer.getMaplibreMap && cadLayer.getMaplibreMap();
    if (!gl || !gl.getLayer("cad-fill")) return false;
    var pt = gl.project([e.latlng.lng, e.latlng.lat]);
    return gl.queryRenderedFeatures(pt, { layers: ["cad-fill"] }).length > 0;
  }

  /**
   * A map boundary click on the already-open mandal is not navigation. Keep
   * the selected village and zoom; explicit breadcrumb/list navigation can
   * still call selectMandal directly.
   * @param {Mandal} m  The clicked mandal.
   * @returns {void}
   */
  function selectMapMandal(m) {
    if (!m || (view.m && view.m.c === m.c)) return;
    selectMandal(m);
  }

  /**
   * Map click in vector-tile mode: drill into the district/mandal under the
   * cursor, mirroring the Leaflet layers' click handlers.
   * @param {Object} e  Leaflet mouse event.
   * @returns {void}
   */
  function btOnClick(e) {
    if (!BT_CFG || parcelAt(e)) return;
    var hit = btPick(e);
    if (!hit) return;
    if (hit.kind === "d") {
      var d = dByCode[hit.props.c];
      if (d) selectDistrict(d);
    } else {
      var m = mByCode[hit.props.c];
      selectMapMandal(m);
    }
  }

  /**
   * Map mousemove in vector-tile mode: hover-highlight the region under the
   * cursor and show the same name/count tooltip the Leaflet layers bind.
   * @param {Object} e  Leaflet mouse event.
   * @returns {void}
   */
  function btOnMove(e) {
    if (!BT_CFG) return;
    var hit = btPick(e);
    if (!hit) {
      btClearHover();
      return;
    }
    var code = hit.props.c;
    btGL(function (gl) {
      var ST = ["==", ["get", "state"], CFG.slug];
      if (hit.kind === "d") {
        gl.setFilter("bt-d-hover", ["all", ST, ["==", ["get", "c"], code]]);
      } else {
        gl.setFilter("bt-m-hover", ["all", ST, ["==", ["get", "c"], code]]);
      }
    });
    var html;
    if (hit.kind === "d") {
      var d = dByCode[code];
      html = tip(rn(code, hit.props.n, "districts"), d ? t("n_villages", { n: fmt(d.vc) }) : "");
    } else {
      var m = mByCode[code];
      html = tip(rn(code, hit.props.n, "mandals"), m ? t("n_villages", { n: fmt(m.vc) }) : "");
    }
    if (!btTipEl) {
      btTipEl = L.tooltip({ className: "region-tip", direction: "top", sticky: true });
    }
    btTipEl.setLatLng(e.latlng).setContent(html);
    if (!map.hasLayer(btTipEl)) btTipEl.addTo(map);
    if (btHoverCode !== hit.kind + code) {
      btHoverCode = hit.kind + code;
      map.getContainer().style.cursor = "pointer";
    }
  }

  /**
   * Remove the hover highlight + tooltip (mouse left all regions or the map).
   * @returns {void}
   */
  function btClearHover() {
    if (!BT_CFG) return;
    if (btTipEl && map.hasLayer(btTipEl)) map.removeLayer(btTipEl);
    if (btHoverCode !== null) {
      btHoverCode = null;
      map.getContainer().style.cursor = "";
      btGL(function (gl) {
        var ST = ["==", ["get", "state"], CFG.slug];
        gl.setFilter("bt-d-hover", ["all", ST, ["==", ["get", "c"], -1]]);
        gl.setFilter("bt-m-hover", ["all", ST, ["==", ["get", "c"], -1]]);
      });
    }
  }

  // Counts view changes, so a view that waited for data can tell it was replaced.
  var viewSeq = 0;

  // ---- DISTRICT (state) view ------------------------------------------
  /**
   * Render the top-level (state) view: all district polygons, breadcrumb,
   * state panel and legend.
   * @param {boolean} fit  Whether to fit the map to the district bounds.
   * @returns {void}
   */
  function showDistrictView(fit) {
    viewSeq++;
    view = { level: "state", d: null, m: null };
    setHash(null);
    clearLayers();
    if (BT_CFG) {
      btShowState();
      if (fit) {
        var sb = btUnionBounds("d", regions.districts);
        if (sb) map.fitBounds(sb, { padding: [20, 20] });
      }
      renderBreadcrumb();
      renderStatePanel();
      renderLegend(dBreaks, t("villages_per_district"));
      $("#map-loading").classList.add("hidden");
      return;
    }
    dLayer = L.geoJSON(geoD, {
      style: styleDistrict,
      onEachFeature: function (f, layer) {
        var d = dByCode[f.properties.c];
        dLayerByCode[f.properties.c] = layer;
        layer.bindTooltip(
          tip(
            rn(f.properties.c, f.properties.n, "districts"),
            d ? t("n_villages", { n: fmt(d.vc) }) : ""
          ),
          { sticky: true, className: "region-tip", direction: "top" }
        );
        layer.on({
          mouseover: function () {
            layer.setStyle({ weight: 2.4, color: "#334155" });
            layer.bringToFront();
          },
          mouseout: function () {
            dLayer.resetStyle(layer);
          },
          click: function (e) {
            if (parcelAt(e)) return;
            if (d) selectDistrict(d);
          }
        });
        if (d) {
          a11yRegion(layer, rdist(d) + ", " + t("n_villages", { n: fmt(d.vc) }), function () {
            selectDistrict(d);
          });
        }
      }
    }).addTo(map);
    if (fit) map.fitBounds(dLayer.getBounds(), { padding: [20, 20] });
    renderBreadcrumb();
    renderStatePanel();
    renderLegend(dBreaks, t("villages_per_district"));
    $("#map-loading").classList.add("hidden");
  }

  // ---- MANDAL view (one district) -------------------------------------
  /**
   * Drill into a district: render its mandal polygons, breadcrumb, panel and legend.
   * @param {District} d  The district to open.
   * @param {{then: Function}} [opts]  Optional `then` callback run after rendering.
   * @returns {void}
   */
  async function selectDistrict(d, opts) {
    opts = opts || {};
    var seq = ++viewSeq;
    view = { level: "district", d: d, m: null };
    setHash(null);
    clearLayers();
    if (!BT_CFG && (!geoM || !geoM.features || !geoM.features.length)) {
      renderBreadcrumb();
      var p = $("#panel");
      if (p) p.innerHTML = '<div class="panel-loading">' + esc(t("loading_map")) + "…</div>";
      await mandalsReady;
      // The user went back or opened another view while the shapes loaded:
      // that newer view is on screen, so do not draw this district over it (#123).
      if (seq !== viewSeq) return;
      clearLayers();
    }
    if (!geoM) geoM = { type: "FeatureCollection", features: [] };
    var feats = (geoM.features || []).filter(function (f) {
      return f.properties.d === d.c;
    });
    var breaks = quantileBreaks(
      regions.mandals
        .filter(function (m) {
          return m.d === d.i;
        })
        .map(function (m) {
          return m.vc;
        }),
      RAMP.length
    );
    if (BT_CFG) {
      btShowDistrict(d, breaks);
      var mList = regions.mandals.filter(function (m) {
        return m.d === d.i;
      });
      var db = btUnionBounds("m", mList) || btBoundsOf("d", d.c);
      if (db) {
        map.fitBounds(db, { padding: [30, 30] });
      } else {
        toast(t("boundary_missing", { name: rdist(d) }));
      }
      renderBreadcrumb();
      renderDistrictPanel(d);
      renderLegend(breaks, t("villages_per_" + DIV));
      if (opts.then) opts.then();
      return;
    }
    mLayer = L.geoJSON(
      { type: "FeatureCollection", features: feats },
      {
        style: function (f) {
          return styleMandal(f, breaks);
        },
        onEachFeature: function (f, layer) {
          var m = mByCode[f.properties.c];
          mLayerByCode[f.properties.c] = layer;
          layer.bindTooltip(
            tip(
              rn(f.properties.c, f.properties.n, "mandals"),
              m ? t("n_villages", { n: fmt(m.vc) }) : ""
            ),
            { sticky: true, className: "region-tip", direction: "top" }
          );
          layer.on({
            mouseover: function () {
              layer.setStyle({ weight: 2.4, color: "#334155" });
              layer.bringToFront();
            },
            mouseout: function () {
              mLayer.resetStyle(layer);
            },
            click: function (e) {
              if (parcelAt(e)) return;
              selectMapMandal(m);
            }
          });
          if (m) {
            a11yRegion(layer, rmand(m) + ", " + t("n_villages", { n: fmt(m.vc) }), function () {
              selectMapMandal(m);
            });
          }
        }
      }
    ).addTo(map);

    if (feats.length) {
      map.fitBounds(mLayer.getBounds(), { padding: [30, 30] });
    } else {
      toast(t("boundary_missing", { name: rdist(d) }));
    }
    renderBreadcrumb();
    renderDistrictPanel(d);
    renderLegend(breaks, t("villages_per_" + DIV));
    if (opts.then) opts.then();
  }

  // ---- VILLAGE list (one mandal) --------------------------------------
  /**
   * Select a mandal, drilling into its parent district first if needed.
   * @param {Mandal} m  The mandal to open.
   * @param {(number|string)} [highlightCode]  LGD village code to auto-select.
   * @returns {void}
   */
  function selectMandal(m, highlightCode) {
    var d = regions.districts[m.d];
    if (view.level === "state" || !view.d || view.d.c !== d.c) {
      // ensure district drilled first, then continue
      selectDistrict(d, {
        then: function () {
          finishMandal(m, highlightCode);
        }
      });
      return;
    }
    finishMandal(m, highlightCode);
  }
  /**
   * Highlight the selected mandal, zoom to it and render its village panel.
   * @param {Mandal} m  The selected mandal.
   * @param {(number|string)} [highlightCode]  LGD village code to auto-select.
   * @returns {void}
   */
  function finishMandal(m, highlightCode) {
    view = { level: "mandal", d: regions.districts[m.d], m: m };
    if (marker) {
      map.removeLayer(marker);
      marker = null;
    }
    if (BT_CFG) {
      btHighlightMandal(m);
      var mb = btBoundsOf("m", m.c);
      if (mb) map.fitBounds(mb, { padding: [60, 60], maxZoom: 12 });
      renderBreadcrumb();
      renderMandalPanel(m, highlightCode);
      return;
    }
    // de-emphasise siblings; outline the selected mandal with a see-through
    // fill so the base map's village names and roads show inside it
    Object.keys(mLayerByCode).forEach(function (c) {
      var lyr = mLayerByCode[c];
      lyr.setStyle(
        +c === m.c
          ? { weight: 3, color: "#0f172a", fillOpacity: 0.08 }
          : { weight: 0.8, color: "#ffffff", fillOpacity: 0.35 }
      );
    });
    var lyr = mLayerByCode[m.c];
    if (lyr) {
      map.fitBounds(lyr.getBounds(), { padding: [60, 60], maxZoom: 12 });
      lyr.bringToFront();
    }
    renderBreadcrumb();
    renderMandalPanel(m, highlightCode);
  }

  /**
   * Build a region tooltip's inner HTML (name + optional sub-line).
   * @param {string} name  Region display name.
   * @param {string} [sub]  Sub-line (e.g. village count).
   * @returns {string} Tooltip HTML.
   */
  function tip(name, sub) {
    return (
      "<div>" + esc(name) + "</div>" + (sub ? '<div class="tip-sub">' + esc(sub) + "</div>" : "")
    );
  }

  // ---- accessibility ---------------------------------------------------
  /**
   * Make a choropleth polygon reachable and operable without a mouse: it becomes a
   * focusable button named after the region, Enter/Space drill in (same as a
   * click), and focus mirrors hover (highlight + tooltip). Only the polygons of
   * the current level are on the map, so the Tab order stays short.
   * @param {L.Path} layer  Region polygon (SVG renderer).
   * @param {string} label  Accessible name, e.g. "Guntur, 712 villages".
   * @param {Function} activate  Drill-in action.
   * @returns {void}
   */
  function a11yRegion(layer, label, activate) {
    layer.on("add", function () {
      var p = layer.getElement && layer.getElement();
      if (!p) return;
      p.setAttribute("tabindex", "0");
      p.setAttribute("role", "button");
      p.setAttribute("aria-label", label);
      p.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      });
      p.addEventListener("focus", function () {
        // Highlight without bringing the path to the front: moving an SVG
        // element takes focus away from it and changes the keyboard order.
        layer.setStyle({ weight: 2.4, color: "#334155" });
        if (layer.getCenter) layer.openTooltip(layer.getCenter());
      });
      p.addEventListener("blur", function () {
        layer.fire("mouseout");
        layer.closeTooltip();
      });
    });
  }

  var srTimer = null;
  /**
   * Announce a navigation change to screen readers via the #sr-status live region.
   * Cleared first and set on the next tick so repeating the same text is re-read.
   * @param {string} msg  Text to announce.
   * @returns {void}
   */
  function announce(msg) {
    var live = $("#sr-status");
    if (!live) return;
    live.textContent = "";
    clearTimeout(srTimer);
    srTimer = setTimeout(function () {
      live.textContent = msg;
    }, 60);
  }

  /**
   * Describe the current drill level in one sentence for #sr-status.
   * @returns {string} e.g. "Guntur: 57 mandals".
   */
  function describeView() {
    if (view.v) return vname(view.v);
    if (view.m) return rmand(view.m) + ": " + t("n_villages", { n: fmt(view.m.vc) });
    if (view.d) {
      var di = view.d.i;
      var nSub = regions.mandals.filter(function (m) {
        return m.d === di;
      }).length;
      return rdist(view.d) + ": " + t("n_" + DIV + "s", { n: fmt(nSub) });
    }
    return sname() + ": " + fmt(regions.districts.length) + " " + t("districts");
  }

  // ---- breadcrumb ------------------------------------------------------
  /**
   * Render the breadcrumb trail for the current drill level.
   * @returns {void}
   */
  function renderBreadcrumb() {
    var bc = $("#breadcrumb");
    bc.innerHTML = "";
    // Lets the phone layout drop chrome (state chips, footer) once you drill in.
    $("#app").setAttribute("data-level", view.v ? "village" : view.level);
    /**
     * Append one breadcrumb segment.
     * @param {string} label  Crumb text.
     * @param {boolean} active  Whether this is the current (non-clickable) crumb.
     * @param {Function} [fn]  Click handler for inactive crumbs.
     * @returns {void}
     */
    function crumb(label, active, fn) {
      var b = el("button", "crumb" + (active ? " active" : ""), esc(label));
      if (active) b.setAttribute("aria-current", "page");
      if (!active && fn) b.onclick = fn;
      bc.appendChild(b);
    }
    /**
     * Append a breadcrumb separator.
     * @returns {void}
     */
    function sep() {
      bc.appendChild(el("span", "crumb-sep", "›"));
    }
    crumb(t("all_districts"), view.level === "state", function () {
      clearSearchUI();
      showDistrictView(true);
    });
    if (view.d) {
      sep();
      crumb(rdist(view.d), view.level === "district", function () {
        selectDistrict(view.d);
      });
    }
    if (view.m) {
      sep();
      var vm = view.m;
      crumb(rmand(vm), !view.v, function () {
        setHash(null);
        selectMandal(vm);
      });
    }
    if (view.v) {
      sep();
      crumb(vname(view.v), true);
    }
    announce(describeView());
  }

  // ---- panels ----------------------------------------------------------
  /**
   * Render the state-level sidebar panel: headline stats and the A→Z district list.
   * @returns {void}
   */
  function renderStatePanel() {
    var c = regions;
    var p = $("#panel");
    p.innerHTML = "";
    var totV = c.districts.reduce(function (a, d) {
      return a + d.vc;
    }, 0);
    // First-visit guidance: the three ways in, in plain words.
    var help = el("div", "help-card");
    help.appendChild(el("div", "help-title", esc(t("help_title"))));
    var ol = el("ol", "help-steps");
    [t("help_1"), t("help_2", { tier: t(DIV + "_word") }), t("help_3")].forEach(function (s) {
      ol.appendChild(el("li", null, esc(s)));
    });
    help.appendChild(ol);
    p.appendChild(help);
    var grid = el("div", "stat-grid");
    grid.appendChild(stat(fmt(c.districts.length), t("districts")));
    grid.appendChild(stat(fmt(c.mandals.length), tdivs()));
    grid.appendChild(stat(fmt(totV), t("villages")));
    p.appendChild(grid);

    p.appendChild(sectionLabel(t("districts"), t("az")));
    var list = el("div", "list");
    c.districts
      .slice()
      .sort(function (a, b) {
        return norm(a.n) < norm(b.n) ? -1 : 1;
      })
      .forEach(function (d) {
        list.appendChild(districtRow(d));
      });
    p.appendChild(list);
  }

  /**
   * Render the district-level sidebar panel: detail header and A→Z mandal list.
   * @param {District} d  The open district.
   * @returns {void}
   */
  function renderDistrictPanel(d) {
    var p = $("#panel");
    p.innerHTML = "";
    p.appendChild(
      backRow(t("all_districts"), function () {
        showDistrictView(true);
      })
    );
    var mandals = regions.mandals.filter(function (m) {
      return m.d === d.i;
    });
    var head = el("div", "detail-head");
    var title = el("div", "title", esc(rdist(d)));
    title.title = d.n;
    head.appendChild(title);
    head.appendChild(
      el(
        "div",
        "sub",
        esc(
          tdivN({ n: mandals.length }) +
            " · " +
            t("n_villages", { n: fmt(d.vc) }) +
            " · " +
            t("lgd_label") +
            " " +
            d.c
        )
      )
    );
    p.appendChild(head);
    p.appendChild(sectionLabel(tdivs(), t("az")));
    var list = el("div", "list");
    mandals
      .sort(function (a, b) {
        return norm(a.n) < norm(b.n) ? -1 : 1;
      })
      .forEach(function (m) {
        list.appendChild(mandalRow(m));
      });
    p.appendChild(list);
  }

  /**
   * Render the mandal-level sidebar panel: detail header and A→Z village list,
   * auto-selecting a highlighted village when arriving from a search hit.
   * @param {Mandal} m  The open mandal.
   * @param {(number|string)} [highlightCode]  LGD village code to auto-select.
   * @returns {void}
   */
  function renderMandalPanel(m, highlightCode) {
    var d = regions.districts[m.d];
    var p = $("#panel");
    p.innerHTML = "";
    p.appendChild(
      backRow(rdist(d), function () {
        selectDistrict(d);
      })
    );
    var head = el("div", "detail-head");
    var title = el("div", "title", esc(rmand(m)));
    title.title = m.n;
    head.appendChild(title);
    head.appendChild(
      el(
        "div",
        "sub",
        esc(
          rdist(d) +
            " " +
            t("district_word") +
            " · " +
            t("n_villages", { n: fmt(m.vc) }) +
            " · " +
            t("lgd_label") +
            " " +
            m.c
        )
      )
    );
    p.appendChild(head);
    p.appendChild(sectionLabel(t("villages"), t("az")));
    var list = el("div", "list");
    var rows = (villagesByMandal[m.i] || []).slice().sort(function (a, b) {
      return norm(a[0]) < norm(b[0]) ? -1 : 1;
    });
    if (rows.length) {
      var download = el("button", "mandal-csv", esc(t("download_list")));
      download.type = "button";
      download.setAttribute("aria-label", t("download_list"));
      download.onclick = function () {
        var csv = window.VF_CSV(CFG.state, d.n, m.n, rows, localNames, translitNames);
        var link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        link.download = "villages-" + m.c + ".csv";
        link.click();
        setTimeout(function () {
          URL.revokeObjectURL(link.href);
        }, 1000);
      };
      p.appendChild(download);
    }
    if (!rows.length) {
      if (villageState === "loading") {
        list.appendChild(el("div", "panel-loading", esc(t("loading_map"))));
      } else if (villageState === "ready") {
        list.appendChild(el("div", "empty", esc(t("no_villages"))));
      }
    }
    rows.forEach(function (row) {
      var r = el("button", "row clickable");
      r.title = row[0];
      if (highlightCode && row[2] === highlightCode) r.dataset.hl = "1";
      var main = el("div", "main");
      main.appendChild(el("div", "name", esc(vname(row))));
      var rMeta = row[4] ? t("pin_label") + " " + row[4] : "";
      if (villagePoints[row[2]] || coords[row[2]]) rMeta += (rMeta ? " · " : "") + "📍";
      main.appendChild(el("div", "meta", rMeta));
      r.appendChild(main);
      r.appendChild(el("span", "dot"));
      r.lastChild.style.background = "#94a3b8";
      r.appendChild(el("span", "chev", "›"));
      r.onclick = function () {
        selectVillageRow(list, r, row, m);
      };
      list.appendChild(r);
    });
    p.appendChild(list);

    // if we arrived from a search hit, auto-select that village (pin + popup)
    if (highlightCode) {
      var hlEl = list.querySelector('.row[data-hl="1"]');
      var hlRow = null;
      for (var i = 0; i < rows.length; i++)
        if (rows[i][2] === highlightCode) {
          hlRow = rows[i];
          break;
        }
      if (hlEl && hlRow) {
        hlEl.scrollIntoView({ block: "center" });
        selectVillageRow(list, hlEl, hlRow, m);
      }
    }
  }

  /**
   * Mark a village row as selected and show it on the map.
   * @param {HTMLElement} list  The list container (to clear prior selection).
   * @param {HTMLElement} rowEl  The clicked row element.
   * @param {VillageRow} row  The village record.
   * @param {Mandal} m  The parent mandal.
   * @returns {void}
   */
  function selectVillageRow(list, rowEl, row, m) {
    Array.prototype.forEach.call(list.querySelectorAll(".row.selected"), function (x) {
      x.classList.remove("selected");
    });
    rowEl.classList.add("selected");
    showVillage(row, m);
  }

  /**
   * Pin the selected village at its precise GeoNames point when we have a
   * confident one, otherwise at the centre of its mandal, label it on the map
   * and open the village detail view in the side panel. With no location at all
   * the panel opens without a pin.
   * @param {VillageRow} row  The village record.
   * @param {Mandal} m  The parent mandal.
   * @returns {void}
   */
  var lastVillageCode = null;
  function showVillage(row, m) {
    if (!row) return;
    if (lastVillageCode != null && lastVillageCode !== row[2]) {
      closeMandi();
      hideParcelList();
    }
    lastVillageCode = row[2];
    var d = regions.districts[m.d];
    var lyr = mLayerByCode[m.c];
    if (marker) {
      map.removeLayer(marker);
      marker = null;
    }
    // Prefer a cadastral centroid (covers most villages), then a GeoNames match,
    // then the mandal centroid the boundary layer gives us at runtime.
    var cadPt = villagePoints[row[2]];
    var precise = cadPt || coords[row[2]];
    var mvb = lyr ? lyr.getBounds() : btBoundsOf("m", m.c);
    var center = precise ? L.latLng(precise[0], precise[1]) : mvb ? mvb.getCenter() : null;
    if (!center) {
      // No point and no mandal shape (e.g. Mumbai Suburban, #244): open the
      // village without a pin; the panel leaves out what needs a location.
      view.v = row;
      setHash(row[2]);
      renderVillagePanel(row, m, null, false, t("loc_missing", { name: vname(row) }));
      return;
    }
    marker = L.marker(center, {
      icon: L.divIcon({
        className: "vpin-wrap",
        html: '<span class="village-pin"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 20],
        popupAnchor: [0, -18]
      })
    }).addTo(map);
    var note = cadPt ? t("cadastre_loc_note") : precise ? t("approx_note") : t(DIV + "_note");
    // The map popup is a compact label; everything you can *do* for the village
    // lives in the side panel (big tap targets, room for results on phones).
    var wrap = el("div", "vpop");
    wrap.setAttribute("dir", I18N.dirOf(LANG));
    wrap.innerHTML =
      '<div class="vpop-name" title="' +
      esc(row[0]) +
      '">' +
      esc(vname(row)) +
      "</div>" +
      '<div class="vpop-meta">' +
      esc(rmand(m)) +
      " · " +
      esc(rdist(d)) +
      "</div>";
    marker.bindPopup(wrap, { className: "village-popup", maxWidth: 240 }).openPopup();
    view.v = row;
    setHash(row[2]);
    renderVillagePanel(row, m, center, !!precise, note);
    if (!map.getBounds().contains(center)) map.panTo(center, { animate: true });
  }

  // ---- village detail panel -----------------------------------------------
  // Inline SVG icons (Lucide-style strokes) for the village action tiles.
  var ICONS = {
    weather:
      '<path d="M12 3v2M5.6 5.6l1.4 1.4M3 12h2M17 7l1.4-1.4"/><path d="M8.5 12.5a3.5 3.5 0 1 1 6.3-2.1"/><path d="M17.5 20H9a4 4 0 1 1 .8-7.9A5 5 0 0 1 19 14a3 3 0 0 1-1.5 6Z"/>',
    soil: '<path d="M7 20h10"/><path d="M12 20V10"/><path d="M12 10c0-3.3 2.7-6 6-6 0 3.3-2.7 6-6 6Z"/><path d="M12 13c0-2.8-2.2-5-5-5 0 2.8 2.2 5 5 5Z"/>',
    mandi: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/><path d="M15 8h4v4"/>',
    schemes:
      '<path d="M3 21h18"/><path d="M5 21V10M19 21V10M9.5 21V10M14.5 21V10"/><path d="M12 3 3 8h18Z"/>',
    nearby:
      '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><path d="M12 7v5M9.5 9.5h5"/>',
    parcels:
      '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18M12 12l9 9"/>',
    directions: '<path d="m3 11 18-8-8 18-2-8Z"/>',
    share:
      '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'
  };
  /**
   * Build an inline SVG icon string.
   * @param {string} name  Key into ICONS.
   * @returns {string} SVG markup.
   */
  function icon(name) {
    return (
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICONS[name] +
      "</svg>"
    );
  }

  /**
   * Render the selected village in the side panel: name, where it is, and a
   * grid of big action tiles (weather, soil, mandi, schemes, nearby, parcels,
   * directions, share). Tile results open in place below the grid.
   * @param {VillageRow} row  The village record.
   * @param {Mandal} m  Its mandal/taluk.
   * @param {?Object} center  Leaflet LatLng used for point lookups, or null when
   *   the location is unknown (tools that need one are then left out).
   * @param {boolean} precise  Whether `center` is the village itself (vs. its mandal).
   * @param {string} note  Location-accuracy note.
   * @returns {void}
   */
  function renderVillagePanel(row, m, center, precise, note) {
    var d = regions.districts[m.d];
    var p = $("#panel");
    p.innerHTML = "";
    p.scrollTop = 0;
    renderBreadcrumb();
    p.appendChild(
      backRow(rmand(m), function () {
        view.v = null;
        setHash(null);
        if (marker) marker.closePopup();
        renderBreadcrumb();
        renderMandalPanel(m);
      })
    );
    var head = el("div", "detail-head vd-head");
    var title = el("h2", "title", esc(vname(row)));
    title.title = row[0];
    head.appendChild(title);
    if (vname(row) !== row[0]) head.appendChild(el("div", "vd-en", esc(row[0])));
    head.appendChild(
      el(
        "div",
        "sub",
        esc(rmand(m) + " " + t(DIV + "_word") + " · " + rdist(d) + " " + t("district_word"))
      )
    );
    var tags = el("div", "vpop-tags");
    if (row[4]) tags.appendChild(el("span", "vpop-code", esc(t("pin_label") + " " + row[4])));
    tags.appendChild(el("span", "vpop-code", esc(t("lgd_label") + " " + row[2])));
    head.appendChild(tags);
    head.appendChild(el("div", "vpop-note", esc(note)));
    p.appendChild(head);

    p.appendChild(sectionLabel(t("vd_tools")));
    var grid = el("div", "vd-grid");
    var out = el("div", "vd-out");
    out.setAttribute("aria-live", "polite");
    var lat = center ? center.lat : null,
      lng = center ? center.lng : null;
    var tiles = [];
    if (center && window.VF_WEATHER)
      tiles.push({
        k: "weather",
        label: t("wx_btn"),
        run: function (box) {
          loadInto(
            box,
            "wx_loading",
            "wx_err",
            function () {
              return window.VF_WEATHER.fetch(lat, lng);
            },
            renderWeather
          );
        }
      });
    if (center && window.VF_SOIL)
      tiles.push({
        k: "soil",
        label: t("soil_btn"),
        run: function (box) {
          loadInto(
            box,
            "soil_loading",
            "soil_err",
            function () {
              return window.VF_SOIL.fetch(lat, lng);
            },
            renderSoil
          );
        }
      });
    if (window.VF_MANDI && CFG.mandi && CFG.mandi.url)
      tiles.push({
        k: "mandi",
        label: t("mandi_btn"),
        act: function () {
          openMandi(d ? d.n : "");
        }
      });
    if (window.VF_SCHEMES && CFG.schemes && CFG.schemes.url)
      tiles.push({ k: "schemes", label: t("sch_btn"), act: openSchemes });
    if (center && window.VF_NEARBY)
      tiles.push({
        k: "nearby",
        label: t("nb_find"),
        run: function (box) {
          loadInto(
            box,
            "nb_loading",
            "nb_err",
            function () {
              return window.VF_NEARBY.fetch(lat, lng, { radius: NB_RADIUS_KM * 1000 });
            },
            renderNearby
          );
        }
      });
    if ((center || parcelIndex[row[2]]) && CFG.cadastre && cadLayer && CAD_MATCHABLE)
      tiles.push({
        k: "parcels",
        label: t("show_parcels"),
        act: function () {
          if (isCompact()) setCollapsed(true);
          showVillageParcels(row, m, precise ? center : null);
        }
      });
    if (precise)
      tiles.push({
        k: "directions",
        label: t("directions"),
        href: "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng
      });
    tiles.push({
      k: "share",
      label: t("share"),
      act: function () {
        shareVillage(row);
      }
    });

    tiles.forEach(function (tl) {
      var b = el(
        tl.href ? "a" : "button",
        "vd-tile",
        icon(tl.k) + "<span>" + esc(tl.label) + "</span>"
      );
      if (tl.href) {
        b.href = tl.href;
        b.target = "_blank";
        b.rel = "noopener";
      } else {
        b.type = "button";
        b.setAttribute("data-tile", tl.k); // lets a closed panel find its tile
        b.onclick = function () {
          if (tl.act) return tl.act();
          var was = b.getAttribute("aria-pressed") === "true";
          Array.prototype.forEach.call(grid.querySelectorAll(".vd-tile"), function (x) {
            x.removeAttribute("aria-pressed");
          });
          out.innerHTML = "";
          if (was) return; // tapping the open tile again closes it
          b.setAttribute("aria-pressed", "true");
          out.appendChild(
            el("div", "vd-out-title", icon(tl.k) + "<span>" + esc(tl.label) + "</span>")
          );
          var box = el("div", "vd-out-body");
          out.appendChild(box);
          tl.run(box);
          if (isCompact()) out.scrollIntoView({ block: "nearest", behavior: "smooth" });
        };
      }
      grid.appendChild(b);
    });
    p.appendChild(grid);
    p.appendChild(out);
  }

  /**
   * Share a deep link to a village (native share sheet, else copy the link).
   * @param {VillageRow} row  The village record.
   * @returns {void}
   */
  function shareVillage(row) {
    var url = location.href.split("#")[0] + "#v=" + row[2];
    var title = vname(row) + " — " + sname() + " " + t("village_finder");
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        function () {
          toast(t("link_copied"));
        },
        function () {
          toast(url);
        }
      );
    } else {
      toast(url);
    }
  }

  /**
   * Reflect the open village in the URL hash (so the page can be shared and
   * the browser's reload keeps your place), without adding history entries.
   * @param {(number|string|null)} code  LGD village code, or null to clear.
   * @returns {void}
   */
  function setHash(code) {
    var h = code ? "#v=" + code : "";
    if (location.hash === h) return;
    try {
      history.replaceState(null, "", location.pathname + location.search + h);
    } catch (e) {}
  }

  /**
   * Open the village named by a `#v=<LGD code>` hash, if any.
   * @returns {boolean} Whether a village was opened.
   */
  function openFromHash() {
    if (villageState !== "ready") return false;
    var mt = /^#v=(\d+)$/.exec(pendingHash || location.hash || "");
    pendingHash = "";
    if (!mt) return false;
    var row = villageByCode[mt[1]];
    if (!row) return false;
    if (view.v && view.v[2] === row[2]) return true;
    var m = regions.mandals[row[1]];
    if (!m) return false;
    selectMandal(m, row[2]);
    return true;
  }

  // ---- "Near me" (browser geolocation → your mandal + closest village) ------
  /**
   * Ray-casting point-in-ring test ([lng, lat] rings, GeoJSON order).
   * @param {number} x  Longitude.
   * @param {number} y  Latitude.
   * @param {number[][]} ring  Polygon ring.
   * @returns {boolean}
   */
  function inRing(x, y, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0],
        yi = ring[i][1],
        xj = ring[j][0],
        yj = ring[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  /**
   * Whether a point lies in a GeoJSON Polygon / MultiPolygon (holes respected).
   * @param {number} lng  Longitude.
   * @param {number} lat  Latitude.
   * @param {Object} g  GeoJSON geometry.
   * @returns {boolean}
   */
  function inGeom(lng, lat, g) {
    if (!g) return false;
    var polys =
      g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    return polys.some(function (poly) {
      if (!inRing(lng, lat, poly[0])) return false;
      for (var h = 1; h < poly.length; h++) if (inRing(lng, lat, poly[h])) return false;
      return true;
    });
  }
  /**
   * Squared equirectangular distance — fine for ranking nearby points.
   * @returns {number}
   */
  function d2(lat1, lng1, lat2, lng2) {
    var k = Math.cos((lat1 * Math.PI) / 180);
    var dx = (lng2 - lng1) * k,
      dy = lat2 - lat1;
    return dx * dx + dy * dy;
  }

  /**
   * Locate the user, drop a "you are here" dot, and open their mandal/taluk
   * (point-in-polygon) with the closest village that has a known point
   * pre-selected. With no mandal shape around the point, stays inside its
   * district. Falls back to the closest known village when no boundary contains
   * the point (e.g. boundary tiles mode).
   * @returns {void}
   */
  function nearMe() {
    var btn = $("#near-me");
    if (btn.classList.contains("loading")) return;
    btn.classList.add("loading");
    toast(t("locating"));
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude,
          lng = pos.coords.longitude;
        Promise.all([mandalsReady, villagesReady]).then(function () {
          btn.classList.remove("loading");
          if (meMarker) map.removeLayer(meMarker);
          meMarker = L.circleMarker([lat, lng], {
            radius: 8,
            color: "#fff",
            weight: 3,
            fillColor: "#2563eb",
            fillOpacity: 1
          }).addTo(map);
          var mIdx = null;
          ((geoM && geoM.features) || []).some(function (f) {
            if (inGeom(lng, lat, f.geometry)) {
              var mm = mByCode[f.properties.c];
              if (mm) mIdx = mm.i;
              return !!mm;
            }
            return false;
          });
          // No mandal shape here: the district shape still says where you are,
          // so never offer a village from another district (#245).
          var dFeat = null;
          if (mIdx == null)
            ((geoD && geoD.features) || []).some(function (f) {
              if (inGeom(lng, lat, f.geometry)) dFeat = f;
              return !!dFeat;
            });
          var dHere = dFeat ? dByCode[dFeat.properties.c] : null;
          if (dFeat && !dHere) {
            // A district with no villages in LGD (Mumbai city).
            toast(
              t("loc_no_villages", {
                name: rn(dFeat.properties.c, dFeat.properties.n, "districts")
              })
            );
            map.setView([lat, lng], 12);
            return;
          }
          // Closest village with a known point — inside your mandal or district
          // when we found one, else anywhere in the state (within ~25 km).
          var best = null,
            bestD = Infinity;
          [villagePoints, coords].forEach(function (src) {
            Object.keys(src).forEach(function (code) {
              var row = villageByCode[code] || villageByCode[+code];
              if (!row || (mIdx != null && row[1] !== mIdx)) return;
              if (dHere && regions.mandals[row[1]].d !== dHere.i) return;
              var pt = src[code];
              var dd = d2(lat, lng, pt[0], pt[1]);
              if (dd < bestD) {
                bestD = dd;
                best = row;
              }
            });
          });
          if (mIdx == null && best && bestD > 0.05) best = null; // ~25 km
          if (!best && mIdx != null && (villagesByMandal[mIdx] || []).length === 1)
            best = villagesByMandal[mIdx][0];
          if (mIdx == null && !best && !dHere) {
            toast(t("loc_outside", { state: sname() }));
            map.setView([lat, lng], 12);
            return;
          }
          clearSearchUI();
          if (isCompact()) setCollapsed(false);
          if (mIdx == null && !best) {
            selectDistrict(dHere);
            return;
          }
          var mm2 = regions.mandals[mIdx != null ? mIdx : best[1]];
          selectMandal(mm2, best ? best[2] : undefined);
        });
      },
      function (err) {
        btn.classList.remove("loading");
        toast(t(err && err.code === 1 ? "loc_denied" : "loc_unavailable"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }

  // ---- on-demand village lookups (nearby / weather / soil) ---------------
  // Longest wait for a nearby lookup before the retry button is shown (#179).
  // Long enough for nearby.js to give both of its servers 10 seconds (#235).
  // Every lookup cancels its own requests at its limit (lookup.js).
  var NEARBY_TIMEOUT_MS = 21000;
  var lookupSeq = 0;

  /**
   * Run an on-demand lookup into a result box: a loading line, then the
   * rendered result, or a tap-to-retry button when the request fails.
   * @param {HTMLElement} box  Container for the status/results.
   * @param {string} loadingKey  i18n key for the loading line.
   * @param {string} errKey  i18n key for the retry button.
   * @param {function(): Promise<*>} fetchFn  Starts the request.
   * @param {function(HTMLElement, *): void} render  Renders the resolved data.
   * @returns {void}
   */
  function loadInto(box, loadingKey, errKey, fetchFn, render) {
    var seq = ++lookupSeq;
    box._vfLookupSeq = seq;
    box.innerHTML = "";
    box.appendChild(el("div", "nb-status", esc(t(loadingKey))));
    var timer = null;
    function current() {
      return box._vfLookupSeq === seq && box.isConnected;
    }
    var pending = Promise.resolve().then(fetchFn);
    // nearby.js only caches finished results, so a timed-out lookup is asked
    // again on Retry; weather and soil reject on their own when cancelled.
    if (loadingKey === "nb_loading") {
      var timeout = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(new Error("lookup timed out"));
        }, NEARBY_TIMEOUT_MS);
      });
      pending = Promise.race([pending, timeout]);
    }
    pending
      .then(function (data) {
        clearTimeout(timer);
        if (current()) render(box, data);
      })
      .catch(function () {
        clearTimeout(timer);
        if (!current()) return;
        box.innerHTML = "";
        var retry = el("button", "nb-status nb-retry", esc(t(errKey)));
        retry.onclick = function () {
          loadInto(box, loadingKey, errKey, fetchFn, render);
        };
        box.appendChild(retry);
      });
  }

  // ---- nearby services (OpenStreetMap / Overpass, on demand) ------------
  var NB_RADIUS_KM = 10;
  /**
   * Format a distance in km (one decimal under 10 km, rounded above).
   * @param {number} km  Distance in kilometres.
   * @returns {string} Formatted distance.
   */
  function fmtKm(km) {
    return km < 10 ? km.toFixed(1) : String(Math.round(km));
  }

  /**
   * Render grouped nearby services (health / government / civic) into a result box.
   * @param {HTMLElement} box  Container for the results.
   * @param {NearbyGroups} groups  Grouped amenities to display.
   * @returns {void}
   */
  function renderNearby(box, groups) {
    box.innerHTML = "";
    var ORDER = ["health", "government", "civic"];
    var total = ORDER.reduce(function (a, g) {
      return a + (groups[g] || []).length;
    }, 0);
    if (!total) {
      box.appendChild(el("div", "nb-status", esc(t("nb_none", { km: NB_RADIUS_KM }))));
      return;
    }
    ORDER.forEach(function (g) {
      var items = groups[g] || [];
      if (!items.length) return;
      var sec = el("div", "nb-group");
      sec.appendChild(el("div", "nb-group-head", esc(t("nb_" + g))));
      items.forEach(function (it) {
        var a = document.createElement("a");
        a.className = "nb-item";
        a.href = "https://www.google.com/maps/search/?api=1&query=" + it.lat + "," + it.lng;
        a.target = "_blank";
        a.rel = "noopener";
        a.innerHTML =
          '<span class="nb-item-name">' +
          esc(it.name || t("t_" + it.type)) +
          "</span>" +
          '<span class="nb-item-meta">' +
          esc(t("t_" + it.type)) +
          " · " +
          esc(t("km", { n: fmtKm(it.dist) })) +
          "</span>";
        sec.appendChild(a);
      });
      box.appendChild(sec);
    });
    var src = document.createElement("a");
    src.className = "nb-src";
    src.href = "https://www.openstreetmap.org/copyright";
    src.target = "_blank";
    src.rel = "noopener";
    src.textContent = t("nb_src");
    box.appendChild(src);
  }

  // ---- agromet weather (Open-Meteo, on demand) ---------------------------
  /**
   * Render current conditions + the 7-day forecast into a result box.
   * @param {HTMLElement} box  Container for the results.
   * @param {{current: WeatherNow, days: WeatherDay[]}} wx  Forecast data.
   * @returns {void}
   */
  function renderWeather(box, wx) {
    box.innerHTML = "";
    var v = window.VF_WEATHER.view(wx);
    if (v.now) {
      var now = el("div", "wx-now");
      now.innerHTML =
        (v.now.icon ? '<span class="wx-day-icon">' + v.now.icon + "</span>" : "") +
        '<span class="wx-now-temp">' +
        esc(v.now.temp) +
        "</span>" +
        '<span class="wx-now-desc">' +
        (v.now.key ? esc(t(v.now.key)) + "<br>" : "") +
        esc(t("wx_humidity", { n: v.now.humidity })) +
        " · " +
        esc(t("wx_wind", { n: v.now.wind })) +
        "</span>";
      box.appendChild(now);
    }
    var days = el("div", "wx-days");
    var dayFmt = null;
    try {
      dayFmt = new Intl.DateTimeFormat(LANG, { weekday: "short" });
    } catch (e) {
      /* fall back to the ISO date below */
    }
    v.days.forEach(function (dy) {
      var name = dayFmt ? dayFmt.format(new Date(dy.date + "T12:00:00")) : dy.date.slice(5);
      var rain = dy.rain
        ? (dy.rain.mm === "—" ? "—" : esc(t("wx_mm", { n: dy.rain.mm }))) +
          " · " +
          (dy.rain.prob === "—" ? "—" : dy.rain.prob + "%")
        : "—";
      var row = el("div", "wx-day");
      row.innerHTML =
        '<span class="wx-day-name">' +
        esc(name) +
        "</span>" +
        '<span class="wx-day-icon"' +
        (dy.key ? ' title="' + esc(t(dy.key)) + '"' : "") +
        ">" +
        dy.icon +
        "</span>" +
        '<span class="wx-day-temp">' +
        esc(dy.temp) +
        "</span>" +
        '<span class="wx-day-rain">' +
        rain +
        "</span>";
      days.appendChild(row);
    });
    box.appendChild(days);
    var src = document.createElement("a");
    src.className = "wx-src";
    src.href = "https://open-meteo.com/";
    src.target = "_blank";
    src.rel = "noopener";
    src.textContent = t("wx_src");
    box.appendChild(src);
  }

  // ---- soil & fertilizer profile (SoilGrids point model, on demand) -------
  /**
   * Render the soil & fertilizer profile into a result box: soil type
   * (WRB group + Indian common name + texture), pH / organic carbon, the
   * all-India balanced N-P-K guideline and the indicative nutrient note.
   * Every value is a SoilGrids model estimate — the footer keeps the
   * "confirm with a Soil Health Card test" framing.
   * @param {HTMLElement} box  Container for the results.
   * @param {SoilProfile} soil  Model profile.
   * @returns {void}
   */
  function renderSoil(box, soil) {
    box.innerHTML = "";
    var card = el("div", "soil-card");

    var typeBits = [];
    if (soil.wrb) {
      var grp = window.VF_SOIL.groupKey(soil.wrb);
      typeBits.push("<b>" + esc(soil.wrb) + "</b>" + (grp ? " — " + esc(t(grp)) : ""));
    }
    var tex = window.VF_SOIL.texture(soil.clayPct, soil.sandPct);
    if (tex) typeBits.push(esc(t(tex)));
    if (typeBits.length) {
      card.appendChild(
        el("div", "soil-row", esc(t("soil_lbl_type")) + ": " + typeBits.join(" · "))
      );
    }

    var propBits = [];
    if (soil.ph != null) {
      var phk = window.VF_SOIL.phClass(soil.ph);
      propBits.push("pH " + soil.ph.toFixed(1) + (phk ? " (" + esc(t(phk)) + ")" : ""));
    }
    if (soil.ocPct != null) {
      propBits.push(esc(t("soil_lbl_oc")) + " " + soil.ocPct.toFixed(1) + "%");
    }
    if (propBits.length) card.appendChild(el("div", "soil-row", propBits.join(" · ")));

    card.appendChild(el("div", "soil-row", esc(t("soil_npk"))));
    var soilNote = window.VF_SOIL.noteKey(soil.ph, soil.sandPct);
    if (soilNote) card.appendChild(el("div", "soil-note", esc(t(soilNote))));
    box.appendChild(card);

    var srcRow = el("div", "wx-src");
    var sg = document.createElement("a");
    sg.href = "https://soilgrids.org";
    sg.target = "_blank";
    sg.rel = "noopener";
    sg.textContent = "SoilGrids (CC BY 4.0)";
    var shc = document.createElement("a");
    shc.href = "https://soilhealth.dac.gov.in/";
    shc.target = "_blank";
    shc.rel = "noopener";
    shc.textContent = t("soil_verify");
    srcRow.appendChild(sg);
    srcRow.appendChild(document.createTextNode(" · "));
    srcRow.appendChild(shc);
    box.appendChild(srcRow);
  }

  // ---- mandi prices (Agmarknet daily snapshot, side panel) ---------------
  var mandiData = null; // parsed state snapshot (VF_MANDI caches the fetch)
  var MANDI_STALE_DAYS = 2; // older snapshots get an "out of date" banner

  /**
   * Open the mandi-prices panel, preselecting the Agmarknet district that best
   * matches the selected village's LGD district.
   * @param {string} lgdDistrict  LGD district name (English), "" for none.
   * @returns {void}
   */
  function openMandi(lgdDistrict) {
    var panel = $("#mandi-panel");
    if (!panel) return;
    hideParcelList(); // the corner panels are exclusive — one at a time
    closeSchemes();
    $("#mp-title").textContent = t("mandi_title");
    showPanel("mandi-panel");
    $("#mp-search").placeholder = t("mandi_search_ph");
    $("#mp-search").value = "";
    $("#mp-sub").textContent = t("mandi_loading");
    $("#mp-items").innerHTML = "";
    $("#mp-foot").textContent = "";
    $("#mp-stale").classList.add("hidden");
    window.VF_MANDI.load(CFG.mandi.url)
      .then(function (data) {
        mandiData = data;
        fillMandiDistricts(data);
        var match = window.VF_MANDI.matchDistrict(data, lgdDistrict);
        $("#mp-district").value = match;
        renderMandi(match, lgdDistrict);
      })
      .catch(function () {
        $("#mp-sub").textContent = "";
        var retry = el("li", "pl-empty nb-retry", esc(t("mandi_err")));
        retry.onclick = function () {
          openMandi(lgdDistrict);
        };
        $("#mp-items").appendChild(retry);
      });
  }

  /**
   * Populate the panel's district selector from the snapshot ("" = whole state).
   * @param {MandiData} data  Parsed snapshot.
   * @returns {void}
   */
  function fillMandiDistricts(data) {
    var sel = $("#mp-district");
    sel.innerHTML = "";
    var all = document.createElement("option");
    all.value = "";
    all.textContent = t("all_districts");
    sel.appendChild(all);
    window.VF_MANDI.districts(data).forEach(function (d) {
      var o = document.createElement("option");
      o.value = d.name;
      o.textContent = d.name + " (" + d.rows.length + ")";
      sel.appendChild(o);
    });
  }

  /**
   * Render the (filtered) quotes for a district, grouped by market.
   * @param {string} district  Agmarknet district name, "" for the whole state.
   * @param {string} lgdDistrict  The village's LGD district (for the empty note).
   * @returns {void}
   */
  function renderMandi(district, lgdDistrict) {
    if (!mandiData) return;
    var items = $("#mp-items");
    items.innerHTML = "";
    var q = $("#mp-search").value.trim().toLowerCase();
    var rows = district ? mandiData.byDistrict[district] || [] : mandiData.rows;
    if (q) {
      rows = rows.filter(function (r) {
        return (r.commodity + " " + r.variety + " " + r.market).toLowerCase().indexOf(q) !== -1;
      });
    }
    $("#mp-sub").textContent = district
      ? t("mandi_sub", { district: district })
      : t("all_districts") + " · " + fmt(rows.length);
    var snapDate = (mandiData.updated || "").slice(0, 10);
    var age = window.VF_MANDI.ageDays(mandiData.updated);
    var stale = $("#mp-stale");
    stale.textContent = t("mandi_stale", { date: snapDate });
    stale.classList.toggle("hidden", !(age !== null && age > MANDI_STALE_DAYS));
    if (!rows.length) {
      var msg = q
        ? t("mandi_empty")
        : t("mandi_none_district", {
            district: lgdDistrict || district || CFG.state,
            date: snapDate
          });
      items.appendChild(el("li", "pl-empty", esc(msg)));
    } else {
      var byMarket = {};
      rows.forEach(function (r) {
        (byMarket[r.market] = byMarket[r.market] || []).push(r);
      });
      Object.keys(byMarket)
        .sort()
        .forEach(function (mk) {
          var head = district ? mk : mk + " · " + byMarket[mk][0].district;
          items.appendChild(el("li", "mp-market", esc(head)));
          byMarket[mk]
            .sort(function (a, b) {
              return a.commodity.localeCompare(b.commodity);
            })
            .forEach(function (r) {
              var li = el("li", "mp-item");
              li.title = r.commodity + " · " + r.grade + " · " + r.date;
              li.innerHTML =
                '<span class="mp-comm">' +
                esc(r.commodity) +
                ' <span class="mp-var">' +
                esc(r.variety) +
                "</span></span>" +
                '<span class="mp-price">₹' +
                fmt(r.modal) +
                ' <span class="mp-range">' +
                fmt(r.min) +
                "–" +
                fmt(r.max) +
                "</span></span>";
              items.appendChild(li);
            });
        });
    }
    $("#mp-foot").textContent = t("mandi_updated", { date: snapDate });
  }

  /**
   * Wire the mandi panel chrome (close, district switch, commodity search).
   * No-op when the state has no mandi feed configured.
   * @returns {void}
   */
  function wireMandi() {
    if (!(window.VF_MANDI && CFG.mandi && CFG.mandi.url && $("#mandi-panel"))) return;
    $("#mp-close").onclick = dismissPanel;
    $("#mp-district").addEventListener("change", function () {
      renderMandi(this.value, "");
    });
    var inp = $("#mp-search");
    var t2;
    inp.addEventListener("input", function () {
      clearTimeout(t2);
      t2 = setTimeout(function () {
        renderMandi($("#mp-district").value, "");
      }, 120);
    });
  }

  /**
   * Hide the mandi-prices panel.
   * @returns {void}
   */
  function closeMandi() {
    var panel = $("#mandi-panel");
    if (panel) panel.classList.add("hidden");
  }

  // ---- farmer schemes (myScheme weekly snapshot, side panel) --------------
  var schemesData = null; // parsed state snapshot (VF_SCHEMES caches the fetch)

  /**
   * Open the schemes panel: the state's + Central agriculture schemes from the
   * weekly myScheme snapshot, plus the static farm-inputs reference.
   * @returns {void}
   */
  function openSchemes() {
    var panel = $("#schemes-panel");
    if (!panel) return;
    hideParcelList(); // the corner panels are exclusive — one at a time
    closeMandi();
    $("#sch-title").textContent = t("sch_title");
    showPanel("schemes-panel");
    $("#sch-search").placeholder = t("sch_search_ph");
    $("#sch-search").value = "";
    $("#sch-sub").textContent = t("sch_loading");
    $("#sch-items").innerHTML = "";
    $("#sch-foot").textContent = "";
    renderFarmInputs();
    window.VF_SCHEMES.load(CFG.schemes.url)
      .then(function (data) {
        schemesData = data;
        renderSchemes();
      })
      .catch(function () {
        $("#sch-sub").textContent = "";
        var retry = el("li", "pl-empty nb-retry", esc(t("sch_err")));
        retry.onclick = openSchemes;
        $("#sch-items").appendChild(retry);
      });
  }

  /**
   * Render the (filtered) scheme list, grouped Central first, then the
   * state's own schemes, each linking to its myScheme page.
   * @returns {void}
   */
  function renderSchemes() {
    if (!schemesData) return;
    var items = $("#sch-items");
    items.innerHTML = "";
    var q = $("#sch-search").value;
    var rows = window.VF_SCHEMES.filter(schemesData, q, LANG);
    $("#sch-sub").textContent = t("sch_sub", { n: fmt(rows.length) });
    if (!rows.length) {
      items.appendChild(el("li", "pl-empty", esc(t("sch_empty"))));
    } else {
      var groups = [
        { key: "sch_central", rows: [] },
        { key: "sch_state", rows: [] }
      ];
      rows.forEach(function (s) {
        groups[s.level === "Central" ? 0 : 1].rows.push(s);
      });
      groups.forEach(function (g) {
        if (!g.rows.length) return;
        items.appendChild(el("li", "sch-group", esc(t(g.key))));
        g.rows.forEach(function (s) {
          var li = el("li", "sch-item");
          var a = document.createElement("a");
          a.href = window.VF_SCHEMES.link(s);
          a.target = "_blank";
          a.rel = "noopener";
          a.innerHTML =
            '<div class="sch-name">' +
            esc(window.VF_SCHEMES.name(s, LANG)) +
            "</div>" +
            '<div class="sch-brief">' +
            esc(window.VF_SCHEMES.brief(s, LANG)) +
            "</div>" +
            ((s.tags || []).length
              ? '<div class="sch-tags">' + esc(s.tags.join(" · ")) + "</div>"
              : "");
          li.appendChild(a);
          items.appendChild(li);
        });
      });
    }
    $("#sch-foot").textContent = t("sch_updated", {
      date: (schemesData.updated || "").slice(0, 10)
    });
  }

  /**
   * Render the static farm-inputs block (notified fertilizer reference prices
   * + official stock / soil-health portal links) from config.
   * @returns {void}
   */
  function renderFarmInputs() {
    var box = $("#sch-farm");
    if (!box) return;
    box.innerHTML = "";
    var farm = CFG.farm;
    if (!farm) return;
    var validLabel =
      window.VF_SCHEMES && window.VF_SCHEMES.formatValidUntil
        ? window.VF_SCHEMES.formatValidUntil(farm.valid_until)
        : "";
    var titleParts = [esc(t("farm_title"))];
    if (farm.season) titleParts.push(esc(farm.season));
    if (validLabel) titleParts.push(esc(t("farm_valid_until", { date: validLabel })));
    box.appendChild(el("div", "sch-farm-title", titleParts.join(" · ")));
    (farm.fertilizers || []).forEach(function (f) {
      var row = el("div", "sch-fert");
      row.innerHTML =
        "<span>" +
        esc(f.name) +
        "</span>" +
        '<span class="sch-fert-price">' +
        esc(f.price) +
        "</span>";
      box.appendChild(row);
    });
    if (
      window.VF_SCHEMES &&
      window.VF_SCHEMES.farmExpired &&
      window.VF_SCHEMES.farmExpired(farm.valid_until)
    ) {
      box.appendChild(
        el("div", "sch-farm-expired", esc(t("farm_expired", { season: farm.season || "" })))
      );
    }
    box.appendChild(el("div", "sch-farm-note", esc(t("farm_note"))));
    var links = el("div", "sch-farm-links");
    (farm.links || []).forEach(function (l) {
      var a = document.createElement("a");
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = t(l.labelKey);
      links.appendChild(a);
    });
    box.appendChild(links);
  }

  /**
   * Wire the schemes panel chrome (close, search). No-op when the state has
   * no schemes feed configured.
   * @returns {void}
   */
  function wireSchemes() {
    if (!(window.VF_SCHEMES && CFG.schemes && CFG.schemes.url && $("#schemes-panel"))) return;
    $("#sch-close").onclick = dismissPanel;
    var inp = $("#sch-search");
    var t2;
    inp.addEventListener("input", function () {
      clearTimeout(t2);
      t2 = setTimeout(renderSchemes, 120);
    });
  }

  /**
   * Hide the schemes panel.
   * @returns {void}
   */
  function closeSchemes() {
    var panel = $("#schemes-panel");
    if (panel) panel.classList.add("hidden");
  }

  // ---- search ----------------------------------------------------------
  /**
   * Wire the search input (debounced) and its clear button.
   * @returns {void}
   */
  function wireSearch() {
    var inp = $("#search"),
      clr = $("#clear-search");
    $("#village-retry").onclick = function () {
      if (villageState !== "failed") return;
      villagesReady = loadVillages();
    };
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var target = e.target;
      if (target && target.closest && target.closest("input, textarea, select, [contenteditable]"))
        return;
      e.preventDefault();
      if ($("#app").classList.contains("collapsed")) setCollapsed(false);
      inp.focus();
    });
    inp.addEventListener("focus", function () {
      if (!fuse && villages) buildFuse();
    });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && inp.value) {
        e.preventDefault();
        clr.click();
      }
    });
    var t2;
    inp.addEventListener("input", function () {
      clr.classList.toggle("hidden", !inp.value);
      clearTimeout(t2);
      t2 = setTimeout(function () {
        runSearch(inp.value);
      }, 120);
    });
    clr.onclick = function () {
      inp.value = "";
      clr.classList.add("hidden");
      clearSearchUI();
      restorePanel();
      inp.focus();
    };
  }
  /**
   * Clear the search field and hide its clear button.
   * @returns {void}
   */
  function clearSearchUI() {
    var i = $("#search");
    if (i) i.value = "";
    $("#clear-search").classList.add("hidden");
  }
  /**
   * Re-render the sidebar panel appropriate to the current drill level,
   * reopening the open village when there is one.
   * @returns {void}
   */
  function restorePanel() {
    if (view.level === "mandal") renderMandalPanel(view.m, view.v ? view.v[2] : undefined);
    else if (view.level === "district") renderDistrictPanel(view.d);
    else renderStatePanel();
  }
  /**
   * Run a fuzzy search and render the matching districts/mandals/villages.
   * @param {string} q  Query string (searches if ≥ 2 chars).
   * @returns {void}
   */
  function runSearch(q) {
    q = q.trim();
    if (q.length < 2) {
      restorePanel();
      return;
    }
    if (villageState !== "ready") {
      var panel = $("#panel");
      panel.innerHTML = "";
      if (villageState === "loading")
        panel.appendChild(el("div", "panel-loading", esc(t("loading_map"))));
      return;
    }
    if (!fuse) buildFuse();
    var res = fuse.search(q, { limit: 60 });
    var p = $("#panel");
    p.innerHTML = "";
    p.appendChild(
      sectionLabel(t("results"), t("matches", { n: res.length + (res.length === 60 ? "+" : "") }))
    );
    if (!res.length) {
      p.appendChild(el("div", "empty", esc(t("no_match", { q: q }))));
      return;
    }
    var list = el("div", "list");
    res.forEach(function (hit) {
      var it = hit.item;
      if (it.t === "v") list.appendChild(villageResult(it.ref));
      else if (it.t === "m") list.appendChild(mandalRow(it.ref, true));
      else list.appendChild(districtRow(it.ref, true));
    });
    p.appendChild(list);
  }

  // ---- row builders ----------------------------------------------------
  /**
   * Build a stat tile (number + label) styled per the active state.
   * @param {string} num  Formatted number.
   * @param {string} lab  Label text.
   * @returns {HTMLElement} The stat element.
   */
  function stat(num, lab) {
    var statCls =
      CFG.slug === "telangana"
        ? " tg"
        : CFG.slug === "karnataka"
          ? " ka"
          : CFG.slug === "tamil_nadu"
            ? " tn"
            : CFG.slug === "kerala"
              ? " kl"
              : CFG.slug === "maharashtra"
                ? " mh"
                : " ap";
    var s = el("div", "stat" + statCls);
    s.appendChild(el("div", "num", num));
    s.appendChild(el("div", "lab", lab));
    return s;
  }
  /**
   * Build a section label with an optional right-aligned hint.
   * @param {string} text  Label text.
   * @param {string} [hint]  Hint text.
   * @returns {HTMLElement} The section-label element.
   */
  function sectionLabel(text, hint) {
    var s = el("div", "section-label", "<span>" + esc(text) + "</span>");
    if (hint) s.appendChild(el("span", "hint", esc(hint)));
    return s;
  }
  /**
   * Build a "back" navigation row.
   * @param {string} label  Destination label.
   * @param {Function} fn  Click handler.
   * @returns {HTMLElement} The back-row button.
   */
  function backRow(label, fn) {
    var b = el("button", "back-row", "‹ " + esc(label));
    b.onclick = fn;
    return b;
  }
  /**
   * Build a generic clickable list row (name, optional meta, count and chevron).
   * @param {string} name  Display name.
   * @param {string} [meta]  Secondary line.
   * @param {number} [count]  Trailing count badge.
   * @param {boolean} [kind]  Whether to show a leading accent dot.
   * @param {string} [titleEn]  English title attribute.
   * @returns {HTMLElement} The row button.
   */
  function rowEl(name, meta, count, kind, titleEn) {
    var r = el("button", "row clickable");
    r.title = titleEn || name;
    if (kind) {
      var dot = el("span", "dot");
      dot.style.background = ACCENT;
      r.appendChild(dot);
    }
    var main = el("div", "main");
    main.appendChild(el("div", "name", esc(name)));
    if (meta) main.appendChild(el("div", "meta", esc(meta)));
    r.appendChild(main);
    if (count != null) r.appendChild(el("span", "count", fmt(count)));
    r.appendChild(el("span", "chev", "›"));
    return r;
  }
  /**
   * Build a district list row that drills into the district on click.
   * @param {District} d  The district.
   * @param {boolean} [showKind]  Show the "District" kind label (search results).
   * @returns {HTMLElement} The row button.
   */
  function districtRow(d, showKind) {
    var meta = showKind
      ? t("district")
      : tdivN({
          n: regions.mandals.filter(function (m) {
            return m.d === d.i;
          }).length
        });
    var r = rowEl(rdist(d), meta, d.vc, showKind, d.n);
    r.onclick = function () {
      if (showKind) clearSearchUI();
      selectDistrict(d);
    };
    return r;
  }
  /**
   * Build a mandal list row that opens the mandal on click.
   * @param {Mandal} m  The mandal.
   * @param {boolean} [showKind]  Show the tier + district meta (search results).
   * @returns {HTMLElement} The row button.
   */
  function mandalRow(m, showKind) {
    var d = regions.districts[m.d];
    var meta = showKind ? t(DIV) + " · " + rdist(d) : rdist(d);
    var r = rowEl(rmand(m), meta, m.vc, showKind, m.n);
    r.onclick = function () {
      if (showKind) clearSearchUI();
      selectMandal(m);
    };
    return r;
  }
  /**
   * Build a village search-result row that opens its mandal and highlights it.
   * @param {VillageRow} row  The village record.
   * @returns {HTMLElement} The row button.
   */
  function villageResult(row) {
    var m = regions.mandals[row[1]];
    var d = regions.districts[m.d];
    var r = el("button", "row clickable");
    r.title = row[0];
    var dot = el("span", "dot");
    dot.style.background = "#94a3b8";
    r.appendChild(dot);
    var main = el("div", "main");
    main.appendChild(el("div", "name", esc(vname(row))));
    main.appendChild(
      el(
        "div",
        "meta",
        esc(rmand(m)) +
          " · " +
          esc(rdist(d)) +
          (row[4] ? " · " + t("pin_label") + " " + row[4] : "")
      )
    );
    r.appendChild(main);
    r.onclick = function () {
      clearSearchUI();
      selectMandal(m, row[2]);
    };
    return r;
  }

  // ---- legend ----------------------------------------------------------
  /**
   * Render the choropleth legend from the active break points.
   * @param {number[]} breaks  Quantile breaks.
   * @param {string} title  Legend title.
   * @returns {void}
   */
  function renderLegend(breaks, title) {
    $(".legend-title").textContent = title;
    var box = $("#legend-scale");
    box.innerHTML = "";
    var ranges = [];
    var prev = 1;
    for (var i = 0; i < breaks.length; i++) {
      ranges.push([prev, breaks[i]]);
      prev = breaks[i] + 1;
    }
    ranges.push([prev, null]);
    ranges.forEach(function (rg, i) {
      // Equal breaks leave a class empty; `i` still picks the colour of the others.
      if (rg[1] != null && rg[0] > rg[1]) return;
      var row = el("div", "legend-row");
      var sw = el("span", "legend-swatch");
      sw.style.background = RAMP[i] || RAMP[RAMP.length - 1];
      row.appendChild(sw);
      var label =
        rg[1] == null
          ? fmt(rg[0]) + "+"
          : rg[0] === rg[1]
            ? fmt(rg[0])
            : fmt(rg[0]) + "–" + fmt(rg[1]);
      row.appendChild(el("span", null, label));
      box.appendChild(row);
    });
  }

  // ---- toast -----------------------------------------------------------
  var toastT;
  /**
   * Show a transient toast message (auto-hides after a few seconds).
   * @param {string} msg  Message text.
   * @returns {void}
   */
  function toast(msg) {
    var t2 = $("#toast");
    t2.textContent = msg;
    t2.classList.remove("hidden");
    clearTimeout(toastT);
    toastT = setTimeout(function () {
      t2.classList.add("hidden");
    }, 3500);
  }
})();
