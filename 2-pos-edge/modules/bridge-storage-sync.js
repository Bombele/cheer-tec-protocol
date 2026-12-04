/* Module alimente : 2-pos-edge/index.html, bridge-dom-sync.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var TENANT_STORE_KEY = "lexwallet_tenant_store_v4";
  var HOLDING_ADMIN = "cbltec@proton.me";
  var MAX_ITEMS = 250;
  var MAX_EVENTS = 500;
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

  function normalizeLedger(rawObj, fallbackExisting) {
    var src = rawObj && typeof rawObj === "object" ? rawObj : {};
    var prev = fallbackExisting && typeof fallbackExisting === "object" ? fallbackExisting : {};
    var evList = Array.isArray(src.event_journal)
      ? src.event_journal
      : (Array.isArray(prev.event_journal) ? prev.event_journal : []);
    if (evList.length > MAX_EVENTS) {
      evList = evList.slice(evList.length - MAX_EVENTS);
    }
    var chainList = Array.isArray(src.sha256_chain)
      ? src.sha256_chain.slice(0, MAX_ITEMS)
      : (Array.isArray(prev.sha256_chain) ? prev.sha256_chain.slice(0, MAX_ITEMS) : []);

    return {
      version: "v163",
      admin: String(src.admin || prev.admin || HOLDING_ADMIN),
      integrity_seal: String(src.integrity_seal || prev.integrity_seal || ""),
      sha256_chain: chainList,
      sha256_chain_head: String(src.sha256_chain_head || prev.sha256_chain_head || ""),
      event_journal: evList,
      hlc_head: String(src.hlc_head || prev.hlc_head || ""),
      sales: dedupById(src.sales, MAX_ITEMS),
      ingredient_movements: Array.isArray(src.ingredient_movements) ? src.ingredient_movements.slice(0, MAX_ITEMS) : [],
      product_movements: Array.isArray(src.product_movements) ? src.product_movements.slice(0, MAX_ITEMS) : [],
      stock_movements: Array.isArray(src.stock_movements) ? src.stock_movements.slice(0, MAX_ITEMS) : [],
      updated_at: String(src.updated_at || prev.updated_at || new Date().toISOString())
    };
  }

  function writeIfChanged(key, nextObj, currentRaw) {
    try {
      var serialized = JSON.stringify(nextObj);
      if (typeof currentRaw === "string" && currentRaw === serialized) {
        return false;
      }
      var currentParsed = safeParse(currentRaw);
      if (currentParsed && typeof currentParsed === "object") {
        var curComparable = Object.assign({}, currentParsed);
        var nextComparable = Object.assign({}, nextObj);
        delete curComparable.updated_at;
        delete nextComparable.updated_at;
        if (JSON.stringify(curComparable) === JSON.stringify(nextComparable)) {
          return false;
        }
      }
      window.localStorage.setItem(key, serialized);
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncStorageNow() {
    if (syncingStorage || typeof window === "undefined" || !window.localStorage) return null;
    syncingStorage = true;
    try {
      var rawLedgerStr = window.localStorage.getItem(LEDGER_KEY);
      var rawExisting = safeParse(rawLedgerStr);
      var ledger = null;
      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.readLedger === "function") {
        ledger = normalizeLedger(window.CheerPosBridgeState.readLedger(), rawExisting);
      } else {
        ledger = normalizeLedger(rawExisting, rawExisting);
      }

      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.writeLedger === "function") {
        window.CheerPosBridgeState.writeLedger(ledger);
      } else {
        writeIfChanged(LEDGER_KEY, ledger, rawLedgerStr);
      }

      var rawStoreStr = window.localStorage.getItem(TENANT_STORE_KEY);
      var store = safeParse(rawStoreStr);
      if (store && typeof store === "object") {
        var keys = Object.keys(store);
        for (var i = 0; i < keys.length; i += 1) {
          var t = store[keys[i]];
          if (t && typeof t === "object" && Array.isArray(t.transactions)) {
            t.transactions = dedupById(t.transactions, MAX_ITEMS);
          }
        }
        writeIfChanged(TENANT_STORE_KEY, store, rawStoreStr);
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
