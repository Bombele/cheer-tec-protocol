/* Module alimente : 2-pos-edge/index.html, 2-pos-edge/modules/router.js et cheer_pos_ledger_v163 */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  var MAX_RECORDS = 250;
  var sealing = false;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function finiteOrZero(val) {
    var n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function sanitizeSales(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_RECORDS; i += 1) {
      var item = arr[i];
      if (!item || typeof item !== "object") continue;
      var id = String(item.id || item.ticket_id || item.txId || "").trim();
      if (!id || seen[id]) continue;
      seen[id] = true;
      var ttc = finiteOrZero(item.total_ttc !== undefined ? item.total_ttc : item.totalTtc);
      var ht = finiteOrZero(item.total_ht !== undefined ? item.total_ht : (item.netHt !== undefined ? item.netHt : (ttc / 1.12)));
      var vat = finiteOrZero(item.vat !== undefined ? item.vat : (item.vatAmount !== undefined ? item.vatAmount : Math.max(0, ttc - ht)));
      var cogs = finiteOrZero(item.cogs !== undefined ? item.cogs : item.cogsTotal);
      out.push(Object.assign({}, item, {
        id: id,
        ticket_id: id,
        total_ht: Number(ht.toFixed(2)),
        vat: Number(vat.toFixed(2)),
        total_ttc: Number(ttc.toFixed(2)),
        cogs: Number(cogs.toFixed(2)),
        is_test: Boolean(item.is_test || item.isTest),
        cancelled: Boolean(item.cancelled)
      }));
    }
    return out;
  }

  function sanitizeMovements(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_RECORDS; i += 1) {
      var m = arr[i];
      if (!m || typeof m !== "object") continue;
      var sku = String(m.sku || m.ingredient_sku || m.product_sku || "").trim();
      var txId = String(m.txId || m.ticket_id || "").trim();
      var delta = finiteOrZero(m.delta_qty);
      if (!sku || delta === 0) continue;
      var sig = txId + "|" + sku + "|" + String(m.name || "") + "|" + delta.toFixed(4);
      if (seen[sig]) continue;
      seen[sig] = true;
      out.push(Object.assign({}, m, {
        sku: sku,
        delta_qty: Number(delta.toFixed(4))
      }));
    }
    return out;
  }

  function sanitizePnl(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_RECORDS; i += 1) {
      var p = arr[i];
      if (!p || typeof p !== "object") continue;
      var txId = String(p.txId || p.ticket_id || p.id || "").trim();
      if (!txId || seen[txId]) continue;
      seen[txId] = true;
      out.push({
        txId: txId,
        date: String(p.date || new Date().toISOString().slice(0, 10)),
        revenue_ttc: Number(finiteOrZero(p.revenue_ttc !== undefined ? p.revenue_ttc : p.total_ttc).toFixed(2)),
        revenue_ht: Number(finiteOrZero(p.revenue_ht !== undefined ? p.revenue_ht : p.total_ht).toFixed(2)),
        vat_amount: Number(finiteOrZero(p.vat_amount !== undefined ? p.vat_amount : p.vat).toFixed(2)),
        cogs: Number(finiteOrZero(p.cogs).toFixed(2)),
        ts: String(p.ts || p.created_at || new Date().toISOString())
      });
    }
    return out;
  }

  function sealLedger() {
    if (sealing) return null;
    if (typeof window === "undefined" || !window.localStorage) return null;
    sealing = true;
    try {
      var raw = safeParse(window.localStorage.getItem(LEDGER_KEY)) || safeParse(window.localStorage.getItem(LEGACY_KEY)) || {};
      var sealed = {
        sales: sanitizeSales(raw.sales),
        stock_movements: sanitizeMovements(raw.stock_movements),
        ingredient_movements: sanitizeMovements(raw.ingredient_movements),
        product_movements: sanitizeMovements(raw.product_movements),
        pnl_entries: sanitizePnl(raw.pnl_entries)
      };
      window.localStorage.setItem(LEDGER_KEY, JSON.stringify(sealed));
      window.__CHEER_LEDGER_V163__ = sealed;
      return sealed;
    } catch (_) {
      return null;
    } finally {
      sealing = false;
    }
  }

  window.CheerOpsLedgerGuard = Object.freeze({
    sealNow: sealLedger
  });

  sealLedger();

  window.addEventListener("cheer:sale_validated", function () {
    sealLedger();
  }, { passive: true });
})();
