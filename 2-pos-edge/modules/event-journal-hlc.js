/* Module alimente : 2-pos-edge/index.html, pnl-stocks-bridge.js, ops-ledger-guard.js, ledger-idb-archive.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var HOLDING_ADMIN = "cbltec@proton.me";
  var NODE_ID = "pos-edge-node-1";
  var MAX_EVENTS = 500;
  var appending = false;

  var hlcState = {
    physicalMs: 0,
    logicalCounter: 0
  };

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

  function nextHlc(remoteClock) {
    var nowMs = Date.now();
    var remMs = remoteClock && Number.isFinite(Number(remoteClock.physicalMs)) ? Number(remoteClock.physicalMs) : 0;
    var remCnt = remoteClock && Number.isFinite(Number(remoteClock.logicalCounter)) ? Number(remoteClock.logicalCounter) : 0;

    var prevMs = hlcState.physicalMs;
    var nextMs = Math.max(nowMs, prevMs, remMs);

    if (nextMs === prevMs && nextMs === remMs) {
      hlcState.logicalCounter = Math.max(hlcState.logicalCounter, remCnt) + 1;
    } else if (nextMs === prevMs) {
      hlcState.logicalCounter += 1;
    } else if (nextMs === remMs) {
      hlcState.logicalCounter = remCnt + 1;
    } else {
      hlcState.logicalCounter = 0;
    }

    hlcState.physicalMs = nextMs;
    return {
      physicalMs: hlcState.physicalMs,
      logicalCounter: hlcState.logicalCounter,
      nodeId: NODE_ID,
      hlc: hlcState.physicalMs + ":" + String(hlcState.logicalCounter).padStart(4, "0") + ":" + NODE_ID
    };
  }

  function readLedger() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (root && root.CheerPosBridgeState && typeof root.CheerPosBridgeState.readLedger === "function") {
      try {
        var bLedger = root.CheerPosBridgeState.readLedger();
        if (bLedger && typeof bLedger === "object") {
          var raw = storage && typeof storage.getItem === "function" ? safeParse(storage.getItem(LEDGER_KEY)) : null;
          bLedger.event_journal = Array.isArray(raw && raw.event_journal)
            ? raw.event_journal
            : (Array.isArray(bLedger.event_journal) ? bLedger.event_journal : []);
          return bLedger;
        }
      } catch (_) {}
    }
    if (!storage || typeof storage.getItem !== "function") {
      return { version: "v163", admin: HOLDING_ADMIN, sales: [], event_journal: [] };
    }
    var parsed = safeParse(storage.getItem(LEDGER_KEY));
    if (!parsed) {
      return { version: "v163", admin: HOLDING_ADMIN, sales: [], event_journal: [] };
    }
    if (!Array.isArray(parsed.event_journal)) {
      parsed.event_journal = [];
    }
    return parsed;
  }

  function writeLedger(ledger) {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      storage.setItem(LEDGER_KEY, JSON.stringify(ledger));
      return true;
    } catch (_) {
      return false;
    }
  }

  function appendEvent(eventType, payload, customEventId, remoteClock) {
    if (appending) {
      return { ok: false, skipped: "append_in_progress" };
    }
    appending = true;
    try {
      var typeStr = String(eventType || "DOMAIN_EVENT").trim();
      var ledger = readLedger();
      var journal = Array.isArray(ledger.event_journal) ? ledger.event_journal : [];
      var clock = nextHlc(remoteClock);
      var evId = String(customEventId || ("EVT-" + clock.physicalMs + "-" + clock.logicalCounter + "-" + typeStr)).trim();

      var duplicate = journal.some(function (item) {
        return item && item.event_id === evId;
      });
      if (duplicate) {
        return { ok: true, deduplicated: true, event_id: evId, hlc: clock.hlc };
      }

      var entry = {
        event_id: evId,
        event_type: typeStr,
        admin: HOLDING_ADMIN,
        hlc: clock.hlc,
        clock: clock,
        recorded_at: new Date(clock.physicalMs).toISOString(),
        payload: payload && typeof payload === "object" ? payload : {}
      };

      journal.push(entry);
      if (journal.length > MAX_EVENTS) {
        journal = journal.slice(journal.length - MAX_EVENTS);
      }

      ledger.admin = HOLDING_ADMIN;
      ledger.event_journal = journal;
      ledger.hlc_head = clock.hlc;
      ledger.updated_at = new Date().toISOString();
      writeLedger(ledger);

      return {
        ok: true,
        deduplicated: false,
        event_id: evId,
        hlc: clock.hlc,
        journalLength: journal.length
      };
    } finally {
      appending = false;
    }
  }

  function getEvents() {
    var ledger = readLedger();
    return Array.isArray(ledger.event_journal) ? ledger.event_journal.slice() : [];
  }

  function getHeadClock() {
    return {
      physicalMs: hlcState.physicalMs,
      logicalCounter: hlcState.logicalCounter,
      nodeId: NODE_ID,
      hlc: hlcState.physicalMs + ":" + String(hlcState.logicalCounter).padStart(4, "0") + ":" + NODE_ID
    };
  }

  function exportDeltaSince(afterHlc) {
    var threshold = String(afterHlc || "");
    var events = getEvents();
    if (!threshold) return events;
    return events.filter(function (ev) {
      return ev && String(ev.hlc || "") > threshold;
    });
  }

  var journalApi = Object.freeze({
    nodeId: NODE_ID,
    appendEvent: appendEvent,
    getEvents: getEvents,
    getHeadClock: getHeadClock,
    exportDeltaSince: exportDeltaSince
  });

  if (root) {
    root.CheerEventJournalHlc = journalApi;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerEventJournalHlc = journalApi;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function (ev) {
        var detail = ev && ev.detail ? ev.detail : {};
        var sale = detail.sale && typeof detail.sale === "object" ? detail.sale : {};
        var txId = String(sale.id || sale.ticket_id || "").trim();
        var evId = txId ? ("SALE-" + txId) : "";
        appendEvent("SALE_CREATED", {
          sale_id: txId || null,
          total_ttc: sale.total_ttc !== undefined ? sale.total_ttc : sale.totalTtc || 0,
          items_count: Array.isArray(detail.items) ? detail.items.length : 0
        }, evId);
      }, { passive: true });
    }
  }
})();
