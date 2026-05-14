// Tiny vanilla SPA — no build step.
const $ = (sel) => document.querySelector(sel);
const root = document.getElementById('app');

const state = {
  token: localStorage.getItem('mv_token') || null,
  tab: 'overview',
  charts: {},
};

const api = async (path, opts = {}) => {
  const res = await fetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  if (res.status === 401) { state.token = null; localStorage.removeItem('mv_token'); render(); throw new Error('unauthorized'); }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

function login() {
  root.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <h1>🧠 MindVault</h1>
        <p>Admin Dashboard</p>
        <div class="field"><label>Username</label><input id="u" autocomplete="username" /></div>
        <div class="field"><label>Password</label><input id="p" type="password" autocomplete="current-password" /></div>
        <button class="btn" id="loginBtn" style="width:100%">Sign in</button>
        <div class="error" id="err"></div>
      </div>
    </div>`;
  $('#loginBtn').onclick = async () => {
    try {
      const data = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username: $('#u').value, password: $('#p').value }),
      });
      state.token = data.token;
      localStorage.setItem('mv_token', data.token);
      render();
    } catch (e) {
      $('#err').textContent = 'Invalid credentials';
    }
  };
}

function shell(content) {
  return `
    <div class="header">
      <div class="brand"><div class="logo">M</div> MindVault Admin</div>
      <div>
        <button class="btn ghost small" id="logoutBtn">Logout</button>
      </div>
    </div>
    <div class="container">
      <div class="tabs">
        ${['overview','users','activity'].map((t) =>
          `<div class="tab ${state.tab===t?'active':''}" data-tab="${t}">${t.toUpperCase()}</div>`).join('')}
      </div>
      <div id="view">${content}</div>
    </div>`;
}

async function viewOverview() {
  root.innerHTML = shell('<div class="muted">Loading…</div>');
  bindShell();
  const [ov, daily, kinds] = await Promise.all([
    api('/api/stats/overview'),
    api('/api/stats/daily?days=14'),
    api('/api/stats/kinds'),
  ]);
  $('#view').innerHTML = `
    <div class="grid cols-4">
      <div class="card kpi"><div class="label">👤 Users</div><div class="val">${ov.users}</div><div class="hint">${ov.premium} premium</div></div>
      <div class="card kpi"><div class="label">🗂 Items</div><div class="val">${ov.items}</div></div>
      <div class="card kpi"><div class="label">⚡ Active 24h</div><div class="val">${ov.activeToday}</div></div>
      <div class="card kpi"><div class="label">🤖 AI tokens</div><div class="val">${Number(ov.aiUsage.total_tokens).toLocaleString()}</div><div class="hint">$${Number(ov.aiUsage.total_cost).toFixed(4)} · ${ov.aiUsage.calls} calls</div></div>
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="card"><div class="section-title" style="margin-top:0">📈 Activity (last 14 days)</div><canvas id="ch1" height="120"></canvas></div>
      <div class="card"><div class="section-title" style="margin-top:0">🧩 Items by kind</div><canvas id="ch2" height="120"></canvas></div>
    </div>`;
  drawLine('ch1', daily.map((d) => d.day.slice(5)), daily.map((d) => d.c));
  drawDoughnut('ch2', kinds.map((k) => k.kind), kinds.map((k) => k.c));
}

async function viewUsers() {
  root.innerHTML = shell('<div class="muted">Loading…</div>');
  bindShell();
  const users = await api('/api/users?limit=200');
  $('#view').innerHTML = `
    <div class="card">
      <div class="section-title" style="margin-top:0">👥 Users (${users.length})</div>
      <table>
        <thead><tr><th>ID</th><th>Telegram</th><th>Name</th><th>Plan</th><th>Items</th><th>Joined</th><th></th></tr></thead>
        <tbody>${users.map(u => `
          <tr>
            <td>${u.id}</td>
            <td>${u.telegram_id} ${u.username?'@'+u.username:''}</td>
            <td>${escape(u.first_name||'')}</td>
            <td><span class="badge ${u.plan}">${u.plan}</span> ${u.is_blocked?'<span class="badge blocked">blocked</span>':''}</td>
            <td>${u.items}</td>
            <td>${new Date(u.created_at).toLocaleDateString()}</td>
            <td>
              <button class="btn small ghost" data-act="plan" data-id="${u.id}" data-plan="${u.plan==='premium'?'free':'premium'}">${u.plan==='premium'?'→ Free':'→ Premium'}</button>
              <button class="btn small ${u.is_blocked?'':'danger'}" data-act="${u.is_blocked?'unblock':'block'}" data-id="${u.id}">${u.is_blocked?'Unblock':'Block'}</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  $('#view').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.act === 'plan') {
      await api(`/api/users/${id}/plan`, { method:'POST', body: JSON.stringify({ plan: b.dataset.plan }) });
    } else {
      await api(`/api/users/${id}/${b.dataset.act}`, { method:'POST' });
    }
    viewUsers();
  });
}

async function viewActivity() {
  root.innerHTML = shell('<div class="muted">Loading…</div>');
  bindShell();
  const rows = await api('/api/activity?limit=100');
  $('#view').innerHTML = `
    <div class="card">
      <div class="section-title" style="margin-top:0">🕓 Recent Activity</div>
      <table>
        <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Payload</th></tr></thead>
        <tbody>${rows.map(r => `
          <tr>
            <td>${new Date(r.created_at).toLocaleString()}</td>
            <td>${escape(r.first_name||'')} ${r.username?'@'+r.username:''}</td>
            <td><code>${r.action}</code></td>
            <td class="muted"><code>${escape(JSON.stringify(r.payload))}</code></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function bindShell() {
  $('#logoutBtn').onclick = () => { localStorage.removeItem('mv_token'); state.token=null; render(); };
  document.querySelectorAll('.tab').forEach(t => {
    t.onclick = () => { state.tab = t.dataset.tab; render(); };
  });
}

function render() {
  if (!state.token) return login();
  if (state.tab === 'overview') return viewOverview();
  if (state.tab === 'users') return viewUsers();
  if (state.tab === 'activity') return viewActivity();
}

function escape(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

function drawLine(id, labels, data) {
  if (state.charts[id]) state.charts[id].destroy();
  state.charts[id] = new Chart(document.getElementById(id), {
    type:'line',
    data:{ labels, datasets:[{ label:'events', data, borderColor:'#7c5cff', backgroundColor:'rgba(124,92,255,.2)', fill:true, tension:.35 }]},
    options:{ plugins:{legend:{display:false}}, scales:{ x:{ ticks:{color:'#8a92b2'}}, y:{ ticks:{color:'#8a92b2'}}}}
  });
}
function drawDoughnut(id, labels, data) {
  if (state.charts[id]) state.charts[id].destroy();
  const colors = ['#7c5cff','#22d3ee','#22c55e','#f59e0b','#ef4444','#ec4899','#a855f7','#10b981','#3b82f6','#eab308','#14b8a6'];
  state.charts[id] = new Chart(document.getElementById(id), {
    type:'doughnut',
    data:{ labels, datasets:[{ data, backgroundColor:colors }]},
    options:{ plugins:{legend:{position:'right',labels:{color:'#e6e9f5'}}}}
  });
}

render();
