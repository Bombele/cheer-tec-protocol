/* Module alimente : 2-pos-edge/index.html (updatePnL, updateStockView, updateHistory, updateCostsView, renderFiscalSummary) et caisse.js */
(function () {
  "use strict";

  var DEBOUNCE_MS = 100;
  var MAX_FLUSH_PER_WINDOW = 12;
  var flushTimer = null;
  var flushingDom = false;
  var flushCountInWindow = 0;
  var windowResetTimer = null;

  var VIEW_UPDATERS = Object.freeze([
    "updatePnL",
    "updateStockView",
    "updateHistory",
    "updateCostsView",
    "renderFiscalSummary"
  ]);

  function hasAuthenticatedSession() {
    if (typeof window === "undefined") return false;
    try {
      if (window.LexWalletAuthSession && typeof window.LexWalletAuthSession.isAuthenticated === "function") {
        return Boolean(window.LexWalletAuthSession.isAuthenticated());
      }
      var raw = window.localStorage ? window.localStorage.getItem("lexwallet_session_v3") : null;
      var parsed = raw ? JSON.parse(raw) : (window.__LEXWALLET_ACTIVE_SESSION__ || null);
      return Boolean(parsed && parsed.authenticated === true);
    } catch (_) {
      return false;
    }
  }

  function armRateWindow() {
    if (windowResetTimer !== null) return;
    windowResetTimer = setTimeout(function () {
      windowResetTimer = null;
      flushCountInWindow = 0;
    }, 1000);
  }

  function flushDomNow() {
    if (flushingDom || typeof window === "undefined" || typeof document === "undefined") return false;
    if (!hasAuthenticatedSession()) return false;

    armRateWindow();
    if (flushCountInWindow >= MAX_FLUSH_PER_WINDOW) {
      return false;
    }
    flushCountInWindow += 1;

    flushingDom = true;
    try {
      for (var i = 0; i < VIEW_UPDATERS.length; i += 1) {
        var fnName = VIEW_UPDATERS[i];
        var fn = window[fnName];
        if (typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
      }
      return true;
    } finally {
      flushingDom = false;
    }
  }

  function scheduleDomSync() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(function () {
      flushTimer = null;
      flushDomNow();
    }, DEBOUNCE_MS);
  }

  window.CheerBridgeDomSync = Object.freeze({
    scheduleSync: scheduleDomSync,
    flushNow: flushDomNow,
    syncNow: flushDomNow
  });

  window.addEventListener("cheer:sale_validated", function () {
    scheduleDomSync();
  }, { passive: true });

  window.addEventListener("cheer:nav:route-activated", function () {
    scheduleDomSync();
  }, { passive: true });

  window.addEventListener("hashchange", function () {
    scheduleDomSync();
  }, { passive: true });
})();
