(function () {
  const state = {
    catalogs: {
      maintenance_types: [],
      equipment_types: [],
      checklist_templates: [],
      equipment: [],
      vehicles: [],
      employees: [],
      spare_parts: [],
      suppliers: [],
      purchase_orders: [], work_orders: [], rentals: []
    },
    orders: [],
    alerts: { summary: { lte_7_days: 0, lte_15_days: 0, lte_30_days: 0, total_alerts: 0 }, lte_7_days: [], lte_15_days: [], lte_30_days: [], later: [] },
    activeOrder: null,
    activeTab: 'orders',
    templateFilterEqType: ''
  };

  function ensureMaintStyles() {
    if (document.getElementById('maintModernStyles')) return;
    const st = document.createElement('style');
    st.id = 'maintModernStyles';
    st.textContent = `
      #maintModule {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #0f172a;
      }
      #maintModule .m-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 18px;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
      }
      #maintModule .m-btn {
        border: none;
        border-radius: 10px;
        padding: 9px 15px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        text-decoration: none;
        transition: all 0.16s ease;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      }
      #maintModule .m-btn:hover, #maintDetailModal .m-btn:hover {
        transform: translateY(-1px);
        filter: brightness(0.97);
      }
      #maintModule .m-btn:active, #maintDetailModal .m-btn:active {
        transform: translateY(0);
      }
      #maintDetailModal .m-btn {
        border: none;
        border-radius: 10px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        text-decoration: none;
        transition: all 0.16s ease;
      }
      .m-btn-primary {
        background: linear-gradient(135deg, #003B6F 0%, #02569B 100%);
        color: #ffffff !important;
      }
      .m-btn-secondary {
        background: #f1f5f9;
        color: #1e293b !important;
        border: 1px solid #cbd5e1 !important;
      }
      .m-btn-active {
        background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
        color: #ffffff !important;
        box-shadow: 0 4px 12px rgba(2, 132, 199, 0.25);
      }
      .m-btn-sm {
        padding: 5px 10px !important;
        font-size: 12px !important;
        border-radius: 8px !important;
      }
      #maintModule input, #maintModule select, #maintModule textarea,
      #maintDetailModal input, #maintDetailModal select, #maintDetailModal textarea {
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 8px 11px;
        font-size: 13px;
        background: #ffffff;
        color: #0f172a;
        outline: none;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      #maintModule input:focus, #maintModule select:focus, #maintModule textarea:focus,
      #maintDetailModal input:focus, #maintDetailModal select:focus, #maintDetailModal textarea:focus {
        border-color: #0284c7;
        box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
      }
      #maintModule table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
      }
      #maintModule th {
        background: #f8fafc;
        color: #334155;
        font-weight: 700;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        padding: 10px 12px;
        border-bottom: 2px solid #e2e8f0;
      }
      #maintModule td {
        padding: 10px 12px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 13px;
        vertical-align: middle;
      }
      #maintModule tbody tr:hover {
        background: #f8fafc;
      }
    `;
    document.head.appendChild(st);
  }

  function authHeaders(extra = {}) {
    const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
    const h = Object.assign({ 'Content-Type': 'application/json' }, extra);
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }

  async function apiJson(url, opts = {}) {
    const res = await fetch(url, Object.assign({ headers: authHeaders() }, opts));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function refreshAll() {
    const [cats, ords, alts] = await Promise.all([
      apiJson('/api/maintenance/catalogs'),
      apiJson('/api/maintenance/orders'),
      apiJson('/api/maintenance/alerts').catch(() => state.alerts)
    ]);
    state.catalogs = Object.assign(state.catalogs, cats);
    state.orders = Array.isArray(ords) ? ords : [];
    state.alerts = Object.assign(state.alerts, alts || {});
  }

  window.loadMaintenanceModule = async function loadMaintenanceModule() {
    ensureMaintStyles();
    const main = document.getElementById('mainContent');
    if (!main) return;
    main.innerHTML = `<div class="m-card" style="margin:20px;"><h2>🔧 Maintenance Management</h2><p>Loading catalogs and maintenance orders...</p></div>`;
    try {
      await refreshAll();
      renderMaintenanceView();
    } catch (err) {
      main.innerHTML = `<div class="m-card" style="margin:20px;color:#b91c1c;"><h3>Error loading Maintenance</h3><pre>${esc(err.message)}</pre></div>`;
    }
  };

  function renderMaintenanceView() {
    ensureMaintStyles();
    const main = document.getElementById('mainContent');
    if (!main) return;

    main.innerHTML = `
      <div id="maintModule" style="padding:20px;max-width:1400px;margin:0 auto;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
          <div>
            <h2 style="margin:0;">🔧 Maintenance Management</h2>
            <small style="color:#64748b;">Preventive, corrective &amp; predictive maintenance · Checklists · Spare parts &amp; POs · Signatures · Excel &amp; PDF</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="m-btn ${state.activeTab === 'orders' ? 'm-btn-active' : 'm-btn-secondary'}" onclick="maintSwitchTab('orders')">📋 Orders (${state.orders.length})</button>
            <button class="m-btn ${state.activeTab === 'alerts' ? 'm-btn-active' : 'm-btn-secondary'}" onclick="maintSwitchTab('alerts')">🔔 Alerts (${state.alerts.summary?.total_alerts || 0})</button>
            <button class="m-btn ${state.activeTab === 'new-order' ? 'm-btn-active' : 'm-btn-primary'}" onclick="maintSwitchTab('new-order')">➕ New Order</button>
            <button class="m-btn ${state.activeTab === 'catalogs' ? 'm-btn-active' : 'm-btn-secondary'}" onclick="maintSwitchTab('catalogs')">⚙️ Types, Categories &amp; Checklists</button>
          </div>
        </div>
        <div id="maintTabBody"></div>
      </div>
      <div id="maintDetailModal" class="modal" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,0.6);z-index:9999;overflow:auto;padding:20px;">
        <div class="modal-content" id="maintDetailModalContent" style="background:#fff;color:#0f172a;max-width:980px;margin:20px auto;padding:24px;border-radius:14px;position:relative;"></div>
      </div>
    `;
    renderActiveTab();
  }

  window.maintSwitchTab = function (tab) {
    state.activeTab = tab;
    renderMaintenanceView();
  };

  function renderActiveTab() {
    const el = document.getElementById('maintTabBody');
    if (!el) return;
    if (state.activeTab === 'alerts') return renderAlertsTab(el);
    if (state.activeTab === 'new-order') return renderNewOrderForm(el);
    if (state.activeTab === 'catalogs') return renderCatalogsManager(el);
    return renderOrdersList(el);
  }


  function formatOriginBadge(o) {
    const map = {
      work_order: { label: 'Work Order', bg: '#ede9fe', color: '#5b21b6' },
      rental: { label: 'Rental', bg: '#fef3c7', color: '#92400e' },
      client_shop: { label: 'Client Shop', bg: '#dcfce7', color: '#166534' },
      internal_procoating: { label: 'Internal Fleet', bg: '#e2e8f0', color: '#334155' }
    };
    const key = o.service_origin || (o.work_order_id ? 'work_order' : (o.rental_id ? 'rental' : (o.client_name ? 'client_shop' : 'internal_procoating')));
    const cfg = map[key] || map.internal_procoating;
    const extra = o.work_order_id ? ` #${o.work_order_id}` : (o.rental_id ? ` #${o.rental_id}` : (o.client_name ? ` (${o.client_name})` : ''));
    return `<span style="padding:3px 9px;border-radius:999px;background:${cfg.bg};color:${cfg.color};font-weight:600;font-size:11px;">${esc(cfg.label + extra)}</span>`;
  }

  function renderOrdersList(el) {
    const rows = state.orders.map(o => {
      const asset = o.equipment_name
        ? `${esc(o.equipment_name)} (${esc(o.equipment_serial || 'S/N')})`
        : (o.vehicle_plate ? `Vehicle ${esc(o.vehicle_plate)}` : '-');
      const chkProg = `${o.completed_tasks || 0}/${o.total_tasks || 0}`;
      return `
        <tr>
          <td><strong>${esc(o.order_number)}</strong></td>
          <td>${esc(o.maintenance_type_name || '-')}</td>
          <td>${esc(o.equipment_type_name || '-')}</td>
          <td>${formatOriginBadge(o)}</td>
          <td>${asset}</td>
          <td>${esc(o.trigger_mode || '-')}${o.meter_reading != null ? ` (${esc(o.meter_reading)})` : ''}</td>
          <td><span style="padding:3px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-weight:600;font-size:12px;">${esc(o.status)}</span></td>
          <td>${chkProg}</td>
          <td style="white-space:nowrap;display:flex;gap:6px;">
            <button class="m-btn m-btn-primary m-btn-sm" onclick="maintOpenOrder(${o.id})">Open</button>
            <a class="m-btn m-btn-secondary m-btn-sm" href="/api/maintenance/orders/${o.id}/export/excel" target="_blank">XLS</a>
            <a class="m-btn m-btn-secondary m-btn-sm" href="/api/maintenance/orders/${o.id}/export/pdf" target="_blank">PDF</a>
            ${String(o.status || '').toLowerCase() !== 'closed' ? `<button type="button" class="m-btn m-btn-secondary m-btn-sm" style="color:#b91c1c !important;border-color:#fca5a5 !important;" onclick="maintDeleteOrder(${o.id}, '${esc(o.order_number)}')">Delete</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    el.innerHTML = `
      <div class="m-card" style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Type</th>
              <th>Category</th>
              <th>Origin</th>
              <th>Equipment / Vehicle</th>
              <th>Trigger</th>
              <th>Status</th>
              <th>Checklist</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="9" style="padding:20px;text-align:center;color:#64748b;">No maintenance orders yet. Click "+ New Order" to create one.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderNewOrderForm(el) {
    const c = state.catalogs;
    const typeOpts = c.maintenance_types.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    const eqTypeOpts = c.equipment_types.map(t => `<option value="${t.id}" data-mode="${esc(t.trigger_mode)}" data-interval="${esc(t.default_interval ?? '')}">${esc(t.name)} (${esc(t.trigger_mode)})</option>`).join('');
    const eqOpts = '<option value="">-- Select Equipment --</option>' + c.equipment.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.serial_number || e.unit_number || e.id)})</option>`).join('');
    const vehOpts = '<option value="">-- Select Vehicle --</option>' + c.vehicles.map(v => `<option value="${v.id}">${esc(v.plate)} - ${esc(v.model || '')}</option>`).join('');
    const empOpts = '<option value="">-- Select Technician --</option>' + c.employees.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('');

    el.innerHTML = `
      <form id="maintCreateForm" onsubmit="maintSubmitNewOrder(event)" class="m-card" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">
        <div style="grid-column:1/-1;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end;">
            <div>
              <label><strong>Service Origin / Context *</strong></label>
              <select id="maintServiceOrigin" name="service_origin" onchange="maintOriginChanged()" style="width:100%;margin-top:4px;">
                <option value="internal_procoating">Internal Procoating Equipment (Equipo Propio / Interno)</option>
                <option value="work_order">Work Order (Orden de Trabajo)</option>
                <option value="rental">Rental Equipment (Renta / Alquiler)</option>
                <option value="client_shop">Client Drop-Off at Office/Shop (Cliente llega con equipo a oficina)</option>
              </select>
            </div>
            <div id="maintOriginDynamicField"></div>
          </div>
        </div>
        <div>
          <label><strong>Maintenance Type *</strong></label>
          <select name="maintenance_type_id" required style="width:100%;margin-top:4px;">${typeOpts}</select>
        </div>
        <div>
          <label><strong>Equipment Category *</strong></label>
          <select id="maintEqTypeSel" name="equipment_type_id" required onchange="maintPreviewChecklist()" style="width:100%;margin-top:4px;">${eqTypeOpts}</select>
        </div>
        <div>
          <label><strong>Equipment</strong></label>
          <select name="equipment_id" style="width:100%;margin-top:4px;">${eqOpts}</select>
        </div>
        <div>
          <label><strong>Vehicle</strong></label>
          <select name="vehicle_id" style="width:100%;margin-top:4px;">${vehOpts}</select>
        </div>
        <div>
          <label><strong>Trigger Criterion</strong></label>
          <select name="trigger_mode" style="width:100%;margin-top:4px;">
            <option value="hours">Hours (Horómetro)</option>
            <option value="mileage">Mileage (Kilometraje)</option>
            <option value="calendar">Calendar / Frequency</option>
            <option value="condition">Condition / Corrective</option>
          </select>
        </div>
        <div>
          <label><strong>Current Meter Reading</strong></label>
          <input type="number" step="0.01" name="meter_reading" placeholder="e.g. 1250" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label><strong>Next Due Meter</strong></label>
          <input type="number" step="0.01" name="next_due_meter" placeholder="e.g. 1500" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label><strong>Scheduled Date</strong></label>
          <input type="date" name="scheduled_date" value="${new Date().toISOString().slice(0, 10)}" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label><strong>Technician</strong></label>
          <select name="technician_id" style="width:100%;margin-top:4px;">${empOpts}</select>
        </div>
        <div>
          <label><strong>Closing Supervisor (Jefe Procoating)</strong></label>
          <input type="text" name="supervisor_name" placeholder="Name of closing lead" style="width:100%;margin-top:4px;" />
        </div>
        <div style="grid-column:1/-1;">
          <label><strong>Annotations / Notes</strong></label>
          <textarea name="annotations" rows="2" style="width:100%;margin-top:4px;"></textarea>
        </div>
        <div style="grid-column:1/-1;" id="maintChecklistPreviewBox"></div>
        <div style="grid-column:1/-1;display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" class="m-btn m-btn-secondary" onclick="maintSwitchTab('orders')">Cancel</button>
          <button type="submit" class="m-btn m-btn-primary">Create Maintenance Order</button>
        </div>
      </form>
    `;
    maintOriginChanged();
    maintPreviewChecklist();
  }

  window.maintPreviewChecklist = function () {
    const sel = document.getElementById('maintEqTypeSel');
    const box = document.getElementById('maintChecklistPreviewBox');
    if (!sel || !box) return;
    const eqTypeId = Number(sel.value);
    const items = state.catalogs.checklist_templates.filter(t => Number(t.equipment_type_id) === eqTypeId);
    box.innerHTML = `
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;">
        <strong>Checklist Template Tasks (${items.length}):</strong>
        <ul style="margin:6px 0 0 18px;font-size:13px;">
          ${items.map(i => `<li>${esc(i.task_description)} <small style="color:#64748b;">[${esc(i.frequency_label || 'Preventive')}]</small></li>`).join('') || '<li>No template tasks configured for this category yet.</li>'}
        </ul>
      </div>
    `;
  };

  window.maintSubmitNewOrder = async function (ev) {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      const created = await apiJson('/api/maintenance/orders', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await refreshAll();
      state.activeTab = 'orders';
      renderMaintenanceView();
      maintOpenOrder(created.id);
    } catch (err) {
      alert('Error creating order: ' + err.message);
    }
  };

  window.maintOpenOrder = async function (orderId) {
    try {
      const order = await apiJson(`/api/maintenance/orders/${orderId}`);
      state.activeOrder = order;
      renderOrderModal();
    } catch (err) {
      alert('Error loading order: ' + err.message);
    }
  };

  window.maintCloseModal = function () {
    const m = document.getElementById('maintDetailModal');
    if (m) m.style.display = 'none';
  };

  function bindSigPad(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    let drawing = false;
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const down = e => { drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const move = e => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
    const up = () => { drawing = false; };
    canvas.addEventListener('mousedown', down);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    canvas.addEventListener('touchstart', down, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', up);
  }

  window.maintClearSig = function (canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  };

  function renderOrderModal() {
    ensureMaintStyles();
    const o = state.activeOrder;
    const modal = document.getElementById('maintDetailModal');
    const box = document.getElementById('maintDetailModalContent');
    if (!o || !modal || !box) return;

    const partOpts = '<option value="">-- Custom / Non-catalog part --</option>' +
      state.catalogs.spare_parts.map(p => `<option value="${p.id}">${esc(p.part_number || '')} - ${esc(p.name)} (Stock: ${esc(p.stock_quantity)})</option>`).join('');
    const supOpts = '<option value="">-- Default Supplier --</option>' +
      state.catalogs.suppliers.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
        <div>
          <h3 style="margin:0;">Order ${esc(o.order_number)} · <span style="font-size:14px;color:#475569;">${esc(o.status)}</span></h3>
          <small style="color:#64748b;">${esc(o.maintenance_type_name || '')} | ${esc(o.equipment_type_name || '')} | Trigger: ${esc(o.trigger_mode || '')} (${esc(o.meter_reading ?? '-')})</small>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <a class="m-btn m-btn-secondary m-btn-sm" href="/api/maintenance/orders/${o.id}/export/excel" target="_blank">📊 Excel</a>
          <a class="m-btn m-btn-secondary m-btn-sm" href="/api/maintenance/orders/${o.id}/export/pdf" target="_blank">📄 PDF</a>
          <button class="m-btn m-btn-secondary m-btn-sm" onclick="maintCloseModal()">✕</button>
        </div>
      </div>

      <div style="margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div>
          <label>Status</label>
          <select id="ordStatus" style="width:100%;margin-top:4px;">
            ${['scheduled','in_progress','pending_parts','completed','closed'].map(st => `<option value="${st}" ${o.status===st?'selected':''}>${st}</option>`).join('')}
          </select>
        </div>
        <div>
          <label>Meter Reading / Next Due</label>
          <div style="display:flex;gap:6px;margin-top:4px;">
            <input id="ordMeter" type="number" step="0.01" value="${esc(o.meter_reading ?? '')}" placeholder="Current" style="width:50%;" />
            <input id="ordNextMeter" type="number" step="0.01" value="${esc(o.next_due_meter ?? '')}" placeholder="Next due" style="width:50%;" />
          </div>
        </div>
        <div>
          <label>Technician Name</label>
          <input id="ordTechName" type="text" value="${esc(o.technician_name || '')}" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label>Closing Supervisor (Jefe Procoating)</label>
          <input id="ordSupName" type="text" value="${esc(o.supervisor_name || '')}" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label>Client Name (Work Order / Shop Service)</label>
          <input id="ordClientName" type="text" value="${esc(o.client_name || '')}" placeholder="Customer / contact name" style="width:100%;margin-top:4px;" />
        </div>
        <div>
          <label>Next Scheduled Date (for alerts after closing)</label>
          <input id="ordNextDate" type="date" value="${o.next_scheduled_date ? String(o.next_scheduled_date).slice(0, 10) : ''}" style="width:100%;margin-top:4px;" />
        </div>
        <div style="grid-column:1/-1;">
          <label>Annotations</label>
          <textarea id="ordAnnotations" rows="2" style="width:100%;margin-top:4px;">${esc(o.annotations || '')}</textarea>
        </div>
      </div>

      <h4 style="margin:16px 0 6px;">Checklist Tasks</h4>
      <div id="ordChecklistRows" style="max-height:220px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;padding:8px;">
        ${(o.checklist || []).map((c, idx) => `
          <div data-chk-id="${c.id}" style="display:flex;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #f1f5f9;flex-wrap:wrap;">
            <input type="checkbox" class="chk-done" title="Completed" ${c.is_completed ? 'checked' : ''} />
            <span style="flex:1;min-width:220px;font-size:13px;">${idx + 1}. ${esc(c.task_description)}</span>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:#166534;cursor:pointer;padding:3px 8px;border-radius:999px;background:#f0fdf4;border:1px solid #bbf7d0;">
              <input type="radio" name="chk_status_${c.id}" value="ok" class="chk-radio-ok" ${String(c.measurement_value || '').trim().toUpperCase() === 'OK' ? 'checked' : ''} onchange="maintOnChkRadio(this)" />
              OK
            </label>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:#b91c1c;cursor:pointer;padding:3px 8px;border-radius:999px;background:#fef2f2;border:1px solid #fecaca;">
              <input type="radio" name="chk_status_${c.id}" value="not_ok" class="chk-radio-notok" ${c.measurement_value && String(c.measurement_value || '').trim().toUpperCase() !== 'OK' ? 'checked' : ''} onchange="maintOnChkRadio(this)" />
              Not OK
            </label>
            <input type="text" class="chk-meas" value="${esc(c.measurement_value || '')}" placeholder="Measurement" oninput="maintOnChkDetailInput(this)" style="width:130px;font-size:12px;" />
            <input type="text" class="chk-notes" value="${esc(c.notes || '')}" placeholder="Notes" oninput="maintOnChkDetailInput(this)" style="width:150px;font-size:12px;" />
          </div>
        `).join('') || '<div style="color:#64748b;font-size:13px;">No checklist items.</div>'}
      </div>

      <h4 style="margin:16px 0 6px;">Spare Parts &amp; Purchase Orders</h4>
      <form onsubmit="maintAddPart(event, ${o.id})" style="display:flex;flex-wrap:wrap;gap:8px;background:#f8fafc;padding:10px;border-radius:10px;">
        <select id="partSelect" style="flex:2;min-width:200px;">${partOpts}</select>
        <input id="partDesc" type="text" placeholder="Or custom description" style="flex:1;min-width:150px;" />
        <input id="partQty" type="number" step="0.01" min="0.01" value="1" required style="width:85px;" />
        <select id="partSupplier" style="width:165px;">${supOpts}</select>
        <label style="display:flex;align-items:center;gap:4px;font-size:12px;">
          <input id="partForcePO" type="checkbox" /> Force PO
        </label>
        <button type="submit" class="m-btn m-btn-primary m-btn-sm">Add / Deduct</button>
      </form>
      <div style="margin-top:8px;">
        ${(o.parts || []).map(p => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-bottom:1px solid #f1f5f9;font-size:13px;">
            <span><strong>${esc(p.part_description)}</strong> — Req: ${esc(p.quantity_required)}, Deducted: ${esc(p.quantity_deducted)}, Status: <code>${esc(p.source_status)}</code>${p.po_number ? ` (PO: ${esc(p.po_number)})` : ''}</span>
            ${p.source_status === 'po_ordered' ? `<button class="m-btn m-btn-secondary m-btn-sm" onclick="maintReceivePO(${p.id}, ${o.id})">Receive PO</button>` : ''}
          </div>
        `).join('') || '<div style="color:#64748b;font-size:13px;">No parts assigned.</div>'}
      </div>

      <h4 style="margin:16px 0 6px;">Photos</h4>
      <form onsubmit="maintUploadPhoto(event, ${o.id})" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <input id="photoFile" type="file" accept="image/*" required />
        <input id="photoCaption" type="text" placeholder="Caption (optional)" style="flex:1;min-width:160px;" />
        <button type="submit" class="m-btn m-btn-secondary m-btn-sm">Upload Photo</button>
      </form>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;">
        ${(o.photos || []).map(ph => `
          <div style="border:1px solid #e2e8f0;padding:4px;border-radius:10px;width:150px;">
            <img src="${esc(ph.file_path)}" alt="${esc(ph.caption || 'photo')}" style="width:100%;height:95px;object-fit:cover;border-radius:7px;" />
            <div style="font-size:11px;color:#475569;margin-top:3px;">${esc(ph.caption || '')}</div>
          </div>
        `).join('')}
      </div>

      <h4 style="margin:16px 0 6px;">Signatures (Technician, Closing Supervisor &amp; Client)</h4>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px;"><span>Technician Signature</span><button type="button" class="m-btn m-btn-secondary m-btn-sm" onclick="maintClearSig('sigTechCanvas')">Clear</button></div>
          <canvas id="sigTechCanvas" width="320" height="100" style="border:1px solid #94a3b8;border-radius:10px;background:#fff;width:100%;touch-action:none;"></canvas>
          ${o.technician_signature ? `<img src="${esc(o.technician_signature)}" alt="Tech sig" style="max-height:45px;margin-top:4px;" />` : ''}
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px;"><span>Closing Supervisor Signature</span><button type="button" class="m-btn m-btn-secondary m-btn-sm" onclick="maintClearSig('sigSupCanvas')">Clear</button></div>
          <canvas id="sigSupCanvas" width="320" height="100" style="border:1px solid #94a3b8;border-radius:10px;background:#fff;width:100%;touch-action:none;"></canvas>
          ${o.supervisor_signature ? `<img src="${esc(o.supervisor_signature)}" alt="Sup sig" style="max-height:45px;margin-top:4px;" />` : ''}
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px;"><span>Client Signature</span><button type="button" class="m-btn m-btn-secondary m-btn-sm" onclick="maintClearSig('sigClientCanvas')">Clear</button></div>
          <canvas id="sigClientCanvas" width="320" height="100" style="border:1px solid #94a3b8;border-radius:10px;background:#fff;width:100%;touch-action:none;"></canvas>
          ${o.client_signature ? `<img src="${esc(o.client_signature)}" alt="Client sig" style="max-height:45px;margin-top:4px;" />` : ''}
        </div>
      </div>

      <div style="margin-top:18px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          ${String(o.status || '').toLowerCase() !== 'closed' ? `<button type="button" class="m-btn m-btn-secondary" style="color:#b91c1c !important;border-color:#fca5a5 !important;" onclick="maintDeleteOrder(${o.id}, '${esc(o.order_number)}')">🗑️ Delete Order</button>` : '<small style="color:#64748b;">Order is closed and cannot be deleted.</small>'}
        </div>
        <div style="display:flex;gap:10px;">
          <button type="button" class="m-btn m-btn-secondary" onclick="maintCloseModal()">Close</button>
          <button type="button" class="m-btn m-btn-primary" onclick="maintSaveOrder(${o.id})">Save Order &amp; Signatures</button>
        </div>
      </div>
    `;

    modal.style.display = 'block';
    bindSigPad('sigTechCanvas');
    bindSigPad('sigSupCanvas');
    bindSigPad('sigClientCanvas');
  }

  function isCanvasBlank(canvas) {
    if (!canvas) return true;
    const ctx = canvas.getContext('2d');
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < px.length; i += 4) {
      if (px[i] !== 0) return false;
    }
    return true;
  }

  window.maintSaveOrder = async function (orderId) {
    try {
      const checklist = Array.from(document.querySelectorAll('#ordChecklistRows [data-chk-id]')).map(row => ({
        id: Number(row.getAttribute('data-chk-id')),
        is_completed: row.querySelector('.chk-done').checked,
        measurement_value: row.querySelector('.chk-meas').value,
        notes: row.querySelector('.chk-notes').value
      }));

      const techC = document.getElementById('sigTechCanvas');
      const supC = document.getElementById('sigSupCanvas');
      const payload = {
        status: document.getElementById('ordStatus').value,
        meter_reading: document.getElementById('ordMeter').value,
        next_due_meter: document.getElementById('ordNextMeter').value,
        technician_name: document.getElementById('ordTechName').value,
        supervisor_name: document.getElementById('ordSupName').value,
        client_name: document.getElementById('ordClientName')?.value || null,
        next_scheduled_date: document.getElementById('ordNextDate')?.value || null,
        annotations: document.getElementById('ordAnnotations').value,
        checklist
      };
      if (!isCanvasBlank(techC)) payload.technician_signature = techC.toDataURL('image/png');
      if (!isCanvasBlank(supC)) payload.supervisor_signature = supC.toDataURL('image/png');
      const cliC = document.getElementById('sigClientCanvas');
      if (!isCanvasBlank(cliC)) payload.client_signature = cliC.toDataURL('image/png');

      await apiJson(`/api/maintenance/orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      await refreshAll();
      renderOrdersList(document.getElementById('maintTabBody'));
      await maintOpenOrder(orderId);
      alert('Order saved.');
    } catch (err) {
      alert('Error saving order: ' + err.message);
    }
  };

  window.maintAddPart = async function (ev, orderId) {
    ev.preventDefault();
    try {
      const spare_part_id = document.getElementById('partSelect').value || null;
      const part_description = document.getElementById('partDesc').value || null;
      const quantity_required = Number(document.getElementById('partQty').value);
      const supplier_id = document.getElementById('partSupplier').value || null;
      const create_po_if_missing = document.getElementById('partForcePO').checked;

      await apiJson(`/api/maintenance/orders/${orderId}/parts`, {
        method: 'POST',
        body: JSON.stringify({ spare_part_id, part_description, quantity_required, supplier_id, create_po_if_missing })
      });
      await refreshAll();
      await maintOpenOrder(orderId);
    } catch (err) {
      alert('Error adding part: ' + err.message);
    }
  };

  window.maintReceivePO = async function (partRowId, orderId) {
    try {
      await apiJson(`/api/maintenance/parts/${partRowId}/receive-po`, { method: 'POST' });
      await refreshAll();
      await maintOpenOrder(orderId);
    } catch (err) {
      alert('Error receiving PO: ' + err.message);
    }
  };

  window.maintUploadPhoto = async function (ev, orderId) {
    ev.preventDefault();
    try {
      const fileInput = document.getElementById('photoFile');
      if (!fileInput.files.length) return;
      const fd = new FormData();
      fd.append('photo', fileInput.files[0]);
      fd.append('caption', document.getElementById('photoCaption').value || '');
      const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/maintenance/orders/${orderId}/photos`, { method: 'POST', headers, body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await refreshAll();
      await maintOpenOrder(orderId);
    } catch (err) {
      alert('Error uploading photo: ' + err.message);
    }
  };

  function getFilteredTemplates() {
    const c = state.catalogs;
    if (!state.templateFilterEqType) return c.checklist_templates;
    return c.checklist_templates.filter(t => String(t.equipment_type_id) === String(state.templateFilterEqType));
  }

  function renderTemplateRowsHTML(tplFiltered) {
    return tplFiltered.map(t => `
      <tr>
        <td>${esc(t.item_order)}</td>
        <td>${esc(t.equipment_type_name)}</td>
        <td>${esc(t.task_description)}</td>
        <td>${esc(t.frequency_label || '')}</td>
        <td style="white-space:nowrap;display:flex;gap:6px;">
          <button type="button" class="m-btn m-btn-secondary m-btn-sm" onclick="maintEditTemplate(${t.id})">Edit</button>
          <button type="button" class="m-btn m-btn-secondary m-btn-sm" onclick="maintDeleteTemplate(${t.id})">Remove</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="5" style="padding:16px;text-align:center;color:#64748b;">No checklist tasks for this category yet.</td></tr>';
  }

  window.maintEditTemplate = async function (id) {
    const item = state.catalogs.checklist_templates.find(x => Number(x.id) === Number(id));
    if (!item) return;
    const newTask = prompt('Task description:', item.task_description);
    if (newTask === null) return;
    const newOrder = prompt('Order:', item.item_order ?? 1);
    if (newOrder === null) return;
    const newFreq = prompt('Frequency:', item.frequency_label || 'Preventive');
    if (newFreq === null) return;

    await apiJson(`/api/maintenance/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        task_description: newTask.trim() || item.task_description,
        item_order: Number(newOrder) || item.item_order || 1,
        frequency_label: newFreq.trim() || item.frequency_label || 'Preventive'
      })
    });
    await refreshAll();
    renderCatalogsManager(document.getElementById('maintTabBody'));
  };

  function renderCatalogsManager(el) {
    ensureMaintStyles();
    const c = state.catalogs;
    const eqOpts = '<option value="">All Categories</option>' +
      c.equipment_types.map(t => `<option value="${t.id}" ${String(state.templateFilterEqType) === String(t.id) ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const selectedCreateEq = state.templateFilterEqType || (c.equipment_types[0] ? String(c.equipment_types[0].id) : '');
    const eqSelectReq = c.equipment_types.map(t => `<option value="${t.id}" ${String(t.id) === selectedCreateEq ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const tplFiltered = getFilteredTemplates();

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;">
        <div class="m-card">
          <h4 style="margin-top:0;">Maintenance Types</h4>
          <form onsubmit="maintCreateType(event)" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <input id="newTypeName" type="text" placeholder="e.g. Predictive" required style="flex:1;min-width:130px;" />
            <input id="newTypeDesc" type="text" placeholder="Description" style="flex:1;min-width:130px;" />
            <button type="submit" class="m-btn m-btn-primary">Add</button>
          </form>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;">
            ${c.maintenance_types.map(t => `<li><strong>${esc(t.name)}</strong> (${esc(t.code)})</li>`).join('')}
          </ul>
        </div>

        <div class="m-card">
          <h4 style="margin-top:0;">Equipment Categories</h4>
          <form onsubmit="maintCreateEqType(event)" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <input id="newEqTypeName" type="text" placeholder="Category name" required style="flex:1;min-width:140px;" />
            <select id="newEqTypeMode">
              <option value="hours">Hours</option>
              <option value="mileage">Mileage</option>
              <option value="calendar">Calendar</option>
              <option value="condition">Condition</option>
            </select>
            <input id="newEqTypeInterval" type="number" step="0.01" placeholder="Interval" style="width:95px;" />
            <button type="submit" class="m-btn m-btn-primary">Add</button>
          </form>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;">
            ${c.equipment_types.map(t => `<li><strong>${esc(t.name)}</strong> — ${esc(t.trigger_mode)} (${esc(t.default_interval ?? '-')})</li>`).join('')}
          </ul>
        </div>
      </div>

      <div class="m-card" style="margin-top:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <h4 id="maintTplCountTitle" style="margin:0;">Checklist Template Tasks (${tplFiltered.length})</h4>
          <select id="maintTplFilterSelect" onchange="maintFilterTemplates(this.value)">${eqOpts}</select>
        </div>
        <form onsubmit="maintCreateTemplate(event)" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;">
          <select id="tplEqType" required>${eqSelectReq}</select>
          <input id="tplOrder" type="number" value="1" min="1" style="width:76px;" />
          <input id="tplTask" type="text" placeholder="New checklist task description" required style="flex:2;min-width:220px;" />
          <input id="tplFreq" type="text" value="Preventive" placeholder="Frequency" style="width:130px;" />
          <button type="submit" class="m-btn m-btn-primary">Add Task</button>
        </form>
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Category</th>
                <th>Task</th>
                <th>Freq</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="maintTplTableBody">
              ${renderTemplateRowsHTML(tplFiltered)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.maintFilterTemplates = function (val) {
    state.templateFilterEqType = val || '';
    const tplFiltered = getFilteredTemplates();
    const tbody = document.getElementById('maintTplTableBody');
    const title = document.getElementById('maintTplCountTitle');
    const createSel = document.getElementById('tplEqType');
    if (tbody) tbody.innerHTML = renderTemplateRowsHTML(tplFiltered);
    if (title) title.textContent = `Checklist Template Tasks (${tplFiltered.length})`;
    if (createSel && state.templateFilterEqType) createSel.value = state.templateFilterEqType;
  };

  window.maintCreateType = async function (ev) {
    ev.preventDefault();
    await apiJson('/api/maintenance/types', {
      method: 'POST',
      body: JSON.stringify({ name: document.getElementById('newTypeName').value, description: document.getElementById('newTypeDesc').value })
    });
    await refreshAll();
    renderCatalogsManager(document.getElementById('maintTabBody'));
  };

  window.maintCreateEqType = async function (ev) {
    ev.preventDefault();
    await apiJson('/api/maintenance/equipment-types', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('newEqTypeName').value,
        trigger_mode: document.getElementById('newEqTypeMode').value,
        default_interval: document.getElementById('newEqTypeInterval').value || null
      })
    });
    await refreshAll();
    renderCatalogsManager(document.getElementById('maintTabBody'));
  };

  window.maintCreateTemplate = async function (ev) {
    ev.preventDefault();
    await apiJson('/api/maintenance/templates', {
      method: 'POST',
      body: JSON.stringify({
        equipment_type_id: document.getElementById('tplEqType').value,
        item_order: document.getElementById('tplOrder').value,
        task_description: document.getElementById('tplTask').value,
        frequency_label: document.getElementById('tplFreq').value
      })
    });
    await refreshAll();
    renderCatalogsManager(document.getElementById('maintTabBody'));
  };

  window.maintDeleteTemplate = async function (id) {
    await apiJson(`/api/maintenance/templates/${id}`, { method: 'DELETE' });
    await refreshAll();
    renderCatalogsManager(document.getElementById('maintTabBody'));
  };

  window.maintDeleteOrder = async function (orderId, orderNumber) {
    if (!confirm(`Delete maintenance order ${orderNumber || '#' + orderId}? This cannot be undone.`)) return;
    try {
      await apiJson(`/api/maintenance/orders/${orderId}`, { method: 'DELETE' });
      if (state.activeOrder && Number(state.activeOrder.id) === Number(orderId)) {
        state.activeOrder = null;
        maintCloseModal();
      }
      await refreshAll();
      renderMaintenanceView();
    } catch (err) {
      alert('Error deleting order: ' + err.message);
    }
  };


  function renderAlertGroup(title, badgeBg, badgeColor, list) {
    const rows = (list || []).map(a => {
      const asset = a.equipment_name
        ? `${esc(a.equipment_name)} (${esc(a.equipment_serial || 'S/N')})`
        : (a.vehicle_plate ? `Vehicle ${esc(a.vehicle_plate)}` : '-');
      const dStr = a.next_scheduled_date ? String(a.next_scheduled_date).slice(0, 10) : '-';
      const days = Number(a.days_until_due);
      const daysLabel = days < 0 ? `${Math.abs(days)}d overdue` : `${days}d`;
      return `
        <tr>
          <td><strong>${esc(a.order_number)}</strong></td>
          <td>${esc(a.equipment_type_name || '-')}</td>
          <td>${asset}</td>
          <td>${esc(dStr)}</td>
          <td><span style="padding:3px 9px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-weight:700;font-size:12px;">${esc(daysLabel)}</span></td>
          <td><button type="button" class="m-btn m-btn-primary m-btn-sm" onclick="maintScheduleNextFromAlert(${a.id})">Schedule Next Order</button></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="m-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h4 style="margin:0;">${title}</h4>
          <span style="padding:3px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-weight:700;font-size:12px;">${(list || []).length}</span>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>From Order</th>
                <th>Category</th>
                <th>Equipment / Vehicle</th>
                <th>Next Date</th>
                <th>Remaining</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="6" style="padding:14px;text-align:center;color:#64748b;">No maintenance alerts in this interval.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAlertsTab(el) {
    const s = state.alerts.summary || {};
    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">
        <div class="m-card" style="border-left:4px solid #dc2626;">
          <div style="font-size:12px;color:#64748b;">≤ 7 Days (Urgent / Due)</div>
          <div style="font-size:24px;font-weight:700;color:#b91c1c;">${esc(s.lte_7_days ?? 0)}</div>
        </div>
        <div class="m-card" style="border-left:4px solid #d97706;">
          <div style="font-size:12px;color:#64748b;">8 – 15 Days</div>
          <div style="font-size:24px;font-weight:700;color:#b45309;">${esc(s.lte_15_days ?? 0)}</div>
        </div>
        <div class="m-card" style="border-left:4px solid #0284c7;">
          <div style="font-size:12px;color:#64748b;">16 – 30 Days</div>
          <div style="font-size:24px;font-weight:700;color:#0369a1;">${esc(s.lte_30_days ?? 0)}</div>
        </div>
      </div>
      ${renderAlertGroup('🚨 ≤ 7 Days (Immediate / Overdue)', '#fee2e2', '#b91c1c', state.alerts.lte_7_days)}
      ${renderAlertGroup('⚠️ Within 15 Days', '#fef3c7', '#b45309', state.alerts.lte_15_days)}
      ${renderAlertGroup('📅 Within 30 Days', '#e0f2fe', '#0369a1', state.alerts.lte_30_days)}
    `;
  }

  window.maintScheduleNextFromAlert = async function (sourceOrderId) {
    const all = [
      ...(state.alerts.lte_7_days || []),
      ...(state.alerts.lte_15_days || []),
      ...(state.alerts.lte_30_days || [])
    ];
    const src = all.find(x => Number(x.id) === Number(sourceOrderId));
    if (!src) return;
    try {
      const created = await apiJson('/api/maintenance/orders', {
        method: 'POST',
        body: JSON.stringify({
          maintenance_type_id: src.maintenance_type_id,
          equipment_type_id: src.equipment_type_id,
          equipment_id: src.equipment_id,
          vehicle_id: src.vehicle_id,
          trigger_mode: src.trigger_mode || 'calendar',
          meter_reading: src.next_due_meter ?? src.meter_reading ?? null,
          scheduled_date: src.next_scheduled_date ? String(src.next_scheduled_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
          technician_name: src.technician_name || null,
          supervisor_name: src.supervisor_name || null,
          annotations: `Generated from closed order ${src.order_number}`
        })
      });
      await refreshAll();
      state.activeTab = 'orders';
      renderMaintenanceView();
      maintOpenOrder(created.id);
    } catch (err) {
      alert('Error scheduling next order: ' + err.message);
    }
  };


  window.maintOriginChanged = function () {
    const sel = document.getElementById('maintServiceOrigin');
    const box = document.getElementById('maintOriginDynamicField');
    if (!sel || !box) return;
    const mode = sel.value;
    const wos = state.catalogs.work_orders || [];
    const rents = state.catalogs.rentals || [];

    if (mode === 'work_order') {
      const opts = '<option value="">-- Select Work Order --</option>' +
        wos.map(w => `<option value="${w.id}">${esc(w.work_order_number || ('WO #' + w.id))} (${esc(w.status || '')})</option>`).join('');
      box.innerHTML = `<label><strong>Linked Work Order</strong></label><select name="work_order_id" style="width:100%;margin-top:4px;">${opts}</select>`;
    } else if (mode === 'rental') {
      const opts = '<option value="">-- Select Rental --</option>' +
        rents.map(r => `<option value="${r.id}">${esc(r.rental_number || ('Rental #' + r.id))} (${esc(r.status || '')})</option>`).join('');
      box.innerHTML = `<label><strong>Linked Rental</strong></label><select name="rental_id" style="width:100%;margin-top:4px;">${opts}</select>`;
    } else if (mode === 'client_shop') {
      box.innerHTML = `<label><strong>Client / Drop-Off Contact</strong></label><input type="text" name="client_name" placeholder="Client name bringing equipment to office" style="width:100%;margin-top:4px;" />`;
    } else {
      box.innerHTML = `<div style="font-size:12px;color:#475569;padding-bottom:6px;">Procoating internal equipment / fleet maintenance.</div>`;
    }
  };


  window.maintToggleChkOk = function (btn) {
    const row = btn.closest('[data-chk-id]');
    if (!row) return;
    const chk = row.querySelector('.chk-done');
    const meas = row.querySelector('.chk-meas');
    const isAlreadyOk = String(meas.value || '').trim().toUpperCase() === 'OK' && chk.checked;
    if (isAlreadyOk) {
      chk.checked = false;
      meas.value = '';
      btn.style.background = '';
      btn.style.color = '';
      btn.style.borderColor = '';
    } else {
      chk.checked = true;
      meas.value = 'OK';
      btn.style.background = '#dcfce7';
      btn.style.color = '#166534';
      btn.style.borderColor = '#86efac';
    }
  };

  window.maintOnChkDetailInput = function (inputEl) {
    const row = inputEl.closest('[data-chk-id]');
    if (!row) return;
    const meas = row.querySelector('.chk-meas');
    const btn = row.querySelector('.chk-ok-btn');
    if (meas && btn && String(meas.value || '').trim().toUpperCase() !== 'OK') {
      btn.style.background = '';
      btn.style.color = '';
      btn.style.borderColor = '';
    }
  };


  window.maintOnChkRadio = function (radioEl) {
    const row = radioEl.closest('[data-chk-id]');
    if (!row) return;
    const chk = row.querySelector('.chk-done');
    const meas = row.querySelector('.chk-meas');
    const notes = row.querySelector('.chk-notes');
    if (radioEl.value === 'ok') {
      if (chk) chk.checked = true;
      if (meas) meas.value = 'OK';
    } else if (radioEl.value === 'not_ok') {
      if (meas && String(meas.value || '').trim().toUpperCase() === 'OK') {
        meas.value = '';
      }
      if (meas) meas.focus();
      else if (notes) notes.focus();
    }
  };

  window.maintOnChkDetailInput = function (inputEl) {
    const row = inputEl.closest('[data-chk-id]');
    if (!row) return;
    const meas = row.querySelector('.chk-meas');
    const okRadio = row.querySelector('.chk-radio-ok');
    const notOkRadio = row.querySelector('.chk-radio-notok');
    const val = meas ? String(meas.value || '').trim() : '';
    if (val.toUpperCase() !== 'OK') {
      if (okRadio) okRadio.checked = false;
      if (val && notOkRadio) notOkRadio.checked = true;
    }
  };

})();
