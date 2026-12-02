/* Module alimente : 2-pos-edge/index.html (onLexWalletSessionChange, syncActiveView), nav-sync.js et routes-visibility.js */
(function () {
  "use strict";

  var SESSION_KEY = "lexwallet_session_v3";
  var DEFAULT_ADMIN_EMAIL = "cbltec@proton.me";
  var memorySession = null;
  var applyingSession = false;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function normalizeRole(rawRole) {
    var r = String(rawRole || "").trim().toLowerCase();
    if (r === "admin_holding" || r === "holding" || r === "admin") return "holding";
    if (!r || r === "none" || r === "guest") return "franchise";
    return r;
  }

  function normalizeSession(input) {
    if (!input || typeof input !== "object") return null;
    var authed = input.authenticated === true;
    var email = String(input.email || DEFAULT_ADMIN_EMAIL).trim() || DEFAULT_ADMIN_EMAIL;
    var role = normalizeRole(input.role);
    return {
      authenticated: authed,
      email: authed ? email : "",
      role: authed ? role : "none",
      updated_at: String(input.updated_at || new Date().toISOString())
    };
  }

  function readStorageSession() {
    if (typeof window === "undefined" || !window.localStorage) return null;
    try {
      return normalizeSession(safeParse(window.localStorage.getItem(SESSION_KEY)));
    } catch (_) {
      return null;
    }
  }

  function writeStorageSession(sess) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      if (sess && sess.authenticated === true) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch (_) {}
  }

  function getActiveSession() {
    if (typeof window !== "undefined" && window.__LEXWALLET_ACTIVE_SESSION__) {
      var winNorm = normalizeSession(window.__LEXWALLET_ACTIVE_SESSION__);
      if (winNorm && winNorm.authenticated) {
        memorySession = winNorm;
        return winNorm;
      }
    }
    var storNorm = readStorageSession();
    if (storNorm && storNorm.authenticated) {
      memorySession = storNorm;
      if (typeof window !== "undefined") {
        window.__LEXWALLET_ACTIVE_SESSION__ = storNorm;
      }
      return storNorm;
    }
    if (memorySession && memorySession.authenticated) {
      return memorySession;
    }
    return {
      authenticated: false,
      email: "",
      role: "none",
      updated_at: ""
    };
  }

  function propagateSession(sess, redirectToPos) {
    if (applyingSession) return;
    if (typeof window === "undefined") return;
    applyingSession = true;
    try {
      var norm = normalizeSession(sess) || {
        authenticated: false,
        email: "",
        role: "none",
        updated_at: new Date().toISOString()
      };
      memorySession = norm;
      window.__LEXWALLET_ACTIVE_SESSION__ = norm;
      writeStorageSession(norm);

      if (norm.authenticated && redirectToPos) {
        var curHash = String((window.location && window.location.hash) || "");
        if (!curHash || curHash === "#" || curHash === "#/") {
          try { window.location.hash = "#/POS"; } catch (_) {}
        }
      }

      if (typeof window.onLexWalletSessionChange === "function") {
        try { window.onLexWalletSessionChange(norm); } catch (_) {}
      }

      if (window.LexWalletModules && window.LexWalletModules.navSync && typeof window.LexWalletModules.navSync.sync === "function") {
        try { window.LexWalletModules.navSync.sync(); } catch (_) {}
      }

      if (window.CheerRoutesVisibility && typeof window.CheerRoutesVisibility.refreshNow === "function") {
        try { window.CheerRoutesVisibility.refreshNow(); } catch (_) {}
      }
    } finally {
      applyingSession = false;
    }
  }

  function setAuthenticatedSession(payload, redirectToPos) {
    var base = payload && typeof payload === "object" ? payload : {};
    var next = normalizeSession({
      authenticated: base.authenticated !== false,
      email: base.email || DEFAULT_ADMIN_EMAIL,
      role: base.role || "holding",
      updated_at: new Date().toISOString()
    });
    propagateSession(next, redirectToPos !== false);
    return next;
  }

  function clearAuthenticatedSession() {
    propagateSession({
      authenticated: false,
      email: "",
      role: "none",
      updated_at: new Date().toISOString()
    }, false);
  }

  window.LexWalletAuthSession = Object.freeze({
    getSession: getActiveSession,
    setSession: setAuthenticatedSession,
    clearSession: clearAuthenticatedSession,
    isAuthenticated: function () { return Boolean(getActiveSession().authenticated); }
  });

  var initial = getActiveSession();
  if (initial && initial.authenticated) {
    propagateSession(initial, false);
  }
})();
