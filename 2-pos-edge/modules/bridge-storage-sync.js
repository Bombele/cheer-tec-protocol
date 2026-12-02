/* Module alimente : 2-pos-edge/index.html, bridge-dom-sync.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_LEDGER_KEY = "cheer_pos_ledger_v159";
  var TENANT_STORE_KEY = "lexwallet_tenant_store_v4";
  var MAX_TX_PER_TENANT = 400;
  var syncInProgress = false;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function safeWrite(key, value) {
    if (typeof window === "undefined" || !window.localStorage) return false;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncStores() {
    if (syncInProgress) return false;
    if (typeof window === "undefined" || !window.localStorage) return false;
    syncInProgress = true;
    try {
      var ledger = null;
      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.readLedger === "function") {
        ledger = window.CheerPosBridgeState.readLedger();
      } else {
        ledger = safeParse(window.localStorage.getItem(LEDGER_KEY)) ||
          safeParse(window.localStorage.getItem(LEGACY_LEDGER_KEY)) || {
            sales: [],
            stock_movements: [],
            ingredient_movements: [],
            product_movements: [],
            pnl_entries: []
          };
      }

      var store = safeParse(window.localStorage.getItem(TENANT_STORE_KEY));
      if (store && typeof store === "object" && Array.isArray(ledger.sales) && ledger.sales.length > 0) {
        var activeTenantId = typeof window.getActiveTenant === "function"
          ? (function () {
              try {
                var at = window.getActiveTenant();
                return at && at.id ? String(at.id) : null;
              } catch (_) {
                return null;
              }
            })()
          : Object.keys(store)[0] || null;

        if (activeTenantId && store[activeTenantId]) {
          var ten = store[activeTenantId];
          if (!Array.isArray(ten.transactions)) ten.transactions = [];
          var existingIds = Object.create(null);
          for (var i = 0; i < ten.transactions.length; i += 1) {
            var tx = ten.transactions[i];
            if (tx && tx.id) existingIds[String(tx.id)] = true;
          }
          var added = false;
          for (var j = 0; j < ledger.sales.length; j += 1) {
            var s = ledger.sales[j];
            if (!s) continue;
            var sid = String(s.id || s.ticket_id || "");
            if (!sid || existingIds[sid]) continue;
            existingIds[sid] = true;
            ten.transactions.unshift(s);
            added = true;
          }
          if (added) {
            ten.transactions = ten.transactions.slice(0, MAX_TX_PER_TENANT);
            safeWrite(TENANT_STORE_KEY, store);
            if (typeof window.tenantStore === "object" && window.tenantStore && window.tenantStore[activeTenantId]) {
              window.tenantStore[activeTenantId].transactions = ten.transactions.slice(0, MAX_TX_PER_TENANT);
            }
          }
        }
      }

      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.writeLedger === "function") {
        window.CheerPosBridgeState.writeLedger(ledger);
      } else {
        safeWrite(LEDGER_KEY, ledger);
      }
      return true;
    } catch (_) {
      return false;
    } finally {
      syncInProgress = false;
    }
  }

  window.CheerBridgeStorageSync = Object.freeze({
    syncNow: syncStores
  });

  window.addEventListener("cheer:sale_validated", function () {
    syncStores();
  }, { passive: true });
})();
