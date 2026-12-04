/* Module alimente : 2-pos-edge/index.html, caisse.js, pnl-stocks-bridge.js, stocks-ingredients.js et nav-sync.js */
(function () {
  "use strict";

  var PREP_KEY = "cheer_kitchen_prep_v1";
  var SESSION_KEY = "lexwallet_session_v3";
  var MAX_QUEUE = 150;
  var STAGES = Object.freeze(["en_attente", "en_preparation", "pret"]);
  var refreshingKitchen = false;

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

  function hasActiveSession() {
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

  function readQueue() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.getItem !== "function") return [];
    var parsed = safeParse(storage.getItem(PREP_KEY));
    if (!parsed || !Array.isArray(parsed.tickets)) return [];
    return parsed.tickets.slice(0, MAX_QUEUE);
  }

  function writeQueue(tickets) {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.setItem !== "function") return false;
    var bounded = Array.isArray(tickets) ? tickets.slice(0, MAX_QUEUE) : [];
    try {
      storage.setItem(PREP_KEY, JSON.stringify({
        version: "v1",
        updated_at: new Date().toISOString(),
        tickets: bounded
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function inferStation(item) {
    var sku = String((item && item.sku) || "").toUpperCase();
    var name = String((item && item.name) || "").toLowerCase();
    if (sku.indexOf("BOISSON") === 0 || sku.indexOf("VIN") === 0 || name.indexOf("vin") !== -1 || name.indexOf("boisson") !== -1) {
      return "bar_comptoir";
    }
    return "grill_cheese";
  }

  function enqueueSale(salePayload, itemsList) {
    if (!hasActiveSession()) return null;
    var src = salePayload && typeof salePayload === "object" ? salePayload : {};
    var ticketId = String(src.ticketId || src.ticket_id || src.id || "").trim();
    if (!ticketId) return null;

    var current = readQueue();
    for (var i = 0; i < current.length; i += 1) {
      if (current[i] && current[i].ticketId === ticketId) {
        return current[i];
      }
    }

    var rawItems = Array.isArray(itemsList)
      ? itemsList
      : (Array.isArray(src.items) ? src.items : []);
    var prepItems = [];
    for (var j = 0; j < rawItems.length && j < 50; j += 1) {
      var it = rawItems[j] || {};
      var qty = Math.max(1, Number(it.qty || 1));
      prepItems.push({
        sku: String(it.sku || "ITEM"),
        name: String(it.name || "Article"),
        qty: qty,
        station: inferStation(it),
        recipe: it.recipe && typeof it.recipe === "object" ? it.recipe : {}
      });
    }

    var ticket = {
      ticketId: ticketId,
      stage: STAGES[0],
      created_at: String(src.timestamp || src.created_at || new Date().toISOString()),
      items: prepItems
    };

    current.unshift(ticket);
    writeQueue(current);
    refreshKitchenView();
    return ticket;
  }

  function advanceStage(ticketId) {
    if (!hasActiveSession()) return null;
    var id = String(ticketId || "").trim();
    if (!id) return null;
    var current = readQueue();
    var updated = null;
    for (var i = 0; i < current.length; i += 1) {
      if (current[i] && current[i].ticketId === id) {
        var idx = STAGES.indexOf(current[i].stage);
        var nextIdx = idx >= 0 && idx < STAGES.length - 1 ? idx + 1 : STAGES.length - 1;
        current[i].stage = STAGES[nextIdx];
        current[i].updated_at = new Date().toISOString();
        updated = current[i];
        break;
      }
    }
    if (updated) {
      writeQueue(current);
      refreshKitchenView();
    }
    return updated;
  }

  function refreshKitchenView() {
    if (refreshingKitchen) return readQueue();
    refreshingKitchen = true;
    try {
      var queue = readQueue();
      if (root && typeof root.renderKitchenPrep === "function") {
        try { root.renderKitchenPrep(queue); } catch (_) {}
      }
      if (root && typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") {
        try {
          root.dispatchEvent(new root.CustomEvent("cheer:kitchen:updated", {
            detail: { tickets: queue, count: queue.length }
          }));
        } catch (_) {}
      }
      return queue;
    } finally {
      refreshingKitchen = false;
    }
  }

  var api = Object.freeze({
    STAGES: STAGES,
    getQueue: readQueue,
    enqueueSale: enqueueSale,
    advanceStage: advanceStage,
    refreshNow: refreshKitchenView
  });

  if (root) {
    root.CheerKitchenPrepModule = api;
    root.LexWalletModules = root.LexWalletModules || {};
    root.LexWalletModules.kitchenPrep = api;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerKitchenPrepModule = api;
      root.window.LexWalletModules = root.window.LexWalletModules || {};
      root.window.LexWalletModules.kitchenPrep = api;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function (ev) {
        var detail = ev && ev.detail ? ev.detail : {};
        var saleObj = detail.sale || detail;
        enqueueSale(saleObj, detail.items || saleObj.items);
      }, { passive: true });
    }
  }
})();
