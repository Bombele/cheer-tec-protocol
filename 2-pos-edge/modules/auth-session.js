(function (global) {
  "use strict";

  const STORAGE_KEYS = Object.freeze({
    CREDENTIALS: "lexwallet_auth_credentials_v2",
    SESSION: "lexwallet_session_v3"
  });

  const ADMIN_EMAIL = "cbltec@proton.me";
  const DEFAULT_ADMIN_PASS = "Holding!2026";
  const EXECUTION_TIMEOUT_MS = 1500;
  const MAX_ROUTE_ATTEMPTS = 8;

  const MEMORY_STATE = {
    credentials: null,
    session: null,
    routeAttempts: 0
  };

  function isTimedOut(startTimeMs) {
    return (Date.now() - startTimeMs) > EXECUTION_TIMEOUT_MS;
  }

  function safeReadStorage(key) {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(key) : null;
      if (!raw) {
        return null;
      }
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function safeWriteStorage(key, value) {
    try {
      if (!global.localStorage) {
        return false;
      }
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function hashSecret(secret) {
    const startTimeMs = Date.now();
    const input = String(secret || "");
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;

    for (let i = 0; i < input.length; i += 1) {
      if (isTimedOut(startTimeMs)) {
        break;
      }
      const code = input.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (code + i);
      h2 = Math.imul(h2, 0x85ebca6b);
    }

    const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
    const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
    return `${part1}${part2}`;
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function ensureAdminCredential(credentialsList) {
    const normalizedAdmin = normalizeEmail(ADMIN_EMAIL);
    const adminHash = hashSecret(DEFAULT_ADMIN_PASS);
    const list = Array.isArray(credentialsList) ? credentialsList.slice() : [];
    const existingIndex = list.findIndex(
      (entry) => entry && normalizeEmail(entry.email) === normalizedAdmin
    );

    if (existingIndex === -1) {
      list.unshift({
        id: "admin-cbltec-holding",
        email: ADMIN_EMAIL,
        role: "ADMIN_HOLDING",
        passHash: adminHash,
        active: true
      });
    } else {
      const current = list[existingIndex];
      list[existingIndex] = Object.assign({}, current, {
        id: current.id || "admin-cbltec-holding",
        email: ADMIN_EMAIL,
        role: current.role || "ADMIN_HOLDING",
        passHash: current.passHash || adminHash,
        active: current.active !== false
      });
    }

    return list;
  }

  function loadCredentials(forceReload) {
    if (!forceReload && Array.isArray(MEMORY_STATE.credentials)) {
      return MEMORY_STATE.credentials;
    }

    const stored = safeReadStorage(STORAGE_KEYS.CREDENTIALS);
    const baseList = Array.isArray(stored) ? stored : [];
    const normalizedList = ensureAdminCredential(baseList);

    MEMORY_STATE.credentials = normalizedList;
    safeWriteStorage(STORAGE_KEYS.CREDENTIALS, normalizedList);
    return normalizedList;
  }

  function verifyCredentials(email, plainPassword) {
    const startTimeMs = Date.now();
    const targetEmail = normalizeEmail(email);
    const rawPass = String(plainPassword || "");
    const computedHash = hashSecret(rawPass);
    const creds = loadCredentials(true);

    for (let i = 0; i < creds.length; i += 1) {
      if (isTimedOut(startTimeMs)) {
        return { ok: false, reason: "TIMEOUT" };
      }
      const item = creds[i];
      if (!item || item.active === false) {
        continue;
      }
      const emailMatch = normalizeEmail(item.email) === targetEmail;
      const hashMatch = Boolean(item.passHash && item.passHash === computedHash);
      const plainMatch = Boolean(item.password && String(item.password) === rawPass);
      if (emailMatch && (hashMatch || plainMatch)) {
        return {
          ok: true,
          user: {
            id: item.id || `usr_${i}`,
            email: item.email,
            role: item.role || "OPERATOR"
          }
        };
      }
    }

    if (targetEmail === normalizeEmail(ADMIN_EMAIL) && rawPass === DEFAULT_ADMIN_PASS) {
      const updated = ensureAdminCredential(creds);
      const adminEntry = updated.find((e) => normalizeEmail(e.email) === targetEmail);
      if (adminEntry) {
        adminEntry.passHash = hashSecret(DEFAULT_ADMIN_PASS);
        MEMORY_STATE.credentials = updated;
        safeWriteStorage(STORAGE_KEYS.CREDENTIALS, updated);
        return {
          ok: true,
          user: {
            id: adminEntry.id || "admin-cbltec-holding",
            email: ADMIN_EMAIL,
            role: "ADMIN_HOLDING"
          }
        };
      }
    }

    return { ok: false, reason: "INVALID_CREDENTIALS" };
  }

  function setActiveSession(userPayload) {
    const sessionRecord = userPayload
      ? {
          authenticated: true,
          userId: userPayload.id,
          email: normalizeEmail(userPayload.email),
          role: userPayload.role || "OPERATOR",
          issuedAt: Date.now()
        }
      : {
          authenticated: false,
          userId: null,
          email: null,
          role: null,
          issuedAt: Date.now()
        };

    MEMORY_STATE.session = sessionRecord;
    global.__LEXWALLET_ACTIVE_SESSION__ = sessionRecord;
    safeWriteStorage(STORAGE_KEYS.SESSION, sessionRecord);
    if (typeof global.onLexWalletSessionChange === "function") { try { global.onLexWalletSessionChange(sessionRecord); } catch (_e) {} }
    renderSessionHeader(sessionRecord);
    return sessionRecord;
  }

  function getActiveSession() {
    if (MEMORY_STATE.session) {
      return MEMORY_STATE.session;
    }
    const stored = safeReadStorage(STORAGE_KEYS.SESSION);
    if (stored && typeof stored.authenticated === "boolean") {
      MEMORY_STATE.session = stored;
      global.__LEXWALLET_ACTIVE_SESSION__ = stored;
      return stored;
    }
    return setActiveSession(null);
  }

  function clearSession() {
    return setActiveSession(null);
  }

  function renderSessionHeader(sessionRecord) {
    const active = sessionRecord || getActiveSession();
    const doc = global.document;
    if (!doc) {
      return;
    }

    const statusEl = doc.querySelector("[data-session-status]");
    const logoutBtn = doc.querySelector("[data-session-logout]");
    const loginView = doc.querySelector("[data-auth-view]");
    const appShell = doc.querySelector("[data-app-shell]");

    if (statusEl) {
      statusEl.textContent = active.authenticated
        ? `${active.email} (${active.role})`
        : "Déconnecté";
    }
    if (logoutBtn) {
      logoutBtn.style.display = active.authenticated ? "" : "none";
    }
    if (loginView) {
      loginView.style.display = active.authenticated ? "none" : "";
    }
    if (appShell) {
      appShell.style.display = active.authenticated ? "" : "none";
    }
  }

  function resolveInitialRoute() {
    MEMORY_STATE.routeAttempts += 1;
    if (MEMORY_STATE.routeAttempts > MAX_ROUTE_ATTEMPTS) {
      MEMORY_STATE.routeAttempts = 0;
      return "/login";
    }

    const active = getActiveSession();
    if (!active.authenticated) {
      return "/login";
    }
    if (active.role === "ADMIN_HOLDING") {
      return "/POS/holding-kyc";
    }
    return "/POS";
  }

  function navigateRoute(targetRoute) {
    const startTimeMs = Date.now();
    if (isTimedOut(startTimeMs)) {
      return false;
    }
    const route = targetRoute || resolveInitialRoute();

    if (typeof global.navigateRoute === "function") {
      try {
        global.navigateRoute(route);
        MEMORY_STATE.routeAttempts = 0;
        return true;
      } catch (_err) {}
    }

    if (global.Router && typeof global.Router.navigate === "function") {
      global.Router.navigate(route);
    } else if (global.location) {
      const normalizedHash = route.startsWith("#") ? route : `#${route}`;
      if (global.location.hash !== normalizedHash) {
        global.location.hash = normalizedHash;
      }
    }

    MEMORY_STATE.routeAttempts = 0;
    return true;
  }

  function handleLoginSubmit(emailOrEvent, passwordArg) {
    let emailVal = emailOrEvent;
    let passVal = passwordArg;

    if (emailOrEvent && typeof emailOrEvent.preventDefault === "function") {
      emailOrEvent.preventDefault();
      const doc = global.document;
      const emailInput = doc ? doc.getElementById("login-email-input") : null;
      const passInput = doc ? doc.getElementById("login-password-input") : null;
      const errEl = doc ? doc.getElementById("login-error-msg") : null;

      emailVal = emailInput ? emailInput.value : "";
      passVal = passInput ? passInput.value : "";

      const res = verifyCredentials(emailVal, passVal);
      if (!res.ok) {
        if (errEl) {
          errEl.textContent = "Identifiants invalides (e-mail ou mot de passe incorrect).";
          errEl.classList.remove("hidden");
        }
        return { ok: false, error: res.reason };
      }

      if (errEl) {
        errEl.textContent = "";
        errEl.classList.add("hidden");
      }

      const session = setActiveSession(res.user);
        try { if (typeof global.sessionState !== "undefined" && global.sessionState) { global.sessionState.authenticated = true; global.sessionState.email = session.email || "cbltec@proton.me"; global.sessionState.role = (session.role === "ADMIN_HOLDING" || session.role === "holding") ? "holding" : (session.role || "franchise"); } } catch (_e) {}
        try { const d = global.document; if (d) { const vh = d.getElementById("view-home"); if (vh) { vh.classList.add("hidden"); vh.style.display = "none"; } const vc = d.getElementById("view-caisse"); if (vc) { vc.classList.remove("hidden"); vc.style.display = "block"; } } } catch (_e) {}
      if (typeof global.updateHeader === "function") {
        try { global.updateHeader(); } catch (_e) {}
      }
      if (typeof global.syncActiveView === "function") {
        try { global.syncActiveView("/POS/caisse"); } catch (_e) {}
      }
      navigateRoute("/POS/caisse");
      return { ok: true, session: session, route: "/POS/caisse" };
    }

    const result = verifyCredentials(emailVal, passVal);
    if (!result.ok) {
      return { ok: false, error: result.reason };
    }
    const session = setActiveSession(result.user);
    const nextRoute = resolveInitialRoute();
    navigateRoute(nextRoute);
    return { ok: true, session: session, route: nextRoute };
  }

  const AuthSession = Object.freeze({
    STORAGE_KEYS,
    ADMIN_EMAIL,
    DEFAULT_ADMIN_PASS,
    hashSecret,
    loadCredentials,
    verifyCredentials,
    setActiveSession,
    getActiveSession,
    clearSession,
    renderSessionHeader,
    resolveInitialRoute,
    navigateRoute,
    handleLoginSubmit
  });

  global.AuthSession = AuthSession;
  global.handleLoginSubmit = handleLoginSubmit;
})(typeof window !== "undefined" ? window : globalThis);
