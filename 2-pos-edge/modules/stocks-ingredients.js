(function () {
  "use strict";

  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";
  const MAX_RECORDS = 2000;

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

  function isInScope(timestamp, scope) {
    if (scope !== "day") return true;
    try {
      if (typeof window.isSameLocalDay === "function") {
        return Boolean(window.isSameLocalDay(timestamp));
      }
      if (!timestamp) return true;
      const d = new Date(timestamp);
      if (Number.isNaN(d.getTime())) return true;
      const now = new Date();
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      );
    } catch (_) {
      return true;
    }
  }

  function resolveRecipeMap() {
    if (window.CheerPosBridgeState && window.CheerPosBridgeState.recipeMap && typeof window.CheerPosBridgeState.recipeMap === "object") {
      return window.CheerPosBridgeState.recipeMap;
    }
    return {};
  }

  function collectMovements(tenantId, scope) {
    const activeTenant = resolveTenantId(tenantId);
    const activeScope = scope || (typeof window.currentScope === "string" ? window.currentScope : "cumul");
    const seenIds = new Set();
    const movements = [];
    const recipeMap = resolveRecipeMap();

    try {
      const rawLedger = localStorage.getItem(LEDGER_KEY);
      if (rawLedger) {
        const ledger = JSON.parse(rawLedger);
        const cancelledSaleIds = new Set(
          (Array.isArray(ledger && ledger.sales) ? ledger.sales : [])
            .filter((s) => s && (s.cancelled || s.is_test))
            .map((s) => String(s.id || s.sale_id || ""))
            .filter(Boolean)
        );

        const pools = [
          Array.isArray(ledger && ledger.ingredient_movements) ? ledger.ingredient_movements.slice(0, MAX_RECORDS) : [],
          Array.isArray(ledger && ledger.stock_movements) ? ledger.stock_movements.slice(0, MAX_RECORDS) : []
        ];

        pools.forEach((arr) => {
          arr.forEach((m, idx) => {
            if (!m || typeof m !== "object") return;
            if (m.is_test || m.cancelled) return;
            const saleId = String(m.sale_id || "");
            if (saleId && cancelledSaleIds.has(saleId)) return;
            const mTenant = String(m.tenantId || m.tenant_id || FALLBACK_TENANT);
            if (mTenant !== activeTenant) return;
            const ts = String(m.timestamp || "");
            if (!isInScope(ts, activeScope)) return;

            const ingId = String(m.ingredient_id || "");
            if (!ingId) return;

            const movId = String(m.id || `${saleId || "MOV"}-${ingId}-${idx}`);
            if (seenIds.has(movId)) return;
            seenIds.add(movId);

            const qtyOut = m.qty_out !== undefined
              ? Math.max(0, Number(m.qty_out) || 0)
              : Math.max(0, -(Number(m.qty_delta) || 0));

            movements.push({
              id: movId,
              sale_id: saleId,
              tenantId: activeTenant,
              timestamp: ts,
              ingredient_id: ingId,
              qty_out: Number(qtyOut.toFixed(4)),
              reason: String(m.reason || "SALE_CONSUMPTION")
            });
          });
        });

        // Repli déterministe depuis les ventes du ledger si des lignes n'ont pas généré de mouvement ingrédient
        const salesPool = Array.isArray(ledger && ledger.sales) ? ledger.sales.slice(0, MAX_RECORDS) : [];
        salesPool.forEach((sale) => {
          if (!sale || typeof sale !== "object" || sale.is_test || sale.cancelled) return;
          const sTenant = String(sale.tenantId || sale.tenant_id || FALLBACK_TENANT);
          if (sTenant !== activeTenant) return;
          const saleId = String(sale.id || sale.sale_id || "");
          const ts = String(sale.timestamp || "");
          if (!isInScope(ts, activeScope)) return;

          const items = Array.isArray(sale.items) ? sale.items : [];
          items.forEach((line, lIdx) => {
            if (!line || typeof line !== "object") return;
            const prodId = String(line.id || line.sku || "");
            const recipe = recipeMap[prodId];
            if (!recipe) return;
            const qty = Math.max(1, Number(line.qty) || 1);
            Object.entries(recipe).forEach(([ingId, perUnit]) => {
              const movId = `IMOV-${saleId}-${lIdx}-${ingId}`;
              if (seenIds.has(movId)) return;
              const delta = Number((Number(perUnit || 0) * qty).toFixed(4));
              if (delta <= 0) return;
              seenIds.add(movId);
              movements.push({
                id: movId,
                sale_id: saleId,
                tenantId: activeTenant,
                timestamp: ts,
                ingredient_id: ingId,
                qty_out: delta,
                reason: "SALE_CONSUMPTION_RECONCILED"
              });
            });
          });
        });
      }
    } catch (_) {}

    return movements;
  }

  function computeIngredientInventory(tenantId, scope) {
    const activeTenant = resolveTenantId(tenantId);
    const activeScope = scope || (typeof window.currentScope === "string" ? window.currentScope : "cumul");
    const movs = collectMovements(activeTenant, activeScope);

    const consumedByIng = {};
    BASE_INGREDIENTS.forEach((ing) => {
      consumedByIng[ing.id] = 0;
    });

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
      const initialEffective = Number((ing.initial + added).toFixed(4));
      const consumed = Number((consumedByIng[ing.id] || 0).toFixed(4));
      const current = Number(Math.max(0, initialEffective - consumed).toFixed(4));
      const lowStock = current <= ing.threshold;
      const lineFoodCost = Number((consumed * ing.unitCost).toFixed(2));
      return Object.assign({}, ing, {
        initialEffective,
        consumed,
        current,
        isLow: lowStock,
        lowStock,
        lineFoodCost
      });
    });
  }

  function refreshStocksIngredients(explicitTenantId) {
    if (refreshing) return null;
    refreshing = true;
    try {
      const tenantId = resolveTenantId(explicitTenantId);
      const scope = typeof window.currentScope === "string" ? window.currentScope : "cumul";
      const inventory = computeIngredientInventory(tenantId, scope);
      window.__CHEER_LATEST_INVENTORY__ = inventory;
      if (typeof window.renderStocksAndIoT === "function" && typeof window.getActiveTenant === "function") {
        const activeTenant = window.getActiveTenant();
        if (activeTenant) {
          window.renderStocksAndIoT(activeTenant);
        }
      }
      return inventory;
    } finally {
      refreshing = false;
    }
  }

  window.addEventListener("cheer:sale_validated", (ev) => {
    const tId = ev && ev.detail ? ev.detail.tenantId : undefined;
    refreshStocksIngredients(tId);
  });

  window.CheerStocksIngredients = Object.freeze({
    baseIngredients: BASE_INGREDIENTS,
    collectMovements,
    computeInventory: computeIngredientInventory,
    refresh: refreshStocksIngredients
  });
})();
