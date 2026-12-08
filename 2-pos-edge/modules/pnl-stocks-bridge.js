(function () {
  "use strict";

  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";
  const MAX_LEDGER_SALES = 2000;
  const MAX_LEDGER_MOVEMENTS = 6000;

  let isRecording = false;

  const RECIPE_MAP = Object.freeze({
    "GC-CLASSIC": { cheddar: 0.11, comte: 0.05, pain_levain: 1, beurre: 0.02 },
    "GC-TRUFFE": { brie: 0.10, emmental: 0.06, pain_levain: 1, beurre: 0.02 },
    "GC-SMOKED": { raclette: 0.12, bacon: 0.06, pain_levain: 1, beurre: 0.02 },
    "GC-CHEVRE-FIGUE": { chevre: 0.11, pain_levain: 1, beurre: 0.02 },
    "SW-PLANCHE-DUO": { cheddar: 0.08, comte: 0.08, brie: 0.08, chevre: 0.06, vin_verre: 2, pain_levain: 2 },
    "SW-FONDUE-MINI": { comte: 0.12, raclette: 0.10, pommes_terre: 0.18, vin_verre: 1 },
    "SD-FRITES-MAISON": { pommes_terre: 0.22, cheddar: 0.03 },
    "SD-VERRE-VIN": { vin_verre: 1 },
    "SD-LIMONADE-ART": { boisson_soft: 1 },
    "DS-BRIOCHE-PERDUE": { pain_levain: 1, beurre: 0.03 }
  });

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

  function loadLedger() {
    try {
      const raw = localStorage.getItem(LEDGER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            version: "v163",
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            sales: Array.isArray(parsed.sales) ? parsed.sales : [],
            ingredient_movements: Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements : [],
            product_movements: Array.isArray(parsed.product_movements) ? parsed.product_movements : [],
            stock_movements: Array.isArray(parsed.stock_movements) ? parsed.stock_movements : [],
            sha256_chain: parsed.sha256_chain || "",
            integrity_seal: parsed.integrity_seal || ""
          };
        }
      }
    } catch (_) {}

    return {
      version: "v163",
      updatedAt: new Date().toISOString(),
      sales: [],
      ingredient_movements: [],
      product_movements: [],
      stock_movements: [],
      sha256_chain: "",
      integrity_seal: ""
    };
  }

  function saveLedger(ledger) {
    ledger.updatedAt = new Date().toISOString();
    if (ledger.sales.length > MAX_LEDGER_SALES) {
      ledger.sales = ledger.sales.slice(0, MAX_LEDGER_SALES);
    }
    if (ledger.ingredient_movements.length > MAX_LEDGER_MOVEMENTS) {
      ledger.ingredient_movements = ledger.ingredient_movements.slice(0, MAX_LEDGER_MOVEMENTS);
    }
    if (ledger.product_movements.length > MAX_LEDGER_MOVEMENTS) {
      ledger.product_movements = ledger.product_movements.slice(0, MAX_LEDGER_MOVEMENTS);
    }
    if (ledger.stock_movements.length > MAX_LEDGER_MOVEMENTS) {
      ledger.stock_movements = ledger.stock_movements.slice(0, MAX_LEDGER_MOVEMENTS);
    }
    try {
      localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
    } catch (_) {}
  }

  function recordSale(rawSale) {
    if (!rawSale || typeof rawSale !== "object" || isRecording) return null;
    isRecording = true;

    try {
      const tenantId = resolveTenantId(rawSale.tenantId || rawSale.tenant_id);
      const saleId = String(rawSale.id || rawSale.sale_id || ("SALE-" + Date.now().toString(36)));
      const isTest = Boolean(rawSale.is_test);
      const isCancelled = Boolean(rawSale.cancelled);
      const items = Array.isArray(rawSale.items) ? rawSale.items : [];

      const normalizedSale = {
        id: saleId,
        sale_id: saleId,
        ticketNumber: String(rawSale.ticketNumber || rawSale.ticket_number || saleId),
        tenantId,
        tenant_id: tenantId,
        timestamp: String(rawSale.timestamp || new Date().toISOString()),
        serviceMode: String(rawSale.serviceMode || "MIDI_EXPRESS"),
        zone: String(rawSale.zone || "Comptoir Express"),
        paymentMethod: String(rawSale.paymentMethod || "CB / NFC"),
        totalTTC: Number(rawSale.totalTTC ?? rawSale.total_ttc ?? 0) || 0,
        totalHT: Number(rawSale.totalHT ?? rawSale.total_ht ?? 0) || 0,
        totalTVA: Number(rawSale.totalTVA ?? rawSale.total_tva ?? 0) || 0,
        cogs: Number(rawSale.cogs ?? rawSale.foodCost ?? 0) || 0,
        is_test: isTest,
        cancelled: isCancelled,
        items
      };

      const ledger = loadLedger();
      const existingIdx = ledger.sales.findIndex((s) => String(s && (s.id || s.sale_id)) === saleId);
      if (existingIdx >= 0) {
        ledger.sales[existingIdx] = normalizedSale;
      } else {
        ledger.sales.unshift(normalizedSale);
      }

      if (!isTest && !isCancelled) {
        const ts = normalizedSale.timestamp;
        items.forEach((line, idx) => {
          const prodId = String(line.id || line.sku || "ITEM");
          const qty = Math.max(1, Number(line.qty) || 1);
          const prodMovId = `PMOV-${saleId}-${idx}`;

          if (!ledger.product_movements.some((m) => m && m.id === prodMovId)) {
            ledger.product_movements.unshift({
              id: prodMovId,
              sale_id: saleId,
              tenantId,
              timestamp: ts,
              product_id: prodId,
              product_name: String(line.name || prodId),
              qty_out: qty,
              is_test: false
            });
          }

          const recipe = RECIPE_MAP[prodId];
          if (recipe) {
            Object.entries(recipe).forEach(([ingId, perUnitQty]) => {
              const delta = Number((Number(perUnitQty) * qty).toFixed(4));
              if (delta <= 0) return;
              const ingMovId = `IMOV-${saleId}-${idx}-${ingId}`;
              if (!ledger.ingredient_movements.some((m) => m && m.id === ingMovId)) {
                const movObj = {
                  id: ingMovId,
                  sale_id: saleId,
                  tenantId,
                  timestamp: ts,
                  ingredient_id: ingId,
                  qty_delta: -delta,
                  qty_out: delta,
                  reason: "SALE_CONSUMPTION",
                  is_test: false
                };
                ledger.ingredient_movements.unshift(movObj);
                ledger.stock_movements.unshift(movObj);
              }
            });
          }
        });
      }

      saveLedger(ledger);
      return normalizedSale;
    } finally {
      isRecording = false;
    }
  }

  window.addEventListener("cheer:sale_validated", (ev) => {
    try {
      const detail = ev && ev.detail;
      if (detail && detail.sale) {
        recordSale(detail.sale);
      }
    } catch (_) {}
  });

  window.CheerPosBridgeState = Object.freeze({
    ledgerKey: LEDGER_KEY,
    recipeMap: RECIPE_MAP,
    getLedger: loadLedger,
    saveLedger,
    recordSale,
    resolveTenantId
  });
})();
