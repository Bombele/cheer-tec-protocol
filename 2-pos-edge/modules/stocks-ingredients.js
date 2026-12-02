/* Module alimente : 2-pos-edge/modules/router.js, 2-pos-edge/index.html (updateStockView) et cheer_pos_ledger_v163 */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  var MAX_MOVS = 300;
  var MAX_SALES = 200;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function loadLedger() {
    var base = {
      sales: [],
      stock_movements: [],
      ingredient_movements: [],
      product_movements: [],
      pnl_entries: []
    };
    if (typeof window === "undefined" || !window.localStorage) return base;
    var parsed = null;
    try {
      parsed = safeParse(window.localStorage.getItem(LEDGER_KEY)) || safeParse(window.localStorage.getItem(LEGACY_KEY));
    } catch (_) {
      parsed = null;
    }
    if (!parsed) return base;
    return {
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      stock_movements: Array.isArray(parsed.stock_movements) ? parsed.stock_movements : [],
      ingredient_movements: Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements : [],
      product_movements: Array.isArray(parsed.product_movements) ? parsed.product_movements : [],
      pnl_entries: Array.isArray(parsed.pnl_entries) ? parsed.pnl_entries : []
    };
  }

  function saveLedger(l) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify({
        sales: Array.isArray(l.sales) ? l.sales.slice(0, MAX_SALES) : [],
        stock_movements: Array.isArray(l.stock_movements) ? l.stock_movements.slice(0, MAX_MOVS) : [],
        ingredient_movements: Array.isArray(l.ingredient_movements) ? l.ingredient_movements.slice(0, MAX_MOVS) : [],
        product_movements: Array.isArray(l.product_movements) ? l.product_movements.slice(0, MAX_MOVS) : [],
        pnl_entries: Array.isArray(l.pnl_entries) ? l.pnl_entries.slice(0, MAX_MOVS) : []
      }));
    } catch (_) {}
  }

  function buildMovementsForSale(sale, ticketId) {
    var ts = sale.created_at || sale.timestamp || new Date().toISOString();
    var items = Array.isArray(sale.items) ? sale.items : [];
    var ingRows = [];
    var prodRows = [];

    for (var i = 0; i < items.length; i += 1) {
      var it = items[i] || {};
      var qty = Math.max(1, Number(it.qty || 1));
      var prodSku = String(it.sku || it.id || "ITEM").trim();
      var prodName = String(it.name || prodSku).trim();
      var cat = String(it.cat || it.rubric || "article").trim();

      prodRows.push({
        ts: ts,
        txId: ticketId,
        ticket_id: ticketId,
        sku: prodSku,
        product_sku: prodSku,
        name: prodName,
        cat: cat,
        delta_qty: -qty,
        sold_qty: qty
      });

      var bom = Array.isArray(it.bom) ? it.bom : [];
      for (var j = 0; j < bom.length; j += 1) {
        var m = bom[j] || {};
        if (!m.sku) continue;
        var consQty = Number(m.qty || 0) * qty;
        ingRows.push({
          ts: ts,
          txId: ticketId,
          ticket_id: ticketId,
          sku: String(m.sku),
          product_sku: prodSku,
          product_name: prodName,
          ingredient_sku: String(m.sku),
          delta_qty: -consQty
        });
      }
    }

    return { ingRows: ingRows, prodRows: prodRows };
  }

  window.addEventListener("cheer:sale_validated", function (ev) {
    var det = ev && ev.detail ? ev.detail : {};
    var sale = det.sale || det;
    if (!sale || typeof sale !== "object") return;
    if (Boolean(sale.is_test || sale.isTest)) return;

    var tid = String(sale.id || sale.ticket_id || ("TKT-" + Date.now()));
    var l = loadLedger();
    var alreadyRecorded = l.sales.some(function (r) {
      return r && String(r.id || r.ticket_id || "") === tid;
    });

    var normalizedSale = Object.assign({}, sale, { id: tid, ticket_id: tid });
    if (!alreadyRecorded) {
      l.sales.unshift(normalizedSale);
      l.sales = l.sales.slice(0, MAX_SALES);
    }

    var built = buildMovementsForSale(normalizedSale, tid);
    if (built.ingRows.length > 0) {
      l.ingredient_movements = built.ingRows.concat(l.ingredient_movements).slice(0, MAX_MOVS);
      l.stock_movements = built.ingRows.concat(l.stock_movements).slice(0, MAX_MOVS);
    }
    if (built.prodRows.length > 0) {
      l.product_movements = built.prodRows.concat(l.product_movements).slice(0, MAX_MOVS);
    }

    saveLedger(l);
    if (typeof window.updateStockView === "function") {
      try { window.updateStockView(); } catch (_) {}
    }
  });

  window.renderCheerStocksIngredientsModule = function (container, routeKey) {
    if (!container) return;
    var l = loadLedger();
    var ingMovs = l.ingredient_movements;
    var prodMovs = l.product_movements;

    var prodHtml = prodMovs.length
      ? prodMovs.slice(0, 12).map(function (p) {
          return "<div style=\"padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.2);\"><strong>" +
            String(p.name || p.product_sku || "ARTICLE") + "</strong> (" + String(p.cat || "vente") + ") • <strong>-" +
            Number(p.sold_qty || Math.abs(Number(p.delta_qty || 0))).toFixed(0) + "</strong></div>";
        }).join("")
      : "<div style=\"opacity:0.75;\">Aucun article ou boisson déduit.</div>";

    var ingHtml = ingMovs.length
      ? ingMovs.slice(0, 12).map(function (m) {
          return "<div style=\"padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.2);\"><strong>" +
            String(m.ingredient_sku || m.sku || "ING") + "</strong> • " + Number(m.delta_qty || 0).toFixed(3) + "</div>";
        }).join("")
      : "<div style=\"opacity:0.75;\">Aucun mouvement d'ingrédient.</div>";

    container.innerHTML = "<div style=\"padding:12px;\">" +
      "<div style=\"font-weight:700;margin-bottom:6px;\">Stocks, Boissons & Ingrédients (" + String(routeKey || "stocks") + ")</div>" +
      "<div style=\"margin-bottom:8px;\">Articles/Boissons déduits : <strong>" + prodMovs.length + "</strong> • Mouvements ingrédients : <strong>" + ingMovs.length + "</strong></div>" +
      "<div style=\"font-weight:600;margin-top:6px;margin-bottom:4px;\">Articles & Boissons vendus</div>" + prodHtml +
      "<div style=\"font-weight:600;margin-top:10px;margin-bottom:4px;\">Ingrédients (BOM)</div>" + ingHtml +
      "</div>";
  };
})();
