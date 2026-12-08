(function () {
  "use strict";

  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";
  const MAX_RENT_PCT = 7.0;

  let refreshing = false;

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

  function isSameLocalDay(isoStr, refDate = new Date()) {
    if (!isoStr) return false;
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return false;
    return d.getFullYear() === refDate.getFullYear() &&
           d.getMonth() === refDate.getMonth() &&
           d.getDate() === refDate.getDate();
  }

  function collectValidSales(tenantId, scope = "all_real", includeTests = false) {
    const activeTenant = resolveTenantId(tenantId);
    const byId = new Map();

    try {
      const rawLedger = localStorage.getItem(LEDGER_KEY);
      if (rawLedger) {
        const ledger = JSON.parse(rawLedger);
        const sales = Array.isArray(ledger && ledger.sales) ? ledger.sales : [];
        sales.forEach((s) => {
          if (!s || typeof s !== "object") return;
          const sTenant = String(s.tenantId || s.tenant_id || FALLBACK_TENANT);
          if (sTenant !== activeTenant) return;
          const id = String(s.id || s.sale_id || "");
          if (!id) return;
          byId.set(id, s);
        });
      }
    } catch (_) {}

    try {
      const rawStore = localStorage.getItem(STORE_KEY_V4);
      if (rawStore) {
        const store = JSON.parse(rawStore);
        const tObj = store && store.tenants ? store.tenants[activeTenant] : null;
        const txs = Array.isArray(tObj && tObj.transactions) ? tObj.transactions : [];
        txs.forEach((tx) => {
          if (!tx || typeof tx !== "object") return;
          const id = String(tx.id || tx.sale_id || "");
          if (!id) return;
          const prev = byId.get(id) || {};
          byId.set(id, Object.assign({}, prev, tx, {
            tenantId: activeTenant,
            is_test: Boolean(tx.is_test ?? prev.is_test),
            cancelled: Boolean(tx.cancelled ?? prev.cancelled)
          }));
        });
      }
    } catch (_) {}

    const list = Array.from(byId.values());
    return list.filter((tx) => {
      if (tx.cancelled) return false;
      if (!includeTests && tx.is_test) return false;
      if (scope === "day") {
        return isSameLocalDay(tx.timestamp);
      }
      return true;
    });
  }

  function computeTicketPnL(options = {}) {
    const tenantId = resolveTenantId(options.tenantId);
    const scope = options.scope === "day" ? "day" : "all_real";
    const includeTests = Boolean(options.includeTests);
    const rentPct = Math.min(MAX_RENT_PCT, Math.max(0, Number(options.rentPct ?? 6.5)));
    const laborPct = Math.max(0, Number(options.laborPct ?? 22.0));

    const sales = collectValidSales(tenantId, scope, includeTests);
    let caTTC = 0;
    let caHT = 0;
    let caTVA = 0;
    let cogs = 0;

    sales.forEach((tx) => {
      const ttc = Number(tx.totalTTC ?? tx.total_ttc ?? 0) || 0;
      const ht = Number(tx.totalHT ?? tx.total_ht) || (ttc / 1.1);
      const tva = Number(tx.totalTVA ?? tx.total_tva) || Math.max(0, ttc - ht);
      const fc = Number(tx.cogs ?? tx.foodCost ?? 0) || 0;

      caTTC += ttc;
      caHT += ht;
      caTVA += tva;
      cogs += fc;
    });

    const rentCost = Number((caTTC * (rentPct / 100)).toFixed(2));
    const laborCost = Number((caTTC * (laborPct / 100)).toFixed(2));
    const grossMargin = Number((caTTC - cogs).toFixed(2));
    const operatingContribution = Number((grossMargin - rentCost - laborCost).toFixed(2));

    return {
      tenantId,
      scope,
      ticketCount: sales.length,
      caTTC: Number(caTTC.toFixed(2)),
      caHT: Number(caHT.toFixed(2)),
      caTVA: Number(caTVA.toFixed(2)),
      cogs: Number(cogs.toFixed(2)),
      grossMargin,
      rentPctApplied: rentPct,
      rentCost,
      laborPctApplied: laborPct,
      laborCost,
      operatingContribution,
      sales
    };
  }

  function refreshPnLTickets() {
    if (refreshing) return null;
    refreshing = true;
    try {
      const summary = computeTicketPnL({
        tenantId: resolveTenantId(),
        scope: "all_real",
        includeTests: false
      });
      if (typeof window.recalcAll === "function") {
        window.recalcAll();
      }
      return summary;
    } finally {
      refreshing = false;
    }
  }

  window.addEventListener("cheer:sale_validated", () => {
    refreshPnLTickets();
  });

  window.CheerPnlTickets = Object.freeze({
    collectValidSales,
    computePnL: computeTicketPnL,
    refresh: refreshPnLTickets
  });
})();
