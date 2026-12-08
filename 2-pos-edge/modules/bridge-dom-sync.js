(function () {
  "use strict";

  let flushingDom = false;
  let flushTimer = null;
  let flushPending = false;

  function applyDomUpdates() {
    if (flushingDom) {
      flushPending = true;
      return false;
    }
    flushingDom = true;

    try {
      if (typeof window.recalcAll === "function") {
        window.recalcAll();
      } else {
        if (typeof window.updatePnL === "function") window.updatePnL();
        if (typeof window.updateCostsView === "function") window.updateCostsView();
        if (typeof window.updateStockView === "function") window.updateStockView();
      }
      return true;
    } finally {
      flushingDom = false;
      if (flushPending) {
        flushPending = false;
        scheduleDomFlush();
      }
    }
  }

  function scheduleDomFlush() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushTimer = setTimeout(() => {
      flushTimer = null;
      applyDomUpdates();
    }, 80);
  }

  window.addEventListener("cheer:sale_validated", () => {
    scheduleDomFlush();
  });

  window.addEventListener("hashchange", () => {
    scheduleDomFlush();
  });

  window.CheerBridgeDomSync = Object.freeze({
    flushNow: applyDomUpdates,
    scheduleFlush: scheduleDomFlush
  });
})();
