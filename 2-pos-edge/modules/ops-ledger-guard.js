/* Module alimente : 2-pos-edge/index.html, caisse.js, holding-fiscal-guard.js, cheer_pos_ledger_v163 et lexwallet_tenant_store_v4 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var HOLDING_ADMIN = "cbltec@proton.me";
  var MAX_AUDIT = 120;
  var sealing = false;
  var auditTrail = [];

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function fnv1aHex(str) {
    var s = String(str || "");
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ("00000000" + (h >>> 0).toString(16)).slice(-8);
  }

  function readLedgerSafe() {
    if (typeof window === "undefined" || !window.localStorage) {
      return { version: "v163", sales: [] };
    }
    try {
      if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.readLedger === "function") {
        return window.CheerPosBridgeState.readLedger();
      }
    } catch (_) {}
    var parsed = safeParse(window.localStorage.getItem(LEDGER_KEY));
    return parsed && typeof parsed === "object" ? parsed : { version: "v163", sales: [] };
  }

  function computeLedgerSeal(ledger) {
    var sales = Array.isArray(ledger && ledger.sales) ? ledger.sales : [];
    var compact = sales.slice(0, 250).map(function (tx) {
      return [
        String((tx && (tx.id || tx.ticket_id)) || ""),
        String((tx && tx.timestamp) || ""),
        String((tx && (tx.total_ttc !== undefined ? tx.total_ttc : tx.totalTtc)) || "0")
      ].join(":");
    }).join("|");
    return fnv1aHex(HOLDING_ADMIN + "|" + sales.length + "|" + compact);
  }

  function sealLedgerNow() {
    if (sealing || typeof window === "undefined") return null;
    sealing = true;
    try {
      var ledger = readLedgerSafe();
      var seal = computeLedgerSeal(ledger);
      var salesCount = Array.isArray(ledger.sales) ? ledger.sales.length : 0;

      if (window.localStorage) {
        ledger.integrity_seal = seal;
        ledger.admin = HOLDING_ADMIN;
        ledger.updated_at = new Date().toISOString();
        try {
          window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
        } catch (_) {}
      }

      var entry = {
        ts: new Date().toISOString(),
        admin: HOLDING_ADMIN,
        sales_count: salesCount,
        seal: seal
      };
      auditTrail.unshift(entry);
      if (auditTrail.length > MAX_AUDIT) {
        auditTrail.length = MAX_AUDIT;
      }
      return entry;
    } finally {
      sealing = false;
    }
  }

  function verifyLedgerIntegrity() {
    var ledger = readLedgerSafe();
    var computed = computeLedgerSeal(ledger);
    var stored = String(ledger.integrity_seal || "");
    return {
      ok: Boolean(stored && stored === computed),
      storedSeal: stored,
      computedSeal: computed,
      salesCount: Array.isArray(ledger.sales) ? ledger.sales.length : 0
    };
  }

  window.CheerOpsLedgerGuard = Object.freeze({
    adminEmail: HOLDING_ADMIN,
    sealNow: sealLedgerNow,
    verifyLedger: verifyLedgerIntegrity,
    getAuditTrail: function () { return auditTrail.slice(); }
  });

  window.addEventListener("cheer:sale_validated", function () {
    sealLedgerNow();
  }, { passive: true });
})();
