(function () {
  "use strict";

  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";

  let refreshing = false;

  const BASE_INGREDIENTS = Object.freeze([
    { id: "cheddar", name: "Cheddar Mature 18m", unit: "kg", initial: 18.0, threshold: 4.0, unitCost: 11.50 },
    { id: "comte", name: "Comté AOP Affiné", unit: "kg", initial: 15.0, threshold: 3.5, unitCost: 13.80 },
    { id: "brie", name: "Brie de Meaux", unit: "kg", initial: 10.0, threshold: 2.5, unitCost: 12.20 },
    { id: "raclette", name: "Raclette Fumée", unit: "kg", initial: 12.0, threshold: 3.0, unitCost: 11.90 },
    { id: "chevre", name: "Bûche de Chèvre", unit: "kg", initial: 8.0, threshold: 2.0, unitCost: 12.60 },
    { id: "emmental", name: "Emmental Râpé / Affiné", unit: "kg", initial: 10.0, threshold: 2.5, unitCost: 9.40 },
    { id: "bacon", name: "Poitrine Fumée Tranchée", unit: "kg", initial: 7.5, threshold: 1.8, unitCost: 10.80 },
    { id: "pain_levain", name: "Pain au Levain / Brioche", unit: "pièce", initial: 140, threshold: 30, unitCost: 0.65 },
    { id: "beurre", name: "Beurre Gastronomique", unit: "kg", initial: 9.0, threshold: 2.0, unitCost: 8.90 },
    { id: "pommes_terre", name: "Pommes de Terre", unit: "kg", initial: 25.0, threshold: 6.0, unitCost: 1.40 },
    { id: "vin_verre", name: "Vin au Verre (14 cl)", unit: "verre", initial: 120, threshold: 25, unitCost: 1.55 },
    { id: "boisson_soft", name: "Soft / Citronnade", unit: "bouteille", initial: 90, threshold: 20, unitCost: 0.75 }
  ]);

  function resolveTenantId(explicitTenantId) {
    if (typeof explicitTenantId === "string" && explicitTenantId.trim()) {
      return explicitTenantId.trim();
    }
    try {
      if (typeof window.getActiveTenant === "function") {
        const t = window.getActiveTenant();
        if (t && typeof t.id === "string" && t.id.trim()) return t.id.trim();
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem(STORE_KEY_V4);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.activeTenantId === "string" && parsed.activeTenantId.trim()) {
          return parsed.activeTenantId.trim();
        }
      }
    } catch (_) {}
    return FALLBACK_TENANT;
  }

  function collectMovements(tenantId) {
    const activeTenant = resolveTenantId(tenantId);
    const seenIds = new Set();
    const movements = [];

    try {
      const rawLedger = localStorage.getItem(LEDGER_KEY);
      if (rawLedger) {
        const ledger = JSON.parse(rawLedger);
        const pools = [
          Array.isArray(ledger && ledger.ingredient_movements) ? ledger.ingredient_movements : [],
          Array.isArray(ledger && ledger.stock_movements) ? ledger.stock_movements : []
        ];
        pools.forEach((arr) => {
          arr.forEach((m, idx) => {
            if (!m || typeof m !== "object") return;
            if (m.is_test || m.cancelled) return;
            const mTenant = String(m.tenantId || m.tenant_id || FALLBACK_TENANT);
            if (mTenant !== activeTenant) return;
            const id = String(m.id || `${m.sale_id || "MOV"}-${m.ingredient_id || idx}`);
            if (seenIds.has(id)) return;
            seenIds.add(id);

            const ingId = String(m.ingredient_id || "");
            if (!ingId) return;
            const qtyOut = m.qty_out !== undefined
              ? Math.max(0, Number(m.qty_out) || 0)
              : Math.max(0, -(Number(m.qty_delta) || 0));

            movements.push({
              id,
              sale_id: String(m.sale_id || ""),
              tenantId: activeTenant,
              timestamp: String(m.timestamp || new Date().toISOString()),
              ingredient_id: ingId,
              qty_out: qtyOut,
              reason: String(m.reason || "SALE_CONSUMPTION")
            });
          });
        });
      }
    } catch (_) {}

    return movements;
  }

  function computeIngredientInventory(tenantId) {
    const activeTenant = resolveTenantId(tenantId);
    const movs = collectMovements(activeTenant);
    const consumedByIng = {};
    BASE_INGREDIENTS.forEach((ing) => { consumedByIng[ing.id] = 0; });

    movs.forEach((m) => {
      if (consumedByIng[m.ingredient_id] !== undefined) {
        consumedByIng[m.ingredient_id] += Number(m.qty_out) || 0;
      }
    });

    let restockMap = {};
    try {
      const rawStore = localStorage.getItem(STORE_KEY_V4);
      if (rawStore) {
        const store = JSON.parse(rawStore);
        const tObj = store && store.tenants ? store.tenants[activeTenant] : null;
        if (tObj && tObj.restockAdditions && typeof tObj.restockAdditions === "object") {
          restockMap = tObj.restockAdditions;
        }
      }
    } catch (_) {}

    return BASE_INGREDIENTS.map((ing) => {
      const added = Math.max(0, Number(restockMap[ing.id]) || 0);
      const initialEffective = ing.initial + added;
      const consumed = Number((consumedByIng[ing.id] || 0).toFixed(4));
      const current = Number(Math.max(0, initialEffective - consumed).toFixed(4));
      const lowStock = current <= ing.threshold;
      return Object.assign({}, ing, {
        initialEffective,
        consumed,
        current,
        lowStock
      });
    });
  }

  function refreshStocksIngredients() {
    if (refreshing) return null;
    refreshing = true;
    try {
      const inventory = computeIngredientInventory(resolveTenantId());
      if (typeof window.recalcAll === "function") {
        window.recalcAll();
      }
      return inventory;
    } finally {
      refreshing = false;
    }
  }

  window.addEventListener("cheer:sale_validated", () => {
    refreshStocksIngredients();
  });

  window.CheerStocksIngredients = Object.freeze({
    baseIngredients: BASE_INGREDIENTS,
    collectMovements,
    computeInventory: computeIngredientInventory,
    refresh: refreshStocksIngredients
  });
})();
