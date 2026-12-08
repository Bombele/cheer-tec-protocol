(function () {
  "use strict";

  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";
  const MAX_RENT_PCT = 7.0;
  const HOLDING_ADMIN_EMAIL = "cbltec@proton.me";

  let syncingBridge = false;
  let pendingReason = "";
  let debounceTimer = null;

  function safeReadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function safeWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function reconcileStores(reason = "sync") {
    if (syncingBridge) {
      pendingReason = reason;
      return false;
    }
    syncingBridge = true;

    try {
      const store = safeReadJson(STORE_KEY_V4, null);
      const ledger = safeReadJson(LEDGER_KEY, null);

      if (store && typeof store === "object" && store.tenants && typeof store.tenants === "object") {
        store.holdingAdmin = HOLDING_ADMIN_EMAIL;
        if (!store.activeTenantId || !store.tenants[store.activeTenantId]) {
          store.activeTenantId = Object.keys(store.tenants)[0] || FALLBACK_TENANT;
        }

        Object.values(store.tenants).forEach((t) => {
          if (!t || typeof t !== "object") return;
          t.holdingAdmin = HOLDING_ADMIN_EMAIL;
          if (!t.costConfig || typeof t.costConfig !== "object") {
            t.costConfig = {};
          }
          const rawRent = Number(t.costConfig.rentPct ?? 6.5);
          t.costConfig.rentPct = Math.min(MAX_RENT_PCT, Math.max(0, Number.isFinite(rawRent) ? rawRent : 6.5));
          if (!Array.isArray(t.transactions)) t.transactions = [];
          if (!Array.isArray(t.zClosures)) t.zClosures = [];
          if (!t.restockAdditions || typeof t.restockAdditions !== "object") t.restockAdditions = {};
        });

        safeWriteJson(STORE_KEY_V4, store);
      }

      if (ledger && typeof ledger === "object") {
        ledger.version = ledger.version || "v163";
        ledger.sales = Array.isArray(ledger.sales) ? ledger.sales : [];
        ledger.ingredient_movements = Array.isArray(ledger.ingredient_movements) ? ledger.ingredient_movements : [];
        ledger.product_movements = Array.isArray(ledger.product_movements) ? ledger.product_movements : [];
        ledger.stock_movements = Array.isArray(ledger.stock_movements) ? ledger.stock_movements : [];
        ledger.lastSyncReason = reason;
        ledger.lastSyncAt = new Date().toISOString();
        safeWriteJson(LEDGER_KEY, ledger);
      }

      return true;
    } finally {
      syncingBridge = false;
      if (pendingReason) {
        const nextReason = pendingReason;
        pendingReason = "";
        scheduleStorageSync(nextReason);
      }
    }
  }

  function scheduleStorageSync(reason = "event") {
    pendingReason = reason;
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      const r = pendingReason || reason;
      pendingReason = "";
      reconcileStores(r);
    }, 120);
  }

  window.addEventListener("cheer:sale_validated", () => {
    scheduleStorageSync("cheer:sale_validated");
  });

  window.addEventListener("storage", (ev) => {
    if (!ev || ev.key === STORE_KEY_V4 || ev.key === LEDGER_KEY) {
      scheduleStorageSync("external_storage");
    }
  });

  window.CheerBridgeStorageSync = Object.freeze({
    syncNow: reconcileStores,
    scheduleSync: scheduleStorageSync,
    readJson: safeReadJson,
    writeJson: safeWriteJson
  });
})();
