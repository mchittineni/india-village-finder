/** =====================================================================
   Village Finder — recently viewed villages
   Pure list helpers for the per-state "Recently viewed" panel. Persistence
   stays in app.js (localStorage, try/catch); this module only shapes the
   list: parse stored JSON, drop bad rows, move a reopened village to the
   front, and keep the latest 8.

   Exposes window.VF_RECENT:
     MAX                 cap (8)
     parse(raw)          stored JSON or array -> [{code, name, mandal, opened}]
     remember(list, e)   put entry `e` first, dedupe by LGD code, cap at MAX

   @module web/recent
   @file Recently-viewed village list helpers exposed as `window.VF_RECENT`.
   ===================================================================== */
/**
 * @typedef {Object} RecentVillage
 * @property {number} code    LGD village code.
 * @property {string} name    English village name (fallback if the code is gone).
 * @property {string} mandal  English mandal/taluk name (fallback).
 * @property {string} opened  ISO timestamp of the last open.
 */
window.VF_RECENT = (function () {
  "use strict";

  var MAX = 8;

  /**
   * Coerce one stored row into a RecentVillage, or null if it has no LGD code.
   * @param {*} item  Stored value.
   * @returns {?RecentVillage}
   */
  function entry(item) {
    var code = item && typeof item === "object" ? +item.code : +item;
    if (!code) return null;
    return {
      code: code,
      name: item && item.name ? String(item.name) : "",
      mandal: item && item.mandal ? String(item.mandal) : "",
      opened: item && item.opened ? String(item.opened) : ""
    };
  }

  /**
   * Parse a localStorage payload into a clean, de-duplicated list (max MAX).
   * Invalid JSON or a non-array yields [].
   * @param {?(string|Array)} raw  Stored JSON string, or an already-parsed array.
   * @returns {RecentVillage[]}
   */
  function parse(raw) {
    var data = raw;
    if (typeof raw === "string") {
      try {
        data = JSON.parse(raw);
      } catch (e) {
        return [];
      }
    }
    if (!Array.isArray(data)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < data.length && out.length < MAX; i++) {
      var row = entry(data[i]);
      if (!row || seen[row.code]) continue;
      seen[row.code] = 1;
      out.push(row);
    }
    return out;
  }

  /**
   * Record a village open: newest first, no duplicate codes, at most MAX.
   * @param {?(string|Array)} list  Current list (stored JSON or array).
   * @param {RecentVillage|number} item  Village just opened.
   * @returns {RecentVillage[]}
   */
  function remember(list, item) {
    var row = entry(item);
    if (!row) return parse(list);
    if (!row.opened) row.opened = new Date().toISOString();
    var next = [row];
    parse(list).forEach(function (prev) {
      if (prev.code !== row.code && next.length < MAX) next.push(prev);
    });
    return next;
  }

  return { MAX: MAX, parse: parse, remember: remember };
})();
