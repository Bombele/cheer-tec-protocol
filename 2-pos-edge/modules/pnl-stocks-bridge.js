/* Module alimente : 2-pos-edge/index.html, bridge-storage-sync.js, bridge-dom-sync.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  var TENANT_KEY = "lexwallet_tenant_store_v4";
  var MAX_ITEMS = 250;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function readLedgerV163() {
    var empty = {
      sales: [],
      stock_movements: [],
      ingredient_movements: [],
      product_movements: [],
      pnl_entries: []
    };
    if (typeof window === "undefined" || !window.localStorage) return empty;
    var parsed = null;
    try {
      parsed = safeParse(window.localStorage.getItem(LEDGER_KEY)) || safeParse(window.localStorage.getItem(LEGACY_KEY));
    } catch (_) {
      parsed = null;
    }
    if (!parsed) return empty;
    return {
      sales: Array.isArray(parsed.sales) ? parsed.sales.slice(0, MAX_ITEMS) : [],
      stock_movements: Array.isArray(parsed.stock_movements) ? parsed.stock_movements.slice(0, MAX_ITEMS) : [],
      ingredient_movements: Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements.slice(0, MAX_ITEMS) : [],
      product_movements: Array.isArray(parsed.product_movements) ? parsed.product_movements.slice(0, MAX_ITEMS) : [],
      pnl_entries: Array.isArray(parsed.pnl_entries) ? parsed.pnl_entries.slice(0, MAX_ITEMS) : []
    };
  }

  function writeLedgerV163(ledger) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify({
        sales: Array.isArray(ledger.sales) ? ledger.sales.slice(0, MAX_ITEMS) : [],
        stock_movements: Array.isArray(ledger.stock_movements) ? ledger.stock_movements.slice(0, MAX_ITEMS) : [],
        ingredient_movements: Array.isArray(ledger.ingredient_movements) ? ledger.ingredient_movements.slice(0, MAX_ITEMS) : [],
        product_movements: Array.isArray(ledger.product_movements) ? ledger.product_movements.slice(0, MAX_ITEMS) : [],
        pnl_entries: Array.isArray(ledger.pnl_entries) ? ledger.pnl_entries.slice(0, MAX_ITEMS) : []
      }));
    } catch (_) {}
  }

  function normalizeTicket(sale) {
    if (!sale || typeof sale !== "object") return null;
    var id = String(sale.id || sale.ticket_id || sale.txId || ("TKT-" + Date.now()));
    var tsIso = String(sale.created_at || sale.timestamp || sale.ts || new Date().toISOString());
    var dateStr = String(sale.date || tsIso.slice(0, 10) || new Date().toISOString().slice(0, 10));
    var timeStr = String(sale.time || tsIso.slice(11, 19) || "00:00:00");
    var ttc = Number(sale.total_ttc !== undefined ? sale.total_ttc : (sale.totalTtc !== undefined ? sale.totalTtc : (sale.total || 0)));
    var ht = Number(sale.total_ht !== undefined ? sale.total_ht : (sale.netHt !== undefined ? sale.netHt : (ttc / 1.12)));
    var vat = Number(sale.vat !== undefined ? sale.vat : (sale.vatAmount !== undefined ? sale.vatAmount : (sale.tax !== undefined ? sale.tax : Math.max(0, ttc - ht))));
    var cogs = Number(sale.cogs !== undefined ? sale.cogs : (sale.cogsTotal !== undefined ? sale.cogsTotal : 0));
    return {
      id: id,
      ticket_id: id,
      date: dateStr,
      time: timeStr,
      created_at: sale.created_at || (dateStr + " " + timeStr),
      is_test: Boolean(sale.is_test || sale.isTest),
      cancelled: Boolean(sale.cancelled),
      sale_type: sale.sale_type || (sale.saleMode === "emporter" || sale.mode === "takeout" ? "emporter" : "sur_place"),
      total_ht: Number((isNaN(ht) ? 0 : ht).toFixed(2)),
      vat: Number((isNaN(vat) ? 0 : vat).toFixed(2)),
      total_ttc: Number((isNaN(ttc) ? 0 : ttc).toFixed(2)),
      cogs: Number((isNaN(cogs) ? 0 : cogs).toFixed(2)),
      items: Array.isArray(sale.items) ? sale.items.slice() : []
    };
  }

  function refreshViews() {
    if (typeof window === "undefined") return;
    var fns = ["updatePnL", "updateStockView", "updateHistory", "updateCostsView"];
    for (var i = 0; i < fns.length; i += 1) {
      var fn = window[fns[i]];
      if (typeof fn === "function") {
        try { fn(); } catch (_) {}
      }
    }
  }

  function recordSaleIntoBridge(payload) {
    if (!payload || typeof payload !== "object") return null;
    var norm = normalizeTicket(payload.sale || payload);
    if (!norm) return null;

    var ledger = readLedgerV163();
    if (!ledger.sales.some(function (s) { return s && String(s.id || "") === norm.id; })) {
      ledger.sales.unshift(norm);
      ledger.sales = ledger.sales.slice(0, MAX_ITEMS);
    }

    if (!norm.is_test && !norm.cancelled) {
      var hasPnl = ledger.pnl_entries.some(function (p) { return p && String(p.txId || "") === norm.id; });
      if (!hasPnl) {
        ledger.pnl_entries.unshift({
          txId: norm.id,
          date: norm.date,
          revenue_ttc: norm.total_ttc,
          revenue_ht: norm.total_ht,
          vat_amount: norm.vat,
          cogs: norm.cogs,
          ts: norm.created_at
        });
        ledger.pnl_entries = ledger.pnl_entries.slice(0, MAX_ITEMS);
      }
    }

    writeLedgerV163(ledger);
    window.__CHEER_LEDGER_V163__ = ledger;
    refreshViews();
    return norm;
  }

  function getSnapshot() {
    var ledger = readLedgerV163();
    var validSales = ledger.sales.filter(function (s) { return s && !s.is_test && !s.cancelled; });
    var caTtc = validSales.reduce(function (acc, s) { return acc + Number(s.total_ttc || 0); }, 0);
    var caHt = validSales.reduce(function (acc, s) { return acc + Number(s.total_ht || 0); }, 0);
    var vatTotal = validSales.reduce(function (acc, s) { return acc + Number(s.vat || 0); }, 0);
    var tenantCount = 0;
    try {
      var store = safeParse(window.localStorage ? window.localStorage.getItem(TENANT_KEY) : null);
      if (store && typeof store === "object") tenantCount = Object.keys(store).length;
    } catch (_) {}

    return {
      ledgerKey: LEDGER_KEY,
      salesCount: validSales.length,
      totalSalesStored: ledger.sales.length,
      caTtc: Number(caTtc.toFixed(2)),
      caHt: Number(caHt.toFixed(2)),
      vatTotal: Number(vatTotal.toFixed(2)),
      stockMovementsCount: ledger.stock_movements.length,
      productMovementsCount: ledger.product_movements.length,
      tenantCount: tenantCount
    };
  }

  window.CheerPosBridgeState = Object.freeze({
    readLedger: readLedgerV163,
    writeLedger: writeLedgerV163,
    recordSale: recordSaleIntoBridge,
    getSnapshot: getSnapshot,
    syncNow: refreshViews
  });

  window.__CHEER_LEDGER_V163__ = readLedgerV163();

  window.addEventListener("cheer:sale_validated", function (ev) {
    var det = ev && ev.detail ? ev.detail : {};
    recordSaleIntoBridge(det.sale || det);
  }, { passive: true });
})();
