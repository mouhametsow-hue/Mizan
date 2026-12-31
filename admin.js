/* ==========================================================================
   Mizan Admin — Contrôleur Dashboard Complet (Sécurité Serveur Supabase)
   ========================================================================== */
(() => {
  'use strict';

  const SUPABASE_URL = 'https://cjqflzuaguhpxucgnuvi.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WcrCWUEyPXkU1tnrGafKwg_HK6sD2vg';
  const ADMIN_API_URL = `${SUPABASE_URL}/functions/v1/admin-api`;
  const ADMIN_SESSION_KEY = 'mizan_admin_session_v1';
  const ADMIN_SIGNED_OUT_KEY = 'mizan_admin_signed_out_v1';
  const MIZAN_CLOUD_SESSION_KEY = 'mizan_cloud_session_v1';
  const ADMIN_THEME_KEY = 'mizan_admin_theme_v1';

  const RECITER_LABELS = {
    afasy: 'Mishary Al-Afasy',
    alafasy: 'Mishary Al-Afasy',
    abdulbasit: 'Abdul Basit',
    husary: 'Al-Husary',
    minshawi: 'Al-Minshawi',
    sudais: 'Al-Sudais',
    maher: 'Maher Al-Muaiqly',
    ghamdi: 'Saad Al-Ghamdi',
    dosari: 'Yasser Al-Dosari',
    kurdi: 'Raad Al-Kurdi',
    ajmi: 'Ahmed Al-Ajmi'
  };

  const KIND_META = {
    spiritual: { label: '✨ Spirituel', tag: 'tag-admin' },
    info: { label: 'ℹ Information', tag: 'tag-info' },
    update: { label: '🚀 Mise à jour', tag: 'tag-active' },
    alert: { label: '⚠ Alerte', tag: 'tag-warn' }
  };

  const SECTION_TITLES = {
    overview: "Vue d'ensemble",
    users: 'Gestion des utilisateurs',
    announcements: 'Annonces en direct',
    system: 'Pilotage, Versions & Santé',
    audit: "Journal d'audit & Sécurité"
  };

  let session = null;
  let dashboardData = null;
  let activeSection = 'overview';
  let activeTimelineMetric = 'activeUsers';
  let usersFilter = 'all';
  let usersSearch = '';
  let usersSort = 'activity';
  let selectedUserId = null;
  let lastApiLatencyMs = 0;

  const $ = (id) => document.getElementById(id);

  const dom = {
    loginScreen: $('admin-login-screen'),
    loginForm: $('admin-login-form'),
    checkingBanner: $('auth-checking-banner'),
    emailInput: $('admin-email'),
    passwordInput: $('admin-password'),
    togglePwdBtn: $('btn-toggle-pwd'),
    loginError: $('admin-login-error'),
    submitBtn: $('btn-admin-submit'),

    app: $('admin-app'),
    sidebar: $('admin-sidebar'),
    sidebarBackdrop: $('sidebar-backdrop'),
    btnOpenSidebar: $('btn-open-sidebar'),
    btnCloseSidebar: $('btn-close-sidebar'),
    navLinks: Array.from(document.querySelectorAll('.nav-link')),
    topbarTitle: $('topbar-title'),
    topbarSyncLabel: $('topbar-sync-label'),
    btnRefreshAll: $('btn-refresh-all'),
    adminAvatarInitial: $('admin-avatar-initial'),
    adminEmailDisplay: $('admin-email-display'),
    btnThemeToggle: $('btn-theme-toggle'),
    themeToggleLabel: $('theme-toggle-label'),
    btnSignout: $('btn-admin-signout'),

    badgeUsers: $('badge-users'),
    badgeAnnouncements: $('badge-announcements'),
    badgeAudit: $('badge-audit'),

    panels: {
      overview: $('panel-overview'),
      users: $('panel-users'),
      announcements: $('panel-announcements'),
      system: $('panel-system'),
      audit: $('panel-audit')
    },

    kpiTotalUsers: $('kpi-total-users'),
    kpiSyncedSub: $('kpi-synced-sub'),
    kpiActive7d: $('kpi-active-7d'),
    kpiActiveSub: $('kpi-active-sub'),
    kpiPrayers: $('kpi-prayers'),
    kpiPrayersSub: $('kpi-prayers-sub'),
    kpiQuranPages: $('kpi-quran-pages'),
    kpiQuranSub: $('kpi-quran-sub'),
    kpiTasbih: $('kpi-tasbih'),
    kpiAdhkarSub: $('kpi-adhkar-sub'),
    kpiTasks: $('kpi-tasks'),
    kpiFocusSub: $('kpi-focus-sub'),

    timelineMetricTabs: $('timeline-metric-tabs'),
    timelineChartBox: $('timeline-chart-box'),
    themeDonutBox: $('theme-donut-box'),
    prayerMethodsBox: $('prayer-methods-box'),
    topCitiesBox: $('top-cities-box'),
    topRecitersBox: $('top-reciters-box'),
    versionsBreakdownBox: $('versions-breakdown-box'),
    platformsBreakdownBox: $('platforms-breakdown-box'),
    recentUsersList: $('recent-users-list'),
    overviewBroadcastBox: $('overview-broadcast-box'),
    btnGotoUsers: $('btn-goto-users'),
    btnGotoAnnouncements: $('btn-goto-announcements'),

    usersSearch: $('users-search'),
    usersFilterPills: $('users-filter-pills'),
    usersSort: $('users-sort'),
    btnExportUsersCsv: $('btn-export-users-csv'),
    usersCountMeta: $('users-count-meta'),
    usersTableBody: $('users-table-body'),

    annFormHeading: $('ann-form-heading'),
    btnAnnReset: $('btn-ann-reset'),
    annForm: $('announcement-form'),
    annId: $('ann-id'),
    annTitle: $('ann-title'),
    annMessage: $('ann-message'),
    annKind: $('ann-kind'),
    annExpires: $('ann-expires'),
    annCtaLabel: $('ann-cta-label'),
    annCtaUrl: $('ann-cta-url'),
    annActive: $('ann-active'),
    annPinned: $('ann-pinned'),
    annLivePreview: $('ann-live-preview'),
    annPrevTitle: $('ann-prev-title'),
    annPrevBadge: $('ann-prev-badge'),
    annPrevMsg: $('ann-prev-msg'),
    annPrevCta: $('ann-prev-cta'),
    btnAnnSave: $('btn-ann-save'),
    announcementsList: $('announcements-list'),

    sysPwaVersion: $('sys-pwa-version'),
    sysPwaNotes: $('sys-pwa-notes'),
    sysApkSize: $('sys-apk-size'),
    sysApkDate: $('sys-apk-date'),
    sysApiLatency: $('sys-api-latency'),
    sysDbStorage: $('sys-db-storage'),
    configForm: $('config-form'),
    cfgWisdomText: $('cfg-wisdom-text'),
    cfgWisdomSource: $('cfg-wisdom-source'),
    cfgMinVersion: $('cfg-min-version'),
    cfgMaintenanceMode: $('cfg-maintenance-mode'),
    cfgMaintenanceMsg: $('cfg-maintenance-msg'),
    btnCfgSave: $('btn-cfg-save'),
    githubRunsList: $('github-runs-list'),
    btnRefreshGithub: $('btn-refresh-github'),

    auditTableBody: $('audit-table-body'),
    btnExportAuditJson: $('btn-export-audit-json'),

    drawerBackdrop: $('user-drawer-backdrop'),
    btnCloseDrawer: $('btn-close-drawer'),
    drawerAvatar: $('drawer-avatar'),
    drawerUserName: $('drawer-user-name'),
    drawerUserEmail: $('drawer-user-email'),
    drawerBadges: $('drawer-badges'),
    drawerStatsGrid: $('drawer-stats-grid'),
    drawerMetaDl: $('drawer-meta-dl'),
    drawerRenameForm: $('drawer-rename-form'),
    drawerRenameInput: $('drawer-rename-input'),
    btnDrawerRecovery: $('btn-drawer-recovery'),
    drawerRecoveryBox: $('drawer-recovery-box'),
    drawerRecoveryInput: $('drawer-recovery-input'),
    btnCopyRecovery: $('btn-copy-recovery'),
    btnDrawerBan: $('btn-drawer-ban'),
    btnDrawerDelete: $('btn-drawer-delete'),
    drawerSelfNote: $('drawer-self-note'),

    toastContainer: $('toast-container')
  };

  /* ==================== UTILITAIRES ==================== */
  function showToast(message, isError = false) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' is-error' : ''}`;
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  function formatNumber(n) {
    return new Intl.NumberFormat('fr-FR').format(Number(n) || 0);
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  }

  function formatRelative(iso) {
    if (!iso) return 'Jamais';
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return '—';
    const diffMin = Math.round((Date.now() - ts) / 60000);
    if (diffMin < 1) return "À l'instant";
    if (diffMin < 60) return `Il y a ${diffMin} min`;
    const diffH = Math.round(diffMin / 60);
    if (diffH < 24) return `Il y a ${diffH} h`;
    const diffD = Math.round(diffH / 24);
    if (diffD < 30) return `Il y a ${diffD} j`;
    return formatDateTime(iso);
  }

  function formatDateForLocalInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} o`;
    return `${(b / 1024).toFixed(1)} Ko`;
  }

  function safeParse(raw) {
    try { return JSON.parse(raw); } catch { return null; }
  }

  function applyTheme(theme) {
    const clean = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', clean);
    try { localStorage.setItem(ADMIN_THEME_KEY, clean); } catch (_) {}
    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = clean === 'light' ? '🌙 Mode sombre' : '☀ Mode clair';
    }
  }

  /* ==================== AUTHENTIFICATION SUPABASE ==================== */
  function persistSession(sess, opts = {}) {
    session = sess;
    try {
      if (sess) {
        localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(sess));
        sessionStorage.removeItem(ADMIN_SIGNED_OUT_KEY);
        // Si Mizan utilise le même compte sur cet appareil, synchronise la rotation du refresh_token pour éviter toute déconnexion croisée
        if (opts.syncSharedAppToken) {
          const appSess = safeParse(localStorage.getItem(MIZAN_CLOUD_SESSION_KEY) || '');
          if (appSess?.user?.id && sess?.user?.id && appSess.user.id === sess.user.id) {
            localStorage.setItem(MIZAN_CLOUD_SESSION_KEY, JSON.stringify({
              ...appSess,
              access_token: sess.access_token,
              refresh_token: sess.refresh_token || appSess.refresh_token,
              expires_at: sess.expires_at,
              user: sess.user || appSess.user
            }));
          }
        }
      } else {
        localStorage.removeItem(ADMIN_SESSION_KEY);
        if (opts.explicitSignOut) {
          sessionStorage.setItem(ADMIN_SIGNED_OUT_KEY, '1');
        }
      }
    } catch (_) {}
  }

  function loadInitialSession() {
    const own = safeParse(localStorage.getItem(ADMIN_SESSION_KEY) || '');
    if (own?.access_token) return own;
    if (sessionStorage.getItem(ADMIN_SIGNED_OUT_KEY) === '1') return null;
    const appSess = safeParse(localStorage.getItem(MIZAN_CLOUD_SESSION_KEY) || '');
    if (appSess?.access_token) return appSess;
    return null;
  }

  function adoptNewerSharedAppSessionIfAvailable() {
    if (sessionStorage.getItem(ADMIN_SIGNED_OUT_KEY) === '1') return null;
    const appSess = safeParse(localStorage.getItem(MIZAN_CLOUD_SESSION_KEY) || '');
    if (!appSess?.access_token || !session?.user?.id) return null;
    if (appSess.user?.id === session.user.id && appSess.access_token !== session.access_token) {
      persistSession(appSess);
      return appSess;
    }
    return null;
  }

  async function refreshSupabaseSession(refreshToken) {
    if (!refreshToken) return null;
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    if (!resp.ok) {
      // Si l'onglet Mizan a déjà fait tourner le refresh_token, récupère sa session fraîche
      return adoptNewerSharedAppSessionIfAvailable();
    }
    const data = await resp.json();
    if (!data?.access_token) return null;
    const next = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || refreshToken,
      expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      user: data.user || session?.user || null
    };
    persistSession(next, { syncSharedAppToken: true });
    return next;
  }

  async function getValidAccessToken() {
    if (!session?.access_token) return null;
    const exp = Number(session.expires_at) || 0;
    // Handle seconds vs ms timestamps safely
    const expMs = exp > 0 && exp < 1e12 ? exp * 1000 : exp;
    if (expMs && Date.now() > expMs - 45000 && session.refresh_token) {
      const refreshed = await refreshSupabaseSession(session.refresh_token);
      if (refreshed?.access_token) return refreshed.access_token;
    }
    return session.access_token;
  }

  async function callAdminApi(action, payload = {}, retryAuth = true) {
    const token = await getValidAccessToken();
    if (!token) throw new Error('Session absente. Veuillez vous connecter.');

    const t0 = performance.now();
    const resp = await fetch(ADMIN_API_URL, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action, payload })
    });
    lastApiLatencyMs = Math.max(1, Math.round(performance.now() - t0));

    if (resp.status === 401 && retryAuth && session?.refresh_token) {
      const refreshed = await refreshSupabaseSession(session.refresh_token);
      if (refreshed?.access_token) {
        return await callAdminApi(action, payload, false);
      }
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data?.error || `Erreur serveur (${resp.status})`);
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  function showLoginGate(errorMsg = '') {
    dom.app.hidden = true;
    dom.loginScreen.hidden = false;
    dom.checkingBanner.hidden = true;
    if (errorMsg) {
      dom.loginError.textContent = errorMsg;
      dom.loginError.hidden = false;
    } else {
      dom.loginError.hidden = true;
    }
  }

  function showDashboardShell() {
    dom.loginScreen.hidden = true;
    dom.app.hidden = false;
  }

  async function handleLoginSubmit(ev) {
    ev.preventDefault();
    const email = dom.emailInput.value.trim().toLowerCase();
    const password = dom.passwordInput.value;
    dom.loginError.hidden = true;
    if (!email || !password) {
      dom.loginError.textContent = 'Veuillez saisir votre e-mail et votre mot de passe.';
      dom.loginError.hidden = false;
      return;
    }

    dom.submitBtn.disabled = true;
    dom.submitBtn.querySelector('span').textContent = 'Connexion sécurisée...';

    try {
      const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.access_token) {
        throw new Error(data?.error_description || data?.msg || 'Identifiants incorrects.');
      }

      persistSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000,
        user: data.user
      });

      await loadOverviewAndEnter();
      dom.passwordInput.value = '';
    } catch (err) {
      persistSession(null);
      dom.loginError.textContent = err.message || 'Connexion refusée.';
      dom.loginError.hidden = false;
    } finally {
      dom.submitBtn.disabled = false;
      dom.submitBtn.querySelector('span').textContent = 'Se connecter au Dashboard';
    }
  }

  async function loadOverviewAndEnter() {
    const data = await callAdminApi('overview');
    dashboardData = data;
    showDashboardShell();
    renderAll();
    loadGithubAndVersionStatus();
  }

  /* ==================== NAVIGATION ==================== */
  function switchSection(name) {
    if (!dom.panels[name]) return;
    activeSection = name;
    for (const [key, panel] of Object.entries(dom.panels)) {
      panel.hidden = key !== name;
    }
    dom.navLinks.forEach((btn) => {
      const isAct = btn.dataset.section === name;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    dom.topbarTitle.textContent = SECTION_TITLES[name] || 'Mizan Admin';
    closeMobileSidebar();
  }

  function openMobileSidebar() {
    dom.sidebar.classList.add('is-open');
    dom.sidebarBackdrop.hidden = false;
  }

  function closeMobileSidebar() {
    dom.sidebar.classList.remove('is-open');
    dom.sidebarBackdrop.hidden = true;
  }

  /* ==================== RENDU GLOBAL ==================== */
  function renderAll() {
    if (!dashboardData) return;
    const { admin, kpis, users, announcements, auditLogs, serverTime } = dashboardData;

    const initial = (admin?.fullName || admin?.email || 'A').trim().charAt(0).toUpperCase();
    dom.adminAvatarInitial.textContent = initial;
    dom.adminEmailDisplay.textContent = admin?.email || 'Administrateur';
    dom.topbarSyncLabel.textContent = `Actualisé à ${new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(serverTime || Date.now()))} · API ${lastApiLatencyMs} ms`;

    dom.badgeUsers.textContent = String(kpis.totalUsers || 0);
    dom.badgeAnnouncements.textContent = String(kpis.activeAnnouncementsCount || 0);
    dom.badgeAudit.textContent = String((auditLogs || []).length);

    renderOverview();
    renderUsersTable();
    renderAnnouncementsList();
    renderConfigForm();
    renderAuditTable();
    renderSystemDbMetrics();

    if (selectedUserId) {
      const stillExists = (users || []).find((u) => u.id === selectedUserId);
      if (stillExists) renderUserDrawer(stillExists);
      else closeUserDrawer();
    }
  }

  /* ==================== 1. VUE D'ENSEMBLE & GRAPHIQUES ==================== */
  function renderOverview() {
    const { kpis, charts, users, announcements } = dashboardData;

    dom.kpiTotalUsers.textContent = formatNumber(kpis.totalUsers);
    dom.kpiSyncedSub.textContent = `${formatNumber(kpis.syncedUsers)} synchronisés cloud · ${kpis.bannedUsers || 0} suspendu(s)`;

    dom.kpiActive7d.textContent = formatNumber(kpis.active7d);
    dom.kpiActiveSub.textContent = `${formatNumber(kpis.active24h)} sur 24 h · ${formatNumber(kpis.active30d)} sur 30 j`;

    dom.kpiPrayers.textContent = formatNumber(kpis.totalPrayersCompleted);
    dom.kpiPrayersSub.textContent = kpis.totalUsers > 0
      ? `Moy. ${(kpis.totalPrayersCompleted / kpis.totalUsers).toFixed(1)} prières / compte`
      : 'Cumul suivi prières';

    dom.kpiQuranPages.textContent = formatNumber(kpis.totalQuranPagesRead);
    dom.kpiQuranSub.textContent = `${(charts.topReciters || []).length} récitateur(s) · ${formatNumber(kpis.totalKhatmaGroups || 0)} cercle(s) Khatma`;

    dom.kpiTasbih.textContent = formatNumber(kpis.totalTasbihCount);
    dom.kpiAdhkarSub.textContent = `+${formatNumber(kpis.totalAdhkarDone)} Adhkar validés`;

    dom.kpiTasks.textContent = `${formatNumber(kpis.totalTasksCompleted)} / ${formatNumber(kpis.totalTasks)}`;
    dom.kpiFocusSub.textContent = `${formatNumber(kpis.totalFocusMinutes)} min focus · série moy. ${kpis.avgBestStreak} j`;

    renderTimelineChart(charts.timeline14d || [], activeTimelineMetric);
    renderThemeDonut(charts.themeBreakdown || {});
    renderPrayerMethods(charts.prayerMethods || []);
    renderBarsList(dom.topCitiesBox, (charts.topCities || []).map((c) => ({ label: c.label, count: c.count })), 'Aucune localisation enregistrée');
    renderBarsList(dom.topRecitersBox, (charts.topReciters || []).map((r) => ({ label: RECITER_LABELS[r.id] || r.id, count: r.count })), 'Aucun récitateur enregistré');
    if (dom.versionsBreakdownBox) {
      renderBarsList(dom.versionsBreakdownBox, (charts.versionBreakdown || []).map((v) => ({ label: v.label, count: v.count })), 'En attente de synchro v73+');
    }
    if (dom.platformsBreakdownBox) {
      renderBarsList(dom.platformsBreakdownBox, (charts.platformBreakdown || []).map((p) => ({ label: p.label, count: p.count })), 'En attente de synchro v73+');
    }
    renderRecentUsers(users || []);
    renderOverviewBroadcast(announcements || []);
  }

  function renderTimelineChart(series, metric) {
    dom.timelineChartBox.innerHTML = '';
    if (!series.length) {
      const p = document.createElement('p');
      p.className = 'muted-empty';
      p.textContent = 'Aucune donnée sur les 14 derniers jours.';
      dom.timelineChartBox.appendChild(p);
      return;
    }

    const W = 640;
    const H = 200;
    const padL = 30;
    const padR = 14;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const values = series.map((d) => Number(d[metric]) || 0);
    const maxVal = Math.max(1, ...values);
    const stepX = plotW / series.length;
    const barW = Math.max(10, Math.min(26, stepX * 0.56));

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'svg-chart');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Graphique activité 14 jours');

    const defs = document.createElementNS(svgNS, 'defs');
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', 'barGradMizan');
    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
    const s1 = document.createElementNS(svgNS, 'stop');
    s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', metric === 'prayers' ? '#E5BF6A' : '#22C294');
    const s2 = document.createElementNS(svgNS, 'stop');
    s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', metric === 'prayers' ? '#B68524' : '#0D7362');
    grad.append(s1, s2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Horizontal guide lines
    for (let g = 0; g <= 3; g++) {
      const y = padT + (plotH * g) / 3;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', String(padL));
      line.setAttribute('x2', String(W - padR));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-opacity', '0.1');
      line.setAttribute('stroke-dasharray', g === 3 ? '' : '3 4');
      svg.appendChild(line);

      const labelVal = Math.round(maxVal * (1 - g / 3));
      const txt = document.createElementNS(svgNS, 'text');
      txt.setAttribute('x', String(padL - 6));
      txt.setAttribute('y', String(y + 4));
      txt.setAttribute('text-anchor', 'end');
      txt.setAttribute('font-size', '10');
      txt.setAttribute('fill', 'currentColor');
      txt.setAttribute('opacity', '0.5');
      txt.textContent = String(labelVal);
      svg.appendChild(txt);
    }

    series.forEach((pt, idx) => {
      const val = values[idx];
      const h = val > 0 ? Math.max(5, (val / maxVal) * plotH) : 2;
      const x = padL + idx * stepX + (stepX - barW) / 2;
      const y = padT + plotH - h;

      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', String(y));
      rect.setAttribute('width', String(barW));
      rect.setAttribute('height', String(h));
      rect.setAttribute('rx', '5');
      rect.setAttribute('fill', val > 0 ? 'url(#barGradMizan)' : 'currentColor');
      rect.setAttribute('opacity', val > 0 ? '0.95' : '0.14');
      const title = document.createElementNS(svgNS, 'title');
      title.textContent = `${pt.date} : ${val} (${metric === 'prayers' ? 'prières' : metric === 'signups' ? 'inscriptions' : 'actifs'})`;
      rect.appendChild(title);
      svg.appendChild(rect);

      if (val > 0) {
        const vt = document.createElementNS(svgNS, 'text');
        vt.setAttribute('x', String(x + barW / 2));
        vt.setAttribute('y', String(Math.max(12, y - 5)));
        vt.setAttribute('text-anchor', 'middle');
        vt.setAttribute('font-size', '10');
        vt.setAttribute('font-weight', '700');
        vt.setAttribute('fill', 'currentColor');
        vt.setAttribute('opacity', '0.85');
        vt.textContent = String(val);
        svg.appendChild(vt);
      }

      if (idx % 2 === 0 || idx === series.length - 1) {
        const dt = document.createElementNS(svgNS, 'text');
        dt.setAttribute('x', String(x + barW / 2));
        dt.setAttribute('y', String(H - 8));
        dt.setAttribute('text-anchor', 'middle');
        dt.setAttribute('font-size', '9.5');
        dt.setAttribute('fill', 'currentColor');
        dt.setAttribute('opacity', '0.55');
        dt.textContent = pt.date.slice(5).replace('-', '/');
        svg.appendChild(dt);
      }
    });

    const totalPeriod = values.reduce((a, b) => a + b, 0);
    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    const labelMap = { activeUsers: 'Cumul jours-actifs', prayers: 'Prières sur 14 jours', signups: 'Nouvelles inscriptions' };
    legend.innerHTML = `<span>${labelMap[metric]} : <strong>${formatNumber(totalPeriod)}</strong></span><span>Pic journalier : <strong>${formatNumber(Math.max(...values))}</strong></span>`;

    dom.timelineChartBox.append(svg, legend);
  }

  function renderThemeDonut(themes) {
    dom.themeDonutBox.innerHTML = '';
    const entries = [
      { key: 'dark', label: 'Sombre OLED', count: themes.dark || 0, color: '#22C294' },
      { key: 'light', label: 'Clair Ivoire', count: themes.light || 0, color: '#E5BF6A' },
      { key: 'auto', label: 'Automatique', count: themes.auto || 0, color: '#38BDF8' }
    ];
    const total = entries.reduce((s, e) => s + e.count, 0);

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '110');
    svg.setAttribute('height', '110');
    svg.setAttribute('viewBox', '0 0 110 110');

    const r = 40;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    if (total === 0) {
      const bg = document.createElementNS(svgNS, 'circle');
      bg.setAttribute('cx', '55'); bg.setAttribute('cy', '55'); bg.setAttribute('r', String(r));
      bg.setAttribute('fill', 'none'); bg.setAttribute('stroke', 'currentColor');
      bg.setAttribute('stroke-opacity', '0.15'); bg.setAttribute('stroke-width', '14');
      svg.appendChild(bg);
    } else {
      for (const e of entries) {
        if (!e.count) continue;
        const len = (e.count / total) * circ;
        const c = document.createElementNS(svgNS, 'circle');
        c.setAttribute('cx', '55'); c.setAttribute('cy', '55'); c.setAttribute('r', String(r));
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', e.color);
        c.setAttribute('stroke-width', '14');
        c.setAttribute('stroke-dasharray', `${len.toFixed(2)} ${(circ - len).toFixed(2)}`);
        c.setAttribute('stroke-dashoffset', String(-offset));
        c.setAttribute('transform', 'rotate(-90 55 55)');
        svg.appendChild(c);
        offset += len;
      }
    }

    const centerText = document.createElementNS(svgNS, 'text');
    centerText.setAttribute('x', '55'); centerText.setAttribute('y', '59');
    centerText.setAttribute('text-anchor', 'middle');
    centerText.setAttribute('font-size', '16');
    centerText.setAttribute('font-weight', '800');
    centerText.setAttribute('fill', 'currentColor');
    centerText.textContent = String(total);
    svg.appendChild(centerText);

    const legend = document.createElement('div');
    legend.className = 'donut-legend';
    for (const e of entries) {
      const pct = total > 0 ? Math.round((e.count / total) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'legend-row';
      const left = document.createElement('span');
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = e.color;
      left.append(dot, document.createTextNode(e.label));
      const right = document.createElement('strong');
      right.textContent = `${e.count} (${pct} %)`;
      row.append(left, right);
      legend.appendChild(row);
    }

    dom.themeDonutBox.append(svg, legend);
  }

  function renderPrayerMethods(methods) {
    dom.prayerMethodsBox.innerHTML = '';
    if (!methods.length) {
      const span = document.createElement('span');
      span.className = 'field-hint';
      span.textContent = 'Aucune méthode enregistrée.';
      dom.prayerMethodsBox.appendChild(span);
      return;
    }
    for (const m of methods) {
      const chip = document.createElement('span');
      chip.className = 'stat-chip';
      const lbl = document.createTextNode(`${m.id} `);
      const st = document.createElement('strong');
      st.textContent = String(m.count);
      chip.append(lbl, st);
      dom.prayerMethodsBox.appendChild(chip);
    }
  }

  function renderBarsList(container, items, emptyText) {
    container.innerHTML = '';
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'muted-empty';
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }
    const max = Math.max(1, ...items.map((i) => i.count));
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'bar-item';
      const top = document.createElement('div');
      top.className = 'bar-top';
      const l = document.createElement('span');
      l.textContent = item.label;
      const r = document.createElement('strong');
      r.textContent = `${item.count}`;
      top.append(l, r);

      const track = document.createElement('div');
      track.className = 'bar-track';
      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = `${Math.max(8, Math.round((item.count / max) * 100))}%`;
      track.appendChild(fill);
      row.append(top, track);
      container.appendChild(row);
    }
  }

  function renderRecentUsers(users) {
    dom.recentUsersList.innerHTML = '';
    const slice = users.slice(0, 5);
    if (!slice.length) {
      const p = document.createElement('p');
      p.className = 'muted-empty';
      p.textContent = 'Aucun utilisateur inscrit pour le moment.';
      dom.recentUsersList.appendChild(p);
      return;
    }

    for (const u of slice) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-user-row';
      btn.addEventListener('click', () => openUserDrawer(u));

      const left = document.createElement('div');
      left.className = 'user-cell';
      const av = document.createElement('span');
      av.className = 'user-avatar-sm';
      av.textContent = (u.fullName || u.email || 'U').charAt(0).toUpperCase();
      const info = document.createElement('div');
      const nameLine = document.createElement('div');
      nameLine.className = 'user-name-line';
      nameLine.textContent = u.fullName;
      if (u.role === 'admin') {
        const tg = document.createElement('span');
        tg.className = 'tag tag-admin';
        tg.textContent = 'ADMIN';
        nameLine.appendChild(tg);
      }
      const sub = document.createElement('div');
      sub.className = 'user-email-sub';
      sub.textContent = `${u.email} · ${u.city}`;
      info.append(nameLine, sub);
      left.append(av, info);

      const right = document.createElement('div');
      right.style.textAlign = 'right';
      const act = document.createElement('div');
      act.style.fontSize = '0.78rem';
      act.style.fontWeight = '700';
      act.textContent = formatRelative(u.lastActivityAt);
      const metrics = document.createElement('div');
      metrics.className = 'user-email-sub';
      metrics.textContent = `🕌 ${u.prayersCompletedTotal} · 📖 p.${u.quranPage}`;
      right.append(act, metrics);

      btn.append(left, right);
      dom.recentUsersList.appendChild(btn);
    }
  }

  function renderOverviewBroadcast(announcements) {
    dom.overviewBroadcastBox.innerHTML = '';
    const now = Date.now();
    const live = announcements.filter((a) => a.active && (!a.expires_at || Date.parse(a.expires_at) > now));
    if (!live.length) {
      const p = document.createElement('p');
      p.className = 'muted-empty';
      p.textContent = 'Aucune annonce active actuellement. Publiez une annonce pour informer vos utilisateurs en direct.';
      dom.overviewBroadcastBox.appendChild(p);
      return;
    }
    const top = live[0];
    const km = KIND_META[top.kind] || KIND_META.spiritual;
    const box = document.createElement('div');
    box.className = `ann-live-preview kind-${top.kind || 'spiritual'}`;
    const head = document.createElement('div');
    head.className = 'ann-prev-top';
    const title = document.createElement('strong');
    title.textContent = top.title;
    const badge = document.createElement('span');
    badge.className = 'ann-prev-badge';
    badge.textContent = km.label;
    head.append(title, badge);
    const msg = document.createElement('p');
    msg.textContent = top.message;
    box.append(head, msg);
    if (live.length > 1) {
      const more = document.createElement('small');
      more.className = 'field-hint';
      more.textContent = `+ ${live.length - 1} autre(s) annonce(s) active(s)`;
      box.appendChild(more);
    }
    dom.overviewBroadcastBox.appendChild(box);
  }

  /* ==================== 2. GESTION UTILISATEURS ==================== */
  function getFilteredUsers() {
    const all = dashboardData?.users || [];
    const now = Date.now();
    const ms7d = 7 * 24 * 60 * 60 * 1000;
    const q = usersSearch.trim().toLowerCase();

    const filtered = all.filter((u) => {
      if (usersFilter === 'active7d') {
        const ts = u.lastActivityAt ? Date.parse(u.lastActivityAt) : 0;
        if (!ts || (now - ts) > ms7d) return false;
      } else if (usersFilter === 'synced' && !u.hasCloudState) {
        return false;
      } else if (usersFilter === 'banned' && !u.isBanned) {
        return false;
      } else if (usersFilter === 'admin' && u.role !== 'admin') {
        return false;
      }
      if (q) {
        const hay = `${u.fullName} ${u.email} ${u.city} ${u.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (usersSort === 'created') return (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0);
      if (usersSort === 'prayers') return (b.prayersCompletedTotal || 0) - (a.prayersCompletedTotal || 0);
      if (usersSort === 'quran') return (b.quranPage || 0) - (a.quranPage || 0);
      if (usersSort === 'name') return (a.fullName || '').localeCompare(b.fullName || '', 'fr');
      return (Date.parse(b.lastActivityAt || '') || 0) - (Date.parse(a.lastActivityAt || '') || 0);
    });

    return filtered;
  }

  function renderUsersTable() {
    const list = getFilteredUsers();
    const total = dashboardData?.users?.length || 0;
    dom.usersCountMeta.textContent = `${list.length} utilisateur(s) affiché(s) sur ${total}`;
    dom.usersTableBody.innerHTML = '';

    if (!list.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'muted-empty';
      td.textContent = 'Aucun utilisateur ne correspond à ce filtre.';
      tr.appendChild(td);
      dom.usersTableBody.appendChild(tr);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const u of list) {
      const tr = document.createElement('tr');

      // Col 1: User
      const tdUser = document.createElement('td');
      const cell = document.createElement('div');
      cell.className = 'user-cell';
      const av = document.createElement('span');
      av.className = 'user-avatar-sm';
      av.textContent = (u.fullName || u.email || 'U').charAt(0).toUpperCase();
      const wrap = document.createElement('div');
      const nl = document.createElement('div');
      nl.className = 'user-name-line';
      nl.textContent = u.fullName;
      if (u.role === 'admin') {
        const tag = document.createElement('span');
        tag.className = 'tag tag-admin';
        tag.textContent = 'ADMIN';
        nl.appendChild(tag);
      }
      if (u.isBanned) {
        const tag = document.createElement('span');
        tag.className = 'tag tag-banned';
        tag.textContent = 'SUSPENDU';
        nl.appendChild(tag);
      }
      const em = document.createElement('div');
      em.className = 'user-email-sub';
      em.textContent = u.email;
      wrap.append(nl, em);
      cell.append(av, wrap);
      tdUser.appendChild(cell);

      // Col 2: Location & App version
      const tdLoc = document.createElement('td');
      const locMain = document.createElement('div');
      locMain.textContent = u.city;
      const locSub = document.createElement('div');
      locSub.className = 'user-email-sub';
      const verTag = u.appVersion ? `v${u.appVersion}` : '≤ v72';
      const platTag = u.deviceBrand ? `${u.platform} (${u.deviceBrand})` : (u.platform || '—');
      locSub.textContent = `${verTag} · ${platTag} · ${u.prayerMethod}`;
      tdLoc.append(locMain, locSub);

      // Col 3: Spiritual
      const tdSp = document.createElement('td');
      const sp1 = document.createElement('div');
      sp1.textContent = `🕌 ${u.prayersCompletedTotal} prières · 📖 p.${u.quranPage}`;
      const sp2 = document.createElement('div');
      sp2.className = 'user-email-sub';
      sp2.textContent = `📿 ${u.tasbihTotalToday} tasbih · ${RECITER_LABELS[u.reciterId] || u.reciterId}`;
      tdSp.append(sp1, sp2);

      // Col 4: Tasks & Focus
      const tdTf = document.createElement('td');
      const tf1 = document.createElement('div');
      tf1.textContent = `${u.tasksCompleted}/${u.tasksTotal} tâches`;
      const tf2 = document.createElement('div');
      tf2.className = 'user-email-sub';
      tf2.textContent = `⏱ ${u.focusMinutesTotal} min · 🔥 ${u.bestStreak} j`;
      tdTf.append(tf1, tf2);

      // Col 5: Activity
      const tdAct = document.createElement('td');
      const act1 = document.createElement('div');
      act1.textContent = formatRelative(u.lastActivityAt);
      const act2 = document.createElement('div');
      act2.className = 'user-email-sub';
      act2.textContent = `Inscrit : ${formatDateTime(u.createdAt)}`;
      tdAct.append(act1, act2);

      // Col 6: Action
      const tdBtn = document.createElement('td');
      tdBtn.className = 'col-right';
      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'btn btn-secondary btn-sm';
      detailBtn.textContent = 'Gérer';
      detailBtn.addEventListener('click', () => openUserDrawer(u));
      tdBtn.appendChild(detailBtn);

      tr.append(tdUser, tdLoc, tdSp, tdTf, tdAct, tdBtn);
      frag.appendChild(tr);
    }
    dom.usersTableBody.appendChild(frag);
  }

  function exportUsersCsv() {
    const list = getFilteredUsers();
    if (!list.length) {
      showToast('Aucun utilisateur à exporter.', true);
      return;
    }
    const headers = ['ID', 'Nom', 'Email', 'Role', 'Statut', 'Version', 'Plateforme', 'Marque', 'Ville', 'Methode', 'Prieres_Total', 'Sourate', 'Page_Coran', 'Tasbih_Jour', 'Taches_Total', 'Taches_Terminees', 'Focus_Min', 'Meilleure_Serie', 'Inscrit_Le', 'Derniere_Activite'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [headers.map(esc).join(';')];
    for (const u of list) {
      rows.push([
        u.id, u.fullName, u.email, u.role, u.isBanned ? 'Suspendu' : 'Actif',
        u.appVersion ? `v${u.appVersion}` : '<= v72', u.platform || '', u.deviceBrand || '',
        u.city, u.prayerMethod, u.prayersCompletedTotal, u.quranSurah, u.quranPage,
        u.tasbihTotalToday, u.tasksTotal, u.tasksCompleted, u.focusMinutesTotal,
        u.bestStreak, u.createdAt || '', u.lastActivityAt || ''
      ].map(esc).join(';'));
    }
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan-utilisateurs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Export CSV généré (${list.length} compte(s)).`);
  }

  /* ==================== TIROIR FICHE UTILISATEUR ==================== */
  function openUserDrawer(u) {
    selectedUserId = u.id;
    dom.drawerRecoveryBox.hidden = true;
    dom.drawerRecoveryInput.value = '';
    renderUserDrawer(u);
    dom.drawerBackdrop.hidden = false;
  }

  function closeUserDrawer() {
    selectedUserId = null;
    dom.drawerBackdrop.hidden = true;
  }

  function renderUserDrawer(u) {
    const isSelf = dashboardData?.admin?.id === u.id;
    dom.drawerAvatar.textContent = (u.fullName || u.email || 'U').charAt(0).toUpperCase();
    dom.drawerUserName.textContent = u.fullName;
    dom.drawerUserEmail.textContent = u.email;
    dom.drawerRenameInput.value = u.fullName;

    dom.drawerBadges.innerHTML = '';
    const badges = [
      u.role === 'admin' ? { txt: '🛡 SUPER ADMIN', cls: 'tag-admin' } : { txt: 'Compte Standard', cls: 'tag-info' },
      u.isBanned ? { txt: 'Compte Suspendu', cls: 'tag-banned' } : { txt: 'Compte Actif', cls: 'tag-active' },
      u.hasCloudState ? { txt: `☁ Cloud (${formatBytes(u.stateSizeBytes)})`, cls: 'tag-active' } : { txt: 'Aucune synchro cloud', cls: 'tag-paused' }
    ];
    for (const b of badges) {
      const sp = document.createElement('span');
      sp.className = `tag ${b.cls}`;
      sp.textContent = b.txt;
      dom.drawerBadges.appendChild(sp);
    }

    const stats = [
      { l: 'Prières accomplies', v: `${u.prayersCompletedTotal} (${u.prayersToday}/5 auj.)` },
      { l: 'Le Saint Coran', v: `Sourate ${u.quranSurah} · Page ${u.quranPage}` },
      { l: 'Tasbih & Adhkar (auj.)', v: `${u.tasbihTotalToday} · ${u.adhkarDoneToday}` },
      { l: 'Tâches', v: `${u.tasksCompleted} / ${u.tasksTotal}` },
      { l: 'Focus cumulé', v: `${u.focusMinutesTotal} min` },
      { l: 'Meilleure série', v: `${u.bestStreak} jour(s)` },
      { l: 'Favoris', v: `${u.favDuasCount} duas · ${u.favSurahsCount} sourates` },
      { l: 'Récitateur préféré', v: RECITER_LABELS[u.reciterId] || u.reciterId }
    ];
    dom.drawerStatsGrid.innerHTML = '';
    for (const st of stats) {
      const box = document.createElement('div');
      box.className = 'mini-stat';
      const s = document.createElement('span');
      s.textContent = st.l;
      const v = document.createElement('strong');
      v.textContent = st.v;
      box.append(s, v);
      dom.drawerStatsGrid.appendChild(box);
    }

    const metaRows = [
      ['ID Supabase', u.id],
      ['Application', `${u.appVersion ? `v${u.appVersion}` : '≤ v72'} · ${u.platform || '—'}${u.deviceBrand ? ` (${u.deviceBrand})` : ''}`],
      ['Ville prière', `${u.city} (${u.prayerMethod})`],
      ['Thème', u.theme],
      ['Inscrit le', formatDateTime(u.createdAt)],
      ['Dernière connexion', formatDateTime(u.lastSignInAt)],
      ['Dernière synchro', formatDateTime(u.lastSyncedAt)]
    ];
    dom.drawerMetaDl.innerHTML = '';
    for (const [k, v] of metaRows) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      dom.drawerMetaDl.append(dt, dd);
    }

    dom.btnDrawerBan.disabled = isSelf;
    dom.btnDrawerBan.querySelector('span').textContent = u.isBanned
      ? '✓ Réactiver ce compte'
      : '⏸ Suspendre ce compte';
    dom.btnDrawerDelete.disabled = isSelf;
    dom.drawerSelfNote.hidden = !isSelf;
  }

  /* ==================== 3. ANNONCES EN DIRECT ==================== */
  function syncAnnouncementPreview() {
    const title = dom.annTitle.value.trim() || 'Votre titre ici';
    const msg = dom.annMessage.value.trim() || 'Votre message apparaîtra exactement ainsi dans Mizan.';
    const kind = dom.annKind.value || 'spiritual';
    const cta = dom.annCtaLabel.value.trim();

    dom.annLivePreview.className = `ann-live-preview kind-${kind}`;
    dom.annPrevTitle.textContent = title;
    dom.annPrevBadge.textContent = (KIND_META[kind] || KIND_META.spiritual).label;
    dom.annPrevMsg.textContent = msg;
    if (cta) {
      dom.annPrevCta.textContent = `${cta} →`;
      dom.annPrevCta.hidden = false;
    } else {
      dom.annPrevCta.hidden = true;
    }
  }

  function resetAnnouncementForm() {
    dom.annId.value = '';
    dom.annTitle.value = '';
    dom.annMessage.value = '';
    dom.annKind.value = 'spiritual';
    dom.annExpires.value = '';
    dom.annCtaLabel.value = '';
    dom.annCtaUrl.value = '';
    dom.annActive.checked = true;
    dom.annPinned.checked = false;
    dom.annFormHeading.textContent = 'Nouvelle annonce en direct';
    dom.btnAnnSave.querySelector('span').textContent = "Publier l'annonce";
    dom.btnAnnReset.hidden = true;
    syncAnnouncementPreview();
  }

  function editAnnouncement(a) {
    dom.annId.value = a.id;
    dom.annTitle.value = a.title || '';
    dom.annMessage.value = a.message || '';
    dom.annKind.value = a.kind || 'spiritual';
    dom.annExpires.value = formatDateForLocalInput(a.expires_at);
    dom.annCtaLabel.value = a.cta_label || '';
    dom.annCtaUrl.value = a.cta_url || '';
    dom.annActive.checked = Boolean(a.active);
    dom.annPinned.checked = Boolean(a.pinned);
    dom.annFormHeading.textContent = "Modifier l'annonce";
    dom.btnAnnSave.querySelector('span').textContent = 'Enregistrer les modifications';
    dom.btnAnnReset.hidden = false;
    syncAnnouncementPreview();
    dom.annTitle.focus();
  }

  function renderAnnouncementsList() {
    const list = dashboardData?.announcements || [];
    dom.announcementsList.innerHTML = '';
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'muted-empty';
      p.textContent = 'Aucune annonce créée pour le moment.';
      dom.announcementsList.appendChild(p);
      return;
    }

    const now = Date.now();
    for (const a of list) {
      const expired = a.expires_at && Date.parse(a.expires_at) <= now;
      const km = KIND_META[a.kind] || KIND_META.spiritual;

      const card = document.createElement('div');
      card.className = 'ann-item';

      const head = document.createElement('div');
      head.className = 'ann-item-head';
      const title = document.createElement('span');
      title.className = 'ann-item-title';
      title.textContent = `${a.pinned ? '📌 ' : ''}${a.title}`;

      const badges = document.createElement('div');
      badges.style.display = 'flex';
      badges.style.gap = '5px';
      const kindTag = document.createElement('span');
      kindTag.className = `tag ${km.tag}`;
      kindTag.textContent = km.label;
      const stateTag = document.createElement('span');
      stateTag.className = `tag ${expired ? 'tag-banned' : (a.active ? 'tag-active' : 'tag-paused')}`;
      stateTag.textContent = expired ? 'Expirée' : (a.active ? 'En ligne' : 'En pause');
      badges.append(kindTag, stateTag);
      head.append(title, badges);

      const msg = document.createElement('p');
      msg.className = 'ann-item-msg';
      msg.textContent = a.message;

      const meta = document.createElement('div');
      meta.className = 'ann-item-meta';
      const dateSpan = document.createElement('span');
      dateSpan.textContent = a.expires_at
        ? `Créée ${formatRelative(a.created_at)} · Expire le ${formatDateTime(a.expires_at)}`
        : `Créée ${formatRelative(a.created_at)}`;

      const actions = document.createElement('div');
      actions.className = 'ann-item-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-secondary btn-sm';
      toggleBtn.textContent = a.active ? 'Pause' : 'Activer';
      toggleBtn.addEventListener('click', async () => {
        try {
          await callAdminApi('toggle_announcement', { id: a.id, active: !a.active });
          showToast(a.active ? 'Annonce mise en pause.' : 'Annonce remise en ligne.');
          await refreshOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.textContent = 'Modifier';
      editBtn.addEventListener('click', () => editAnnouncement(a));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger-soft btn-sm';
      delBtn.textContent = 'Supprimer';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Supprimer définitivement l'annonce « ${a.title} » ?`)) return;
        try {
          await callAdminApi('delete_announcement', { id: a.id });
          showToast('Annonce supprimée.');
          if (dom.annId.value === a.id) resetAnnouncementForm();
          await refreshOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      actions.append(toggleBtn, editBtn, delBtn);
      meta.append(dateSpan, actions);
      card.append(head, msg, meta);
      dom.announcementsList.appendChild(card);
    }
  }

  /* ==================== 4. SYSTÈME, VERSIONS & CONFIG ==================== */
  function renderConfigForm() {
    const cfg = dashboardData?.config;
    if (!cfg) return;
    dom.cfgWisdomText.value = cfg.daily_wisdom_text || '';
    dom.cfgWisdomSource.value = cfg.daily_wisdom_source || '';
    dom.cfgMinVersion.value = String(cfg.min_recommended_version || 1);
    dom.cfgMaintenanceMode.checked = Boolean(cfg.maintenance_mode);
    dom.cfgMaintenanceMsg.value = cfg.maintenance_message || '';
  }

  function renderSystemDbMetrics() {
    dom.sysApiLatency.textContent = `${lastApiLatencyMs} ms`;
    const totalBytes = (dashboardData?.users || []).reduce((sum, u) => sum + (u.stateSizeBytes || 0), 0);
    dom.sysDbStorage.textContent = `Stockage cloud : ${formatBytes(totalBytes)} (${dashboardData?.kpis?.syncedUsers || 0} profils)`;
  }

  async function loadGithubAndVersionStatus() {
    try {
      const [verResp, relResp, runsResp] = await Promise.all([
        fetch(`https://mouhametsow-hue.github.io/Mizan/version.json?t=${Date.now()}`).catch(() => null),
        fetch('https://api.github.com/repos/mouhametsow-hue/Mizan/releases/latest').catch(() => null),
        fetch('https://api.github.com/repos/mouhametsow-hue/Mizan/actions/runs?per_page=6').catch(() => null)
      ]);

      if (verResp && verResp.ok) {
        const ver = await verResp.json();
        dom.sysPwaVersion.textContent = `v${ver.versionCode} (${ver.versionName})`;
        dom.sysPwaNotes.textContent = String(ver.notes || '').slice(0, 90);
      }

      if (relResp && relResp.ok) {
        const rel = await relResp.json();
        const apk = (rel.assets || []).find((a) => a.name === 'Mizan.apk') || rel.assets?.[0];
        if (apk) {
          dom.sysApkSize.textContent = `${(apk.size / (1024 * 1024)).toFixed(2)} Mo`;
          dom.sysApkDate.textContent = `Publié : ${formatDateTime(apk.updated_at)}`;
        }
      }

      if (runsResp && runsResp.ok) {
        const runs = await runsResp.json();
        const items = (runs.workflow_runs || []).slice(0, 6);
        dom.githubRunsList.innerHTML = '';
        if (!items.length) {
          dom.githubRunsList.innerHTML = '<p class="muted-empty">Aucun déploiement récent.</p>';
        } else {
          for (const r of items) {
            const row = document.createElement('a');
            row.className = 'run-row';
            row.href = r.html_url || '#';
            row.target = '_blank';
            row.rel = 'noopener noreferrer';

            const left = document.createElement('div');
            const name = document.createElement('div');
            name.style.fontWeight = '700';
            name.textContent = r.name || 'Workflow';
            const sub = document.createElement('div');
            sub.className = 'user-email-sub';
            sub.textContent = `${String(r.head_sha || '').slice(0, 7)} · ${formatRelative(r.updated_at)}`;
            left.append(name, sub);

            const stTag = document.createElement('span');
            const ok = r.conclusion === 'success';
            const running = r.status !== 'completed';
            stTag.className = `tag ${running ? 'tag-warn' : (ok ? 'tag-active' : 'tag-banned')}`;
            stTag.textContent = running ? 'En cours' : (ok ? 'Réussi' : (r.conclusion || 'Échec'));

            row.append(left, stTag);
            dom.githubRunsList.appendChild(row);
          }
        }
      }
    } catch (_) {}
  }

  /* ==================== 5. JOURNAL D'AUDIT ==================== */
  function renderAuditTable() {
    const logs = dashboardData?.auditLogs || [];
    dom.auditTableBody.innerHTML = '';
    if (!logs.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'muted-empty';
      td.textContent = 'Aucune action administrateur enregistrée pour le moment.';
      tr.appendChild(td);
      dom.auditTableBody.appendChild(tr);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const log of logs) {
      const tr = document.createElement('tr');
      const tdDate = document.createElement('td');
      tdDate.textContent = formatDateTime(log.created_at);
      const tdAdmin = document.createElement('td');
      tdAdmin.textContent = log.admin_email || '—';
      const tdAction = document.createElement('td');
      const tag = document.createElement('span');
      tag.className = `tag ${String(log.action || '').includes('delete') || String(log.action || '').includes('suspend') ? 'tag-banned' : 'tag-active'}`;
      tag.textContent = log.action || '—';
      tdAction.appendChild(tag);
      const tdTarget = document.createElement('td');
      tdTarget.textContent = log.target_id ? `${log.target_type} · ${String(log.target_id).slice(0, 12)}` : (log.target_type || '—');
      const tdDetails = document.createElement('td');
      tdDetails.className = 'user-email-sub';
      tdDetails.textContent = log.details ? JSON.stringify(log.details) : '{}';
      tr.append(tdDate, tdAdmin, tdAction, tdTarget, tdDetails);
      frag.appendChild(tr);
    }
    dom.auditTableBody.appendChild(frag);
  }

  /* ==================== ACTUALISATION & ÉVÉNEMENTS ==================== */
  async function refreshOverview() {
    dom.btnRefreshAll.disabled = true;
    try {
      dashboardData = await callAdminApi('overview');
      renderAll();
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        persistSession(null);
        showLoginGate(err.message);
      } else {
        showToast(err.message || "Erreur d'actualisation", true);
      }
    } finally {
      dom.btnRefreshAll.disabled = false;
    }
  }

  function bindEvents() {
    dom.loginForm.addEventListener('submit', handleLoginSubmit);
    dom.togglePwdBtn.addEventListener('click', () => {
      dom.passwordInput.type = dom.passwordInput.type === 'password' ? 'text' : 'password';
    });

    dom.navLinks.forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });
    dom.btnOpenSidebar.addEventListener('click', openMobileSidebar);
    dom.btnCloseSidebar.addEventListener('click', closeMobileSidebar);
    dom.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    dom.btnRefreshAll.addEventListener('click', async () => {
      await refreshOverview();
      loadGithubAndVersionStatus();
      showToast('Données actualisées.');
    });

    dom.btnThemeToggle.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'light' ? 'dark' : 'light');
    });

    dom.btnSignout.addEventListener('click', () => {
      persistSession(null, { explicitSignOut: true });
      dashboardData = null;
      showLoginGate('');
      showToast('Déconnecté du Dashboard Admin.');
    });

    dom.btnGotoUsers.addEventListener('click', () => switchSection('users'));
    dom.btnGotoAnnouncements.addEventListener('click', () => switchSection('announcements'));

    dom.timelineMetricTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-metric]');
      if (!btn || !dashboardData) return;
      activeTimelineMetric = btn.dataset.metric;
      dom.timelineMetricTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderTimelineChart(dashboardData.charts?.timeline14d || [], activeTimelineMetric);
    });

    // Users controls
    dom.usersSearch.addEventListener('input', () => {
      usersSearch = dom.usersSearch.value;
      renderUsersTable();
    });
    dom.usersFilterPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      usersFilter = btn.dataset.filter;
      dom.usersFilterPills.querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p === btn));
      renderUsersTable();
    });
    dom.usersSort.addEventListener('change', () => {
      usersSort = dom.usersSort.value;
      renderUsersTable();
    });
    dom.btnExportUsersCsv.addEventListener('click', exportUsersCsv);

    // User drawer
    dom.btnCloseDrawer.addEventListener('click', closeUserDrawer);
    dom.drawerBackdrop.addEventListener('click', (e) => {
      if (e.target === dom.drawerBackdrop) closeUserDrawer();
    });

    dom.drawerRenameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullName = dom.drawerRenameInput.value.trim();
      if (!selectedUserId || !fullName) return;
      try {
        await callAdminApi('update_user_name', { userId: selectedUserId, fullName });
        showToast('Nom mis à jour.');
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    dom.btnDrawerRecovery.addEventListener('click', async () => {
      const u = dashboardData?.users?.find((x) => x.id === selectedUserId);
      if (!u) return;
      dom.btnDrawerRecovery.disabled = true;
      try {
        const res = await callAdminApi('generate_recovery_link', { userId: u.id, email: u.email });
        dom.drawerRecoveryInput.value = res.actionLink || '';
        dom.drawerRecoveryBox.hidden = false;
        showToast('Lien de réinitialisation généré.');
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        dom.btnDrawerRecovery.disabled = false;
      }
    });

    dom.btnCopyRecovery.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(dom.drawerRecoveryInput.value);
        showToast('Lien copié dans le presse-papiers.');
      } catch (_) {
        dom.drawerRecoveryInput.select();
        showToast('Sélectionné : utilisez Ctrl+C pour copier.');
      }
    });

    dom.btnDrawerBan.addEventListener('click', async () => {
      const u = dashboardData?.users?.find((x) => x.id === selectedUserId);
      if (!u) return;
      const nextBan = !u.isBanned;
      const ok = window.confirm(
        nextBan
          ? `Suspendre le compte ${u.email} ? L'utilisateur ne pourra plus se connecter au cloud.`
          : `Réactiver le compte ${u.email} ?`
      );
      if (!ok) return;
      try {
        await callAdminApi('toggle_ban_user', { userId: u.id, ban: nextBan });
        showToast(nextBan ? 'Compte suspendu.' : 'Compte réactivé.');
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    dom.btnDrawerDelete.addEventListener('click', async () => {
      const u = dashboardData?.users?.find((x) => x.id === selectedUserId);
      if (!u) return;
      const typed = window.prompt(`Action irréversible ! Saisissez l'e-mail « ${u.email} » pour confirmer la suppression définitive :`);
      if (!typed || typed.trim().toLowerCase() !== u.email.toLowerCase()) {
        showToast('Suppression annulée.');
        return;
      }
      try {
        await callAdminApi('delete_user', { userId: u.id, email: u.email });
        closeUserDrawer();
        showToast(`Compte ${u.email} supprimé définitivement.`);
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Announcements
    [dom.annTitle, dom.annMessage, dom.annKind, dom.annCtaLabel].forEach((el) => {
      el.addEventListener('input', syncAnnouncementPreview);
      el.addEventListener('change', syncAnnouncementPreview);
    });
    dom.btnAnnReset.addEventListener('click', resetAnnouncementForm);
    dom.annForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      dom.btnAnnSave.disabled = true;
      try {
        await callAdminApi('save_announcement', {
          id: dom.annId.value || null,
          title: dom.annTitle.value.trim(),
          message: dom.annMessage.value.trim(),
          kind: dom.annKind.value,
          cta_label: dom.annCtaLabel.value.trim() || null,
          cta_url: dom.annCtaUrl.value.trim() || null,
          active: dom.annActive.checked,
          pinned: dom.annPinned.checked,
          expires_at: dom.annExpires.value ? new Date(dom.annExpires.value).toISOString() : null
        });
        showToast(dom.annId.value ? 'Annonce modifiée.' : 'Annonce publiée en direct !');
        resetAnnouncementForm();
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        dom.btnAnnSave.disabled = false;
      }
    });

    // Remote Config
    dom.configForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      dom.btnCfgSave.disabled = true;
      try {
        await callAdminApi('update_config', {
          daily_wisdom_text: dom.cfgWisdomText.value.trim(),
          daily_wisdom_source: dom.cfgWisdomSource.value.trim(),
          min_recommended_version: Number(dom.cfgMinVersion.value) || 1,
          maintenance_mode: dom.cfgMaintenanceMode.checked,
          maintenance_message: dom.cfgMaintenanceMsg.value.trim()
        });
        showToast('Configuration globale enregistrée et active !');
        await refreshOverview();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        dom.btnCfgSave.disabled = false;
      }
    });

    dom.btnRefreshGithub.addEventListener('click', () => {
      loadGithubAndVersionStatus();
      showToast('Statut GitHub actualisé.');
    });

    dom.btnExportAuditJson.addEventListener('click', () => {
      const logs = dashboardData?.auditLogs || [];
      const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mizan-audit-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Journal d’audit exporté en JSON.');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.drawerBackdrop.hidden) closeUserDrawer();
    });
  }

  /* ==================== DÉMARRAGE ==================== */
  async function init() {
    applyTheme(localStorage.getItem(ADMIN_THEME_KEY) || 'dark');
    bindEvents();
    syncAnnouncementPreview();

    const saved = loadInitialSession();
    if (saved?.access_token) {
      session = saved;
      dom.checkingBanner.hidden = false;
      try {
        await loadOverviewAndEnter();
        return;
      } catch (err) {
        // Si ce n'est pas un admin ou session expirée, affiche l'écran de connexion proprement
        persistSession(null);
        showLoginGate(err.status === 403 ? 'Le compte connecté dans Mizan ne possède pas les droits Administrateur.' : '');
        return;
      }
    }
    showLoginGate('');
  }

  init();
})();
