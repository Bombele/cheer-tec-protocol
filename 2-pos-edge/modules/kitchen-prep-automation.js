/* Module alimente : 2-pos-edge/index.html (recettes, stocks, lots, iotSensors), caisse.js et stocks-ingredients.js */
(function () {
  "use strict";

  var MAX_QUEUE_ITEMS = 120;
  var PREP_STORAGE_KEY = "cheer_kitchen_prep_queue_v1";

  var STATION_CADENCE_SEC = Object.freeze({
    "GRILL-CHAUD": 180,
    "CHEESE-WINDOW": 120,
    "BAR-BOISSONS": 60,
    "EMBALLAGE-EXPEDITION": 75
  });

  function safeParseArray(raw) {
    if (!raw || typeof raw !== "string") return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function resolveStation(item, saleMode) {
    var mode = saleMode === "emporter" ? "emporter" : "sur_place";
    if (mode === "emporter") {
      return "EMBALLAGE-EXPEDITION";
    }
    var group = String((item && item.baseGroup) || "").toLowerCase();
    var sku = String((item && item.sku) || "").toUpperCase();
    if (group.indexOf("boisson") !== -1 || group.indexOf("vin") !== -1 || sku.indexOf("BEV-") === 0 || sku.indexOf("SPIRIT-") === 0) {
      return "BAR-BOISSONS";
    }
    if (sku.indexOf("CHEESE-") === 0 || group.indexOf("cheese") !== -1) {
      return "CHEESE-WINDOW";
    }
    return "GRILL-CHAUD";
  }

  function estimatePrepSeconds(items, saleMode) {
    var list = Array.isArray(items) ? items : [];
    var mode = saleMode === "emporter" ? "emporter" : "sur_place";
    var totalSec = 0;
    for (var i = 0; i < list.length; i += 1) {
      var it = list[i] || {};
      var qty = Math.max(1, parseInt(it.qty, 10) || 1);
      var st = resolveStation(it, mode);
      var baseSec = STATION_CADENCE_SEC[st] || 120;
      totalSec += baseSec + Math.max(0, qty - 1) * Math.round(baseSec * 0.45);
    }
    if (mode === "emporter") {
      totalSec += 30;
    }
    return totalSec;
  }

  function inspectRecipeLots(items) {
    var list = Array.isArray(items) ? items : [];
    var ingredients = [];
    try {
      if (typeof window.getActiveTenant === "function") {
        var t = window.getActiveTenant();
        if (t && Array.isArray(t.ingredients)) {
          ingredients = t.ingredients;
        }
      }
    } catch (_) {}

    var ingMap = {};
    for (var i = 0; i < ingredients.length; i += 1) {
      var ing = ingredients[i];
      if (ing && ing.id) {
        ingMap[ing.id] = ing;
      }
    }

    var alerts = [];
    for (var j = 0; j < list.length; j += 1) {
      var item = list[j] || {};
      var qty = Math.max(1, parseInt(item.qty, 10) || 1);
      var recipe = item.recipe && typeof item.recipe === "object" ? item.recipe : {};
      var keys = Object.keys(recipe);
      for (var k = 0; k < keys.length; k += 1) {
        var ingId = keys[k];
        var needQty = (Number(recipe[ingId]) || 0) * qty;
        var found = ingMap[ingId];
        var availQty = found ? (Number(found.initialQty || 0) - Number(found.wasteQty || 0)) : 0;
        if (!found || availQty < needQty) {
          alerts.push({
            sku: item.sku || "ITEM",
            ingredientId: ingId,
            lot: found ? (found.lot || "SANS-LOT") : "MANQUANT",
            required: needQty,
            available: Math.max(0, availQty)
          });
        }
      }
    }
    return alerts;
  }

  function loadPrepQueue() {
    if (typeof window === "undefined" || !window.localStorage) return [];
    try {
      return safeParseArray(window.localStorage.getItem(PREP_STORAGE_KEY)).slice(0, MAX_QUEUE_ITEMS);
    } catch (_) {
      return [];
    }
  }

  function savePrepQueue(queue) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      var bounded = (Array.isArray(queue) ? queue : []).slice(0, MAX_QUEUE_ITEMS);
      window.localStorage.setItem(PREP_STORAGE_KEY, JSON.stringify(bounded));
    } catch (_) {}
  }

  function enqueueSalePreparation(salePayload) {
    var payload = salePayload && typeof salePayload === "object" ? salePayload : {};
    var sale = payload.sale && typeof payload.sale === "object" ? payload.sale : payload;
    var items = Array.isArray(payload.items) ? payload.items : (Array.isArray(sale.items) ? sale.items : []);
    var mode = sale.sale_type === "emporter" || sale.saleMode === "emporter" ? "emporter" : "sur_place";

    var tickets = items.map(function (it, idx) {
      return {
        lineId: idx + 1,
        sku: it.sku || "SKU",
        name: it.name || "Article",
        qty: Math.max(1, parseInt(it.qty, 10) || 1),
        station: resolveStation(it, mode),
        status: "EN_PREPARATION"
      };
    });

    var lotAlerts = inspectRecipeLots(items);
    var prepSec = estimatePrepSeconds(items, mode);
    var entry = {
      orderId: sale.id || sale.ticketId || ("KDS-" + Date.now()),
      saleMode: mode,
      createdAt: new Date().toISOString(),
      estimatedSeconds: prepSec,
      lotAlerts: lotAlerts,
      status: lotAlerts.length > 0 ? "ALERTE_LOT_STOCK" : "PRETE_A_LANCER",
      stations: tickets
    };

    var queue = loadPrepQueue();
    queue.unshift(entry);
    queue = queue.slice(0, MAX_QUEUE_ITEMS);
    savePrepQueue(queue);

    if (typeof window.dispatchEvent === "function" && typeof window.CustomEvent === "function") {
      try {
        window.dispatchEvent(new window.CustomEvent("cheer:kitchen:order-queued", { detail: entry }));
      } catch (_) {}
    }

    return entry;
  }

  function advanceOrderStatus(orderId, nextStatus) {
    var allowed = { "EN_PREPARATION": 1, "PRETE_A_LANCER": 1, "PRET_SERVICE": 1, "SERVI": 1 };
    var targetStatus = allowed[nextStatus] ? nextStatus : "PRET_SERVICE";
    var queue = loadPrepQueue();
    var updated = false;
    for (var i = 0; i < queue.length; i += 1) {
      if (queue[i] && queue[i].orderId === orderId) {
        queue[i].status = targetStatus;
        queue[i].updatedAt = new Date().toISOString();
        updated = true;
        break;
      }
    }
    if (updated) {
      savePrepQueue(queue);
    }
    return updated;
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("cheer:sale_validated", function (ev) {
      enqueueSalePreparation((ev && ev.detail) || {});
    }, { passive: true });
  }

  window.CheerKitchenPrep = Object.freeze({
    resolveStation: resolveStation,
    estimatePrepSeconds: estimatePrepSeconds,
    inspectRecipeLots: inspectRecipeLots,
    enqueueSale: enqueueSalePreparation,
    advanceOrderStatus: advanceOrderStatus,
    getQueue: loadPrepQueue
  });
})();
