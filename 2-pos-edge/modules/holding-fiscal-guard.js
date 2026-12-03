/* Module alimente : 2-pos-edge/index.html (renderFiscalSummary, renderHoldingConsole, updatePnL), ops-ledger-guard.js, event-journal-hlc.js et ledger-idb-archive.js */
(function () {
  "use strict";

  var HOLDING_ADMIN_EMAIL = "cbltec@proton.me";
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var HOT_SALES_LIMIT = 250;
  var guardBusy = false;

  var root = typeof globalThis !== "undefined"
    ? globalThis
    : (typeof window !== "undefined" ? window : this);

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function toFinite(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  function round2(val) {
    return Number(toFinite(val, 0).toFixed(2));
  }

  function getSalesCount() {
    if (root && root.CheerPosBridgeState && typeof root.CheerPosBridgeState.readLedger === "function") {
      try {
        var l = root.CheerPosBridgeState.readLedger();
        if (l && Array.isArray(l.sales)) return l.sales.length;
      } catch (_) {}
    }
    var storage = root && root.localStorage ? root.localStorage : null;
    if (storage && typeof storage.getItem === "function") {
      var raw = safeParse(storage.getItem(LEDGER_KEY));
      if (raw && Array.isArray(raw.sales)) return raw.sales.length;
    }
    return 0;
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
    if (guardBusy || !root) return null;
    guardBusy = true;
    try {
      var detail = saleDetail && typeof saleDetail === "object" ? saleDetail : {};
      var sale = (detail.sale && typeof detail.sale === "object" ? detail.sale : detail.ticket) || {};
      var saleId = String(sale.id || sale.ticket_id || "").trim();
      var breakdown = computeFiscalBreakdown(sale);

      if (root.CheerEventJournalHlc && typeof root.CheerEventJournalHlc.appendEvent === "function") {
        try {
          var auditEvId = saleId ? ("FISCAL-AUDIT-" + saleId) : "";
          root.CheerEventJournalHlc.appendEvent("FISCAL_AUDITED", {
            sale_id: saleId || null,
            admin: breakdown.admin,
            total_ht: breakdown.total_ht,
            vat: breakdown.vat,
            total_ttc: breakdown.total_ttc,
            gross_margin: breakdown.gross_margin
          }, auditEvId);
        } catch (_) {}
      }

      if (
        getSalesCount() > HOT_SALES_LIMIT &&
        root.CheerLedgerIdbArchive &&
        typeof root.CheerLedgerIdbArchive.rotateHotLedger === "function"
      ) {
        try {
          Promise.resolve(root.CheerLedgerIdbArchive.rotateHotLedger(HOT_SALES_LIMIT)).catch(function () {});
        } catch (_) {}
      }

      if (root.CheerOpsLedgerGuard && typeof root.CheerOpsLedgerGuard.sealNow === "function") {
        try { root.CheerOpsLedgerGuard.sealNow(); } catch (_) {}
      }

      if (typeof root.renderFiscalSummary === "function") {
        try { root.renderFiscalSummary(breakdown); } catch (_) {}
      }

      return breakdown;
    } finally {
      guardBusy = false;
    }
  }

  var guardApi = Object.freeze({
    adminEmail: HOLDING_ADMIN_EMAIL,
    computeBreakdown: computeFiscalBreakdown,
    auditNow: auditAndRefreshFiscal
  });

  if (root) {
    root.CheerHoldingFiscalGuard = guardApi;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerHoldingFiscalGuard = guardApi;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function (ev) {
        auditAndRefreshFiscal(ev && ev.detail ? ev.detail : null);
      }, { passive: true });
    }
  }
})();
