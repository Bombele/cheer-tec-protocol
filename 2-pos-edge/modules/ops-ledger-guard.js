/* Module alimente : 2-pos-edge/index.html, caisse.js, holding-fiscal-guard.js, cheer_pos_ledger_v163 et lexwallet_tenant_store_v4 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var HOLDING_ADMIN = "cbltec@proton.me";
  var GENESIS_HASH = "GENESIS_CBLTEC_V163_SHA256";
  var MAX_AUDIT = 120;
  var MAX_CHAIN = 250;
  var sealing = false;
  var auditTrail = [];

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

  function rotr(n, b) {
    return (n >>> b) | (n << (32 - b));
  }

  function sha256SyncHex(asciiOrUtf8Str) {
    var bytes = [];
    for (var i = 0; i < asciiOrUtf8Str.length; i += 1) {
      var code = asciiOrUtf8Str.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }

    var k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    var h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) {
      bytes.push(0);
    }

    var hiBits = Math.floor(bitLen / 0x100000000);
    var loBits = bitLen >>> 0;
    bytes.push(
      (hiBits >>> 24) & 0xff, (hiBits >>> 16) & 0xff, (hiBits >>> 8) & 0xff, hiBits & 0xff,
      (loBits >>> 24) & 0xff, (loBits >>> 16) & 0xff, (loBits >>> 8) & 0xff, loBits & 0xff
    );

    var w = new Array(64);
    for (var offset = 0; offset < bytes.length; offset += 64) {
      for (var j = 0; j < 16; j += 1) {
        var idx = offset + j * 4;
        w[j] = ((bytes[idx] << 24) | (bytes[idx + 1] << 16) | (bytes[idx + 2] << 8) | bytes[idx + 3]) >>> 0;
      }
      for (var t = 16; t < 64; t += 1) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (((w[t - 16] + s0) >>> 0) + ((w[t - 7] + s1) >>> 0)) >>> 0;
      }

      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (var r = 0; r < 64; r += 1) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (((((hh + S1) >>> 0) + ch) >>> 0) + k[r] + w[r]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;

        hh = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h[0] = (h[0] + a) >>> 0;
      h[1] = (h[1] + b) >>> 0;
      h[2] = (h[2] + c) >>> 0;
      h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0;
      h[5] = (h[5] + f) >>> 0;
      h[6] = (h[6] + g) >>> 0;
      h[7] = (h[7] + hh) >>> 0;
    }

    var hex = "";
    for (var m = 0; m < 8; m += 1) {
      hex += ("00000000" + (h[m] >>> 0).toString(16)).slice(-8);
    }
    return hex;
  }

  function getSubtleCrypto() {
    if (root && root.crypto && root.crypto.subtle && typeof root.crypto.subtle.digest === "function") {
      return root.crypto.subtle;
    }
    return null;
  }

  function digestUtf8Async(payload) {
    var subtle = getSubtleCrypto();
    var str = String(payload || "");
    if (!subtle || typeof TextEncoder === "undefined") {
      return Promise.resolve(sha256SyncHex(str));
    }
    var encoded = new TextEncoder().encode(str);
    return subtle.digest("SHA-256", encoded).then(function (buf) {
      var view = new Uint8Array(buf);
      var out = "";
      for (var i = 0; i < view.length; i += 1) {
        out += ("00" + view[i].toString(16)).slice(-2);
      }
      return out;
    }).catch(function () {
      return sha256SyncHex(str);
    });
  }

  function readLedgerSafe() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.getItem !== "function") {
      return { version: "v163", admin: HOLDING_ADMIN, integrity_seal: "", sha256_chain: [], sales: [] };
    }
    try {
      if (root.CheerPosBridgeState && typeof root.CheerPosBridgeState.readLedger === "function") {
        return root.CheerPosBridgeState.readLedger();
      }
    } catch (_) {}
    var parsed = safeParse(storage.getItem(LEDGER_KEY));
    return parsed && typeof parsed === "object"
      ? parsed
      : { version: "v163", admin: HOLDING_ADMIN, integrity_seal: "", sha256_chain: [], sales: [] };
  }

  function writeLedgerSafe(ledger) {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      if (root.CheerPosBridgeState && typeof root.CheerPosBridgeState.writeLedger === "function") {
        return Boolean(root.CheerPosBridgeState.writeLedger(ledger));
      }
    } catch (_) {}
    try {
      storage.setItem(LEDGER_KEY, JSON.stringify(ledger));
      return true;
    } catch (_) {
      return false;
    }
  }

  function buildCanonicalSalesList(ledger) {
    var sales = Array.isArray(ledger && ledger.sales) ? ledger.sales : [];
    return sales.slice(0, MAX_CHAIN).map(function (tx, idx) {
      var id = String((tx && (tx.id || tx.ticket_id)) || "");
      var ts = String((tx && (tx.timestamp || tx.date)) || "");
      var ttc = Number((tx && (tx.total_ttc !== undefined ? tx.total_ttc : tx.totalTtc)) || 0).toFixed(2);
      var ht = Number((tx && (tx.total_ht !== undefined ? tx.total_ht : tx.subtotal_ht)) || 0).toFixed(2);
      var vat = Number((tx && (tx.vat !== undefined ? tx.vat : tx.vat_amount)) || 0).toFixed(2);
      var cogs = Number((tx && (tx.cogs !== undefined ? tx.cogs : tx.cogs_total)) || 0).toFixed(2);
      return {
        index: idx,
        txId: id,
        timestamp: ts,
        ttc: ttc,
        ht: ht,
        vat: vat,
        cogs: cogs,
        canonical: [idx, id, ts, ttc, ht, vat, cogs, HOLDING_ADMIN].join("|")
      };
    });
  }

  function buildSha256ChainSync(ledger) {
    var rows = buildCanonicalSalesList(ledger);
    var prevHash = GENESIS_HASH;
    var chain = [];
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i];
      var blockHash = sha256SyncHex(prevHash + "::" + r.canonical);
      chain.push({
        index: r.index,
        txId: r.txId,
        timestamp: r.timestamp,
        ttc: r.ttc,
        admin: HOLDING_ADMIN,
        prev_hash: prevHash,
        block_hash: blockHash
      });
      prevHash = blockHash;
    }
    return {
      chain: chain,
      head: prevHash
    };
  }

  function buildSha256ChainAsync(ledger) {
    var rows = buildCanonicalSalesList(ledger);
    var prevHash = GENESIS_HASH;
    var chain = [];
    var step = Promise.resolve();

    rows.forEach(function (r) {
      step = step.then(function () {
        return digestUtf8Async(prevHash + "::" + r.canonical).then(function (blockHash) {
          chain.push({
            index: r.index,
            txId: r.txId,
            timestamp: r.timestamp,
            ttc: r.ttc,
            admin: HOLDING_ADMIN,
            prev_hash: prevHash,
            block_hash: blockHash
          });
          prevHash = blockHash;
        });
      });
    });

    return step.then(function () {
      return {
        chain: chain,
        head: prevHash
      };
    });
  }

  function computeLedgerSeal(ledger) {
    var built = buildSha256ChainSync(ledger);
    var count = Array.isArray(ledger && ledger.sales) ? ledger.sales.length : 0;
    return sha256SyncHex(HOLDING_ADMIN + "|" + count + "|" + built.head);
  }

  function sealLedgerNow() {
    if (sealing || typeof root === "undefined") return null;
    sealing = true;
    try {
      var ledger = readLedgerSafe();
      var built = buildSha256ChainSync(ledger);
      var seal = computeLedgerSeal(ledger);
      var salesCount = Array.isArray(ledger.sales) ? ledger.sales.length : 0;

      ledger.admin = HOLDING_ADMIN;
      ledger.integrity_seal = seal;
      ledger.sha256_chain = built.chain;
      ledger.sha256_chain_head = built.head;
      ledger.updated_at = new Date().toISOString();
      writeLedgerSafe(ledger);

      buildSha256ChainAsync(readLedgerSafe()).then(function (asyncBuilt) {
        var latest = readLedgerSafe();
        latest.admin = HOLDING_ADMIN;
        latest.sha256_chain = asyncBuilt.chain;
        latest.sha256_chain_head = asyncBuilt.head;
        writeLedgerSafe(latest);
      }).catch(function () {});

      var entry = {
        ts: new Date().toISOString(),
        admin: HOLDING_ADMIN,
        sales_count: salesCount,
        seal: seal,
        chain_head: built.head,
        algorithm: "SHA-256"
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

  function verifyChainStructure(ledger, expectedChain) {
    var storedChain = Array.isArray(ledger && ledger.sha256_chain) ? ledger.sha256_chain : [];
    var expected = Array.isArray(expectedChain) ? expectedChain : [];
    if (storedChain.length !== expected.length) return false;
    for (var i = 0; i < expected.length; i += 1) {
      var a = storedChain[i];
      var b = expected[i];
      if (!a || !b) return false;
      if (a.index !== b.index || a.txId !== b.txId || a.ttc !== b.ttc || a.prev_hash !== b.prev_hash || a.block_hash !== b.block_hash) {
        return false;
      }
    }
    return true;
  }

  function verifyLedgerIntegrity() {
    var ledger = readLedgerSafe();
    var built = buildSha256ChainSync(ledger);
    var computed = computeLedgerSeal(ledger);
    var stored = String(ledger.integrity_seal || "");
    var chainOk = verifyChainStructure(ledger, built.chain);
    var sealOk = Boolean(stored && stored === computed && chainOk);
    return {
      ok: sealOk,
      storedSeal: stored,
      computedSeal: computed,
      chainValid: chainOk,
      chainHead: built.head,
      chainLength: built.chain.length,
      salesCount: Array.isArray(ledger.sales) ? ledger.sales.length : 0
    };
  }

  function verifyChainAsync() {
    var ledger = readLedgerSafe();
    return buildSha256ChainAsync(ledger).then(function (asyncBuilt) {
      var chainOk = verifyChainStructure(ledger, asyncBuilt.chain);
      return {
        ok: chainOk,
        chainHead: asyncBuilt.head,
        chainLength: asyncBuilt.chain.length,
        algorithm: "SHA-256"
      };
    });
  }

  function getChainStatus() {
    var ledger = readLedgerSafe();
    var built = buildSha256ChainSync(ledger);
    return {
      admin: HOLDING_ADMIN,
      genesisHash: GENESIS_HASH,
      chainHead: built.head,
      chainLength: built.chain.length,
      hasSubtleCrypto: Boolean(getSubtleCrypto())
    };
  }

  var api = Object.freeze({
    adminEmail: HOLDING_ADMIN,
    sealNow: sealLedgerNow,
    verifyLedger: verifyLedgerIntegrity,
    verifyChainAsync: verifyChainAsync,
    getChainStatus: getChainStatus,
    getAuditTrail: function () { return auditTrail.slice(); }
  });

  if (root) {
    root.CheerOpsLedgerGuard = api;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerOpsLedgerGuard = api;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function () {
        sealLedgerNow();
      }, { passive: true });
    }
  }
})();
