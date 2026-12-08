(function () {
  "use strict";

  const LEDGER_KEY = "cheer_pos_ledger_v163";
  const STORE_KEY_V4 = "lexwallet_tenant_store_v4";
  const FALLBACK_TENANT = "CHEER-FLAGSHIP-01";
  const MAX_HASH_ENTRIES = 2000;

  let sealingInProgress = false;

  function resolveTenantId(explicitTenantId) {
    if (typeof explicitTenantId === "string" && explicitTenantId.trim()) {
      return explicitTenantId.trim();
    }
    try {
      if (typeof window.getActiveTenant === "function") {
        const t = window.getActiveTenant();
        if (t && typeof t.id === "string" && t.id.trim()) return t.id.trim();
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem(STORE_KEY_V4);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.activeTenantId === "string" && parsed.activeTenantId.trim()) {
          return parsed.activeTenantId.trim();
        }
      }
    } catch (_) {}
    return FALLBACK_TENANT;
  }

  function digestHex(inputStr) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const str = String(inputStr || "");
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const code = str.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (code + i);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }

  function loadLedger() {
    try {
      const raw = localStorage.getItem(LEDGER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            version: parsed.version || "v163",
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            sales: Array.isArray(parsed.sales) ? parsed.sales : [],
            ingredient_movements: Array.isArray(parsed.ingredient_movements) ? parsed.ingredient_movements : [],
            product_movements: Array.isArray(parsed.product_movements) ? parsed.product_movements : [],
            stock_movements: Array.isArray(parsed.stock_movements) ? parsed.stock_movements : [],
            sha256_chain: String(parsed.sha256_chain || ""),
            integrity_seal: String(parsed.integrity_seal || ""),
            lastSealedTenant: String(parsed.lastSealedTenant || FALLBACK_TENANT),
            lastSealedAt: String(parsed.lastSealedAt || "")
          };
        }
      }
    } catch (_) {}

    return {
      version: "v163",
      updatedAt: new Date().toISOString(),
      sales: [],
      ingredient_movements: [],
      product_movements: [],
      stock_movements: [],
      sha256_chain: "",
      integrity_seal: "",
      lastSealedTenant: FALLBACK_TENANT,
      lastSealedAt: ""
    };
  }

  function computeChainDigest(ledger) {
    const sales = Array.isArray(ledger.sales) ? ledger.sales.slice(0, MAX_HASH_ENTRIES) : [];
    const movs = Array.isArray(ledger.ingredient_movements) ? ledger.ingredient_movements.slice(0, MAX_HASH_ENTRIES) : [];

    let chain = "CHEER-GENESIS-V163";
    for (let i = sales.length - 1; i >= 0; i--) {
      const s = sales[i];
      if (!s || typeof s !== "object") continue;
      const canonicalSale = [
        s.id || s.sale_id || "",
        s.tenantId || s.tenant_id || FALLBACK_TENANT,
        s.timestamp || "",
        Number(s.totalTTC ?? s.total_ttc ?? 0).toFixed(2),
        Number(s.cogs ?? s.foodCost ?? 0).toFixed(2),
        s.is_test ? "1" : "0",
        s.cancelled ? "1" : "0"
      ].join("|");
      chain = digestHex(chain + "::" + canonicalSale);
    }

    const movDigest = digestHex(
      movs.map((m) => [
        m.id || "",
        m.sale_id || "",
        m.ingredient_id || "",
        Number(m.qty_out ?? 0).toFixed(4),
        m.is_test ? "1" : "0"
      ].join(":")).join(";")
    );

    const seal = digestHex(chain + "##" + movDigest + "##" + (ledger.version || "v163"));
    return { chain, seal };
  }

  function sealNow(explicitTenantId, candidateSale = null) {
    if (sealingInProgress) return null;
    sealingInProgress = true;

    try {
      const tenantId = resolveTenantId(explicitTenantId);
      const ledger = loadLedger();

      if (candidateSale && typeof candidateSale === "object") {
        const cId = String(candidateSale.id || candidateSale.sale_id || "");
        if (cId && !ledger.sales.some((s) => s && String(s.id || s.sale_id) === cId)) {
          ledger.sales.unshift(candidateSale);
        }
      }

      const { chain, seal } = computeChainDigest(ledger);

      ledger.sha256_chain = chain;
      ledger.integrity_seal = seal;
      ledger.lastSealedTenant = tenantId;
      ledger.lastSealedAt = new Date().toISOString();
      ledger.updatedAt = ledger.lastSealedAt;

      try {
        localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
      } catch (_) {}

      return {
        valid: true,
        tenantId,
        sha256_chain: chain,
        integrity_seal: seal,
        sealedAt: ledger.lastSealedAt
      };
    } finally {
      sealingInProgress = false;
    }
  }

  function verifyLedger() {
    const ledger = loadLedger();
    const { chain, seal } = computeChainDigest(ledger);
    const matches = Boolean(
      ledger.sha256_chain &&
      ledger.integrity_seal &&
      ledger.sha256_chain === chain &&
      ledger.integrity_seal === seal
    );
    return {
      valid: matches,
      storedChain: ledger.sha256_chain,
      computedChain: chain,
      storedSeal: ledger.integrity_seal,
      computedSeal: seal,
      salesCount: ledger.sales.length,
      movementsCount: ledger.ingredient_movements.length
    };
  }

  window.addEventListener("cheer:sale_validated", (ev) => {
    const detail = ev && ev.detail ? ev.detail : {};
    if (window.CheerPosBridgeState && typeof window.CheerPosBridgeState.recordSale === "function" && detail.sale) {
      window.CheerPosBridgeState.recordSale(detail.sale);
    }
    sealNow(detail.tenantId, detail.sale || null);
  });

  window.CheerOpsLedgerGuard = Object.freeze({
    sealNow,
    verifyLedger,
    getLedger: loadLedger
  });
})();
