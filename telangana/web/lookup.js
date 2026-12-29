/** =====================================================================
   Village Finder — fetch with a time limit for on-demand lookups
   Shared by the nearby, weather and soil lookups. A request that never answers is
   cancelled with an AbortController when the limit runs out, so it rejects
   and the lookup's failure path drops it from the cache; Retry then sends a
   new request instead of waiting on the same stuck one (#179).

   Exposes window.VF_LOOKUP.fetchWithLimit(url, ms, opts) -> Promise resolving
   to the parsed JSON reply, or rejecting on a network error, a non-2xx status,
   the time limit, or a cancel from the caller's own signal.

   @module web/lookup
   @file Shared fetch helper with a time limit, exposed as
   `window.VF_LOOKUP`.
   ===================================================================== */
window.VF_LOOKUP = (function () {
  "use strict";

  /**
   * Request a JSON reply, cancelling the request after `ms` milliseconds.
   * @param {string} url  Request URL.
   * @param {number} ms  Longest wait before the request is cancelled.
   * @param {RequestInit} [opts]  Extra fetch options. An `opts.signal` cancels
   *   the request too.
   * @returns {Promise<*>} Parsed JSON reply.
   */
  function fetchWithLimit(url, ms, opts) {
    var ctl = new AbortController();
    var outer = opts && opts.signal;
    function cancel() {
      ctl.abort();
    }
    if (outer) {
      if (outer.aborted) cancel();
      else outer.addEventListener("abort", cancel);
    }
    var timer = setTimeout(cancel, ms);
    return fetch(url, Object.assign({}, opts, { signal: ctl.signal }))
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .finally(function () {
        clearTimeout(timer);
        if (outer) outer.removeEventListener("abort", cancel);
      });
  }

  return { fetchWithLimit: fetchWithLimit };
})();
