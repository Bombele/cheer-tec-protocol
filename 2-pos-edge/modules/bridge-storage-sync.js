/* Module alimente : 2-pos-edge/index.html, bridge-dom-sync.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var TENANT_STORE_KEY = "lexwallet_tenant_store_v4";
  var MAX_ITEMS = 250;
  var DEBOUNCE_MS = 100;
  var syncingStorage = false;
  var syncTimer = null;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function dedupById(list, limit) {
    if (!Array.isArray(list)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < list.length && out.length < limit; i += 1) {
      var item = list[i];
      if (!item || typeof item !== "object") continue;
      var id = String(item.id || item.ticket_id || item.txId || "").trim();
      if (!id) {
        out.push(item);
        continue;
      }
      if (seen[id]) continue;
      seen[id] = true;
      out.push(item);
    }
    return out;
  }

  function normalizeLedger(rawObj) {
    var src = rawObj && typeof rawObj === "object" ? rawObj : {};
    return {
      version: "v163",
      sales: dedupById(src.sales, MAX_ITEMS),
      ingredient_movements: Array.isArray(src.ingredient_movements) ? src.ingredient_movements.slice(0, MAX_ITEMS) : [],
      product_movements: Array.isArray(src.product_movements) ? src.product_movements.slice(0, MAX_ITEMS) : [],
      stock_movements: Array.isArray(src.stock_movements) ? src.stock_movements.slice(0, MAX_ITEMS) : [],
      updated_at: String(src.updated_at || new Date().toISOString())
    };
  }

  function syncStorageNow() {
    if (syncingStorage || typeof window === "undefined" || !window.localStorage) return null;
    syncingStorage = true;
    try {
      var ledger = null;
      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.readLedger === "function") {
        ledger = normalizeLedger(window.CheerPosBridgeState.readLedger());
      } else {
        ledger = normalizeLedger(safeParse(window.localStorage.getItem(LEDGER_KEY)));
      }

      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.writeLedger === "function") {
        window.CheerPosBridgeState.writeLedger(ledger);
      } else {
        try {
          window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
        } catch (_) {}
      }

      var store = safeParse(window.localStorage.getItem(TENANT_STORE_KEY));
      if (store && typeof store === "object") {
        var keys = Object.keys(store);
        for (var i = 0; i < keys.length; i += 1) {
          var t = store[keys[i]];
          if (t && typeof t === "object" && Array.isArray(t.transactions)) {
            t.transactions = dedupById(t.transactions, MAX_ITEMS);
          }
        }
        try {
          window.localStorage.setItem(TENANT_STORE_KEY, JSON.stringify(store));
        } catch (_) {}
      }

      return ledger;
    } finally {
      syncingStorage = false;
    }
  }

  function scheduleStorageSync() {
    if (syncTimer !== null) {
      clearTimeout(syncTimer);
    }
    syncTimer = setTimeout(function () {
      syncTimer = null;
      syncStorageNow();
    }, DEBOUNCE_MS);
  }

  window.CheerBridgeStorageSync = Object.freeze({
    syncNow: syncStorageNow,
    scheduleSync: scheduleStorageSync,
    deduplicateLedger: normalizeLedger
  });

  window.addEventListener("cheer:sale_validated", function () {
    scheduleStorageSync();
  }, { passive: true });

  window.addEventListener("storage", function (ev) {
    if (!ev || !ev.key || ev.key === LEDGER_KEY || ev.key === TENANT_STORE_KEY) {
      scheduleStorageSync();
    }
  }, { passive: true });
})();
