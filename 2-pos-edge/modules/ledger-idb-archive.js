/* Module alimente : 2-pos-edge/index.html, pnl-stocks-bridge.js, ops-ledger-guard.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var HOLDING_ADMIN = "cbltec@proton.me";
  var DB_NAME = "cheer_tec_archive_v1";
  var DB_VERSION = 1;
  var STORE_NAME = "ledger_snapshots";
  var MAX_MEM_ARCHIVES = 100;
  var DEFAULT_KEEP_HOT = 250;
  var archiving = false;
  var rotating = false;
  var memArchives = [];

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

  function getIdbFactory() {
    if (!root) return null;
    return root.indexedDB || root.mozIndexedDB || root.webkitIndexedDB || root.msIndexedDB || null;
  }

  function openArchiveDb() {
    var idb = getIdbFactory();
    if (!idb || typeof idb.open !== "function") {
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (!done) {
          done = true;
          resolve(null);
        }
      }, 2500);

      try {
        var req = idb.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          try {
            var db = ev && ev.target ? ev.target.result : req.result;
            if (db && !db.objectStoreNames.contains(STORE_NAME)) {
              var store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
              store.createIndex("archived_at", "archived_at", { unique: false });
            }
          } catch (_) {}
        };
        req.onsuccess = function () {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(req.result || null);
          }
        };
        req.onerror = function () {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(null);
          }
        };
      } catch (_) {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(null);
        }
      }
    });
  }

  function readHotLedger() {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (storage && typeof storage.getItem === "function") {
      var direct = safeParse(storage.getItem(LEDGER_KEY));
      if (direct && typeof direct === "object") {
        if (!Array.isArray(direct.sales)) direct.sales = [];
        return direct;
      }
    }
    try {
      if (root && root.CheerPosBridgeState && typeof root.CheerPosBridgeState.readLedger === "function") {
        return root.CheerPosBridgeState.readLedger();
      }
    } catch (_) {}
    return { version: "v163", admin: HOLDING_ADMIN, sales: [] };
  }

  function writeHotLedger(ledgerObj) {
    var storage = root && root.localStorage ? root.localStorage : null;
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      storage.setItem(LEDGER_KEY, JSON.stringify(ledgerObj));
      return true;
    } catch (_) {
      return false;
    }
  }

  function recordMemArchive(entry) {
    memArchives.unshift(entry);
    if (memArchives.length > MAX_MEM_ARCHIVES) {
      memArchives.length = MAX_MEM_ARCHIVES;
    }
  }

  function archiveLedgerSnapshot(customLedger, labelPrefix) {
    if (archiving) {
      return Promise.resolve({ ok: false, skipped: "archiving_in_progress", backend: "memory" });
    }
    archiving = true;

    var ledger = customLedger && typeof customLedger === "object" ? customLedger : readHotLedger();
    var sales = Array.isArray(ledger.sales) ? ledger.sales : [];
    var nowIso = new Date().toISOString();
    var prefix = String(labelPrefix || "SNAP").replace(/[^A-Za-z0-9_-]/g, "") || "SNAP";
    var snapshotId = prefix + "-" + nowIso.replace(/[^0-9]/g, "").slice(0, 14) + "-" + String(sales.length);

    var record = {
      id: snapshotId,
      ledger_key: LEDGER_KEY,
      admin: String(ledger.admin || HOLDING_ADMIN),
      integrity_seal: String(ledger.integrity_seal || ""),
      sha256_chain_head: String(ledger.sha256_chain_head || ""),
      sales_count: sales.length,
      sales: sales.slice(),
      archived_at: nowIso
    };

    recordMemArchive(record);

    return openArchiveDb().then(function (db) {
      if (!db) {
        return {
          ok: true,
          id: snapshotId,
          salesCount: sales.length,
          backend: "memory_fallback"
        };
      }

      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readwrite");
          var store = tx.objectStore(STORE_NAME);
          store.put(record);
          tx.oncomplete = function () {
            try { db.close(); } catch (_) {}
            resolve({
              ok: true,
              id: snapshotId,
              salesCount: sales.length,
              backend: "indexeddb"
            });
          };
          tx.onerror = function () {
            try { db.close(); } catch (_) {}
            resolve({
              ok: true,
              id: snapshotId,
              salesCount: sales.length,
              backend: "memory_fallback"
            });
          };
        } catch (_) {
          try { db.close(); } catch (_) {}
          resolve({
            ok: true,
            id: snapshotId,
            salesCount: sales.length,
            backend: "memory_fallback"
          });
        }
      });
    }).finally(function () {
      archiving = false;
    });
  }

  function rotateHotLedger(keepCount) {
    if (rotating) {
      return Promise.resolve({ ok: false, rotated: false, reason: "rotation_in_progress" });
    }
    rotating = true;

    var limit = Number.isFinite(Number(keepCount)) && Number(keepCount) >= 0
      ? Math.floor(Number(keepCount))
      : DEFAULT_KEEP_HOT;

    var ledger = readHotLedger();
    var sales = Array.isArray(ledger.sales) ? ledger.sales : [];
    if (sales.length <= limit) {
      rotating = false;
      return Promise.resolve({
        ok: true,
        rotated: false,
        keptCount: sales.length,
        archivedCount: 0
      });
    }

    var keptSales = sales.slice(0, limit);
    var overflowSales = sales.slice(limit);
    var overflowLedger = Object.assign({}, ledger, { sales: overflowSales });

    return archiveLedgerSnapshot(overflowLedger, "ROT").then(function (snapRes) {
      if (!snapRes || snapRes.ok !== true) {
        return {
          ok: false,
          rotated: false,
          reason: "archive_not_confirmed",
          keptCount: sales.length,
          archivedCount: 0
        };
      }

      ledger.sales = keptSales;
      ledger.admin = HOLDING_ADMIN;
      ledger.updated_at = new Date().toISOString();
      var persisted = writeHotLedger(ledger);

      if (persisted && root && root.CheerOpsLedgerGuard && typeof root.CheerOpsLedgerGuard.sealNow === "function") {
        try { root.CheerOpsLedgerGuard.sealNow(); } catch (_) {}
      }

      return {
        ok: persisted,
        rotated: persisted,
        archiveId: snapRes.id,
        backend: snapRes.backend,
        keptCount: keptSales.length,
        archivedCount: overflowSales.length
      };
    }).finally(function () {
      rotating = false;
    });
  }

  function listArchives() {
    return openArchiveDb().then(function (db) {
      if (!db) {
        return memArchives.map(function (item) {
          return {
            id: item.id,
            sales_count: item.sales_count,
            archived_at: item.archived_at,
            sha256_chain_head: item.sha256_chain_head
          };
        });
      }

      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readonly");
          var store = tx.objectStore(STORE_NAME);
          var req = store.getAll();
          req.onsuccess = function () {
            try { db.close(); } catch (_) {}
            var rows = Array.isArray(req.result) ? req.result : [];
            resolve(rows.map(function (item) {
              return {
                id: item.id,
                sales_count: item.sales_count,
                archived_at: item.archived_at,
                sha256_chain_head: item.sha256_chain_head
              };
            }));
          };
          req.onerror = function () {
            try { db.close(); } catch (_) {}
            resolve(memArchives.slice());
          };
        } catch (_) {
          try { db.close(); } catch (_) {}
          resolve(memArchives.slice());
        }
      });
    });
  }

  function getArchiveById(id) {
    var targetId = String(id || "");
    if (!targetId) return Promise.resolve(null);
    return openArchiveDb().then(function (db) {
      if (!db) {
        return memArchives.find(function (x) { return x.id === targetId; }) || null;
      }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readonly");
          var store = tx.objectStore(STORE_NAME);
          var req = store.get(targetId);
          req.onsuccess = function () {
            try { db.close(); } catch (_) {}
            resolve(req.result || null);
          };
          req.onerror = function () {
            try { db.close(); } catch (_) {}
            resolve(memArchives.find(function (x) { return x.id === targetId; }) || null);
          };
        } catch (_) {
          try { db.close(); } catch (_) {}
          resolve(memArchives.find(function (x) { return x.id === targetId; }) || null);
        }
      });
    });
  }

  function getStats() {
    return listArchives().then(function (list) {
      return {
        dbName: DB_NAME,
        storeName: STORE_NAME,
        hasIndexedDb: Boolean(getIdbFactory()),
        archiveCount: list.length,
        memoryCount: memArchives.length,
        latestId: list.length > 0 ? list[list.length - 1].id : null
      };
    });
  }

  var archiveApi = Object.freeze({
    dbName: DB_NAME,
    storeName: STORE_NAME,
    archiveSnapshot: archiveLedgerSnapshot,
    rotateHotLedger: rotateHotLedger,
    listArchives: listArchives,
    getArchiveById: getArchiveById,
    getStats: getStats
  });

  if (root) {
    root.CheerLedgerIdbArchive = archiveApi;
    if (typeof root.window === "object" && root.window) {
      root.window.CheerLedgerIdbArchive = archiveApi;
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("cheer:sale_validated", function () {
        archiveLedgerSnapshot().catch(function () {});
      }, { passive: true });
    }
  }
})();
