(function () {
  let lastLogs = [];

  function getContentHost() {
    const candidates = [
      document.querySelector('main'),
      document.querySelector('.main-content'),
      document.querySelector('#mainContent'),
      document.querySelector('.content'),
      document.querySelector('#content'),
      document.querySelector('.page-content')
    ].filter(Boolean);
    if (candidates.length) return candidates[0];
    const sidebar = document.querySelector('.sidebar, aside, nav');
    if (sidebar && sidebar.parentElement) {
      const sibling = Array.from(sidebar.parentElement.children).find(el => el !== sidebar && el.tagName !== 'HEADER');
      if (sibling) return sibling;
    }
    return document.body;
  }

  function ensureAuditContainer() {
    const host = getContentHost();
    let div = document.getElementById('pctActivityAuditView');
    if (!div) {
      div = document.createElement('div');
      div.id = 'pctActivityAuditView';
      div.className = 'pct-ops-view';
    }
    if (div.parentElement !== host) host.appendChild(div);
    return div;
  }

  function openAuditView(navItem) {
    const host = getContentHost();
    ensureAuditContainer();
    Array.from(host.children).forEach(ch => {
      if (!ch.classList.contains('pct-ops-view') && ch.tagName !== 'HEADER' && !ch.classList.contains('topbar')) {
        if (!ch.dataset.pctHidden) {
          ch.dataset.pctPrevDisplay = ch.style.display || '';
          ch.dataset.pctHidden = '1';
        }
        ch.style.display = 'none';
      }
    });
    document.querySelectorAll('.pct-ops-view').forEach(el => { el.style.display = 'none'; });
    document.querySelectorAll('.pct-sidebar-link, .sidebar a, aside a').forEach(el => {
      el.classList.remove('pct-active', 'active');
    });
    if (navItem) navItem.classList.add('pct-active');
    const view = document.getElementById('pctActivityAuditView');
    if (view) view.style.display = 'block';
  }

  function badgeStyle(action) {
    const a = String(action || '').toUpperCase();
    if (a.includes('DELETE') || a.includes('FAILED')) return 'background:#FEE2E2;color:#991B1B;';
    if (a.includes('CREATE') || a.includes('SIGN') || a.includes('BACKUP')) return 'background:#DCFCE7;color:#166534;';
    if (a.includes('UPDATE') || a.includes('STATUS') || a.includes('CHECKLIST')) return 'background:#DBEAFE;color:#1E40AF;';
    if (a.includes('LOGIN')) return 'background:#F3E8FF;color:#6B21A8;';
    return 'background:#F1F5F9;color:#334155;';
  }

  async function renderAuditView(params = {}) {
    const root = ensureAuditContainer();
    if (!document.getElementById('pctAuditTableBody')) {
      root.innerHTML = '<div class="pct-ops-card">Loading user activity traceability logs...</div>';
    }

    const qs = new URLSearchParams();
    if (params.user) qs.set('user', params.user);
    if (params.module) qs.set('module', params.module);
    if (params.action) qs.set('action', params.action);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.q) qs.set('q', params.q);
    qs.set('limit', '300');

    const res = await fetch(`/api/activity-logs?${qs.toString()}`, { credentials: 'include' });
    const data = res.ok ? await res.json() : { logs: [], filters: { users: [], modules: [], actions: [] } };
    lastLogs = data.logs || [];

    const userOpts = (data.filters?.users || []).map(u =>
      `<option value="${u.username}" ${params.user === u.username ? 'selected' : ''}>${u.full_name} (${u.username})</option>`
    ).join('');
    const modOpts = (data.filters?.modules || []).map(m =>
      `<option value="${m}" ${params.module === m ? 'selected' : ''}>${m}</option>`
    ).join('');
    const actOpts = (data.filters?.actions || []).map(a =>
      `<option value="${a}" ${params.action === a ? 'selected' : ''}>${a}</option>`
    ).join('');

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="margin:0;color:#003B6F;">User Activity & System Traceability Audit Log</h2>
          <small style="color:#64748b;">Complete immutable trail of who performed each action, affected module/record, timestamp, and IP origin.</small>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="pct-ops-btn pct-ops-btn-outline" id="btnRefreshAudit">Refresh</button>
          <a href="/api/activity-logs/export.csv" target="_blank" class="pct-ops-btn pct-ops-btn-green" style="text-decoration:none;">Export Full Audit CSV</a>
        </div>
      </div>

      <div class="pct-ops-card">
        <div class="pct-ops-grid" style="align-items:end;">
          <div class="pct-field">
            <label>User</label>
            <select id="audFilterUser" class="pct-ops-input"><option value="">All Users</option>${userOpts}</select>
          </div>
          <div class="pct-field">
            <label>Module</label>
            <select id="audFilterModule" class="pct-ops-input"><option value="">All Modules</option>${modOpts}</select>
          </div>
          <div class="pct-field">
            <label>Action Type</label>
            <select id="audFilterAction" class="pct-ops-input"><option value="">All Actions</option>${actOpts}</select>
          </div>
          <div class="pct-field">
            <label>From Date</label>
            <input type="date" id="audFilterFrom" class="pct-ops-input" value="${params.from || ''}" />
          </div>
          <div class="pct-field">
            <label>To Date</label>
            <input type="date" id="audFilterTo" class="pct-ops-input" value="${params.to || ''}" />
          </div>
          <div class="pct-field">
            <label>Keyword / Record #</label>
            <input type="text" id="audFilterQuery" class="pct-ops-input" placeholder="Order #, quote, serial..." value="${params.q || ''}" />
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button type="button" class="pct-ops-btn pct-ops-btn-outline" id="btnClearAuditFilters">Clear Filters</button>
          <button type="button" class="pct-ops-btn pct-ops-btn-primary" id="btnApplyAuditFilters">Search Audit Trail</button>
        </div>
      </div>

      <div class="pct-ops-card" style="overflow-x:auto;">
        <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
          <strong style="color:#003B6F;">Recorded Events (${lastLogs.length})</strong>
          <small style="color:#64748b;">Showing most recent events first</small>
        </div>
        <table class="pct-ops-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Date & Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Module</th>
              <th>Activity Description</th>
              <th>IP</th>
              <th>Payload</th>
            </tr>
          </thead>
          <tbody id="pctAuditTableBody">
            ${lastLogs.map(r => `
              <tr>
                <td><strong>#${r.id}</strong></td>
                <td style="white-space:nowrap;font-size:0.82rem;">${new Date(r.created_at).toLocaleString()}</td>
                <td><strong>${r.full_name || r.username || 'System'}</strong><br><small style="color:#64748b;"><code>${r.username || ''}</code></small></td>
                <td><span style="${badgeStyle(r.action)}padding:3px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;white-space:nowrap;">${r.action}</span></td>
                <td><span style="font-weight:600;color:#003B6F;">${r.module}</span>${r.entity_id ? `<br><small style="color:#64748b;">ID: #${r.entity_id}</small>` : ''}</td>
                <td style="font-size:0.84rem;max-width:380px;">${r.description}</td>
                <td><small style="color:#64748b;">${r.ip_address || '-'}</small></td>
                <td>
                  ${(r.payload_summary && Object.keys(r.payload_summary).length > 0) || Boolean(r.request_path)
                    ? `<button type="button" class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 8px;font-size:0.76rem;" onclick="window._pctShowAuditPayload(${r.id})">Inspect</button>`
                    : '<small style="color:#94a3b8;">-</small>'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b;">No activity logs found for the selected criteria.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div id="pctAuditPayloadModal" class="pct-modal-backdrop">
        <div class="pct-modal-box" style="max-width:620px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #9EC63B;padding-bottom:10px;margin-bottom:12px;">
            <h3 id="pctAuditModalTitle" style="margin:0;color:#003B6F;">Event Payload Detail</h3>
            <button type="button" onclick="document.getElementById('pctAuditPayloadModal').style.display='none'" style="background:none;border:none;font-size:1.5rem;cursor:pointer;">&times;</button>
          </div>
          <pre id="pctAuditModalJson" style="background:#0F172A;color:#E2E8F0;padding:12px;border-radius:8px;overflow:auto;max-height:380px;font-size:0.8rem;"></pre>
        </div>
      </div>
    `;

    const collectFilters = () => ({
      user: document.getElementById('audFilterUser').value,
      module: document.getElementById('audFilterModule').value,
      action: document.getElementById('audFilterAction').value,
      from: document.getElementById('audFilterFrom').value,
      to: document.getElementById('audFilterTo').value,
      q: document.getElementById('audFilterQuery').value
    });

    document.getElementById('btnApplyAuditFilters').onclick = () => renderAuditView(collectFilters());
    document.getElementById('btnRefreshAudit').onclick = () => renderAuditView(collectFilters());
    document.getElementById('btnClearAuditFilters').onclick = () => renderAuditView({});
  }

  window._pctShowAuditPayload = function (logId) {
    const item = lastLogs.find(x => Number(x.id) === Number(logId));
    if (!item) return;
    document.getElementById('pctAuditModalTitle').textContent = `Audit Event #${item.id} — ${item.action} (${item.module})`;
    document.getElementById('pctAuditModalJson').textContent = JSON.stringify({
      timestamp: item.created_at,
      user: `${item.full_name} (${item.username})`,
      ip_address: item.ip_address,
      method: item.request_method,
      endpoint: item.request_path,
      status_code: item.status_code,
      payload: item.payload_summary
    }, null, 2);
    document.getElementById('pctAuditPayloadModal').style.display = 'flex';
  };

  function hookAuditNavigation() {
    const auditLink = Array.from(document.querySelectorAll('.sidebar a, aside a, nav a, .sidebar li')).find(
      el => /Audit Logs/i.test(el.textContent || '')
    );
    if (auditLink && !auditLink.dataset.pctAuditHooked) {
      auditLink.dataset.pctAuditHooked = '1';
      auditLink.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        openAuditView(auditLink);
        await renderAuditView();
      }, true);
    }
  }

  const obs = new MutationObserver(() => hookAuditNavigation());
  const start = () => {
    ensureAuditContainer();
    hookAuditNavigation();
    obs.observe(document.body, { childList: true, subtree: true });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
