/* Module alimente : 2-pos-edge/index.html (updatePnL, updateStockView, updateHistory, updateCostsView) et ops-ledger-guard.js */
(function () {
  var DEBOUNCE_MS = 80;
  var pendingTimer = null;
  var isRunning = false;

  function runViewUpdates() {
    if (isRunning) return;
    if (typeof window === "undefined") return;
    isRunning = true;
    try {
      if (window.CheerBridgeStorageSync && typeof window.CheerBridgeStorageSync.syncNow === "function") {
        try { window.CheerBridgeStorageSync.syncNow(); } catch (_) {}
      }

      var viewFns = ["updatePnL", "updateStockView", "updateHistory", "updateCostsView"];
      for (var i = 0; i < viewFns.length; i += 1) {
        var fnName = viewFns[i];
        var fn = window[fnName];
        if (typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
      }
    } finally {
      isRunning = false;
      pendingTimer = null;
    }
  }

  function scheduleSync() {
    if (typeof window === "undefined") return;
    if (pendingTimer !== null) {
      try { clearTimeout(pendingTimer); } catch (_) {}
      pendingTimer = null;
    }
    pendingTimer = setTimeout(function () {
      runViewUpdates();
    }, DEBOUNCE_MS);
  }

  window.CheerBridgeDomSync = Object.freeze({
    scheduleSync: scheduleSync,
    flushNow: runViewUpdates
  });

  window.addEventListener("cheer:sale_validated", function () {
    scheduleSync();
  }, { passive: true });

  window.addEventListener("hashchange", function () {
    scheduleSync();
  }, { passive: true });
})();
