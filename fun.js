// ==UserScript==
// @name         Rewards Management System (RMS)
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  A digital school rewards & behaviour platform with login, points, cards, leaderboard, and admin tools.
// @author       RMS
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ─── Storage ────────────────────────────────────────────────────────────────
  function load(key, def) {
    try { const v = GM_getValue(key); return v !== undefined ? JSON.parse(v) : def; } catch { return def; }
  }
  function save(key, val) { GM_setValue(key, JSON.stringify(val)); }

  const KEYS = { users: 'rms_users', logs: 'rms_logs' };
  const ADMIN = { username: 'Finn.M', password: 'Doups2026' };

  function initStorage() {
    let users = load(KEYS.users, null);
    if (!users) {
      users = {
        'Finn.M': { username: 'Finn.M', password: 'Doups2026', role: 'admin', points: 0, cooldown: 0, lastGave: null }
      };
      save(KEYS.users, users);
    }
    if (!load(KEYS.logs, null)) save(KEYS.logs, []);
  }

  const CARDS = {
    affirmation: { label: 'Advanced Affirmation', points: 1, color: '#22c55e', emoji: '🟢' },
    merit:       { label: 'Merit',                points: 4, color: '#eab308', emoji: '🟡' },
    challenge:   { label: 'Challenge',            points: -1, color: '#60a5fa', emoji: '🔵' },
    white:       { label: 'White Card',           points: -4, color: '#94a3b8', emoji: '⚪' },
  };

  // ─── State ───────────────────────────────────────────────────────────────────
  let currentUser = null;
  let currentPage = 'login';

  // ─── Styles ──────────────────────────────────────────────────────────────────
  GM_addStyle(`
    @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@700;800&display=swap');

    #rms-launcher {
      position: fixed; bottom: 24px; right: 24px; z-index: 999998;
      width: 52px; height: 52px; border-radius: 50%;
      background: #7c3aed; border: none; cursor: pointer;
      font-size: 22px; box-shadow: 0 4px 20px #7c3aed88;
      display: flex; align-items: center; justify-content: center;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    #rms-launcher:hover { transform: scale(1.1); box-shadow: 0 6px 28px #7c3aedaa; }

    #rms-overlay {
      position: fixed; inset: 0; z-index: 999999;
      background: rgba(0,0,0,0.75); backdrop-filter: blur(4px);
      display: flex; align-items: center; justify-content: center;
    }
    #rms-overlay.hidden { display: none; }

    #rms-app {
      width: 900px; max-width: 96vw; height: 85vh; max-height: 700px;
      background: #0d0d0f; border: 1px solid #222; border-radius: 16px;
      display: flex; overflow: hidden;
      font-family: 'DM Mono', monospace; color: #e2e8f0;
      box-shadow: 0 24px 80px rgba(0,0,0,0.7);
    }

    /* Sidebar */
    #rms-sidebar {
      width: 190px; background: #0a0a0c; border-right: 1px solid #1a1a22;
      display: flex; flex-direction: column; padding: 20px 0; flex-shrink: 0;
    }
    .rms-logo { padding: 0 18px; margin-bottom: 28px; }
    .rms-logo-title { font-family: 'Syne', sans-serif; font-size: 22px; font-weight: 800; color: #e2e8f0; }
    .rms-logo-sub { font-size: 9px; color: #444; letter-spacing: 1.5px; text-transform: uppercase; margin-top: 2px; }
    .rms-nav-btn {
      display: block; width: 100%; text-align: left;
      padding: 9px 18px; background: transparent;
      color: #555; border: none; border-left: 2px solid transparent;
      font-size: 12px; cursor: pointer; transition: all 0.15s;
      font-family: 'DM Mono', monospace; letter-spacing: 0.3px;
    }
    .rms-nav-btn:hover { color: #e2e8f0; background: #111; }
    .rms-nav-btn.active { color: #e2e8f0; background: #141418; border-left-color: #7c3aed; }
    .rms-sidebar-footer { padding: 14px 18px; border-top: 1px solid #1a1a22; margin-top: auto; }
    .rms-user-name { font-size: 11px; color: #888; margin-bottom: 2px; }
    .rms-user-pts {
      font-family: 'Syne', sans-serif; font-size: 26px; font-weight: 800;
    }
    .rms-logout-btn {
      margin-top: 10px; width: 100%; padding: 6px; background: transparent;
      border: 1px solid #2a2a35; border-radius: 6px; color: #666;
      font-size: 11px; cursor: pointer; font-family: 'DM Mono', monospace;
      transition: all 0.2s;
    }
    .rms-logout-btn:hover { border-color: #555; color: #e2e8f0; }

    /* Main area */
    #rms-main {
      flex: 1; overflow-y: auto; padding: 28px;
      scrollbar-width: thin; scrollbar-color: #333 #111;
    }
    #rms-main::-webkit-scrollbar { width: 4px; }
    #rms-main::-webkit-scrollbar-track { background: #111; }
    #rms-main::-webkit-scrollbar-thumb { background: #333; border-radius: 2px; }

    /* Login */
    #rms-login-wrap {
      width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
    }
    .rms-login-box { width: 320px; }
    .rms-login-title {
      font-family: 'Syne', sans-serif; font-size: 32px; font-weight: 800;
      text-align: center; margin-bottom: 4px;
    }
    .rms-login-sub { font-size: 10px; color: #555; text-align: center; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 28px; }

    /* Shared UI */
    .rms-card {
      background: #141418; border: 1px solid #222; border-radius: 10px; padding: 18px;
    }
    .rms-input {
      width: 100%; padding: 8px 11px; background: #0d0d0f;
      border: 1px solid #2a2a35; border-radius: 6px; color: #e2e8f0;
      font-size: 12px; outline: none; font-family: 'DM Mono', monospace;
      transition: border-color 0.2s; box-sizing: border-box;
    }
    .rms-input:focus { border-color: #7c3aed; }
    .rms-label { font-size: 10px; color: #555; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; display: block; }
    .rms-field { margin-bottom: 12px; }
    .rms-btn {
      padding: 8px 16px; border: 1px solid #333; background: transparent;
      color: #e2e8f0; border-radius: 6px; font-size: 12px; cursor: pointer;
      font-family: 'DM Mono', monospace; transition: all 0.2s;
    }
    .rms-btn:hover { background: #1e1e24; border-color: #555; }
    .rms-btn-primary { background: #7c3aed !important; border-color: #7c3aed !important; color: white !important; }
    .rms-btn-primary:hover { background: #6d28d9 !important; border-color: #6d28d9 !important; }
    .rms-btn-danger { border-color: #ef4444 !important; color: #ef4444 !important; }
    .rms-btn-danger:hover { background: #ef44441a !important; }
    .rms-btn-sm { padding: 5px 10px; font-size: 11px; }
    .rms-page-title { font-family: 'Syne', sans-serif; font-size: 26px; font-weight: 800; margin-bottom: 6px; }
    .rms-page-sub { font-size: 12px; color: #555; margin-bottom: 22px; }
    .rms-error { font-size: 11px; color: #ef4444; margin-top: -6px; margin-bottom: 8px; }
    .rms-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .rms-grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-bottom: 20px; }
    .rms-grid4 { display: grid; grid-template-columns: repeat(4,1fr); gap: 10px; margin-bottom: 20px; }
    .rms-stat-num { font-family: 'Syne', sans-serif; font-size: 28px; font-weight: 800; }
    .rms-log-entry {
      padding: 9px 12px; background: #0d0d0f; border-radius: 7px;
      border: 1px solid #1e1e24; font-size: 11px; margin-bottom: 6px;
    }
    .rms-log-row { display: flex; justify-content: space-between; align-items: center; }
    .rms-log-reason { color: #444; margin-top: 2px; }
    .rms-log-time { color: #333; margin-top: 2px; }
    .rms-lb-row {
      display: flex; align-items: center; gap: 14px;
      padding: 12px 16px; border-radius: 9px; margin-bottom: 6px;
    }
    .rms-user-row {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 14px; border-radius: 9px; margin-bottom: 6px;
    }
    .rms-close-btn {
      position: absolute; top: 14px; right: 18px;
      background: transparent; border: none; color: #555; font-size: 22px;
      cursor: pointer; line-height: 1; padding: 4px;
    }
    .rms-close-btn:hover { color: #e2e8f0; }

    /* Toast */
    #rms-toast {
      position: fixed; bottom: 90px; right: 24px; z-index: 1000000;
      padding: 11px 18px; border-radius: 8px; font-size: 12px;
      font-family: 'DM Mono', monospace; color: white;
      animation: rmsSlide 0.3s ease;
      pointer-events: none;
    }
    #rms-toast.hidden { display: none; }
    @keyframes rmsSlide { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  `);

  // ─── DOM Setup ───────────────────────────────────────────────────────────────
  const launcher = document.createElement('button');
  launcher.id = 'rms-launcher';
  launcher.title = 'Open RMS';
  launcher.innerHTML = '🏅';
  document.body.appendChild(launcher);

  const overlay = document.createElement('div');
  overlay.id = 'rms-overlay';
  overlay.className = 'hidden';
  overlay.innerHTML = `
    <div id="rms-app">
      <div id="rms-sidebar" style="display:none"></div>
      <div id="rms-main"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const toast = document.createElement('div');
  toast.id = 'rms-toast';
  toast.className = 'hidden';
  document.body.appendChild(toast);

  let toastTimer;
  function showToast(msg, type = 'success') {
    toast.textContent = msg;
    toast.style.background = type === 'success' ? '#15803d' : '#b91c1c';
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 3000);
  }

  launcher.addEventListener('click', () => {
    overlay.classList.toggle('hidden');
    if (!overlay.classList.contains('hidden')) render();
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.add('hidden');
  });

  // ─── Render Engine ───────────────────────────────────────────────────────────
  function render() {
    const sidebar = document.getElementById('rms-sidebar');
    const main = document.getElementById('rms-main');

    if (!currentUser) {
      sidebar.style.display = 'none';
      main.innerHTML = '';
      renderLogin(main);
      return;
    }

    sidebar.style.display = 'flex';
    renderSidebar(sidebar);
    main.innerHTML = '';

    if (currentPage === 'dashboard') renderDashboard(main);
    else if (currentPage === 'admin_overview') renderAdminOverview(main);
    else if (currentPage === 'admin_give') renderAdminGive(main);
    else if (currentPage === 'admin_users') renderAdminUsers(main);
    else if (currentPage === 'admin_logs') renderAdminLogs(main);
    else if (currentPage === 'leaderboard') renderLeaderboard(main);
    else if (currentPage === 'my_history') renderMyHistory(main);
  }

  function nav(page) { currentPage = page; render(); }

  function renderSidebar(el) {
    const users = load(KEYS.users, {});
    const u = users[currentUser.username] || currentUser;
    const isAdmin = u.role === 'admin';
    const pts = u.points || 0;
    const ptsColor = pts >= 0 ? '#22c55e' : '#ef4444';

    const adminItems = [
      { id: 'admin_overview', label: 'Overview' },
      { id: 'admin_give', label: 'Give Cards' },
      { id: 'admin_users', label: 'Manage Users' },
      { id: 'admin_logs', label: 'All Logs' },
      { id: 'leaderboard', label: 'Leaderboard' },
    ];
    const userItems = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'leaderboard', label: 'Leaderboard' },
      { id: 'my_history', label: 'My History' },
    ];
    const items = isAdmin ? adminItems : userItems;

    el.innerHTML = `
      <div class="rms-logo">
        <div class="rms-logo-title">RMS</div>
        <div class="rms-logo-sub">${isAdmin ? '👑 Admin' : 'User'}</div>
      </div>
      <div id="rms-nav">
        ${items.map(i => `<button class="rms-nav-btn ${currentPage === i.id ? 'active' : ''}" data-page="${i.id}">${i.label}</button>`).join('')}
      </div>
      <div class="rms-sidebar-footer">
        <div class="rms-user-name">${u.username}</div>
        <div class="rms-user-pts" style="color:${ptsColor}">${pts} pts</div>
        <button class="rms-logout-btn" id="rms-logout-btn">Logout</button>
      </div>
    `;

    el.querySelectorAll('.rms-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => nav(btn.dataset.page));
    });
    el.querySelector('#rms-logout-btn').addEventListener('click', () => {
      currentUser = null;
      currentPage = 'login';
      render();
    });
  }

  // ─── Login ───────────────────────────────────────────────────────────────────
  function renderLogin(el) {
    el.innerHTML = `
      <div id="rms-login-wrap">
        <div class="rms-login-box">
          <div class="rms-login-title">RMS</div>
          <div class="rms-login-sub">Rewards Management System</div>
          <div class="rms-card">
            <div class="rms-field">
              <label class="rms-label">Username</label>
              <input class="rms-input" id="rms-uname" placeholder="Enter username" autocomplete="off" />
            </div>
            <div class="rms-field">
              <label class="rms-label">Password</label>
              <input class="rms-input" id="rms-pass" type="password" placeholder="Enter password" />
            </div>
            <div id="rms-login-err" class="rms-error" style="display:none"></div>
            <button class="rms-btn rms-btn-primary" id="rms-login-submit" style="width:100%;margin-top:4px">Sign In →</button>
          </div>
        </div>
      </div>
    `;
    el.querySelector('#rms-pass').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    el.querySelector('#rms-login-submit').addEventListener('click', doLogin);
    el.querySelector('#rms-uname').focus();

    function doLogin() {
      const users = load(KEYS.users, {});
      const uname = el.querySelector('#rms-uname').value.trim();
      const pass = el.querySelector('#rms-pass').value;
      const user = users[uname];
      const errEl = el.querySelector('#rms-login-err');
      if (user && user.password === pass) {
        currentUser = user;
        currentPage = user.role === 'admin' ? 'admin_overview' : 'dashboard';
        render();
      } else {
        errEl.textContent = 'Invalid username or password.';
        errEl.style.display = 'block';
      }
    }
  }

  // ─── User Dashboard ───────────────────────────────────────────────────────────
  function renderDashboard(el) {
    const users = load(KEYS.users, {});
    const logs = load(KEYS.logs, []);
    const u = users[currentUser.username];
    const otherUsers = Object.values(users).filter(x => x.username !== u.username);
    const myLogs = logs.filter(l => l.from === u.username || l.to === u.username).slice(0, 12);

    const statCards = Object.entries(CARDS).map(([k, v]) => {
      const count = logs.filter(l => l.to === u.username && l.cardType === k).length;
      return `<div class="rms-card" style="border-color:${v.color}33;text-align:center">
        <div style="font-size:20px">${v.emoji}</div>
        <div style="font-size:10px;color:#555;margin:4px 0">${v.label}</div>
        <div class="rms-stat-num" style="color:${v.color};font-size:22px">${count}</div>
      </div>`;
    }).join('');

    el.innerHTML = `
      <div class="rms-page-title">Dashboard</div>
      <div class="rms-page-sub">Welcome back, ${u.username}</div>
      <div class="rms-grid4">${statCards}</div>
      <div class="rms-grid2">
        <div class="rms-card">
          <div class="rms-label" style="margin-bottom:14px">Give a Card</div>
          <div class="rms-field">
            <label class="rms-label">Recipient</label>
            <select class="rms-input" id="give-to">
              <option value="">Select user...</option>
              ${otherUsers.map(x => `<option value="${x.username}">${x.username}</option>`).join('')}
            </select>
          </div>
          <div class="rms-field">
            <label class="rms-label">Card Type</label>
            <select class="rms-input" id="give-type">
              ${Object.entries(CARDS).map(([k, v]) => `<option value="${k}">${v.emoji} ${v.label} (${v.points > 0 ? '+' : ''}${v.points})</option>`).join('')}
            </select>
          </div>
          <div class="rms-field">
            <label class="rms-label">Reason (optional)</label>
            <input class="rms-input" id="give-reason" placeholder="Add a reason..." />
          </div>
          <div id="give-err" class="rms-error" style="display:none"></div>
          <button class="rms-btn rms-btn-primary" id="give-submit">Give Card →</button>
        </div>
        <div class="rms-card" style="overflow-y:auto;max-height:320px">
          <div class="rms-label" style="margin-bottom:12px">Recent Activity</div>
          ${myLogs.length === 0 ? '<p style="color:#555;font-size:12px">No activity yet.</p>' : myLogs.map(l => logEntryHTML(l, u.username)).join('')}
        </div>
      </div>
    `;

    el.querySelector('#give-submit').addEventListener('click', () => {
      const to = el.querySelector('#give-to').value;
      const cardType = el.querySelector('#give-type').value;
      const reason = el.querySelector('#give-reason').value;
      const errEl = el.querySelector('#give-err');
      if (!to) { errEl.textContent = 'Select a user.'; errEl.style.display = 'block'; return; }
      const result = giveCard(u.username, to, cardType, reason, 1);
      if (result.ok) {
        showToast(`Card given to ${to}!`);
        errEl.style.display = 'none';
        // refresh current user
        currentUser = load(KEYS.users, {})[currentUser.username];
        render();
      } else {
        errEl.textContent = result.msg;
        errEl.style.display = 'block';
      }
    });
  }

  // ─── Admin Overview ───────────────────────────────────────────────────────────
  function renderAdminOverview(el) {
    const users = Object.values(load(KEYS.users, {}));
    const logs = load(KEYS.logs, []);
    const totalPts = users.reduce((s, u) => s + (u.points || 0), 0);

    el.innerHTML = `
      <div class="rms-page-title">Admin Overview</div>
      <div class="rms-page-sub">System stats at a glance</div>
      <div class="rms-grid3">
        <div class="rms-card">
          <div class="rms-label">Total Users</div>
          <div class="rms-stat-num" style="color:#7c3aed">${users.length}</div>
        </div>
        <div class="rms-card">
          <div class="rms-label">Cards Given</div>
          <div class="rms-stat-num" style="color:#eab308">${logs.length}</div>
        </div>
        <div class="rms-card">
          <div class="rms-label">Total Points</div>
          <div class="rms-stat-num" style="color:#22c55e">${totalPts}</div>
        </div>
      </div>
      <div class="rms-card">
        <div class="rms-label" style="margin-bottom:12px">Recent Logs</div>
        ${logs.length === 0 ? '<p style="color:#555;font-size:12px">No cards given yet.</p>' : logs.slice(0, 20).map(l => logEntryHTML(l, currentUser.username)).join('')}
      </div>
    `;
  }

  // ─── Admin Give ───────────────────────────────────────────────────────────────
  function renderAdminGive(el) {
    const users = Object.values(load(KEYS.users, {})).filter(u => u.username !== currentUser.username);

    el.innerHTML = `
      <div class="rms-page-title">Give Cards</div>
      <div class="rms-page-sub">Bulk card giving — no limits</div>
      <div class="rms-card" style="max-width:440px">
        <div class="rms-field">
          <label class="rms-label">User</label>
          <select class="rms-input" id="ag-to">
            <option value="">Select user...</option>
            ${users.map(u => `<option value="${u.username}">${u.username}</option>`).join('')}
          </select>
        </div>
        ${Object.entries(CARDS).map(([k, v]) => `
          <div class="rms-field">
            <label class="rms-label">${v.emoji} ${v.label} (${v.points > 0 ? '+' : ''}${v.points} each)</label>
            <input class="rms-input ag-qty" data-type="${k}" type="number" min="0" placeholder="0" value="0" />
          </div>
        `).join('')}
        <div class="rms-field">
          <label class="rms-label">Reason</label>
          <input class="rms-input" id="ag-reason" placeholder="Optional reason..." />
        </div>
        <button class="rms-btn rms-btn-primary" id="ag-submit">Apply Cards →</button>
      </div>
    `;

    el.querySelector('#ag-submit').addEventListener('click', () => {
      const to = el.querySelector('#ag-to').value;
      if (!to) { showToast('Select a user.', 'error'); return; }
      const reason = el.querySelector('#ag-reason').value;
      let given = false;
      el.querySelectorAll('.ag-qty').forEach(input => {
        const qty = parseInt(input.value) || 0;
        if (qty > 0) {
          giveCard(currentUser.username, to, input.dataset.type, reason, qty);
          given = true;
        }
      });
      if (given) { showToast(`Cards applied to ${to}!`); render(); }
      else showToast('Enter at least one quantity.', 'error');
    });
  }

  // ─── Admin Users ──────────────────────────────────────────────────────────────
  function renderAdminUsers(el) {
    const users = load(KEYS.users, {});

    el.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">
        <div>
          <div class="rms-page-title" style="margin-bottom:0">Manage Users</div>
        </div>
        <button class="rms-btn rms-btn-primary" id="au-new-btn">+ New User</button>
      </div>
      <div id="au-create-form" style="display:none" class="rms-card" style="margin-bottom:16px;max-width:380px">
        <div class="rms-label" style="margin-bottom:12px">Create User</div>
        <div class="rms-field"><input class="rms-input" id="au-uname" placeholder="Username" /></div>
        <div class="rms-field"><input class="rms-input" id="au-pass" placeholder="Password" /></div>
        <div class="rms-field">
          <select class="rms-input" id="au-role">
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div style="display:flex;gap:8px">
          <button class="rms-btn rms-btn-primary rms-btn-sm" id="au-create-submit">Create</button>
          <button class="rms-btn rms-btn-sm" id="au-create-cancel">Cancel</button>
        </div>
      </div>
      <div id="au-list">
        ${Object.values(users).map(u => userRowHTML(u)).join('')}
      </div>
    `;

    const form = el.querySelector('#au-create-form');
    el.querySelector('#au-new-btn').addEventListener('click', () => {
      form.style.display = form.style.display === 'none' ? 'block' : 'none';
    });
    el.querySelector('#au-create-cancel').addEventListener('click', () => form.style.display = 'none');
    el.querySelector('#au-create-submit').addEventListener('click', () => {
      const uname = el.querySelector('#au-uname').value.trim();
      const pass = el.querySelector('#au-pass').value;
      const role = el.querySelector('#au-role').value;
      if (!uname || !pass) { showToast('Fill in all fields.', 'error'); return; }
      const u = load(KEYS.users, {});
      if (u[uname]) { showToast('Username already exists.', 'error'); return; }
      u[uname] = { username: uname, password: pass, role, points: 0, cooldown: 0, lastGave: null };
      save(KEYS.users, u);
      showToast(`User ${uname} created!`);
      render();
    });

    el.querySelectorAll('.au-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const uname = btn.dataset.user;
        if (uname === ADMIN.username) { showToast('Cannot delete admin.', 'error'); return; }
        const u = load(KEYS.users, {});
        delete u[uname];
        save(KEYS.users, u);
        showToast(`${uname} deleted.`);
        render();
      });
    });

    el.querySelectorAll('.au-toggle-role').forEach(btn => {
      btn.addEventListener('click', () => {
        const uname = btn.dataset.user;
        if (uname === ADMIN.username) return;
        const u = load(KEYS.users, {});
        u[uname].role = u[uname].role === 'admin' ? 'user' : 'admin';
        save(KEYS.users, u);
        showToast('Role updated.');
        render();
      });
    });

    el.querySelectorAll('.au-reset-pts').forEach(btn => {
      btn.addEventListener('click', () => {
        const uname = btn.dataset.user;
        const u = load(KEYS.users, {});
        u[uname].points = 0;
        save(KEYS.users, u);
        showToast(`Points reset for ${uname}.`);
        render();
      });
    });

    el.querySelectorAll('.au-set-cd').forEach(btn => {
      btn.addEventListener('click', () => {
        const uname = btn.dataset.user;
        const val = prompt(`Set cooldown for ${uname} in minutes.\n0 = 1hr default, -1 = unlimited, any number = custom minutes.`);
        if (val === null) return;
        const u = load(KEYS.users, {});
        u[uname].cooldown = parseInt(val) || 0;
        save(KEYS.users, u);
        showToast('Cooldown updated.');
        render();
      });
    });
  }

  function userRowHTML(u) {
    const cdLabel = u.cooldown === 0 ? '1hr default' : u.cooldown < 0 ? 'Unlimited' : `${u.cooldown}min`;
    const isProtected = u.username === ADMIN.username;
    return `
      <div class="rms-user-row rms-card" style="margin-bottom:6px">
        <div style="flex:1">
          <div style="font-size:13px;font-weight:600">${u.username} ${isProtected ? '⭐' : ''}</div>
          <div style="font-size:10px;color:#555;margin-top:2px">${u.role === 'admin' ? '👑 Admin' : 'User'} · ${u.points || 0} pts · Cooldown: ${cdLabel}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          <button class="rms-btn rms-btn-sm au-set-cd" data-user="${u.username}">Cooldown</button>
          <button class="rms-btn rms-btn-sm au-reset-pts" data-user="${u.username}">Reset Pts</button>
          ${!isProtected ? `
            <button class="rms-btn rms-btn-sm au-toggle-role" data-user="${u.username}">${u.role === 'admin' ? 'Demote' : 'Promote'}</button>
            <button class="rms-btn rms-btn-sm rms-btn-danger au-delete" data-user="${u.username}">Delete</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  // ─── Admin Logs ───────────────────────────────────────────────────────────────
  function renderAdminLogs(el) {
    const logs = load(KEYS.logs, []);

    el.innerHTML = `
      <div class="rms-page-title">All Logs</div>
      <input class="rms-input" id="al-search" placeholder="Search by user or reason..." style="max-width:300px;margin-bottom:14px" />
      <div id="al-list">
        ${logs.length === 0 ? '<p style="color:#555;font-size:12px">No logs yet.</p>' : logs.map(l => adminLogHTML(l)).join('')}
      </div>
    `;

    el.querySelector('#al-search').addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      const list = el.querySelector('#al-list');
      const filtered = logs.filter(l => !q || l.from.toLowerCase().includes(q) || l.to.toLowerCase().includes(q) || (l.reason || '').toLowerCase().includes(q));
      list.innerHTML = filtered.length === 0 ? '<p style="color:#555;font-size:12px">No results.</p>' : filtered.map(l => adminLogHTML(l)).join('');
      bindDeleteLog(list);
    });

    bindDeleteLog(el.querySelector('#al-list'));
  }

  function adminLogHTML(l) {
    const ct = CARDS[l.cardType];
    return `
      <div class="rms-log-entry" style="display:flex;align-items:center;gap:10px" data-log-id="${l.id}">
        <span style="font-size:15px">${ct.emoji}</span>
        <div style="flex:1">
          <div class="rms-log-row">
            <span><span style="color:#666">${l.from}</span> → <strong>${l.to}</strong>${l.quantity > 1 ? ` <span style="color:#555">×${l.quantity}</span>` : ''}</span>
            <span style="color:${l.points >= 0 ? '#22c55e' : '#ef4444'};font-weight:600">${l.points > 0 ? '+' : ''}${l.points}</span>
          </div>
          ${l.reason ? `<div class="rms-log-reason">${l.reason}</div>` : ''}
          <div class="rms-log-time">${new Date(l.time).toLocaleString()}</div>
        </div>
        <button class="rms-btn rms-btn-sm rms-btn-danger al-del-log" data-id="${l.id}">Del</button>
      </div>
    `;
  }

  function bindDeleteLog(container) {
    container.querySelectorAll('.al-del-log').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseFloat(btn.dataset.id);
        const logs = load(KEYS.logs, []).filter(l => l.id !== id);
        save(KEYS.logs, logs);
        btn.closest('[data-log-id]').remove();
        showToast('Log deleted.');
      });
    });
  }

  // ─── Leaderboard ──────────────────────────────────────────────────────────────
  function renderLeaderboard(el) {
    const users = Object.values(load(KEYS.users, {})).sort((a, b) => (b.points || 0) - (a.points || 0));
    const medals = ['🥇', '🥈', '🥉'];

    el.innerHTML = `
      <div class="rms-page-title">Leaderboard</div>
      <div style="margin-top:16px">
        ${users.map((u, i) => `
          <div class="rms-lb-row rms-card" style="border-color:${i === 0 ? '#eab30844' : '#222'}">
            <div style="width:28px;font-size:16px;text-align:center">${medals[i] || `#${i + 1}`}</div>
            <div style="flex:1;font-size:13px;font-weight:600">${u.username} ${u.role === 'admin' ? '👑' : ''}</div>
            <div style="font-family:'Syne',sans-serif;font-size:20px;font-weight:800;color:${(u.points || 0) >= 0 ? '#22c55e' : '#ef4444'}">${u.points || 0}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // ─── My History ───────────────────────────────────────────────────────────────
  function renderMyHistory(el) {
    const logs = load(KEYS.logs, []).filter(l => l.from === currentUser.username || l.to === currentUser.username);

    el.innerHTML = `
      <div class="rms-page-title">My History</div>
      <div style="margin-top:16px">
        ${logs.length === 0 ? '<p style="color:#555;font-size:12px">No history yet.</p>' : logs.map(l => logEntryHTML(l, currentUser.username)).join('')}
      </div>
    `;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  function logEntryHTML(l, viewerUsername) {
    const ct = CARDS[l.cardType];
    const isReceived = l.to === viewerUsername;
    return `
      <div class="rms-log-entry">
        <div class="rms-log-row">
          <span>${ct.emoji} <span style="color:#666">${isReceived ? 'From' : 'To'}</span> <strong>${isReceived ? l.from : l.to}</strong></span>
          <span style="color:${l.points >= 0 ? '#22c55e' : '#ef4444'};font-weight:600">${l.points > 0 ? '+' : ''}${l.points}</span>
        </div>
        ${l.reason ? `<div class="rms-log-reason">${l.reason}</div>` : ''}
        <div class="rms-log-time">${new Date(l.time).toLocaleString()}</div>
      </div>
    `;
  }

  function giveCard(giverUsername, receiverUsername, cardType, reason, quantity) {
    const users = load(KEYS.users, {});
    const logs = load(KEYS.logs, []);
    const giver = users[giverUsername];
    const receiver = users[receiverUsername];
    if (!receiver) return { ok: false, msg: 'User not found.' };
    if (giverUsername === receiverUsername) return { ok: false, msg: 'Cannot give cards to yourself.' };

    if (giver.role !== 'admin') {
      const cdMin = giver.cooldown;
      if (cdMin >= 0) {
        const cdMs = cdMin === 0 ? 3600000 : cdMin * 60000;
        if (giver.lastGave) {
          const diff = Date.now() - giver.lastGave;
          if (diff < cdMs) {
            const remaining = Math.ceil((cdMs - diff) / 60000);
            return { ok: false, msg: `You must wait ${remaining} minute(s) before giving another card.` };
          }
        }
      }
    }

    const pts = CARDS[cardType].points * quantity;
    users[receiverUsername].points = (users[receiverUsername].points || 0) + pts;
    if (giver.role !== 'admin') users[giverUsername].lastGave = Date.now();

    logs.unshift({
      id: Date.now() + Math.random(),
      from: giverUsername,
      to: receiverUsername,
      cardType,
      quantity,
      points: pts,
      reason: reason || '',
      time: new Date().toISOString(),
    });

    save(KEYS.users, users);
    save(KEYS.logs, logs);
    if (currentUser) currentUser = users[currentUser.username];
    return { ok: true };
  }

  // ─── Boot ─────────────────────────────────────────────────────────────────────
  initStorage();

})();
