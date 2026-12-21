async function loadDashboard() {
    const [customers, equipment, rentals, workorders, chartsData, woStatus, lowStock] = await Promise.all([
        fetch('/api/customers', { credentials: 'include' }).then(r => r.json()).catch(() => []),
        fetch('/api/equipment', { credentials: 'include' }).then(r => r.json()).catch(() => []),
        fetch('/api/rentals', { credentials: 'include' }).then(r => r.json()).catch(() => []),
        fetch('/api/workorders', { credentials: 'include' }).then(r => r.json()).catch(() => []),
        fetch('/api/charts/rentals-by-month', { credentials: 'include' }).then(r => r.json()).catch(() => ({ months: [], rentals: [], revenue: [] })),
        fetch('/api/charts/workorders-status', { credentials: 'include' }).then(r => r.json()).catch(() => ({ labels: [], data: [] })),
        fetch('/api/charts/low-stock', { credentials: 'include' }).then(r => r.json()).catch(() => ({ low_stock: 0, total_parts: 0 }))
    ]);

    const eqArr = Array.isArray(equipment) ? equipment : [];
    const rntArr = Array.isArray(rentals) ? rentals : [];
    const woArr = Array.isArray(workorders) ? workorders : [];
    const custArr = Array.isArray(customers) ? customers : [];

    const norm = (s) => String(s || '').trim().toLowerCase();
    const activeRentals = rntArr.filter(r => ['active', 'rented', 'delivered'].includes(norm(r.status)));
    const rentedEq = eqArr.filter(e => ['rented', 'delivered'].includes(norm(e.status)));
    const dispatchedEq = eqArr.filter(e => ['dispatched', 'staged / prepared'].includes(norm(e.status)));
    const availableEq = eqArr.filter(e => norm(e.status) === 'available');
    const openWorkOrders = woArr.filter(w => !['completed', 'closed', 'cancelled', 'returned / completed'].includes(norm(w.status)));

    const totalParts = Number(lowStock.total_parts) || 0;
    const lowCount = Number(lowStock.low_stock) || 0;
    const lowPct = totalParts > 0 ? Math.round((lowCount / totalParts) * 100) : 0;

    document.getElementById('mainContent').innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1rem;">
            <div class="card">
                <h3>Customers</h3>
                <p style="font-size:2rem;margin:6px 0;">${custArr.length}</p>
            </div>
            <div class="card">
                <h3>Active Rentals</h3>
                <p style="font-size:2rem;margin:6px 0;color:#003B6F;">${activeRentals.length}</p>
                <small style="color:#64748b;">Total recorded: ${rntArr.length}</small>
            </div>
            <div class="card">
                <h3>Equipment</h3>
                <p style="font-size:2rem;margin:6px 0;">${eqArr.length}</p>
                <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:0.78rem;font-weight:700;">
                    <span style="background:#FEE2E2;color:#991B1B;padding:2px 7px;border-radius:999px;">Rented: ${rentedEq.length}</span>
                    ${dispatchedEq.length ? `<span style="background:#FEF3C7;color:#92400E;padding:2px 7px;border-radius:999px;">Dispatched: ${dispatchedEq.length}</span>` : ''}
                    <span style="background:#DCFCE7;color:#166534;padding:2px 7px;border-radius:999px;">Available: ${availableEq.length}</span>
                </div>
            </div>
            <div class="card">
                <h3>Open Work Orders</h3>
                <p style="font-size:2rem;margin:6px 0;">${openWorkOrders.length}</p>
            </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:1rem;">
            <div class="card"><h3>📊 Rentals by Month</h3><canvas id="rentalsChart" height="200"></canvas></div>
            <div class="card"><h3>🔧 Work Orders Status</h3><canvas id="statusChart" height="200"></canvas></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:1rem;">
            <div class="card"><h3>💰 Monthly Revenue</h3><canvas id="revenueChart" height="200"></canvas></div>
            <div class="card"><h3>📦 Inventory Status</h3>
                <div style="text-align:center; padding:20px;">
                    <div style="font-size:3rem; color:${lowCount > 0 ? '#c0392b' : '#27ae60'};">${lowCount}</div>
                    <p>Low Stock Items</p>
                    <div style="margin-top:20px; background:#f0f2f5; border-radius:10px; height:20px;">
                        <div style="width:${lowPct}%; background:#e67e22; height:20px; border-radius:10px;"></div>
                    </div>
                    <p>${lowPct}% of inventory is low</p>
                </div>
            </div>
        </div>
        <div class="card">
            <h2>Welcome to ProCoating</h2>
            <p><strong>24/7 Emergency Service:</strong> (787) 604-4347 | (787) 309-8738</p>
            <div style="margin-top:1rem;">
                <button class="btn" onclick="loadPage('rentals')">New Rental</button>
                <button class="btn btn-secondary" onclick="showNewWorkOrder()">New Work Order</button>
            </div>
        </div>
    `;

    if (charts.rentals) charts.rentals.destroy();
    if (charts.revenue) charts.revenue.destroy();
    if (charts.status) charts.status.destroy();

    charts.rentals = new Chart(document.getElementById('rentalsChart'), {
        type: 'bar',
        data: { labels: chartsData.months, datasets: [{ label: 'Number of Rentals', data: chartsData.rentals, backgroundColor: '#e67e22', borderRadius: 5 }] },
        options: { responsive: true, maintainAspectRatio: true }
    });

    charts.revenue = new Chart(document.getElementById('revenueChart'), {
        type: 'line',
        data: { labels: chartsData.months, datasets: [{ label: 'Revenue ($)', data: chartsData.revenue, borderColor: '#27ae60', backgroundColor: 'rgba(39, 174, 96, 0.1)', fill: true, tension: 0.4 }] },
        options: { responsive: true, maintainAspectRatio: true }
    });

    charts.status = new Chart(document.getElementById('statusChart'), {
        type: 'doughnut',
        data: { labels: woStatus.labels, datasets: [{ data: woStatus.data, backgroundColor: ['#e67e22', '#3498db', '#27ae60'] }] },
        options: { responsive: true, maintainAspectRatio: true }
    });

  await renderMaintenanceDashboardSection();
}


async function renderMaintenanceDashboardSection() {
  if (document.getElementById('dashMaintenanceSection')) return;
  const main = document.getElementById('mainContent');
  if (!main) return;

  const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  let orders = [];
  let alerts = { lte_7_days: [], lte_15_days: [], lte_30_days: [], summary: {} };
  try {
    const [oRes, aRes] = await Promise.all([
      fetch('/api/maintenance/orders', { headers }),
      fetch('/api/maintenance/alerts', { headers })
    ]);
    if (oRes.ok) {
      const oData = await oRes.json();
      if (Array.isArray(oData)) orders = oData;
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      if (aData && typeof aData === 'object') alerts = Object.assign(alerts, aData);
    }
  } catch (_) {}

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const doneThisMonth = orders.filter(o => {
    const st = String(o.status || '').toLowerCase();
    if (st !== 'completed' && st !== 'closed') return false;
    const rawDate = o.completed_at || o.updated_at || o.scheduled_date || '';
    return String(rawDate).slice(0, 7) === ym;
  });

  const upcomingRows = [
    ...(alerts.lte_7_days || []).map(x => ({ ...x, _win: '≤ 7d', _bg: '#fee2e2', _fg: '#b91c1c' })),
    ...(alerts.lte_15_days || []).map(x => ({ ...x, _win: '8–15d', _bg: '#fef3c7', _fg: '#b45309' })),
    ...(alerts.lte_30_days || []).map(x => ({ ...x, _win: '16–30d', _bg: '#e0f2fe', _fg: '#0369a1' }))
  ];

  const openOrdersUpcoming = orders
    .filter(o => !['completed', 'closed'].includes(String(o.status || '').toLowerCase()) && o.scheduled_date)
    .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)))
    .slice(0, 8)
    .map(o => ({
      order_number: o.order_number,
      equipment_type_name: o.equipment_type_name,
      equipment_name: o.equipment_name,
      equipment_serial: o.equipment_serial,
      vehicle_plate: o.vehicle_plate,
      next_scheduled_date: String(o.scheduled_date).slice(0, 10),
      status: o.status,
      _win: 'Scheduled',
      _bg: '#f1f5f9',
      _fg: '#334155'
    }));

  const combinedUpcoming = [...upcomingRows, ...openOrdersUpcoming].slice(0, 10);

  const escD = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const assetLabel = r => r.equipment_name
    ? `${escD(r.equipment_name)} (${escD(r.equipment_serial || 'S/N')})`
    : (r.vehicle_plate ? `Vehicle ${escD(r.vehicle_plate)}` : '-');

  const doneHtml = doneThisMonth.map(o => {
    const dt = String(o.completed_at || o.scheduled_date || '').slice(0, 10) || '-';
    return `
      <tr>
        <td><strong>${escD(o.order_number)}</strong></td>
        <td>${escD(o.equipment_type_name || '-')}</td>
        <td>${assetLabel(o)}</td>
        <td>${escD(dt)}</td>
        <td><span style="padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;font-weight:600;">${escD(o.status)}</span></td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">No maintenance completed/closed in ${escD(ym)}.</td></tr>`;

  const upHtml = combinedUpcoming.map(u => {
    const dt = String(u.next_scheduled_date || '').slice(0, 10) || '-';
    return `
      <tr>
        <td><strong>${escD(u.order_number)}</strong></td>
        <td>${escD(u.equipment_type_name || '-')}</td>
        <td>${assetLabel(u)}</td>
        <td>${escD(dt)}</td>
        <td><span style="padding:2px 8px;border-radius:999px;background:${u._bg};color:${u._fg};font-size:11px;font-weight:700;">${escD(u._win)}</span></td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">No upcoming maintenance scheduled.</td></tr>`;

  const sec = document.createElement('div');
  sec.id = 'dashMaintenanceSection';
  sec.style.marginTop = '22px';
  sec.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
      <h3 style="margin:0;">🛠️ Maintenance — Completed This Month &amp; Upcoming</h3>
      <button type="button" onclick="if(typeof loadPage==='function') loadPage('maintenance');" style="border:none;border-radius:10px;padding:7px 14px;background:linear-gradient(135deg,#003B6F 0%,#02569B 100%);color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Open Maintenance Module →</button>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px;">
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Done This Month (${escD(ym)})</div>
        <div style="font-size:22px;font-weight:700;color:#15803d;">${doneThisMonth.length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert ≤ 7 Days</div>
        <div style="font-size:22px;font-weight:700;color:#b91c1c;">${(alerts.lte_7_days || []).length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert 8 – 15 Days</div>
        <div style="font-size:22px;font-weight:700;color:#b45309;">${(alerts.lte_15_days || []).length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert 16 – 30 Days</div>
        <div style="font-size:22px;font-weight:700;color:#0369a1;">${(alerts.lte_30_days || []).length}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:16px;">
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;overflow-x:auto;">
        <h4 style="margin:0 0 10px;">✅ Completed This Month</h4>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;border-bottom:1px solid #e2e8f0;color:#475569;">
              <th style="padding:6px;">Order</th>
              <th style="padding:6px;">Category</th>
              <th style="padding:6px;">Asset</th>
              <th style="padding:6px;">Date</th>
              <th style="padding:6px;">Status</th>
            </tr>
          </thead>
          <tbody>${doneHtml}</tbody>
        </table>
      </div>

      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;overflow-x:auto;">
        <h4 style="margin:0 0 10px;">📅 Upcoming Maintenance (30 / 15 / ≤ 7d &amp; Scheduled)</h4>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;border-bottom:1px solid #e2e8f0;color:#475569;">
              <th style="padding:6px;">Order</th>
              <th style="padding:6px;">Category</th>
              <th style="padding:6px;">Asset</th>
              <th style="padding:6px;">Date</th>
              <th style="padding:6px;">Window</th>
            </tr>
          </thead>
          <tbody>${upHtml}</tbody>
        </table>
      </div>
    </div>
  `;
  main.appendChild(sec);
}


async function fetchWithTimeout(url, opts = {}, ms = 2500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function renderMaintenanceDashboardSection() {
  const existing = document.getElementById('dashMaintenanceSection');
  if (existing) existing.remove();

  const main = document.getElementById('mainContent') || document.querySelector('main') || document.body;
  if (!main) return;

  const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  let orders = [];
  let alerts = { lte_7_days: [], lte_15_days: [], lte_30_days: [], summary: {} };
  try {
    const [oRes, aRes] = await Promise.all([
      fetchWithTimeout('/api/maintenance/orders', { credentials: 'include', headers }, 2500),
      fetchWithTimeout('/api/maintenance/alerts', { credentials: 'include', headers }, 2500)
    ]);
    if (oRes.ok) {
      const oData = await oRes.json();
      if (Array.isArray(oData)) orders = oData;
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      if (aData && typeof aData === 'object') alerts = Object.assign(alerts, aData);
    }
  } catch (_) {}

  const now = new Date();
  const year = now.getFullYear();
  const ym = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const doneThisMonth = orders.filter(o => {
    const st = String(o.status || '').trim().toLowerCase();
    if (st !== 'completed' && st !== 'closed') return false;
    const rawDate = o.completed_at || o.updated_at || o.scheduled_date || '';
    return String(rawDate).slice(0, 7) === ym;
  });

  const upcomingRows = [
    ...(alerts.lte_7_days || []).map(x => ({ ...x, _win: '≤ 7d', _bg: '#fee2e2', _fg: '#b91c1c' })),
    ...(alerts.lte_15_days || []).map(x => ({ ...x, _win: '8–15d', _bg: '#fef3c7', _fg: '#b45309' })),
    ...(alerts.lte_30_days || []).map(x => ({ ...x, _win: '16–30d', _bg: '#e0f2fe', _fg: '#0369a1' }))
  ];

  const openOrdersUpcoming = orders
    .filter(o => !['completed', 'closed'].includes(String(o.status || '').trim().toLowerCase()) && o.scheduled_date)
    .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)))
    .slice(0, 8)
    .map(o => ({
      order_number: o.order_number,
      equipment_type_name: o.equipment_type_name,
      equipment_name: o.equipment_name,
      equipment_serial: o.equipment_serial,
      vehicle_plate: o.vehicle_plate,
      next_scheduled_date: String(o.scheduled_date).slice(0, 10),
      status: o.status,
      _win: 'Scheduled',
      _bg: '#f1f5f9',
      _fg: '#334155'
    }));

  const combinedUpcoming = [...upcomingRows, ...openOrdersUpcoming].slice(0, 10);

  // Serie mensual del año actual: realizados vs programados/próximos
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const doneByMonth = Array(12).fill(0);
  const schedByMonth = Array(12).fill(0);

  for (const o of orders) {
    const st = String(o.status || '').trim().toLowerCase();
    const dDone = String(o.completed_at || '').slice(0, 10);
    const dSched = String(o.next_scheduled_date || o.scheduled_date || '').slice(0, 10);
    if ((st === 'completed' || st === 'closed') && dDone.startsWith(String(year))) {
      const mIdx = Number(dDone.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) doneByMonth[mIdx] += 1;
    }
    if (dSched.startsWith(String(year))) {
      const mIdx = Number(dSched.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) schedByMonth[mIdx] += 1;
    }
  }

  const maxVal = Math.max(1, ...doneByMonth, ...schedByMonth);
  const chartBarsHtml = months.map((mName, idx) => {
    const hDone = Math.round((doneByMonth[idx] / maxVal) * 110);
    const hSched = Math.round((schedByMonth[idx] / maxVal) * 110);
    return `
      <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:34px;">
        <div style="display:flex;align-items:flex-end;gap:3px;height:118px;border-bottom:1px solid #cbd5e1;padding-bottom:2px;width:100%;justify-content:center;">
          <div title="Completed: ${doneByMonth[idx]}" style="width:10px;height:${Math.max(2, hDone)}px;background:#16a34a;border-radius:4px 4px 0 0;"></div>
          <div title="Scheduled/Next: ${schedByMonth[idx]}" style="width:10px;height:${Math.max(2, hSched)}px;background:#0284c7;border-radius:4px 4px 0 0;"></div>
        </div>
        <div style="font-size:10px;color:#475569;margin-top:4px;">${mName}</div>
        <div style="font-size:10px;font-weight:600;color:#0f172a;">${doneByMonth[idx]}/${schedByMonth[idx]}</div>
      </div>
    `;
  }).join('');

  const escD = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const assetLabel = r => r.equipment_name
    ? `${escD(r.equipment_name)} (${escD(r.equipment_serial || 'S/N')})`
    : (r.vehicle_plate ? `Vehicle ${escD(r.vehicle_plate)}` : '-');

  const doneHtml = doneThisMonth.map(o => {
    const dt = String(o.completed_at || o.scheduled_date || '').slice(0, 10) || '-';
    return `
      <tr>
        <td><strong>${escD(o.order_number)}</strong></td>
        <td>${escD(o.equipment_type_name || '-')}</td>
        <td>${assetLabel(o)}</td>
        <td>${escD(dt)}</td>
        <td><span style="padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;font-weight:600;">${escD(o.status)}</span></td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">No maintenance completed/closed in ${escD(ym)}.</td></tr>`;

  const upHtml = combinedUpcoming.map(u => {
    const dt = String(u.next_scheduled_date || '').slice(0, 10) || '-';
    return `
      <tr>
        <td><strong>${escD(u.order_number)}</strong></td>
        <td>${escD(u.equipment_type_name || '-')}</td>
        <td>${assetLabel(u)}</td>
        <td>${escD(dt)}</td>
        <td><span style="padding:2px 8px;border-radius:999px;background:${u._bg};color:${u._fg};font-size:11px;font-weight:700;">${escD(u._win)}</span></td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">No upcoming maintenance scheduled.</td></tr>`;

  const sec = document.createElement('div');
  sec.id = 'dashMaintenanceSection';
  sec.style.marginTop = '22px';
  sec.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
      <h3 style="margin:0;">🛠️ Maintenance — Completed This Month &amp; Upcoming</h3>
      <button type="button" onclick="if(typeof loadPage==='function') loadPage('maintenance');" style="border:none;border-radius:10px;padding:7px 14px;background:linear-gradient(135deg,#003B6F 0%,#02569B 100%);color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Open Maintenance Module →</button>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px;">
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Done This Month (${escD(ym)})</div>
        <div style="font-size:22px;font-weight:700;color:#15803d;">${doneThisMonth.length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert ≤ 7 Days</div>
        <div style="font-size:22px;font-weight:700;color:#b91c1c;">${(alerts.lte_7_days || []).length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert 8 – 15 Days</div>
        <div style="font-size:22px;font-weight:700;color:#b45309;">${(alerts.lte_15_days || []).length}</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
        <div style="font-size:12px;color:#64748b;">Alert 16 – 30 Days</div>
        <div style="font-size:22px;font-weight:700;color:#0369a1;">${(alerts.lte_30_days || []).length}</div>
      </div>
    </div>

    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <h4 style="margin:0;">📊 Maintenance by Month (${year}) — Completed vs. Scheduled/Next</h4>
        <div style="display:flex;gap:14px;font-size:11px;color:#475569;">
          <span><strong style="color:#16a34a;">■</strong> Completed/Closed</span>
          <span><strong style="color:#0284c7;">■</strong> Scheduled/Next Date</span>
        </div>
      </div>
      <div style="display:flex;gap:6px;align-items:flex-end;overflow-x:auto;padding-top:6px;">
        ${chartBarsHtml}
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:16px;">
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;overflow-x:auto;">
        <h4 style="margin:0 0 10px;">✅ Completed This Month</h4>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;border-bottom:1px solid #e2e8f0;color:#475569;">
              <th style="padding:6px;">Order</th>
              <th style="padding:6px;">Category</th>
              <th style="padding:6px;">Asset</th>
              <th style="padding:6px;">Date</th>
              <th style="padding:6px;">Status</th>
            </tr>
          </thead>
          <tbody>${doneHtml}</tbody>
        </table>
      </div>

      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;overflow-x:auto;">
        <h4 style="margin:0 0 10px;">📅 Upcoming Maintenance (30 / 15 / ≤ 7d &amp; Scheduled)</h4>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;border-bottom:1px solid #e2e8f0;color:#475569;">
              <th style="padding:6px;">Order</th>
              <th style="padding:6px;">Category</th>
              <th style="padding:6px;">Asset</th>
              <th style="padding:6px;">Date</th>
              <th style="padding:6px;">Window</th>
            </tr>
          </thead>
          <tbody>${upHtml}</tbody>
        </table>
      </div>
    </div>
  `;
  main.appendChild(sec);
}
