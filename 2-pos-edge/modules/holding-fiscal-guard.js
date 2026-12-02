/* Module alimente : 2-pos-edge/index.html (renderFiscalSummary, renderHoldingConsole, updatePnL) et ops-ledger-guard.js */
(function () {
  "use strict";

  var HOLDING_ADMIN_EMAIL = "cbltec@proton.me";
  var guardBusy = false;

  function toFinite(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  function round2(val) {
    return Number(toFinite(val, 0).toFixed(2));
  }

  function computeFiscalBreakdown(sale) {
    var src = sale && typeof sale === "object" ? sale : {};
    var ttc = round2(src.total_ttc !== undefined ? src.total_ttc : src.totalTtc);
    var htRaw = src.total_ht !== undefined ? src.total_ht : (src.subtotal_ht !== undefined ? src.subtotal_ht : src.netHt);
    var ht = htRaw !== undefined ? round2(htRaw) : round2(ttc / 1.12);
    var vatRaw = src.vat !== undefined ? src.vat : (src.vat_amount !== undefined ? src.vat_amount : src.vatAmount);
    var vat = vatRaw !== undefined ? round2(vatRaw) : round2(Math.max(0, ttc - ht));
    var cogs = round2(src.cogs !== undefined ? src.cogs : (src.cogs_total !== undefined ? src.cogs_total : src.cogsTotal));
    var margin = round2(ht - cogs);

    return {
      admin: String(src.admin || HOLDING_ADMIN_EMAIL).trim() || HOLDING_ADMIN_EMAIL,
      total_ht: ht,
      vat: vat,
      total_ttc: ttc,
      cogs: cogs,
      gross_margin: margin
    };
  }

  function auditAndRefreshFiscal(saleDetail) {
    if (guardBusy) return null;
    if (typeof window === "undefined") return null;
    guardBusy = true;
    try {
      var sale = (saleDetail && (saleDetail.sale || saleDetail.ticket)) || {};
      var breakdown = computeFiscalBreakdown(sale);

      if (window.CheerOpsLedgerGuard && typeof window.CheerOpsLedgerGuard.sealNow === "function") {
        try { window.CheerOpsLedgerGuard.sealNow(); } catch (_) {}
      }

      if (typeof window.renderFiscalSummary === "function") {
        try { window.renderFiscalSummary(breakdown); } catch (_) {}
      }

      return breakdown;
    } finally {
      guardBusy = false;
    }
  }

  window.CheerHoldingFiscalGuard = Object.freeze({
    adminEmail: HOLDING_ADMIN_EMAIL,
    computeBreakdown: computeFiscalBreakdown,
    auditNow: auditAndRefreshFiscal
  });

  window.addEventListener("cheer:sale_validated", function (ev) {
    auditAndRefreshFiscal(ev && ev.detail ? ev.detail : null);
  }, { passive: true });
})();
