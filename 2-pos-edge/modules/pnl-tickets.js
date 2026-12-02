/* Module alimente : 2-pos-edge/modules/router.js, 2-pos-edge/index.html (updatePnL, updateHistory) et cheer_pos_ledger_v163 */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  var TENANT_KEY = "lexwallet_tenant_store_v4";
  var MAX_SALES = 200;
  var MAX_ENTRIES = 300;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function normalizeSaleRecord(rec) {
    if (!rec || typeof rec !== "object") return null;
    var id = String(rec.id || rec.ticket_id || rec.txId || ("TKT-" + Date.now()));
    var tsIso = String(rec.created_at || rec.timestamp || rec.ts || new Date().toISOString());
    var datePart = String(rec.date || tsIso.slice(0, 10) || new Date().toISOString().slice(0, 10));
    var timePart = String(rec.time || tsIso.slice(11, 19) || "00:00:00");
    var ttc = Number(rec.total_ttc !== undefined ? rec.total_ttc : (rec.totalTtc !== undefined ? rec.totalTtc : (rec.total || 0)));
    var ht = Number(rec.total_ht !== undefined ? rec.total_ht : (rec.netHt !== undefined ? rec.netHt : (ttc / 1.12)));
    var vat = Number(rec.vat !== undefined ? rec.vat : (rec.vatAmount !== undefined ? rec.vatAmount : (rec.tax !== undefined ? rec.tax : Math.max(0, ttc - ht))));
    var cogs = Number(rec.cogs !== undefined ? rec.cogs : (rec.cogsTotal !== undefined ? rec.cogsTotal : 0));
    var isTest = Boolean(rec.is_test || rec.isTest);
    var cancelled = Boolean(rec.cancelled);

    return {
      id: id,
      ticket_id: id,
      date: datePart,
      time: timePart,
      created_at: rec.created_at || (datePart + " " + timePart),
      is_test: isTest,
      cancelled: cancelled,
      sale_type: rec.sale_type || (rec.saleMode === "emporter" || rec.mode === "takeout" ? "emporter" : "sur_place"),
      total_ht: Number((isNaN(ht) ? 0 : ht).toFixed(2)),
      vat: Number((isNaN(vat) ? 0 : vat).toFixed(2)),
      total_ttc: Number((isNaN(ttc) ? 0 : ttc).toFixed(2)),
      cogs: Number((isNaN(cogs) ? 0 : cogs).toFixed(2)),
      items: Array.isArray(rec.items) ? rec.items.slice() : []
    };
  }

  function loadLedger() {
    var base = { sales: [], stock_movements: [], ingredient_movements: [], pnl_entries: [] };
    if (typeof window === "undefined" || !window.localStorage) return base;
    var parsed = null;
    try {
      parsed = safeParse(window.localStorage.getItem(LEDGER_KEY)) || safeParse(window.localStorage.getItem(LEGACY_KEY));
    } catch (_) {
      parsed = null;
    }
    var salesMap = Object.create(null);
    var mergedSales = [];

    if (parsed && Array.isArray(parsed.sales)) {
      for (var i = 0; i < parsed.sales.length; i += 1) {
        var normA = normalizeSaleRecord(parsed.sales[i]);
        if (normA && !salesMap[normA.id]) {
          salesMap[normA.id] = true;
          mergedSales.push(normA);
        }
      }
    }

    try {
      var store = safeParse(window.localStorage.getItem(TENANT_KEY));
      if (store && typeof store === "object") {
        Object.keys(store).forEach(function (tid) {
          var ten = store[tid];
          if (!ten || !Array.isArray(ten.transactions)) return;
          for (var j = 0; j < ten.transactions.length; j += 1) {
            var normB = normalizeSaleRecord(ten.transactions[j]);
            if (normB && !salesMap[normB.id]) {
              salesMap[normB.id] = true;
              mergedSales.push(normB);
            }
          }
        });
      }
    } catch (_) {}

    return {
      sales: mergedSales.slice(0, MAX_SALES),
      stock_movements: parsed && Array.isArray(parsed.stock_movements) ? parsed.stock_movements : [],
      ingredient_movements: parsed && Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements : [],
      pnl_entries: parsed && Array.isArray(parsed.pnl_entries) ? parsed.pnl_entries : []
    };
  }

  function saveLedger(l) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify({
        sales: Array.isArray(l.sales) ? l.sales.slice(0, MAX_SALES) : [],
        stock_movements: Array.isArray(l.stock_movements) ? l.stock_movements.slice(0, MAX_ENTRIES) : [],
        ingredient_movements: Array.isArray(l.ingredient_movements) ? l.ingredient_movements.slice(0, MAX_ENTRIES) : [],
        pnl_entries: Array.isArray(l.pnl_entries) ? l.pnl_entries.slice(0, MAX_ENTRIES) : []
      }));
    } catch (_) {}
  }

  window.addEventListener("cheer:sale_validated", function (ev) {
    var det = ev && ev.detail ? ev.detail : {};
    var rawSale = det.sale || det;
    var norm = normalizeSaleRecord(rawSale);
    if (!norm) return;

    var l = loadLedger();
    if (!l.sales.some(function (s) { return s && String(s.id || "") === norm.id; })) {
      l.sales.unshift(norm);
      l.sales = l.sales.slice(0, MAX_SALES);
    }

    if (!norm.is_test && !norm.cancelled) {
      l.pnl_entries.unshift({
        txId: norm.id,
        date: norm.date,
        revenue_ttc: norm.total_ttc,
        revenue_ht: norm.total_ht,
        vat_amount: norm.vat,
        cogs: norm.cogs,
        ts: norm.created_at
      });
      l.pnl_entries = l.pnl_entries.slice(0, MAX_ENTRIES);
    }

    saveLedger(l);

    if (typeof window.updatePnL === "function") {
      try { window.updatePnL(); } catch (_) {}
    }
    if (typeof window.updateHistory === "function") {
      try { window.updateHistory(); } catch (_) {}
    }
    if (typeof window.updateCostsView === "function") {
      try { window.updateCostsView(); } catch (_) {}
    }
  });

  window.renderCheerPnlTicketsModule = function (container, routeKey) {
    if (!container) return;
    var ledger = loadLedger();
    var sales = ledger.sales.filter(function (x) { return x && !x.is_test && !x.cancelled; });
    var movs = ledger.stock_movements;
    var caTtc = sales.reduce(function (a, x) { return a + Number(x && x.total_ttc ? x.total_ttc : 0); }, 0);
    var caHt = sales.reduce(function (a, x) { return a + Number(x && x.total_ht ? x.total_ht : 0); }, 0);
    var vatSum = sales.reduce(function (a, x) { return a + Number(x && x.vat ? x.vat : 0); }, 0);

    var html = sales.length
      ? sales.slice(0, 12).map(function (s) {
          return "<div style=\"padding:6px 0;border-bottom:1px solid rgba(148,163,184,0.2);display:flex;justify-content:space-between;gap:8px;\">" +
            "<span><strong>" + String(s.id || "TKT") + "</strong> • " + String(s.created_at || "") + "</span>" +
            "<span><strong>" + Number(s.total_ttc || 0).toFixed(2) + " EUR</strong></span></div>";
        }).join("")
      : "<div style=\"opacity:0.75;\">Aucune vente enregistrée.</div>";

    container.innerHTML = "<div style=\"padding:12px;\">" +
      "<div style=\"font-weight:700;margin-bottom:6px;\">Module " + String(routeKey || "pnl").toUpperCase() + " • CHEER-FLAGSHIP-01</div>" +
      "<div style=\"margin-bottom:8px;\">Tickets : <strong>" + sales.length + "</strong> • HT : <strong>" + caHt.toFixed(2) +
      " EUR</strong> • TVA : <strong>" + vatSum.toFixed(2) + " EUR</strong> • CA TTC : <strong>" + caTtc.toFixed(2) +
      " EUR</strong> • Mouvements : <strong>" + movs.length + "</strong></div>" +
      html + "</div>";
  };
})();
