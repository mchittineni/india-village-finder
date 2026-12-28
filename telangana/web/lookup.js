/** =====================================================================
   Village Finder — fetch with a time limit for on-demand lookups
   Shared by the weather and soil lookups. A request that never answers is
   cancelled with an AbortController when the limit runs out, so it rejects
   and the lookup's failure path drops it from the cache; Retry then sends a
   new request instead of waiting on the same stuck one (#179).

   Exposes window.VF_LOOKUP.fetchWithLimit(url, ms) -> Promise resolving to
   the parsed JSON reply, or rejecting on a network error, a non-2xx status,
   or the time limit.

   @module web/lookup
   @file Shared fetch helper with a time limit, exposed as
   `window.VF_LOOKUP`.
   ===================================================================== */
window.VF_LOOKUP = (function () {
  "use strict";

  /**
   * GET a JSON reply, cancelling the request after `ms` milliseconds.
   * @param {string} url  Request URL.
   * @param {number} ms  Longest wait before the request is cancelled.
   * @returns {Promise<*>} Parsed JSON reply.
   */
  function fetchWithLimit(url, ms) {
    var ctl = new AbortController();
    var timer = setTimeout(function () {
      ctl.abort();
    }, ms);
    return fetch(url, { signal: ctl.signal })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .finally(function () {
        clearTimeout(timer);
      });
  }

  return { fetchWithLimit: fetchWithLimit };
})();
