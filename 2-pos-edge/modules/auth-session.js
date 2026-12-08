/* Module alimente : 2-pos-edge/index.html (onLexWalletSessionChange, syncActiveView, sessionState), nav-sync.js et routes-visibility.js */
(function () {
  "use strict";
  var SESSION_KEY = "lexwallet_session_v3";
  var DEFAULT_EMAIL = "cbltec@proton.me";
  var DEFAULT_TENANT = "CHEER-FLAGSHIP-01";
  var memorySession = null;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function normalizeRole(role) {
    var r = String(role || "").trim().toLowerCase();
    if (r === "admin_holding" || r === "holding" || r === "admin") return "holding";
    if (r === "tenant" || r === "franchise" || r === "staff" || r === "pos") return "tenant";
    return "none";
  }

  function normalizeSession(src) {
    var obj = src && typeof src === "object" ? src : {};
    var authed = obj.authenticated === true;
    var email = authed
      ? (String(obj.email || DEFAULT_EMAIL).trim().toLowerCase() || DEFAULT_EMAIL)
      : "";
    var role = authed
      ? (normalizeRole(obj.role) !== "none"
          ? normalizeRole(obj.role)
          : (email === DEFAULT_EMAIL ? "holding" : "tenant"))
      : "none";
    var activeTenantId = String(obj.activeTenantId || DEFAULT_TENANT).trim() || DEFAULT_TENANT;
    var updatedAt = String(obj.updated_at || new Date().toISOString());
    return {
      authenticated: authed,
      email: email,
      role: role,
      activeTenantId: activeTenantId,
      updated_at: updatedAt
    };
  }

  function syncGlobalSessionState(sess) {
    if (typeof window === "undefined") return;
    try {
      if (sess.authenticated === true) {
        window.__LEXWALLET_ACTIVE_SESSION__ = sess;
      } else {
        window.__LEXWALLET_ACTIVE_SESSION__ = null;
      }
    } catch (_) {}
    try {
      if (window.sessionState && typeof window.sessionState === "object") {
        window.sessionState.authenticated = sess.authenticated;
        window.sessionState.email = sess.email;
        window.sessionState.role = sess.role;
        window.sessionState.activeTenantId = sess.activeTenantId;
      }
    } catch (_) {}
  }

  function readStorageSession() {
    if (typeof window === "undefined") return null;
    try {
      if (window.localStorage && typeof window.localStorage.getItem === "function") {
        var raw = window.localStorage.getItem(SESSION_KEY);
        if (raw !== null) {
          var parsed = safeParse(raw);
          if (parsed && parsed.authenticated === true) {
            var normValid = normalizeSession(parsed);
            memorySession = normValid;
            return normValid;
          }
          var loggedOut = normalizeSession({
            authenticated: false,
            email: "",
            role: "none",
            activeTenantId: DEFAULT_TENANT
          });
          memorySession = loggedOut;
          syncGlobalSessionState(loggedOut);
          return loggedOut;
        }
      }
    } catch (_) {}
    if (window.__LEXWALLET_ACTIVE_SESSION__ && typeof window.__LEXWALLET_ACTIVE_SESSION__ === "object") {
      if (window.__LEXWALLET_ACTIVE_SESSION__.authenticated === true) {
        var normWin = normalizeSession(window.__LEXWALLET_ACTIVE_SESSION__);
        memorySession = normWin;
        return normWin;
      }
    }
    return memorySession ? normalizeSession(memorySession) : null;
  }

  function writeStorageSession(sess) {
    memorySession = normalizeSession(sess);
    syncGlobalSessionState(memorySession);
    if (typeof window === "undefined") return;
    try {
      if (window.localStorage) {
        if (memorySession.authenticated && typeof window.localStorage.setItem === "function") {
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(memorySession));
        } else if (!memorySession.authenticated && typeof window.localStorage.removeItem === "function") {
          window.localStorage.removeItem(SESSION_KEY);
        }
      }
    } catch (_) {}
  }

  function emitSessionChange(sess, silent) {
    syncGlobalSessionState(sess);
    if (silent || typeof window === "undefined") return;
    if (typeof window.onLexWalletSessionChange === "function") {
      try {
        window.onLexWalletSessionChange(sess);
      } catch (_) {}
    }
    if (typeof window.dispatchEvent === "function" && typeof window.CustomEvent === "function") {
      try {
        window.dispatchEvent(new window.CustomEvent("cheer:auth:session-changed", { detail: sess }));
      } catch (_) {}
    }
  }

  function getSession() {
    var current = readStorageSession();
    if (!current) {
      current = normalizeSession({
        authenticated: false,
        role: "none",
        email: "",
        activeTenantId: DEFAULT_TENANT
      });
    }
    memorySession = current;
    syncGlobalSessionState(current);
    return current;
  }

  function setSession(nextData, silent) {
    var norm = normalizeSession(nextData);
    writeStorageSession(norm);
    emitSessionChange(norm, Boolean(silent));
    return norm;
  }

  function clearSession(silent) {
    var empty = normalizeSession({
      authenticated: false,
      email: "",
      role: "none",
      activeTenantId: DEFAULT_TENANT,
      updated_at: new Date().toISOString()
    });
    writeStorageSession(empty);
    emitSessionChange(empty, Boolean(silent));
    return empty;
  }

  function isAuthenticated() {
    return getSession().authenticated === true;
  }

  function isHoldingAdmin() {
    var s = getSession();
    return s.authenticated === true && (s.role === "holding" || s.email === DEFAULT_EMAIL);
  }

  function getActiveTenantId() {
    return getSession().activeTenantId || DEFAULT_TENANT;
  }

  if (typeof window !== "undefined") {
    window.LexWalletAuthSession = Object.freeze({
      SESSION_KEY: SESSION_KEY,
      getSession: getSession,
      setSession: setSession,
      clearSession: clearSession,
      logout: function (silent) { return clearSession(silent); },
      isAuthenticated: isAuthenticated,
      isHoldingAdmin: isHoldingAdmin,
      getActiveTenantId: getActiveTenantId
    });
    window.LexWalletModules = window.LexWalletModules || {};
    window.LexWalletModules.authSession = window.LexWalletAuthSession;
    getSession();
    if (typeof window.addEventListener === "function") {
      window.addEventListener("storage", function (ev) {
        if (!ev || ev.key === SESSION_KEY || ev.key === null) {
          emitSessionChange(getSession(), false);
        }
      });
    }
  }
})();
