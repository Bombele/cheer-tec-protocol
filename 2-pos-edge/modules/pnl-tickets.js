/* Module alimente : 2-pos-edge/index.html (updatePnL, updateHistory), router.js, nav-sync.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var TENANT_KEY = "lexwallet_tenant_store_v4";
  var MAX_SALES = 250;
  var refreshing = false;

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

  function toFinite(val) {
    var n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(val) {
    return Number(toFinite(val).toFixed(2));
  }

  function normalizeSale(tx, seen) {
    if (!tx || typeof tx !== "object") return null;
    if (tx.is_test || tx.cancelled) return null;
    var id = String(tx.id || tx.ticket_id || tx.ticketId || tx.txId || "").trim();
    if (!id || (seen && seen[id])) return null;
    if (seen) seen[id] = true;

    var rawTtc = tx.total_ttc !== undefined
      ? tx.total_ttc
      : (tx.totalTtc !== undefined ? tx.totalTtc : tx.total);
    var ttc = round2(rawTtc);
    var htRaw = tx.total_ht !== undefined
      ? tx.total_ht
      : (tx.subtotal_ht !== undefined ? tx.subtotal_ht : tx.netHt);
    var ht = htRaw !== undefined ? round2(htRaw) : round2(ttc / 1.12);
    var vatRaw = tx.vat !== undefined
      ? tx.vat
      : (tx.vat_amount !== undefined ? tx.vat_amount : (tx.vatAmount !== undefined ? tx.vatAmount : tx.tax));
    var vat = vatRaw !== undefined ? round2(vatRaw) : round2(Math.max(0, ttc - ht));
    var cogsRaw = tx.cogs !== undefined
      ? tx.cogs
      : (tx.cogs_total !== undefined ? tx.cogs_total : tx.cogsTotal);
    var cogs = round2(cogsRaw);
    var tsStr = String(tx.timestamp || tx.created_at || new Date().toISOString());

    return {
      id: id,
      date: String(tx.date || tsStr.slice(0, 10)),
      timestamp: tsStr,
      total_ht: ht,
      vat: vat,
      total_ttc: ttc,
      cogs: cogs,
      gross_margin: round2(ht - cogs),
      items: Array.isArray(tx.items) ? tx.items : []
    };
  }

  function collectValidSales() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.getItem !== "function") return [];

    var seen = Object.create(null);
    var out = [];

    var ledger = safeParse(storage.getItem(LEDGER_KEY)) || {};
    var fromLedger = Array.isArray(ledger.sales) ? ledger.sales : [];
    for (var i = 0; i < fromLedger.length && out.length < MAX_SALES; i += 1) {
      var normLedger = normalizeSale(fromLedger[i], seen);
      if (normLedger) out.push(normLedger);
    }

    var store = safeParse(storage.getItem(TENANT_KEY));
    if (store && typeof store === "object") {
      var keys = Object.keys(store);
      for (var k = 0; k < keys.length; k += 1) {
        var tenant = store[keys[k]];
        var txs = tenant && Array.isArray(tenant.transactions) ? tenant.transactions : [];
        for (var j = 0; j < txs.length && out.length < MAX_SALES; j += 1) {
          var normTenant = normalizeSale(txs[j], seen);
          if (normTenant) out.push(normTenant);
        }
      }
    }

    return out;
  }

  function computeSummary() {
    var sales = collectValidSales();
    var ca = 0;
    var ht = 0;
    var vat = 0;
    var cogs = 0;
    for (var i = 0; i < sales.length; i += 1) {
      ca += toFinite(sales[i].total_ttc);
      ht += toFinite(sales[i].total_ht);
      vat += toFinite(sales[i].vat);
      cogs += toFinite(sales[i].cogs);
    }
    var cleanHt = round2(ht);
    var cleanCogs = round2(cogs);
    return {
      ticketCount: sales.length,
      ca: round2(ca),
      ht: cleanHt,
      vat: round2(vat),
      cogs: cleanCogs,
      grossMargin: round2(cleanHt - cleanCogs),
      sales: sales
    };
  }

  function refreshPnlAndTickets() {
    if (refreshing) return computeSummary();
    refreshing = true;
    try {
      var summary = computeSummary();
      if (typeof root.updatePnL === "function") {
        try { root.updatePnL(); } catch (_) {}
      }
      if (typeof root.updateHistory === "function") {
        try { root.updateHistory(); } catch (_) {}
      }
      return summary;
    } finally {
      refreshing = false;
    }
  }

  var api = Object.freeze({
    getSummary: computeSummary,
    refreshNow: refreshPnlAndTickets
  });

  if (root) {
    root.CheerPnlTicketsModule = api;
    root.LexWalletModules = root.LexWalletModules || {};
    root.LexWalletModules.pnlTickets = api;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerPnlTicketsModule = api;
      root.window.LexWalletModules = root.window.LexWalletModules || {};
      root.window.LexWalletModules.pnlTickets = api;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function () {
        refreshPnlAndTickets();
      }, { passive: true });
    }
  }
})();
