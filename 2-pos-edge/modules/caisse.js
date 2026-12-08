(function () {
  "use strict";

  const FALLBACK_TENANT_ID = "CHEER-FLAGSHIP-01";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const MAX_RENT_PCT = 7.0;

  let isValidatingSale = false;
  let syncDebounceTimer = null;

  function resolveActiveTenantId() {
    try {
      if (typeof window.getActiveTenant === "function") {
        const t = window.getActiveTenant();
        if (t && typeof t.id === "string" && t.id.trim()) {
          return t.id.trim();
        }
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

    return FALLBACK_TENANT_ID;
  }

  function normalizePaymentMethod(method) {
    const m = String(method || "").trim().toLowerCase();
    if (m.includes("cb") || m.includes("card") || m.includes("nfc") || m.includes("carte")) return "CARD";
    if (m.includes("esp") || m.includes("cash") || m.includes("liquide")) return "CASH";
    if (m.includes("tr") || m.includes("meal") || m.includes("resto") || m.includes("ticket")) return "TR_MEAL";
    if (m.includes("mix")) return "MIXED";
    return "CARD";
  }

  function normalizeSalePayload(rawSale) {
    const tenantId = resolveActiveTenantId();
    const nowIso = new Date().toISOString();
    const isTest = Boolean(rawSale && rawSale.is_test);
    const items = Array.isArray(rawSale && rawSale.items) ? rawSale.items : [];

    const totalTtc = Number(rawSale && (rawSale.totalTTC ?? rawSale.total_ttc ?? rawSale.amount)) || 0;
    const totalHt = Number(rawSale && (rawSale.totalHT ?? rawSale.total_ht)) || Number((totalTtc / 1.1).toFixed(2));
    const totalTva = Number(rawSale && (rawSale.totalTVA ?? rawSale.total_tva)) || Number((totalTtc - totalHt).toFixed(2));
    const cogs = Number(rawSale && (rawSale.cogs ?? rawSale.foodCost)) || 0;

    return {
      id: String((rawSale && rawSale.id) || ("SALE-" + Date.now().toString(36) + "-" + Math.floor(1000 + Math.random() * 9000))),
      ticketNumber: String((rawSale && (rawSale.ticketNumber || rawSale.ticket_number)) || ("TKT-" + Date.now().toString().slice(-6))),
      tenantId,
      tenant_id: tenantId,
      timestamp: String((rawSale && rawSale.timestamp) || nowIso),
      serviceMode: String((rawSale && rawSale.serviceMode) || "MIDI_EXPRESS"),
      zone: String((rawSale && rawSale.zone) || "Comptoir Express"),
      paymentMethod: String((rawSale && rawSale.paymentMethod) || "CB / NFC"),
      paymentNormalized: normalizePaymentMethod(rawSale && rawSale.paymentMethod),
      discountPct: Math.min(50, Math.max(0, Number(rawSale && rawSale.discountPct) || 0)),
      totalTTC: Number(totalTtc.toFixed(2)),
      totalHT: Number(totalHt.toFixed(2)),
      totalTVA: Number(totalTva.toFixed(2)),
      cogs: Number(cogs.toFixed(2)),
      is_test: isTest,
      cancelled: Boolean(rawSale && rawSale.cancelled),
      items: items.map((it) => ({
        id: String(it.id || it.sku || "ITEM"),
        name: String(it.name || "Article"),
        qty: Math.max(1, Number(it.qty) || 1),
        priceTTC: Number(it.priceTTC ?? it.price ?? 0),
        vatRate: Number(it.vatRate ?? 0.1),
        cogs: Number(it.cogs ?? 0),
        category: String(it.category || "GRILLED_CHEESE")
      }))
    };
  }

  function scheduleCoordinatedSync(sale) {
    if (syncDebounceTimer !== null) {
      clearTimeout(syncDebounceTimer);
      syncDebounceTimer = null;
    }

    syncDebounceTimer = setTimeout(() => {
      syncDebounceTimer = null;
      try {
        if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.recordSale === "function") {
          window.CheerPosBridgeState.recordSale(sale);
        }
      } catch (_) {}

      try {
        if (window.CheerOpsLedgerGuard && typeof window.CheerOpsLedgerGuard.sealNow === "function") {
          window.CheerOpsLedgerGuard.sealNow(sale.tenantId);
        }
      } catch (_) {}

      try {
        if (window.CheerBridgeStorageSync && typeof window.CheerBridgeStorageSync.syncNow === "function") {
          window.CheerBridgeStorageSync.syncNow("caisse_sale_validated");
        } else if (window.CheerBridgeStorageSync && typeof window.CheerBridgeStorageSync.scheduleSync === "function") {
          window.CheerBridgeStorageSync.scheduleSync("caisse_sale_validated");
        }
      } catch (_) {}

      try {
        if (window.CheerBridgeDomSync && typeof window.CheerBridgeDomSync.flushNow === "function") {
          window.CheerBridgeDomSync.flushNow();
        }
      } catch (_) {}

      try {
        if (typeof window.recalcAll === "function") {
          window.recalcAll();
        } else {
          if (typeof window.updatePnL === "function") window.updatePnL();
          if (typeof window.updateCostsView === "function") window.updateCostsView();
          if (typeof window.updateStockView === "function") window.updateStockView();
        }
      } catch (_) {}
    }, 45);
  }

  function emitSaleValidated(rawSale) {
    if (isValidatingSale) return null;
    isValidatingSale = true;
    try {
      const normalized = normalizeSalePayload(rawSale);
      const evt = new CustomEvent("cheer:sale_validated", {
        detail: {
          sale: normalized,
          tenantId: normalized.tenantId,
          is_test: normalized.is_test,
          maxRentPct: MAX_RENT_PCT
        }
      });
      window.dispatchEvent(evt);
      scheduleCoordinatedSync(normalized);
      return normalized;
    } finally {
      setTimeout(() => {
        isValidatingSale = false;
      }, 20);
    }
  }

  window.CheerCaisseEngine = Object.freeze({
    getActiveTenantId: resolveActiveTenantId,
    normalizeSale: normalizeSalePayload,
    validateSale: emitSaleValidated
  });
})();
