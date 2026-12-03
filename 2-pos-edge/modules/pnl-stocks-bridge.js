/* Module alimente : 2-pos-edge/index.html, caisse.js, stocks-ingredients.js, pnl-tickets.js, bridge-storage-sync.js, bridge-dom-sync.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var TENANT_KEY = "lexwallet_tenant_store_v4";
  var SESSION_KEY = "lexwallet_session_v3";
  var MAX_SALES = 250;
  var MAX_EVENTS = 500;
  var syncingBridge = false;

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

  function isSessionActive() {
    if (!root) return false;
    try {
      if (root.LexWalletAuthSession && typeof root.LexWalletAuthSession.isAuthenticated === "function") {
        if (root.LexWalletAuthSession.isAuthenticated() === true) return true;
      }
    } catch (_) {}
    try {
      if (root.__LEXWALLET_ACTIVE_SESSION__ && root.__LEXWALLET_ACTIVE_SESSION__.authenticated === true) {
        return true;
      }
    } catch (_) {}
    try {
      if (typeof root.sessionState !== "undefined" && root.sessionState && root.sessionState.authenticated === true) {
        return true;
      }
    } catch (_) {}
    try {
      if (root.localStorage && typeof root.localStorage.getItem === "function") {
        var parsed = safeParse(root.localStorage.getItem(SESSION_KEY));
        if (parsed && parsed.authenticated === true) return true;
      }
    } catch (_) {}
    return false;
  }

  function defaultLedger() {
    return {
      version: "v163",
      admin: "cbltec@proton.me",
      integrity_seal: "",
      sha256_chain: [],
      sha256_chain_head: "",
      event_journal: [],
      hlc_head: "",
      sales: [],
      ingredient_movements: [],
      product_movements: [],
      stock_movements: [],
      updated_at: new Date().toISOString()
    };
  }

  function readLedger() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.getItem !== "function") return defaultLedger();
    var parsed = safeParse(storage.getItem(LEDGER_KEY));
    if (!parsed) return defaultLedger();
    var evList = Array.isArray(parsed.event_journal) ? parsed.event_journal : [];
    if (evList.length > MAX_EVENTS) {
      evList = evList.slice(evList.length - MAX_EVENTS);
    }
    return {
      version: String(parsed.version || "v163"),
      admin: String(parsed.admin || "cbltec@proton.me"),
      integrity_seal: String(parsed.integrity_seal || ""),
      sha256_chain: Array.isArray(parsed.sha256_chain) ? parsed.sha256_chain.slice(0, MAX_SALES) : [],
      sha256_chain_head: String(parsed.sha256_chain_head || ""),
      event_journal: evList,
      hlc_head: String(parsed.hlc_head || ""),
      sales: Array.isArray(parsed.sales) ? parsed.sales.slice(0, MAX_SALES) : [],
      ingredient_movements: Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements.slice(0, MAX_SALES) : [],
      product_movements: Array.isArray(parsed.product_movements) ? parsed.product_movements.slice(0, MAX_SALES) : [],
      stock_movements: Array.isArray(parsed.stock_movements) ? parsed.stock_movements.slice(0, MAX_SALES) : [],
      updated_at: String(parsed.updated_at || new Date().toISOString())
    };
  }

  function writeLedger(ledgerObj) {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.setItem !== "function") return false;
    var existing = typeof storage.getItem === "function" ? safeParse(storage.getItem(LEDGER_KEY)) : null;
    var src = ledgerObj && typeof ledgerObj === "object" ? ledgerObj : {};
    var rawEvents = Array.isArray(src.event_journal)
      ? src.event_journal
      : (Array.isArray(existing && existing.event_journal) ? existing.event_journal : []);
    if (rawEvents.length > MAX_EVENTS) {
      rawEvents = rawEvents.slice(rawEvents.length - MAX_EVENTS);
    }
    var clean = {
      version: "v163",
      admin: String(src.admin || (existing && existing.admin) || "cbltec@proton.me"),
      integrity_seal: String(src.integrity_seal || ""),
      sha256_chain: Array.isArray(src.sha256_chain) ? src.sha256_chain.slice(0, MAX_SALES) : [],
      sha256_chain_head: String(src.sha256_chain_head || ""),
      event_journal: rawEvents,
      hlc_head: String(src.hlc_head || (existing && existing.hlc_head) || ""),
      sales: Array.isArray(src.sales) ? src.sales.slice(0, MAX_SALES) : [],
      ingredient_movements: Array.isArray(src.ingredient_movements) ? src.ingredient_movements.slice(0, MAX_SALES) : [],
      product_movements: Array.isArray(src.product_movements) ? src.product_movements.slice(0, MAX_SALES) : [],
      stock_movements: Array.isArray(src.stock_movements) ? src.stock_movements.slice(0, MAX_SALES) : [],
      updated_at: new Date().toISOString()
    };
    try {
      storage.setItem(LEDGER_KEY, JSON.stringify(clean));
      return true;
    } catch (_) {
      return false;
    }
  }

  function appendStockMovements(ledger, txId, ts, normalizedItems) {
    var items = Array.isArray(normalizedItems) ? normalizedItems : [];
    for (var i = 0; i < items.length; i += 1) {
      var line = items[i] || {};
      var qty = Math.max(0, Number(line.qty || 0));
      if (qty <= 0) continue;

      ledger.product_movements.unshift({
        ticket_id: txId,
        timestamp: ts,
        sku: String(line.sku || "SKU"),
        name: String(line.name || "Article"),
        qty: qty,
        delta: -qty,
        sale_type: String(line.sale_type || "sur_place")
      });

      var recipe = line.recipe && typeof line.recipe === "object" ? line.recipe : {};
      var ingIds = Object.keys(recipe);
      for (var j = 0; j < ingIds.length; j += 1) {
        var ingId = ingIds[j];
        var perUnit = Number(recipe[ingId] || 0);
        var totalUsed = round2(perUnit * qty);
        if (totalUsed <= 0) continue;
        var mov = {
          ticket_id: txId,
          timestamp: ts,
          ingredient_id: ingId,
          sku: String(line.sku || "SKU"),
          qty_used: totalUsed,
          delta: -totalUsed
        };
        ledger.ingredient_movements.unshift(mov);
        ledger.stock_movements.unshift(mov);
      }
    }
    ledger.product_movements = ledger.product_movements.slice(0, MAX_SALES);
    ledger.ingredient_movements = ledger.ingredient_movements.slice(0, MAX_SALES);
    ledger.stock_movements = ledger.stock_movements.slice(0, MAX_SALES);
  }

  function recordSale(saleObj, itemsList) {
    if (!saleObj || typeof saleObj !== "object") return false;
    var txId = String(saleObj.id || saleObj.ticket_id || saleObj.ticketId || "").trim();
    if (!txId) return false;

    var ledger = readLedger();
    var exists = ledger.sales.some(function (s) { return s && s.id === txId; });
    if (!exists) {
      var rawTtc = saleObj.total_ttc !== undefined
        ? saleObj.total_ttc
        : (saleObj.totalTtc !== undefined ? saleObj.totalTtc : saleObj.total);
      var ttc = round2(rawTtc);
      var ht = round2(
        saleObj.total_ht !== undefined
          ? saleObj.total_ht
          : (saleObj.subtotal_ht !== undefined ? saleObj.subtotal_ht : (ttc > 0 ? ttc / 1.12 : 0))
      );
      var vat = round2(
        saleObj.vat !== undefined
          ? saleObj.vat
          : (saleObj.vat_amount !== undefined ? saleObj.vat_amount : (saleObj.tax !== undefined ? saleObj.tax : Math.max(0, ttc - ht)))
      );
      var cogs = round2(
        saleObj.cogs !== undefined
          ? saleObj.cogs
          : (saleObj.cogs_total !== undefined ? saleObj.cogs_total : 0)
      );
      var ts = String(saleObj.timestamp || saleObj.created_at || new Date().toISOString());
      var rawItems = Array.isArray(itemsList)
        ? itemsList
        : (Array.isArray(saleObj.items) ? saleObj.items : []);
      var safeItems = rawItems.slice(0, 100);

      ledger.sales.unshift({
        id: txId,
        date: String(saleObj.date || ts.slice(0, 10)),
        timestamp: ts,
        total_ht: ht,
        vat: vat,
        total_ttc: ttc,
        cogs: cogs,
        gross_margin: round2(ht - cogs),
        qr_payload: String(saleObj.qrPayload || saleObj.qr_payload || ""),
        items: safeItems
      });
      ledger.sales = ledger.sales.slice(0, MAX_SALES);
      appendStockMovements(ledger, txId, ts, safeItems);
      writeLedger(ledger);
    }
    syncViews();
    return true;
  }

  function syncViews() {
    if (syncingBridge || typeof root === "undefined" || !isSessionActive()) return;
    syncingBridge = true;
    try {
      var fns = ["updatePnL", "updateStockView", "updateHistory", "updateCostsView"];
      for (var i = 0; i < fns.length; i += 1) {
        var fn = root[fns[i]];
        if (typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
      }
      if (root.CheerPnlTicketsModule && typeof root.CheerPnlTicketsModule.refreshNow === "function") {
        try { root.CheerPnlTicketsModule.refreshNow(); } catch (_) {}
      }
      if (root.CheerStocksIngredientsModule && typeof root.CheerStocksIngredientsModule.refreshNow === "function") {
        try { root.CheerStocksIngredientsModule.refreshNow(); } catch (_) {}
      }
    } finally {
      syncingBridge = false;
    }
  }

  var bridgeApi = Object.freeze({
    ledgerKey: LEDGER_KEY,
    tenantKey: TENANT_KEY,
    readLedger: readLedger,
    writeLedger: writeLedger,
    recordSale: recordSale,
    syncAll: syncViews
  });

  if (root) {
    root.CheerPosBridgeState = bridgeApi;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerPosBridgeState = bridgeApi;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function (ev) {
        var detail = ev && ev.detail ? ev.detail : {};
        if (detail.sale) {
          recordSale(detail.sale, detail.items);
        } else {
          syncViews();
        }
      }, { passive: true });
    }
  }
})();
