function pctFormatEqUnitPrefix(e) {
  const u = e && e.unit_number != null ? String(e.unit_number).trim() : "";
  return u ? `Unit #${u} - ` : "";
}

window.pctToggleScopeOption = function(textareaId, optText, checked) {
  const ta = document.getElementById(textareaId);
  if (!ta) return;
  const lines = (ta.value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const idx = lines.findIndex(l => l.toLowerCase() === optText.toLowerCase());
  if (checked && idx === -1) lines.push(optText);
  else if (!checked && idx !== -1) lines.splice(idx, 1);
  ta.value = lines.join('\n');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  ta.dispatchEvent(new Event('change', { bubbles: true }));
};
window.pctSyncScopeCheckboxes = function(textareaId, boxId) {
  const ta = document.getElementById(textareaId);
  const box = document.getElementById(boxId);
  if (!ta || !box) return;
  const lines = (ta.value || '').split(/\r?\n/).map(l => l.trim().toLowerCase());
  box.querySelectorAll('input[type="checkbox"][data-scope-opt]').forEach(chk => {
    const v = (chk.getAttribute('data-scope-opt') || '').toLowerCase();
    chk.checked = lines.includes(v);
  });
};

(function () {
  let lookups = { customers: [], contacts: [], equipment: [], spare_parts: [], employees: [], vehicles: [], quotations: [], quotation_items: [] };

  const STATUS_COLORS = {
    'Available': { bg: '#DCFCE7', fg: '#166534' },
    'Staged / Prepared': { bg: '#FEF3C7', fg: '#92400E' },
    'Delivered': { bg: '#DBEAFE', fg: '#1E40AF' },
    'Rented': { bg: '#E0E7FF', fg: '#3730A3' },
    'Returned / Completed': { bg: '#F1F5F9', fg: '#334155' },
    'Maintenance': { bg: '#FEE2E2', fg: '#991B1B' },
    'Draft': { bg: '#F1F5F9', fg: '#334155' },
    'Sent': { bg: '#DBEAFE', fg: '#1E40AF' },
    'Approved': { bg: '#DCFCE7', fg: '#166534' },
    'Rejected': { bg: '#FEE2E2', fg: '#991B1B' }
  };

  function badge(status) {
    const s = status || 'Available';
    const c = STATUS_COLORS[s] || { bg: '#E2E8F0', fg: '#1E293B' };
    return `<span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:0.76rem;font-weight:700;background:${c.bg};color:${c.fg};white-space:nowrap;">${s}</span>`;
  }

  function normCustomer(c) {
    return { id: c.id, name: c.name || c.company_name || `Customer #${c.id}`, address: c.address || c.billing_address || c.shipping_address || '' };
  }
  function normEquipment(e) {
    return { id: e.id, unit_number: e.unit_number ?? e.unitNumber ?? "", name: e.name || e.equipment_name || e.category || `Unit #${e.id}`, model: e.model || '', serial_number: e.serial_number || e.serial || 'N/A', status: e.status || 'Available' };
  }
  function normEmployee(emp) {
    return { id: emp.id, full_name: emp.full_name || emp.name || emp.username || `Staff #${emp.id}`, department: emp.department || emp.role || '' };
  }
  function normPart(p) {
    return {
      id: p.id,
      part_number: p.part_number || p.sku || p.code || 'ITEM',
      description: p.description || p.name || `Part #${p.id}`,
      category: p.category || 'Spare Part',
      quantity: p.stock_quantity ?? p.quantity ?? p.stock ?? 0,
      unit_cost: p.unit_price ?? p.unit_cost ?? p.cost ?? 0
    };
  }
  function normVehicle(v) {
    return { id: v.id, internal_id: v.internal_id ?? v.internalId ?? '', plate_number: v.plate_number || v.plate || v.license_plate || `Unit #${v.id}`, make: v.make || v.brand || '', model: v.model || '' };
  }

  async function loadLookups() {
    try {
      const res = await fetch('/api/operations/lookups', { credentials: 'include' });
      if (!res.ok) return;
      const raw = await res.json();
      lookups = {
        customers: (raw.customers || []).map(normCustomer),
        contacts: raw.contacts || [],
        equipment: (raw.equipment || []).map(normEquipment),
        spare_parts: (raw.spare_parts || []).map(normPart),
        employees: (raw.employees || []).map(normEmployee),
        vehicles: (raw.vehicles || []).map(normVehicle),
        quotations: raw.quotations || [],
        quotation_items: raw.quotation_items || []
      };
    } catch (err) {
      console.warn('Lookups load warning:', err);
    }
  }

  function injectStyles() {
    if (document.getElementById('pctOpsStyles')) return;
    const st = document.createElement('style');
    st.id = 'pctOpsStyles';
    st.textContent = `
      .pct-sidebar-link {
        display: flex !important; align-items: center; gap: 12px; padding: 13px 22px;
        color: #F8FAFC !important; text-decoration: none !important; font-size: 0.96rem;
        font-weight: 500; border-left: 4px solid transparent; transition: background 0.18s ease, border-color 0.18s ease; cursor: pointer;
      }
      .pct-sidebar-link:hover { background: rgba(255, 255, 255, 0.08) !important; color: #FFFFFF !important; }
      .pct-sidebar-link.pct-active { background: rgba(158, 198, 59, 0.18) !important; border-left-color: #9EC63B !important; color: #FFFFFF !important; font-weight: 700; }
      .pct-ops-view { display: none; padding: 20px; width: 100%; max-width: 100%; box-sizing: border-box; overflow-x: hidden; }
      .pct-ops-view * { box-sizing: border-box; }
      .pct-ops-card { background: var(--bg-card, #ffffff); color: var(--text-primary, #0f172a); border: 1px solid var(--border-color, #cbd5e1); border-radius: 10px; padding: 18px; margin-bottom: 18px; box-shadow: 0 2px 6px rgba(15,23,42,0.05); max-width: 100%; }
      .pct-ops-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; align-items: end; }
      .pct-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: end; }
      .pct-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; align-items: end; }
      .pct-span-2 { grid-column: span 2; }
      .pct-form-section { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px 16px; margin-bottom: 14px; }
      .pct-form-section-title { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #003B6F; margin: 0 0 12px 0; padding-bottom: 6px; border-bottom: 1px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; }
      .pct-field label { display: block; font-size: 0.8rem; font-weight: 600; color: #334155; margin-bottom: 5px; line-height: 1.25; }
      .pct-items-header { display: grid; grid-template-columns: 220px 165px minmax(180px, 1fr) 80px 90px 36px; gap: 10px; padding: 0 2px 6px 2px; font-size: 0.75rem; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
      @media (max-width: 1024px) { .pct-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      @media (max-width: 768px) { .pct-grid-3, .pct-grid-4 { grid-template-columns: 1fr; } .pct-span-2 { grid-column: span 1; } .pct-items-header { display: none; } }
      .pct-ops-input { width: 100%; max-width: 100%; height: 38px; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.88rem; background: #ffffff; color: #0f172a; } textarea.pct-ops-input { height: auto; }
      .pct-ops-input[readonly] { background: #F1F5F9; color: #334155; font-weight: 600; cursor: not-allowed; }
      .pct-ops-btn { padding: 8px 14px; border-radius: 6px; border: none; font-weight: 600; cursor: pointer; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px; }
      .pct-ops-btn-primary { background: #003B6F; color: #fff; }
      .pct-ops-btn-green { background: #689F38; color: #fff; }
      .pct-ops-btn-outline { background: transparent; border: 1px solid #003B6F; color: #003B6F; }
      .pct-ops-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
      .pct-ops-table th { background: #003B6F; color: #fff; text-align: left; padding: 10px; white-space: nowrap; }
      .pct-ops-table td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
      .pct-modal-backdrop { display:none; position:fixed; inset:0; background:rgba(15,23,42,0.68); z-index:9998; align-items:center; justify-content:center; padding:16px; }
      .pct-modal-box { background:var(--bg-card,#fff); color:var(--text-primary,#0f172a); width:100%; max-width:960px; max-height:92vh; overflow-y:auto; border-radius:12px; padding:22px; box-shadow:0 24px 48px rgba(0,0,0,0.35); }
      .pct-modal-box * { box-sizing: border-box; }
      .pct-eq-hist-btn { padding: 4px 8px; margin-right: 5px; border-radius: 6px; border: 1px solid #005596; background: #EFF6FF; color: #003B6F; font-size: 0.78rem; font-weight: 700; cursor: pointer; }
      .pct-eq-hist-btn:hover { background: #003B6F; color: #FFFFFF; }
    `;
    document.head.appendChild(st);
  }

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

  function restoreNativeViews() {
    document.querySelectorAll('.pct-ops-view').forEach(el => { el.style.display = 'none'; });
    document.querySelectorAll('.pct-sidebar-link').forEach(el => el.classList.remove('pct-active'));
    const host = getContentHost();
    Array.from(host.children).forEach(ch => {
      if (!ch.classList.contains('pct-ops-view') && ch.dataset.pctHidden === '1') {
        ch.style.display = ch.dataset.pctPrevDisplay || '';
        delete ch.dataset.pctHidden;
      }
    });
  }

  function showCustomView(viewId, linkEl) {
    const host = getContentHost();
    ensureContainers();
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
    document.querySelectorAll('.pct-sidebar-link').forEach(el => el.classList.remove('pct-active'));
    if (linkEl) linkEl.classList.add('pct-active');
    const target = document.getElementById(viewId);
    if (target) target.style.display = 'block';
  }

  function ensureContainers() {
    const host = getContentHost();
    ['pctQuotationsView', 'pctDispatchView', 'pctSettlementView'].forEach(id => {
      let div = document.getElementById(id);
      if (!div) {
        div = document.createElement('div');
        div.id = id;
        div.className = 'pct-ops-view';
      }
      if (div.parentElement !== host) host.appendChild(div);
    });
  }

  function mountSidebarLinks() {
    const apiLink = Array.from(document.querySelectorAll('a, button, li')).find(el => /API Docs/i.test(el.textContent || ''));
    const nav = apiLink ? apiLink.parentElement : document.querySelector('.sidebar nav, .sidebar ul, aside nav, aside ul, .sidebar');
    if (!nav || document.getElementById('nav-pct-quotations')) return;

    const nativeLinks = Array.from(nav.querySelectorAll('a, button, li')).filter(el => !el.id || !el.id.startsWith('nav-pct-'));
    nativeLinks.forEach(el => el.addEventListener('click', () => restoreNativeViews()));

    const items = [
      { id: 'nav-pct-quotations', icon: '📝', label: 'Quotations (PDF)', view: 'pctQuotationsView', loader: renderQuotationsView },
      { id: 'nav-pct-dispatch', icon: '🚚', label: 'Dispatch & Orders', view: 'pctDispatchView', loader: renderDispatchView },
      { id: 'nav-pct-settlement', icon: '💰', label: 'Monthly Settlement', view: 'pctSettlementView', loader: renderSettlementView }
    ];

    items.forEach(item => {
      const link = document.createElement('a');
      link.id = item.id;
      link.href = '#';
      link.className = 'pct-sidebar-link';
      link.innerHTML = `<span style="font-size:1.05rem;line-height:1;">${item.icon}</span><span>${item.label}</span>`;
      link.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        nativeLinks.forEach(nl => nl.classList.remove('active'));
        showCustomView(item.view, link);
        const container = document.getElementById(item.view);
        if (container && !container.innerHTML.trim()) {
          container.innerHTML = '<div class="pct-ops-card">Loading module...</div>';
        }
        await loadLookups();
        await item.loader();
      };
      nav.appendChild(link);
    });
  }

  // ==================== 1. QUOTATIONS VIEW ====================
  async function renderQuotationsView() {
    const root = document.getElementById('pctQuotationsView');
    const custOpts = lookups.customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    const eqOpts = lookups.equipment.map(e => `<option value="eq:${e.id}" data-eqid="${e.id}" data-desc="${e.name} ${e.model} (S/N: ${e.serial_number})">[Equipment] ${pctFormatEqUnitPrefix(e)}${e.name} - ${e.serial_number} (${e.status})</option>`).join('');
    const partOpts = lookups.spare_parts.map(p => `<option value="sp:${p.id}" data-spid="${p.id}" data-price="${p.unit_cost}" data-desc="${p.description}">[Warehouse] ${p.description} (Stock: ${p.quantity})</option>`).join('');

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="margin:0;color:#003B6F;">Commercial Quotations & Proposals</h2>
          <small style="color:#64748b;">Create client proposals, download branded PDFs for email attachment, and convert approved quotes into Internal Dispatch Orders.</small>
        </div>
        <button class="pct-ops-btn pct-ops-btn-primary" id="btnToggleNewQuote">+ New Quotation</button>
      </div>

      <div id="newQuoteCard" class="pct-ops-card" style="display:none;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;">
          <h3 id="pctQuoteFormTitle" style="margin:0;color:#003B6F;">Create Client Quotation</h3>
          <button type="button" class="pct-ops-btn pct-ops-btn-outline" id="btnCancelQuoteEdit" style="padding:5px 10px;">Close / Cancel</button>
        </div>
        <form id="pctQuoteForm" data-editing-id="">
          <div class="pct-ops-grid">
            <div><label>Customer *</label><select id="qtCustomer" class="pct-ops-input" required><option value="">-- Select Customer --</option>${custOpts}</select></div>
            <div><label>Customer Contact</label><select id="qtContact" class="pct-ops-input"><option value="">-- Select Contact --</option></select></div>
            <div><label>Service Category</label>
              <select id="qtServiceType" class="pct-ops-input">
                <option value="Equipment Rental">Equipment Rental (24/7 HVAC/Power)</option>
                <option value="HVAC/R Protective Coating (ADSIL)">HVAC/R Protective Coating (ADSIL MicroGuard)</option>
                <option value="Replacement Coils (OEM / Custom)">Replacement Coils (OEM / Custom)</option>
                <option value="Preventive / Corrective Maintenance">Preventive / Corrective Maintenance</option>
              </select>
            </div>
            <div><label>Valid Until</label><input type="date" id="qtValidUntil" class="pct-ops-input" /></div>
            <div><label>Status</label>
              <select id="qtStatus" class="pct-ops-input">
                <option value="Draft">Draft</option>
                <option value="Sent">Sent</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div id="pctAccountingQuoteRow" data-pct-acc-quote="1" style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;align-items:end;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;">
            <div>
              <label for="pctApprovedAccountingQuote" style="display:block;font-weight:700;margin-bottom:4px;color:#003B6F;">Accounting Quote # (Cotización Contable)</label>
              <input type="text" id="pctApprovedAccountingQuote" name="approved_accounting_quote" value="0" placeholder="Enter accounting quote # (e.g. 0 or #)" class="pct-ops-input" style="display:block;visibility:visible;opacity:1;background:#fff;" />
            </div>
          </div>

          <div style="margin-top:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="color:#003B6F;">Proposal Line Items</strong>
              <button type="button" class="pct-ops-btn pct-ops-btn-outline" id="btnAddQuoteLine">+ Add Line Item</button>
            </div>
            <div id="qtLinesContainer"></div>
          </div>

          <div style="margin-top:12px;">
            <label>Scope of Work / Technical Notes</label>
            <div id="pctQtScopeOpts" style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 8px 0;"><label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;"><input type="checkbox" data-scope-opt="Includes installation" onchange="window.pctToggleScopeOption('qtNotes', 'Includes installation', this.checked)" style="margin:0;cursor:pointer;" /><span>Includes installation</span></label><label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;"><input type="checkbox" data-scope-opt="Includes transportation" onchange="window.pctToggleScopeOption('qtNotes', 'Includes transportation', this.checked)" style="margin:0;cursor:pointer;" /><span>Includes transportation</span></label><label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;"><input type="checkbox" data-scope-opt="Includes water pump" onchange="window.pctToggleScopeOption('qtNotes', 'Includes water pump', this.checked)" style="margin:0;cursor:pointer;" /><span>Includes water pump</span></label><label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;"><input type="checkbox" data-scope-opt="Includes transformer" onchange="window.pctToggleScopeOption('qtNotes', 'Includes transformer', this.checked)" style="margin:0;cursor:pointer;" /><span>Includes transformer</span></label></div>
            <textarea id="qtNotes" rows="2" class="pct-ops-input" oninput="window.pctSyncScopeCheckboxes('qtNotes', 'pctQtScopeOpts')" placeholder="Include delivery terms, rigging requirements, electrical hookup notes, or coating warranty..."></textarea>
          </div>
          <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;">
            <button type="submit" id="btnSubmitQuoteForm" class="pct-ops-btn pct-ops-btn-green">Save Quotation</button>
          </div>
        </form>
      </div>

      <div class="pct-ops-card" style="overflow-x:auto;">
        <table class="pct-ops-table">
          <thead><tr><th>Quote #</th><th>Customer</th><th>Contact</th><th>Service</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="qtTableBody"><tr><td colspan="7">Loading quotations...</td></tr></tbody>
        </table>
      </div>
    `;

    function hasQuoteFormData() {
      const cust = document.getElementById('qtCustomer')?.value || '';
      const notes = (document.getElementById('qtNotes')?.value || '').trim();
      const descs = Array.from(document.querySelectorAll('#qtLinesContainer .qt-desc')).map(el => el.value.trim()).filter(Boolean);
      return Boolean(cust || notes || descs.length > 0);
    }

    function resetQuoteFormToNew() {
      const form = document.getElementById('pctQuoteForm');
      if (!form) return;
      form.reset();
      form.dataset.editingId = '';
      if (document.getElementById('qtStatus')) document.getElementById('qtStatus').value = 'Draft';
      document.getElementById('pctQuoteFormTitle').textContent = 'Create Client Quotation';
      document.getElementById('btnSubmitQuoteForm').textContent = 'Save Quotation';
      document.getElementById('qtContact').innerHTML = '<option value="">-- Select Contact --</option>';
      document.getElementById('qtLinesContainer').innerHTML = '';
      addQuoteLine();
      if (typeof window.pctSyncScopeCheckboxes === 'function') {
        window.pctSyncScopeCheckboxes('qtNotes', 'pctQtScopeOpts');
      }
    }

    let pctAccObserver = null;

    function unlockAccountingQuoteInput(inp) {
      if (!inp) return;
      inp.disabled = false;
      inp.readOnly = false;
      inp.removeAttribute('disabled');
      inp.removeAttribute('readonly');
      inp.tabIndex = 0;
      inp.style.pointerEvents = 'auto';
      inp.style.userSelect = 'text';
      inp.style.webkitUserSelect = 'text';
      inp.style.display = 'block';
      inp.style.width = '100%';
      inp.style.height = '38px';
      inp.style.visibility = 'visible';
      inp.style.opacity = '1';
      inp.style.background = '#fff';
      inp.style.position = 'relative';
      inp.style.zIndex = '2';
    }

    function ensureAccountingQuoteFieldVisible() {
      const form = document.getElementById('pctQuoteForm');
      if (!form) return;
      let wrap = form.querySelector('#pctAccountingQuoteRow');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'pctAccountingQuoteRow';
        wrap.setAttribute('data-pct-acc-quote', '1');
        const linesContainer = form.querySelector('#qtLinesContainer');
        if (linesContainer && linesContainer.parentElement) {
          linesContainer.parentElement.insertBefore(wrap, linesContainer);
        } else {
          form.appendChild(wrap);
        }
      }
      wrap.style.cssText = 'margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;align-items:end;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;min-height:74px;visibility:visible;opacity:1;pointer-events:auto;position:relative;z-index:2;';

      const allAcc = Array.from(document.querySelectorAll('#pctApprovedAccountingQuote'));
      if (allAcc.length > 1) {
        allAcc.slice(1).forEach(extra => {
          const extraWrap = extra.closest('[data-pct-acc-quote="1"]');
          if (extraWrap) extraWrap.remove();
          else extra.remove();
        });
      }
      const existingInp = wrap.querySelector('#pctApprovedAccountingQuote') || document.getElementById('pctApprovedAccountingQuote');
      const prevVal = existingInp ? existingInp.value : '0';

      if (!wrap.querySelector('#pctApprovedAccountingQuote') || !wrap.querySelector('label[for="pctApprovedAccountingQuote"]')) {
        wrap.innerHTML = `
          <div style="display:block;visibility:visible;opacity:1;pointer-events:auto;">
            <label for="pctApprovedAccountingQuote" style="display:block;font-weight:700;margin-bottom:4px;color:#003B6F;">Accounting Quote # (Cotización Contable)</label>
            <input type="text" id="pctApprovedAccountingQuote" name="approved_accounting_quote" value="${String(prevVal).replace(/"/g, '&quot;')}" placeholder="Enter accounting quote # (e.g. 0 or #)" class="pct-ops-input" />
          </div>
        `;
      }

      const inp = wrap.querySelector('#pctApprovedAccountingQuote');
      unlockAccountingQuoteInput(inp);

      if (!pctAccObserver) {
        pctAccObserver = new MutationObserver(() => {
          const w = document.getElementById('pctAccountingQuoteRow');
          if (!w) return;
          const currentInp = w.querySelector('#pctApprovedAccountingQuote');
          if (!currentInp || !w.querySelector('label[for="pctApprovedAccountingQuote"]')) {
            ensureAccountingQuoteFieldVisible();
          } else if (currentInp.disabled || currentInp.readOnly || getComputedStyle(currentInp).pointerEvents === 'none') {
            pctAccObserver.disconnect();
            unlockAccountingQuoteInput(currentInp);
            pctAccObserver.observe(form, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'readonly'] });
          }
        });
        pctAccObserver.observe(form, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'readonly'] });
      }
    }

    window.pctEnsureAccountingQuoteField = ensureAccountingQuoteFieldVisible;
    document.getElementById('btnToggleNewQuote').onclick = () => {
      const c = document.getElementById('newQuoteCard');
      const isOpen = c.style.display !== 'none';
      if (isOpen && hasQuoteFormData()) {
        if (!confirm('You have unsaved quotation data. Are you sure you want to hide the form?')) return;
      }
      if (!isOpen) {
        resetQuoteFormToNew();
      ensureAccountingQuoteFieldVisible();
      }
      c.style.display = isOpen ? 'none' : 'block';
      if (!isOpen) c.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    document.getElementById('btnCancelQuoteEdit').onclick = () => {
      const c = document.getElementById('newQuoteCard');
      if (hasQuoteFormData() && !confirm('Discard changes in the quotation form?')) return;
      resetQuoteFormToNew();
      c.style.display = 'none';
    };

    document.getElementById('qtCustomer').onchange = (e) => {
      const cid = Number(e.target.value);
      const list = lookups.contacts.filter(x => Number(x.customer_id) === cid);
      document.getElementById('qtContact').innerHTML = '<option value="">-- Select Contact --</option>' +
        list.map(x => `<option value="${x.id}">${x.full_name} (${x.email || x.phone || 'Contact'})</option>`).join('');
    };

    const eqClassMap = new Map();
    (lookups.equipment || []).forEach(e => {
      const cls = (e.equipment_class || e.name || 'General Equipment').trim();
      const cur = eqClassMap.get(cls) || { cls, total: 0, avail: 0, rate: 0 };
      cur.total += 1;
      if (String(e.status || '').toLowerCase() === 'available') cur.avail += 1;
      const r = Number(e.daily_rate || e.monthly_rate || 0);
      if (r > 0 && cur.rate === 0) cur.rate = r;
      eqClassMap.set(cls, cur);
    });
    const eqClassOpts = Array.from(eqClassMap.values())
      .sort((a, b) => a.cls.localeCompare(b.cls))
      .map(g => `<option value="${g.cls}" data-cls="${g.cls}" data-rate="${g.rate}">${g.cls} (${g.avail} avail / ${g.total} total)</option>`)
      .join('');

    function addQuoteLine() {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:grid;grid-template-columns:150px 220px minmax(160px,1fr) 75px 95px 34px;gap:8px;margin-bottom:8px;align-items:center;';
      wrap.innerHTML = `
        <select class="pct-ops-input qt-type">
          <option value="Equipment Rental">Equipment Rental</option>
          <option value="Protective Coating">Protective Coating</option>
          <option value="Spare Part / Coil">Spare Part / Coil</option>
          <option value="Transport / Rigging">Transport / Rigging</option>
          <option value="Installation / Labor">Installation / Labor</option>
        </select>
        <select class="pct-ops-input qt-catalog">
          <option value="">-- General Equipment Class / Parts --</option>
          <optgroup label="General Equipment Classification">${eqClassOpts}</optgroup>
          <optgroup label="Warehouse Supplies & Parts">${partOpts}</optgroup>
        </select>
        <input type="text" class="pct-ops-input qt-desc" placeholder="Item description (e.g., Chiller 270T Rental - S/N assigned at Dispatch)" required />
        <input type="number" step="0.01" class="pct-ops-input qt-qty" value="1" min="0.01" />
        <input type="number" step="0.01" class="pct-ops-input qt-price" value="0" min="0" />
        <button type="button" onclick="this.parentElement.remove()" style="background:#FEE2E2;color:#DC2626;border:none;border-radius:6px;height:38px;cursor:pointer;font-weight:700;">&times;</button>
      `;
      wrap.querySelector('.qt-catalog').onchange = (ev) => {
        const opt = ev.target.selectedOptions[0];
        if (!opt) return;
        if (opt.dataset.cls) {
          wrap.querySelector('.qt-desc').value = `${opt.dataset.cls} Rental (Unit/SN assigned at Dispatch)`;
        } else if (opt.dataset.desc) {
          wrap.querySelector('.qt-desc').value = opt.dataset.desc;
        }
        if (opt.dataset.rate && Number(opt.dataset.rate) > 0) wrap.querySelector('.qt-price').value = opt.dataset.rate;
        if (opt.dataset.price && Number(opt.dataset.price) > 0) wrap.querySelector('.qt-price').value = opt.dataset.price;
      };
      document.getElementById('qtLinesContainer').appendChild(wrap);
    }
    document.getElementById('btnAddQuoteLine').onclick = addQuoteLine;
    addQuoteLine();

    document.getElementById('pctQuoteForm').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const editId = (form.dataset.editingId || '').trim();
      const items = Array.from(document.querySelectorAll('#qtLinesContainer > div')).map(row => {
        const selOpt = row.querySelector('.qt-catalog').selectedOptions[0];
        return {
          item_type: row.querySelector('.qt-type').value,
          equipment_id: selOpt && selOpt.dataset.eqid ? selOpt.dataset.eqid : null,
          spare_part_id: selOpt && selOpt.dataset.spid ? selOpt.dataset.spid : null,
          description: row.querySelector('.qt-desc').value.trim(),
          quantity: row.querySelector('.qt-qty').value,
          unit_price: row.querySelector('.qt-price').value
        };
      });
      const payload = {
        customer_id: document.getElementById('qtCustomer').value,
        contact_id: document.getElementById('qtContact').value || null,
        service_type: document.getElementById('qtServiceType').value,
        valid_until: document.getElementById('qtValidUntil').value || null,
        status: document.getElementById('qtStatus')?.value || 'Draft',
        approved_accounting_quote: document.getElementById('pctApprovedAccountingQuote')?.value ?? '0',
        notes: document.getElementById('qtNotes').value,
        items
      };
      const url = editId ? `/api/quotations/${editId}` : '/api/quotations';
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify(payload)
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); alert(err.error || 'Error saving quote'); return; }
      resetQuoteFormToNew();
      document.getElementById('newQuoteCard').style.display = 'none';
      await loadLookups();
      ensureAccountingQuoteFieldVisible();
    await loadQuotationsTable();
    };

    window._pctEditQuotation = async function (qId) {
      let q = (lookups.quotations || []).find(x => Number(x.id) === Number(qId)) || {};
      try {
        let res = await fetch(`/api/quotations/${qId}/full`, { credentials: 'include' });
        if (!res.ok) res = await fetch(`/api/quotations/${qId}`, { credentials: 'include' });
        if (res.ok) {
          const full = await res.json();
          if (full && (full.id || full.quotation)) {
            q = full.quotation ? { ...full.quotation, items: full.items || full.quotation.items || [] } : full;
          }
        }
      } catch (_) {}

      const form = document.getElementById('pctQuoteForm');
      const card = document.getElementById('newQuoteCard');
      if (!form || !card) return;

      form.dataset.editingId = String(q.id || qId);
      document.getElementById('pctQuoteFormTitle').textContent = `Edit Quotation #${q.quote_number || qId}`;
      document.getElementById('btnSubmitQuoteForm').textContent = 'Update Quotation';

      const custSel = document.getElementById('qtCustomer');
      custSel.value = q.customer_id ? String(q.customer_id) : '';
      custSel.dispatchEvent(new Event('change'));
      setTimeout(() => {
        const contactSel = document.getElementById('qtContact');
        if (contactSel && q.contact_id) contactSel.value = String(q.contact_id);
      }, 0);

      if (q.service_type) document.getElementById('qtServiceType').value = q.service_type;
      if (q.status && document.getElementById('qtStatus')) document.getElementById('qtStatus').value = q.status;
      document.getElementById('qtValidUntil').value = q.valid_until ? String(q.valid_until).slice(0, 10) : '';
      const accInput = document.getElementById('pctApprovedAccountingQuote');
      if (accInput) accInput.value = q.approved_accounting_quote ?? '0';
      document.getElementById('qtNotes').value = q.notes || '';
      if (typeof window.pctSyncScopeCheckboxes === 'function') {
        window.pctSyncScopeCheckboxes('qtNotes', 'pctQtScopeOpts');
      }

      const container = document.getElementById('qtLinesContainer');
      container.innerHTML = '';
      const items = Array.isArray(q.items) && q.items.length ? q.items : [{}];
      items.forEach(it => {
        addQuoteLine();
        const rows = container.querySelectorAll(':scope > div');
        const row = rows[rows.length - 1];
        if (!row) return;
        if (it.item_type) row.querySelector('.qt-type').value = it.item_type;
        if (it.description) row.querySelector('.qt-desc').value = it.description;
        if (it.quantity !== undefined && it.quantity !== null) row.querySelector('.qt-qty').value = it.quantity;
        if (it.unit_price !== undefined && it.unit_price !== null) row.querySelector('.qt-price').value = it.unit_price;
      });

      ensureAccountingQuoteFieldVisible();
      card.style.display = 'block';
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    await loadQuotationsTable();
  }

  async function loadQuotationsTable() {
    const tbody = document.getElementById('qtTableBody');
    const res = await fetch('/api/quotations', { credentials: 'include' });
    const rows = res.ok ? await res.json() : [];
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#64748b;">No quotations created yet. Click "+ New Quotation" to start.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(q => `
      <tr>
        <td><strong>${q.quote_number}</strong><br><small style="color:#64748b;">${String(q.issue_date).slice(0,10)}</small></td>
        <td><strong>${q.customer_name || ''}</strong></td>
        <td>${q.contact_name || '—'}<br><small style="color:#64748b;">${q.contact_email || ''}</small></td>
        <td>${q.service_type}</td>
        <td><strong>$${Number(q.total_amount).toFixed(2)}</strong></td>
        <td>
          ${badge(q.status)}
          <div style="margin-top:4px;">
            <select class="pct-ops-input" style="padding:2px 6px;font-size:0.76rem;height:auto;" onchange="window._pctChangeQuoteStatus(${q.id}, this.value)">
              ${['Draft','Sent','Approved','Rejected','Cancelled'].map(st => `<option value="${st}" ${String(q.status || '').toLowerCase() === st.toLowerCase() ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </td>
        <td style="white-space:nowrap;">
          <button type="button" class="pct-ops-btn pct-ops-btn-outline" style="padding:5px 9px;" onclick="window._pctEditQuotation(${q.id})">Edit</button>
          <a href="/api/quotations/${q.id}/pdf" target="_blank" class="pct-ops-btn pct-ops-btn-outline" style="text-decoration:none;padding:5px 9px;">PDF</a>
          ${q.contact_email ? `<a href="mailto:${q.contact_email}?subject=${encodeURIComponent('PRO-Coating Quotation ' + q.quote_number)}&body=${encodeURIComponent('Dear ' + (q.contact_name || 'Customer') + ',\n\nPlease find attached our quotation ' + q.quote_number + ' for ' + q.service_type + '.\n\nBest regards,\nPRO-Coating Treatments Inc.\n787-309-8738 | sales@procoatingpr.com')}" class="pct-ops-btn pct-ops-btn-outline" style="text-decoration:none;padding:5px 9px;">Email</a>` : ''}
          ${q.status !== 'Approved' ? `<button class="pct-ops-btn pct-ops-btn-green" style="padding:5px 9px;" onclick="window._pctApproveQuote(${q.id})">Approve & Dispatch</button>` : `<button class="pct-ops-btn pct-ops-btn-primary" style="padding:5px 9px;" onclick="window._pctConvertQuote(${q.id})">+ Dispatch Order</button>`}
        </td>
      </tr>
    `).join('');
  }


  window._pctChangeQuoteStatus = async function (qId, nextStatus) {
    let res = await fetch(`/api/quotations/${qId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ status: nextStatus })
    });
    if (!res.ok) {
      res = await fetch(`/api/quotations/${qId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ status: nextStatus })
      });
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || 'Could not update quotation status');
    }
    await loadLookups();
    await loadQuotationsTable();
  };

  window._pctApproveQuote = async function (qId) {
    await fetch(`/api/quotations/${qId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ status: 'Approved' })
    });
    await window._pctConvertQuote(qId);
  };

  window._pctConvertQuote = async function (qId) {
    const res = await fetch(`/api/quotations/${qId}`, { credentials: 'include' });
    const q = await res.json();
    await loadLookups();
    showCustomView('pctDispatchView', document.getElementById('nav-pct-dispatch'));
    await renderDispatchView(q);
  };

  // ==================== 2. DISPATCH & INTERNAL ORDERS VIEW (LINKED BY QUOTATION) ====================
  async function renderDispatchView(prefillQuote) {
    const root = document.getElementById('pctDispatchView');
    const quoteOpts = lookups.quotations.map(q =>
      `<option value="${q.id}">${q.quote_number} — ${q.customer_name || 'Customer'} ($${Number(q.total_amount).toFixed(2)}) [${q.status}]</option>`
    ).join('');
    const eqOpts = lookups.equipment.map(e => `<option value="${e.id}">${pctFormatEqUnitPrefix(e)}${e.name} | S/N: ${e.serial_number} (${e.status})</option>`).join('');
    const empOpts = lookups.employees.map(emp => `<option value="${emp.id}">${emp.full_name} (${emp.department})</option>`).join('');
    const vehOpts = lookups.vehicles.map(v => {
      const internalId = String(v.internal_id || v.internalId || "").trim();
      const desc = [[v.make || v.vehicle_type || "", v.model || ""].filter(Boolean).join(" ").trim(), v.plate_number || v.plate || ""].filter(Boolean).join(" - ");
      const label = internalId ? `${internalId} - ${desc}` : desc;
      return `<option value="${v.id}">${label}</option>`;
    }).join('');
    const whOpts = lookups.spare_parts.map(p => `<option value="${p.id}" data-desc="${p.description}" data-cat="${p.category}">${p.description} (Stock: ${p.quantity})</option>`).join('');

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="margin:0;color:#003B6F;">Internal Dispatch, Pre-Departure Checklist & Handover Orders</h2>
          <small style="color:#64748b;">Every dispatch order is linked directly to a Quotation for full end-to-end traceability.</small>
        </div>
        <button class="pct-ops-btn pct-ops-btn-primary" id="btnToggleNewOrder">+ New Dispatch Order from Quotation</button>
      </div>

      <div id="newOrderCard" class="pct-ops-card" style="display:${prefillQuote ? 'block' : 'none'};border-top:4px solid #003B6F;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
          <div>
            <h3 style="margin:0;color:#003B6F;">Create Internal Dispatch Order (Linked to Quotation)</h3>
            <small style="color:#64748b;">Complete quotation link, equipment/crew assignment, and staged warehouse accessories.</small>
          </div>
          <span id="ioTraceBadge" style="font-size:0.8rem;font-weight:700;color:#005596;background:#EFF6FF;padding:5px 12px;border-radius:6px;border:1px solid #BFDBFE;">Select a Quotation to auto-load client & scope</span>
        </div>
        <form id="pctOrderForm">
          <input type="hidden" id="ioCustomer" required />
          <div class="pct-form-section">
            <div class="pct-form-section-title"><span>1. Quotation & Customer Traceability</span></div>
            <div class="pct-grid-3">
              <div class="pct-field"><label>Linked Quotation *</label><select id="ioQuoteSelect" class="pct-ops-input" required style="border:2px solid #003B6F;font-weight:600;"><option value="">-- Select Created / Approved Quotation --</option>${quoteOpts}</select></div>
              <div class="pct-field"><label>Customer Account (Auto-filled)</label><input type="text" id="ioCustomerName" class="pct-ops-input" readonly placeholder="Auto-filled from quotation..." /></div>
              <div class="pct-field"><label>On-Site Contact Person</label><select id="ioContact" class="pct-ops-input"><option value="">-- Select Contact --</option></select></div>
            </div>
          </div>
          <div class="pct-form-section">
            <div class="pct-form-section-title"><span>2. Equipment, Field Crew & Logistics Schedule</span></div>
            <div class="pct-grid-4">
              <div class="pct-field"><label>Equipment Unit to Dispatch</label><select id="ioEquipment" class="pct-ops-input"><option value="">-- Select Equipment --</option>${eqOpts}</select></div>
              <div class="pct-field"><label>Scheduled Delivery Date</label><input type="date" id="ioDelivDate" class="pct-ops-input" value="${new Date().toISOString().slice(0,10)}" /></div>
              <div class="pct-field"><label>Fleet Vehicle / Truck</label><select id="ioVehicle" class="pct-ops-input"><option value="">-- Select Truck/Trailer --</option>${vehOpts}</select></div>
              <div class="pct-field"><label>Delivery Driver / Transporter</label><select id="ioDriver" class="pct-ops-input"><option value="">-- Assign Driver --</option>${empOpts}</select></div>
              <div class="pct-field"><label>Installing Technician / Operator</label><select id="ioInstaller" class="pct-ops-input"><option value="">-- Assign Installer --</option>${empOpts}</select></div>
              <div class="pct-field pct-span-2"><label>Delivery Site Address & Logistics Instructions</label><input type="text" id="ioAddress" class="pct-ops-input" placeholder="Customer facility address, gate instructions, crane/rigging notes..." /></div>
            </div>
          </div>
          <div class="pct-form-section" style="margin-bottom:0;">
            <div class="pct-form-section-title">
              <span>3. Staged Accessories, Hoses, Ducts, Cables & Supplies</span>
              <button type="button" class="pct-ops-btn pct-ops-btn-outline" style="padding:5px 11px;font-size:0.8rem;text-transform:none;" id="btnAddDispatchItem">+ Add Supply / Accessory</button>
            </div>
            <div class="pct-items-header"><span>Category</span><span>Warehouse Catalog / Part</span><span>Item Description</span><span>Qty</span><span>Unit</span><span></span></div>
            <div id="ioItemsContainer"></div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="pct-ops-btn pct-ops-btn-outline" onclick="document.getElementById('newOrderCard').style.display='none'">Cancel</button>
            <button type="submit" class="pct-ops-btn pct-ops-btn-green" style="padding:10px 18px;">Create Order & Mark Equipment "Staged / Prepared"</button>
          </div>
        </form>
      </div>

      <div class="pct-ops-card" style="overflow-x:auto;">
        <table class="pct-ops-table">
          <thead><tr><th>Order # & Quote Trace</th><th>Customer</th><th>Equipment (S/N)</th><th>Assigned Staff</th><th>Internal Costs</th><th>Status</th><th>Manage</th></tr></thead>
          <tbody id="ioTableBody"><tr><td colspan="8">Loading orders...</td></tr></tbody>
        </table>
      </div>

      <div id="pctOrderDetailModal" class="pct-modal-backdrop">
        <div class="pct-modal-box" id="pctOrderDetailContent"></div>
      </div>
    `;

    document.getElementById('btnToggleNewOrder').onclick = () => {
      const c = document.getElementById('newOrderCard');
      c.style.display = c.style.display === 'none' ? 'block' : 'none';
    };

    const spareCategories = Array.from(new Set([
      ...(lookups.spare_parts || []).map(p => (p.category || '').trim()).filter(Boolean),
      'Hoses & Sleeves',
      'Ducts',
      'Electrical Cables & Power',
      'Accessories & Supplies'
    ]));

    function buildFilteredWhOptions(selectedCat) {
      const normCat = (selectedCat || '').trim().toLowerCase();
      const list = (lookups.spare_parts || []).filter(p => {
        if (!normCat) return true;
        return String(p.category || '').trim().toLowerCase() === normCat;
      });
      const sourceList = list.length ? list : (lookups.spare_parts || []);
      return ['<option value="">-- Pick Item / Part --</option>'].concat(
        sourceList.map(p =>
          `<option value="${p.id}" data-desc="${String(p.description || '').replace(/"/g, '&quot;')}" data-cat="${String(p.category || '').replace(/"/g, '&quot;')}">${p.description} (Stock: ${p.quantity})</option>`
        )
      ).join('');
    }

    function addDispatchItem(desc = '', qty = 1, unit = 'Unit', cat = '') {
      const initialCat = cat || (spareCategories[0] || '');
      const catOptionsHtml = ['<option value="">-- Select Category --</option>'].concat(
        spareCategories.map(c => `<option value="${String(c).replace(/"/g, '&quot;')}" ${String(c).toLowerCase() === String(initialCat).toLowerCase() ? 'selected' : ''}>${c}</option>`)
      ).join('');

      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:185px 225px minmax(180px,1fr) 80px 90px 36px;gap:10px;margin-bottom:8px;align-items:center;';
      row.innerHTML = `
        <select class="pct-ops-input io-cat-sel">${catOptionsHtml}</select>
        <select class="pct-ops-input io-wh-pick">${buildFilteredWhOptions(initialCat)}</select>
        <input type="text" class="pct-ops-input io-desc" value="${String(desc || '').replace(/"/g, '&quot;')}" placeholder="Item / Part description" required />
        <input type="number" step="0.01" class="pct-ops-input io-qty" value="${qty}" />
        <input type="text" class="pct-ops-input io-unit" value="${unit}" />
        <button type="button" onclick="this.parentElement.remove()" style="background:#FEE2E2;color:#DC2626;border:none;border-radius:6px;height:34px;cursor:pointer;font-weight:700;">&times;</button>
      `;

      const catSel = row.querySelector('.io-cat-sel');
      const whSel = row.querySelector('.io-wh-pick');

      catSel.onchange = (ev) => {
        const chosenCat = ev.target.value || '';
        whSel.innerHTML = buildFilteredWhOptions(chosenCat);
        whSel.value = '';
      };

      whSel.onchange = (ev) => {
        const opt = ev.target.selectedOptions[0];
        if (opt && opt.dataset.desc) {
          row.querySelector('.io-desc').value = opt.dataset.desc;
          if (opt.dataset.cat) {
            const matchOpt = Array.from(catSel.options).find(o => o.value.toLowerCase() === opt.dataset.cat.toLowerCase());
            if (matchOpt) catSel.value = matchOpt.value;
          }
        }
      };

      document.getElementById('ioItemsContainer').appendChild(row);
    }
    document.getElementById('btnAddDispatchItem').onclick = () => addDispatchItem();

    function applyQuotationData(qObj, qItems) {
      if (!qObj) return;
      document.getElementById('ioQuoteSelect').value = qObj.id;
      document.getElementById('ioCustomer').value = qObj.customer_id;
      document.getElementById('ioCustomerName').value = qObj.customer_name || '';
      const _ioRateEl = document.getElementById('ioRate'); if (_ioRateEl) _ioRateEl.value = Number(qObj.total_amount) || 0;
      document.getElementById('ioAddress').value = qObj.customer_address || '';
      document.getElementById('ioTraceBadge').textContent = `Traceability: ${qObj.quote_number} → ${qObj.customer_name}`;

      const contactList = lookups.contacts.filter(x => Number(x.customer_id) === Number(qObj.customer_id));
      document.getElementById('ioContact').innerHTML = '<option value="">-- Select Contact --</option>' +
        contactList.map(x => `<option value="${x.id}" ${Number(x.id) === Number(qObj.contact_id) ? 'selected' : ''}>${x.full_name} (${x.phone || x.email || 'Contact'})</option>`).join('');

      const items = qItems || lookups.quotation_items.filter(it => Number(it.quotation_id) === Number(qObj.id));
      const eqItem = items.find(i => i.equipment_id);
      if (eqItem) document.getElementById('ioEquipment').value = eqItem.equipment_id;

      const container = document.getElementById('ioItemsContainer');
      container.innerHTML = '';
      if (items.length) {
        items.forEach(i => addDispatchItem(i.description, i.quantity, 'Unit', i.item_type || 'Quoted Item'));
      } else {
        addDispatchItem();
      }
    }

    document.getElementById('ioQuoteSelect').onchange = (e) => {
      const qid = Number(e.target.value);
      const qObj = lookups.quotations.find(x => Number(x.id) === qid);
      if (qObj) applyQuotationData(qObj, null);
    };

    if (prefillQuote) {
      applyQuotationData(prefillQuote, prefillQuote.items);
    } else {
      addDispatchItem();
    }
    if (typeof window._pctMountDispatchStaff === 'function') {
      await window._pctMountDispatchStaff();
    }

    document.getElementById('pctOrderForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const qid = document.getElementById('ioQuoteSelect').value;
        if (!qid) { alert('Please select a linked Quotation first.'); return; }

        const items = Array.from(document.querySelectorAll('#ioItemsContainer > div'))
          .filter(r => r.querySelector('.io-desc, .io-cat, .io-qty'))
          .map(r => ({
            category: (r.querySelector('.io-cat')?.value || 'Supply').trim() || 'Supply',
            description: (r.querySelector('.io-desc')?.value || '').trim(),
            quantity: r.querySelector('.io-qty')?.value ?? '1',
            unit: r.querySelector('.io-unit')?.value || 'Unit'
          }))
          .filter(it => it.description !== '');

        const res = await fetch('/api/internal-orders', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({
            quotation_id: qid,
            customer_id: document.getElementById('ioCustomer')?.value || null,
            contact_id: document.getElementById('ioContact')?.value || null,
            equipment_id: document.getElementById('ioEquipment')?.value || null,
            vehicle_id: document.getElementById('ioVehicle')?.value || null,
            delivered_by_id: document.getElementById('ioDriver')?.value || null,
            installed_by_id: document.getElementById('ioInstaller')?.value || null,
            scheduled_delivery: document.getElementById('ioDelivDate')?.value || null,
            site_address: document.getElementById('ioAddress')?.value || '',
            items
          })
        });
        if (!res.ok) { const err = await res.json().catch(() => ({})); alert(err.error || 'Error creating order'); return; }
        const created = await res.json();
        document.getElementById('newOrderCard').style.display = 'none';
        await loadLookups();
        await loadOrdersTable();
        if (typeof window._pctOpenOrderDetail === 'function' && created?.id) {
          await window._pctOpenOrderDetail(created.id);
        }
      } catch (err) {
        console.error('Error creating dispatch order:', err);
        alert('Error creating dispatch order: ' + (err?.message || err));
      }
    };

    await loadOrdersTable();
  }

  async function loadOrdersTable() {
    const tbody = document.getElementById('ioTableBody');
    const res = await fetch('/api/internal-orders', { credentials: 'include' });
    const rows = res.ok ? await res.json() : [];
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#64748b;">No internal dispatch orders yet. Click "+ New Dispatch Order from Quotation" to start.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(o => `
      <tr>
        <td>
          <strong>${o.order_number}</strong><br>
          <span style="display:inline-block;margin-top:2px;font-size:0.75rem;font-weight:700;color:#005596;background:#EFF6FF;padding:2px 6px;border-radius:4px;">Quote: ${o.quote_number || 'N/A'}</span>
        </td>
        <td><strong>${o.customer_name || ''}</strong></td>
        <td>${o.equipment_name || 'N/A'}<br><small style="color:#64748b;">S/N: ${o.equipment_serial || 'N/A'}</small></td>
        <td><small>Delivery: ${o.delivered_by_name || '—'}<br>Install: ${o.installed_by_name || '—'}</small></td>
        <td><span style="color:#DC2626;font-weight:600;">$${Number(o.total_internal_cost).toFixed(2)}</span></td>
        <td>${badge(o.status)}</td>
        <td style="white-space:nowrap;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="pct-ops-btn pct-ops-btn-primary" style="padding:4px 8px;font-size:0.78rem;" onclick="window._pctOpenOrderDetail(${o.id}, 'sec-checklist')">Checklist & Photos</button>
            <button class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 8px;font-size:0.78rem;" onclick="window._pctOpenOrderDetail(${o.id}, 'sec-checklist')">📷 Photos</button>
            <button class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 8px;font-size:0.78rem;" onclick="window._pctOpenEditOrderModal(${o.id})">Edit</button>
            
            <button class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 8px;font-size:0.78rem;" onclick="window._pctOpenOrderDetail(${o.id}, 'sec-expenses')">Maint. & Costs</button>
            ${o.equipment_id ? `<button class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 8px;font-size:0.78rem;" onclick="window._pctShowEquipmentHistory(${o.equipment_id})">Traceability</button>` : ''}
            <a href="/api/internal-orders/${o.id}/pdf" target="_blank" class="pct-ops-btn pct-ops-btn-outline" style="text-decoration:none;padding:4px 8px;font-size:0.78rem;">PDF</a>
          </div>
        </td>
      </tr>
    `).join('');
  }

  window._pctOpenOrderDetail = async function (orderId, focusSection) {
    const modal = document.getElementById('pctOrderDetailModal');
    const box = document.getElementById('pctOrderDetailContent');
    modal.style.display = 'flex';
    box.innerHTML = '<p>Loading order details...</p>';

    try {
      if (!orderId) throw new Error('Order ID is missing.');
      const res = await fetch(`/api/internal-orders/${orderId}`, { credentials: 'include' });
      const o = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(o.error || `HTTP ${res.status} loading order #${orderId}`);
      o.checklist = Array.isArray(o.checklist) ? o.checklist : [];
      o.photos = Array.isArray(o.photos) ? o.photos : [];
      o.expenses = Array.isArray(o.expenses) ? o.expenses : [];
      o.items = Array.isArray(o.items) ? o.items : [];
      const partsOpts = (lookups && Array.isArray(lookups.spare_parts) ? lookups.spare_parts : []).map(p => `<option value="${p.id}" data-cost="${p.unit_cost}" data-desc="${p.description}">${p.part_number} - ${p.description} (Stock: ${p.quantity})</option>`).join('');
      const empOpts = (lookups && Array.isArray(lookups.employees) ? lookups.employees : []).map(e => `<option value="${e.id}">${e.full_name}</option>`).join('');

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #9EC63B;padding-bottom:10px;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
        <div>
          <h3 style="margin:0;color:#003B6F;">${o.order_number} <span style="font-size:0.82rem;color:#005596;background:#EFF6FF;padding:2px 8px;border-radius:6px;margin-left:6px;">Linked Quote: ${o.quote_number || 'N/A'}</span></h3>
          <small style="color:#64748b;">Customer: <strong>${o.customer_name}</strong> | Equipment: <strong>${o.equipment_name || 'N/A'}</strong> (S/N: ${o.equipment_serial || 'N/A'}) | Status: ${badge(o.status)}</small>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <a href="/api/internal-orders/${o.id}/pdf" target="_blank" class="pct-ops-btn pct-ops-btn-outline" style="text-decoration:none;">Download Handover PDF</a>
          <button onclick="document.getElementById('pctOrderDetailModal').style.display='none'" style="background:none;border:none;font-size:1.6rem;cursor:pointer;">&times;</button>
        </div>
      </div>

      ${typeof window._pctRenderLifecycleStepper === 'function' ? window._pctRenderLifecycleStepper(o) : ''}

      ${typeof window._pctRenderOrderEquipmentVerification === 'function' ? window._pctRenderOrderEquipmentVerification(o) : ''}
<div class="pct-ops-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h4 id="sec-checklist" style="margin:0;color:#003B6F;">1. Pre-Departure & Customer On-Site Verification Checklist</h4>
          <button type="button" class="pct-ops-btn pct-ops-btn-green" style="padding:5px 12px;" id="btnSaveChecklist">Save Checklist</button>
        </div>
        <table class="pct-ops-table">
          <thead><tr><th>Inspection Item</th><th style="text-align:center;">Pre-Departure (Warehouse)</th><th style="text-align:center;">On-Site (Customer Verified)</th><th>Remarks</th></tr></thead>
          <tbody>
            ${o.checklist.map(ch => `
              <tr data-chid="${ch.id}">
                <td>${ch.check_label}</td>
                <td style="text-align:center;"><input type="checkbox" class="chk-pre" ${ch.pre_departure_ok ? 'checked' : ''} /></td>
                <td style="text-align:center;"><input type="checkbox" class="chk-cust" ${ch.customer_verified_ok ? 'checked' : ''} /></td>
                <td><input type="text" class="pct-ops-input chk-rem" value="${ch.remarks || ''}" placeholder="Optional note..." /></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:18px;">
        <div class="pct-ops-card" style="margin:0;">
          <h4 id="sec-photos" style="margin-top:0;color:#003B6F;">2. Pre-Departure & Delivery Photo Evidence</h4>
          <form id="pctPhotoForm" style="display:flex;flex-direction:column;gap:8px;">
            <select id="photoStage" class="pct-ops-input">
              <option value="Pre-Departure">Pre-Departure Inspection (Warehouse)</option>
              <option value="On-Site Delivery">On-Site Delivery & Rigging</option>
              <option value="Installation">Installation & Startup</option>
              <option value="Maintenance">Corrective / Preventive Maintenance</option>
            </select>
            <input type="text" id="photoCaption" class="pct-ops-input" placeholder="Photo caption (e.g., Gauge pressure & serial plate)" />
            <input type="file" id="photoFile" accept="image/*" capture="environment" required class="pct-ops-input" />
            <button type="submit" class="pct-ops-btn pct-ops-btn-primary">Upload / Capture Photo</button>
          </form>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:8px;margin-top:12px;">
            ${o.photos.map(ph => `
              <a href="${ph.file_path}" target="_blank" style="text-decoration:none;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;display:block;">
                <img src="${ph.file_path}" style="width:100%;height:75px;object-fit:cover;display:block;" />
                <div style="padding:4px;font-size:0.7rem;color:#334155;background:#f8fafc;"><strong>${ph.stage}</strong><br>${ph.caption || ''}</div>
              </a>
            `).join('') || '<small style="color:#64748b;">No photos uploaded yet.</small>'}
          </div>
        </div>

        <div class="pct-ops-card" style="margin:0;">
          <h4 id="sec-signature" style="margin-top:0;color:#003B6F;">3. Carrier / Transporter Handover & Digital Signature</h4>
          ${o.customer_signature_data ? `
            <div style="background:#F0FDF4;border:1px solid #86EFAC;padding:10px;border-radius:8px;margin-bottom:10px;">
              <strong style="color:#166534;">Signed & Verified by: ${o.customer_signed_name}</strong><br>
              <small style="color:#475569;">Timestamp: ${new Date(o.signed_at).toLocaleString()}</small>
              <div style="background:#fff;border:1px solid #cbd5e1;margin-top:8px;padding:6px;border-radius:6px;text-align:center;">
                <img src="${o.customer_signature_data}" style="max-height:95px;" />
              </div>
            </div>
          ` : ''}
          <input type="text" id="sigSignerName" class="pct-ops-input" placeholder="Customer / Delivery Receiver Full Name *" value="${o.customer_signed_name || o.contact_name || ''}" style="margin-bottom:8px;" />
          <canvas id="pctSigCanvas" width="380" height="120" style="width:100%;height:120px;border:1.5px dashed #003B6F;border-radius:8px;background:#fff;touch-action:none;cursor:crosshair;"></canvas>
          <div style="display:flex;justify-content:space-between;margin-top:8px;gap:8px;">
            <button type="button" class="pct-ops-btn pct-ops-btn-outline" id="btnClearSig">Clear Pad</button>
            <button type="button" class="pct-ops-btn pct-ops-btn-green" id="btnSaveSig">Completar delivery</button>
          </div>
        </div>
      </div>

      <div class="pct-ops-card">
        <h4 id="sec-expenses" style="margin-top:0;color:#003B6F;">4. Spare Parts, Supplies, Transport & Maintenance Cost Log</h4>
        <form id="pctExpenseForm" style="background:#F8FAFC;padding:12px;border-radius:8px;margin-bottom:12px;">
          <div class="pct-ops-grid">
            <div><label>Resource Category</label>
              <select id="exCategory" class="pct-ops-input">
                <option value="Spare Part">Spare Part (Deducts Stock)</option>
                <option value="Consumable / Supply">Consumable / Supply</option>
                <option value="Transport / Freight">Transport / Freight / Crane</option>
                <option value="Labor / Technician">Technician Labor</option>
              </select>
            </div>
            <div><label>Service Type</label>
              <select id="exMaintType" class="pct-ops-input">
                <option value="Initial Deployment">Initial Deployment / Install</option>
                <option value="Preventive Maintenance">Preventive Maintenance</option>
                <option value="Corrective Maintenance">Corrective Maintenance</option>
              </select>
            </div>
            <div><label>Warehouse Part / Supply (Optional)</label><select id="exPartId" class="pct-ops-input"><option value="">-- Manual / Non-Stock Item --</option>${partsOpts}</select></div>
            <div><label>Technician / Operator</label><select id="exEmpId" class="pct-ops-input"><option value="">-- Select Staff --</option>${empOpts}</select></div>
            <div><label>Description *</label><input type="text" id="exDesc" class="pct-ops-input" required placeholder="Part or service description" /></div>
            <div><label>Quantity</label><input type="number" step="0.01" id="exQty" value="1" class="pct-ops-input" /></div>
            <div><label>Internal Unit Cost ($)</label><input type="number" step="0.01" id="exCost" value="0" class="pct-ops-input" /></div>
            <div><label>Billing Treatment</label>
              <select id="exBillable" class="pct-ops-input">
                <option value="false">Non-Billable (Internal Cost Only)</option>
                <option value="true">Billable to Customer</option>
              </select>
            </div>
            <div id="exBillablePriceWrap" style="display:none;">
              <label>Client Billable Unit Price ($)</label>
              <input type="number" step="0.01" id="exBillablePrice" value="0" class="pct-ops-input" />
            </div>
          </div>
          <div style="margin-top:10px;text-align:right;">
            <button type="submit" class="pct-ops-btn pct-ops-btn-primary">+ Record Part / Expense</button>
          </div>
        </form>

        <table class="pct-ops-table">
          <thead><tr><th>Date</th><th>Category / Service</th><th>Description</th><th>Technician</th><th>Qty</th><th>Internal Cost</th><th>Billing Status</th></tr></thead>
          <tbody>
            ${o.expenses.map(ex => `
              <tr>
                <td>${String(ex.expense_date).slice(0,10)}</td>
                <td><strong>${ex.category}</strong><br><small style="color:#64748b;">${ex.maintenance_type}</small></td>
                <td>${ex.description}</td>
                <td>${ex.technician_name || '—'}</td>
                <td>${Number(ex.quantity)}</td>
                <td style="color:#DC2626;font-weight:700;">$${Number(ex.internal_total_cost).toFixed(2)}</td>
                <td>${ex.is_billable ? `<span style="color:#15803D;font-weight:700;">Billable ($${Number(ex.billable_total_price).toFixed(2)})</span>` : '<span style="color:#64748b;font-weight:600;">Non-Billable (Absorbed)</span>'}</td>
              </tr>
            `).join('') || '<tr><td colspan="7" style="text-align:center;color:#64748b;">No parts, transport, or maintenance costs logged on this order yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btnSaveChecklist').onclick = async () => {
      const checklist = Array.from(box.querySelectorAll('tbody tr[data-chid]')).map(tr => ({
        id: tr.dataset.chid,
        pre_departure_ok: tr.querySelector('.chk-pre').checked,
        customer_verified_ok: tr.querySelector('.chk-cust').checked,
        remarks: tr.querySelector('.chk-rem').value
      }));
      await fetch(`/api/internal-orders/${orderId}/checklist`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ checklist })
      });
      alert('Checklist saved successfully.');
    };

    document.getElementById('pctPhotoForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData();
      fd.append('stage', document.getElementById('photoStage').value);
      fd.append('caption', document.getElementById('photoCaption').value);
      fd.append('photo', document.getElementById('photoFile').files[0]);
      const up = await fetch(`/api/internal-orders/${orderId}/photos`, { method: 'POST', credentials: 'include', body: fd });
      if (!up.ok) { alert('Photo upload failed'); return; }
      await window._pctOpenOrderDetail(orderId);
    };

    const canvas = document.getElementById('pctSigCanvas');
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#0F172A';
    let drawing = false;
    const getPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const t = ev.touches ? ev.touches[0] : ev;
      return { x: (t.clientX - rect.left) * (canvas.width / rect.width), y: (t.clientY - rect.top) * (canvas.height / rect.height) };
    };
    canvas.onmousedown = canvas.ontouchstart = (ev) => { drawing = true; const p = getPos(ev); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    canvas.onmousemove = canvas.ontouchmove = (ev) => { if (!drawing) return; ev.preventDefault(); const p = getPos(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); };
    window.addEventListener('mouseup', () => { drawing = false; });
    window.addEventListener('touchend', () => { drawing = false; });

    document.getElementById('btnClearSig').onclick = () => ctx.clearRect(0, 0, canvas.width, canvas.height);
    document.getElementById('btnSaveSig').onclick = async () => {
      const signedName = document.getElementById('sigSignerName').value.trim();
      if (!signedName) { alert('Please enter the customer representative name.'); return; }
      const resSig = await fetch(`/api/internal-orders/${orderId}/signature`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ signed_name: signedName, signature_data: canvas.toDataURL('image/png'), target_status: 'Rented' })
      });
      if (!resSig.ok) { const err = await resSig.json().catch(() => ({})); alert(err.error || 'Error saving signature'); return; }
      await loadOrdersTable();
      await window._pctOpenOrderDetail(orderId);
    };

    document.getElementById('exBillable').onchange = (ev) => {
      document.getElementById('exBillablePriceWrap').style.display = ev.target.value === 'true' ? 'block' : 'none';
    };

    document.getElementById('exPartId').onchange = (ev) => {
      const opt = ev.target.selectedOptions[0];
      if (opt && opt.value) {
        document.getElementById('exDesc').value = opt.dataset.desc || '';
        document.getElementById('exCost').value = opt.dataset.cost || 0;
        document.getElementById('exBillablePrice').value = opt.dataset.cost || 0;
      }
    };
    document.getElementById('pctExpenseForm').onsubmit = async (e) => {
      e.preventDefault();
      const isBill = document.getElementById('exBillable').value === 'true';
      const resEx = await fetch(`/api/internal-orders/${orderId}/expenses`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          category: document.getElementById('exCategory').value,
          maintenance_type: document.getElementById('exMaintType').value,
          spare_part_id: document.getElementById('exPartId').value || null,
          employee_id: document.getElementById('exEmpId').value || null,
          description: document.getElementById('exDesc').value,
          quantity: document.getElementById('exQty').value,
          internal_unit_cost: document.getElementById('exCost').value,
          is_billable: isBill,
          billable_unit_price: isBill ? document.getElementById('exBillablePrice').value : 0
        })
      });
      if (!resEx.ok) { const err = await resEx.json().catch(() => ({})); alert(err.error || 'Error logging expense'); return; }
      await loadLookups();
      await loadOrdersTable();
      await window._pctOpenOrderDetail(orderId, 'sec-expenses');
    };

      if (focusSection) {
        const targetEl = document.getElementById(focusSection);
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      console.error('Error loading order detail:', err);
      box.innerHTML = `<div style="padding:16px;color:#B91C1C;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <div><strong>Error loading order details:</strong> ${err.message || err}</div>
        <button type="button" class="pct-ops-btn pct-ops-btn-outline" onclick="document.getElementById('pctOrderDetailModal').style.display='none'">Close</button>
      </div>`;
    }
  };

  window._pctSetOrderStatus = async function (orderId, status) {
    await fetch(`/api/internal-orders/${orderId}/status`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ status })
    });
    await loadOrdersTable();
    await window._pctOpenOrderDetail(orderId);
  };

  // ==================== 3. MONTHLY SETTLEMENT VIEW ====================
  async function renderSettlementView() {
    const root = document.getElementById('pctSettlementView');
    const curMonth = new Date().toISOString().slice(0, 7);
    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="margin:0;color:#003B6F;">Monthly Service Settlement & Maintenance Cost Liquidation</h2>
          <small style="color:#64748b;">Audit monthly rental revenue against absorbed preventive/corrective spare parts, supplies, and transport costs.</small>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="month" id="liqMonthInput" value="${curMonth}" class="pct-ops-input" style="width:165px;" />
          <button class="pct-ops-btn pct-ops-btn-primary" id="btnRefreshLiq">Calculate</button>
          <a id="btnExportLiqPdf" href="/api/monthly-settlement/pdf?month=${curMonth}" target="_blank" class="pct-ops-btn pct-ops-btn-green" style="text-decoration:none;">Export PDF</a>
        </div>
      </div>

      <div id="liqKpis" class="pct-ops-grid" style="margin-bottom:18px;"></div>

      <div class="pct-ops-card" style="overflow-x:auto;">
        <h4 style="margin-top:0;color:#003B6F;">Monthly Settlement by Order & Equipment</h4>
        <table class="pct-ops-table">
          <thead><tr><th>Order #</th><th>Customer</th><th>Equipment (S/N)</th><th>Status</th><th>Monthly Rental</th><th>Billable Extras</th><th>Absorbed Maint. Parts</th><th>Transport & Labor</th><th>Net Margin</th></tr></thead>
          <tbody id="liqContractsBody"></tbody>
        </table>
      </div>

      <div class="pct-ops-card" style="overflow-x:auto;">
        <h4 style="margin-top:0;color:#003B6F;">Itemized Parts & Resources Consumed in Period</h4>
        <table class="pct-ops-table">
          <thead><tr><th>Date</th><th>Order #</th><th>Customer</th><th>Service Type</th><th>Part / Supply Description</th><th>Technician</th><th>Qty</th><th>Internal Cost</th><th>Billing</th></tr></thead>
          <tbody id="liqExpensesBody"></tbody>
        </table>
      </div>
    `;

    async function loadLiq() {
      const m = document.getElementById('liqMonthInput').value || curMonth;
      document.getElementById('btnExportLiqPdf').href = `/api/monthly-settlement/pdf?month=${m}`;
      const res = await fetch(`/api/monthly-settlement?month=${m}`, { credentials: 'include' });
      const data = res.ok ? await res.json() : {
        summary: { total_gross_billed: 0, total_non_billable_parts: 0, total_transport_labor: 0, total_net_margin: 0 },
        contracts: [],
        expenses: []
      };
      const { summary, contracts, expenses } = data;

      document.getElementById('liqKpis').innerHTML = `
        <div class="pct-ops-card" style="margin:0;border-left:4px solid #003B6F;"><small style="color:#64748b;font-weight:700;">GROSS BILLED REVENUE</small><div style="font-size:1.45rem;font-weight:800;color:#003B6F;">$${Number(summary.total_gross_billed).toFixed(2)}</div></div>
        <div class="pct-ops-card" style="margin:0;border-left:4px solid #DC2626;"><small style="color:#64748b;font-weight:700;">NON-BILLABLE MAINT. PARTS</small><div style="font-size:1.45rem;font-weight:800;color:#DC2626;">$${Number(summary.total_non_billable_parts).toFixed(2)}</div></div>
        <div class="pct-ops-card" style="margin:0;border-left:4px solid #D97706;"><small style="color:#64748b;font-weight:700;">TRANSPORT & FIELD LABOR</small><div style="font-size:1.45rem;font-weight:800;color:#D97706;">$${Number(summary.total_transport_labor).toFixed(2)}</div></div>
        <div class="pct-ops-card" style="margin:0;border-left:4px solid #15803D;"><small style="color:#64748b;font-weight:700;">NET MONTHLY MARGIN</small><div style="font-size:1.45rem;font-weight:800;color:#15803D;">$${Number(summary.total_net_margin).toFixed(2)}</div></div>
      `;

      document.getElementById('liqContractsBody').innerHTML = contracts.map(c => `
        <tr>
          <td><strong>${c.order_number}</strong></td>
          <td>${c.customer_name || ''}</td>
          <td>${c.equipment_name || 'N/A'} <small style="color:#64748b;">(${c.equipment_serial || 'N/A'})</small></td>
          <td>${badge(c.status)}</td>
          <td>$${Number(c.rental_revenue).toFixed(2)}</td>
          <td>$${Number(c.billable_extras).toFixed(2)}</td>
          <td style="color:#DC2626;font-weight:600;">$${Number(c.non_billable_parts_cost).toFixed(2)}</td>
          <td style="color:#D97706;font-weight:600;">$${Number(c.transport_labor_cost).toFixed(2)}</td>
          <td style="color:#15803D;font-weight:800;">$${Number(c.net_margin).toFixed(2)}</td>
        </tr>
      `).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b;">No active orders found for selected month.</td></tr>';

      document.getElementById('liqExpensesBody').innerHTML = expenses.map(ex => `
        <tr>
          <td>${String(ex.expense_date).slice(0,10)}</td>
          <td><strong>${ex.order_number}</strong></td>
          <td>${ex.customer_name || ''}</td>
          <td>${ex.maintenance_type}</td>
          <td>${ex.description}</td>
          <td>${ex.technician_name || '—'}</td>
          <td>${Number(ex.quantity)}</td>
          <td style="color:#DC2626;font-weight:700;">$${Number(ex.internal_total_cost).toFixed(2)}</td>
          <td>${ex.is_billable ? '<span style="color:#15803D;font-weight:700;">Billable</span>' : '<span style="color:#64748b;">Non-Billable (Internal)</span>'}</td>
        </tr>
      `).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b;">No spare parts or maintenance expenses logged in this month.</td></tr>';
    }

    document.getElementById('btnRefreshLiq').onclick = loadLiq;
    await loadLiq();
  }

  // ==================== EQUIPMENT TRACEABILITY MODAL & TABLE HOOK ====================
  window._pctShowEquipmentHistory = async function (equipmentId) {
    let modal = document.getElementById('pctEqHistoryModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pctEqHistoryModal';
      modal.className = 'pct-modal-backdrop';
      modal.style.zIndex = '10000';
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    modal.innerHTML = '<div class="pct-modal-box" style="max-width:680px;"><p>Loading equipment traceability...</p></div>';

    const res = await fetch(`/api/equipment/${equipmentId}/history`, { credentials: 'include' });
    const data = await res.json();
    const eq = data.equipment || {};
    const hist = data.history || [];

    modal.firstElementChild.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #9EC63B;padding-bottom:10px;margin-bottom:14px;">
        <div>
          <h3 style="margin:0;color:#003B6F;">Equipment Status Traceability</h3>
          <small style="color:#64748b;">${eq.name || ''} | S/N: <strong>${eq.serial_number || 'N/A'}</strong> | Current: ${badge(eq.status)}</small>
        </div>
        <button onclick="document.getElementById('pctEqHistoryModal').style.display='none'" style="background:none;border:none;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>
      <table class="pct-ops-table">
        <thead><tr><th>Timestamp</th><th>Previous</th><th>New Status</th><th>Changed By</th><th>Notes</th></tr></thead>
        <tbody>
          ${hist.map(h => `
            <tr>
              <td><small>${new Date(h.created_at).toLocaleString()}</small></td>
              <td>${badge(h.previous_status)}</td>
              <td>${badge(h.new_status)}</td>
              <td>${h.changed_by || 'System'}</td>
              <td><small>${h.notes || '—'}</small></td>
            </tr>
          `).join('') || '<tr><td colspan="5" style="text-align:center;color:#64748b;">No status transitions recorded yet.</td></tr>'}
        </tbody>
      </table>
    `;
  };

  function injectEquipmentHistoryButtons() {
    const eqTbody = document.getElementById('equipmentTableBody') || document.querySelector('#equipmentPage tbody');
    if (!eqTbody) return;
    eqTbody.querySelectorAll('tr').forEach(tr => {
      if (tr.dataset.eqHistHooked) return;
      const actionCell = tr.lastElementChild;
      if (!actionCell) return;
      let eqId = null;
      actionCell.querySelectorAll('button').forEach(b => {
        const m = (b.getAttribute('onclick') || '').match(/\((\d+)/);
        if (m) eqId = m[1];
      });
      if (!eqId) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pct-eq-hist-btn';
      btn.textContent = 'History';
      btn.title = 'View full equipment status traceability';
      btn.onclick = () => window._pctShowEquipmentHistory(eqId);
      actionCell.prepend(btn);
      tr.dataset.eqHistHooked = '1';
    });
  }

  function start() {
    injectStyles();
    ensureContainers();
    mountSidebarLinks();
    const obs = new MutationObserver(() => injectEquipmentHistoryButtons());
    obs.observe(document.body, { childList: true, subtree: true });
    injectEquipmentHistoryButtons();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

/* PCT_HIDE_QUOTE_ROW_SIGN */
(function () {
  window.openPctSignatureModal = function () {};
  function hideQuoteRowSignButtons() {
    document.querySelectorAll('button, a').forEach(function (el) {
      var txt = (el.textContent || '').trim();
      var onclick = el.getAttribute('onclick') || '';
      if (/^sign$/i.test(txt) && (/quot/i.test(onclick) || el.closest('table'))) {
        if (el.closest('tr') && el.closest('table') && /quote\s*#/i.test(el.closest('table').textContent || '')) {
          el.style.display = 'none';
        }
      }
    });
    // Si mainContent tiene una tarjeta de cotizaciones ya pintada y quedo un nodo suelto con 'Loading...' arriba
    var main = document.getElementById('mainContent');
    if (main && /Commercial Quotations/i.test(main.textContent || '')) {
      Array.from(main.childNodes).forEach(function (node) {
        if (node.nodeType === 3 && /^\s*loading\.{0,3}\s*$/i.test(node.textContent || '')) {
          node.textContent = '';
        } else if (node.nodeType === 1 && /^\s*loading\.{0,3}\s*$/i.test((node.textContent || '').trim()) && node.children.length === 0) {
          node.style.display = 'none';
        }
      });
    }
  }
  var obs = new MutationObserver(hideQuoteRowSignButtons);
  if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  hideQuoteRowSignButtons();
})();

/* PCT_DISPATCH_STAFF_BLOCK_AND_EDIT_MODAL */
(function () {
  let cachedCatalog = { equipment: [], employees: [], staff: [], vehicles: [], spare_parts: [], contractors: [] };

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toDateInputVal(val) {
    if (!val) return '';
    const s = String(val);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function parseIdList(val) {
    if (!val) return [];
    if (Array.isArray(val)) return Array.from(new Set(val.map(x => String(x).trim()).filter(x => /^\d+$/.test(x))));
    const str = String(val).trim();
    if (!str) return [];
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.map(x => String(x).trim()).filter(x => /^\d+$/.test(x))));
      }
    } catch (_e) {}
    return Array.from(new Set(str.split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x))));
  }

  function authHeaders() {
    const h = { 'Content-Type': 'application/json' };
    const tok = sessionStorage.getItem('token') || localStorage.getItem('token');
    if (tok) h['Authorization'] = 'Bearer ' + tok;
    return h;
  }

  function injectDispatchDropdownStyles() {
    if (document.getElementById('pctDispatchDdStyles')) return;
    const st = document.createElement('style');
    st.id = 'pctDispatchDdStyles';
    st.textContent = `
      .pct-dd-picker { position: relative; width: 100%; }
      .pct-dd-trigger {
        width: 100% !important; height: 38px !important; box-sizing: border-box !important;
        padding: 0 30px 0 12px !important; border: 1px solid #cbd5e1 !important; border-radius: 8px !important;
        background: #ffffff !important; color: #0f172a !important; font-size: 13.5px !important;
        text-align: left !important; cursor: pointer !important; white-space: nowrap !important;
        overflow: hidden !important; text-overflow: ellipsis !important; position: relative !important;
        font-weight: 500 !important; display: block !important;
      }
      .pct-dd-trigger.placeholder { color: #64748b !important; font-weight: 400 !important; }
      .pct-dd-trigger::after {
        content: "▾"; position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
        color: #475569; font-size: 12px; pointer-events: none;
      }
      .pct-dd-menu {
        display: none; position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 10500;
        background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.18); max-height: 250px; overflow-y: auto; padding: 6px;
      }
      .pct-dd-picker.open .pct-dd-menu { display: block !important; }
      .pct-dd-filter {
        width: 100% !important; height: 32px !important; padding: 4px 8px !important;
        margin: 0 0 6px !important; font-size: 13px !important; border: 1px solid #cbd5e1 !important;
        border-radius: 6px !important; box-sizing: border-box !important;
      }
      .pct-dd-opt {
        display: flex !important; align-items: center !important; gap: 8px !important;
        padding: 7px 8px !important; border-radius: 6px !important; cursor: pointer !important;
        margin: 0 !important; font-size: 13px !important; font-weight: 500 !important; color: #0f172a !important;
      }
      .pct-dd-opt:hover { background: #f1f5f9 !important; }
      .pct-dd-opt input[type="checkbox"], .pct-dd-opt input[type="radio"] {
        width: 15px !important; height: 15px !important; min-width: 15px !important;
        margin: 0 !important; cursor: pointer !important;
      }
      .pct-dd-meta { font-size: 11px; color: #64748b; font-weight: 400; margin-left: 4px; }
      .pct-dd-empty { padding: 10px; font-size: 12.5px; color: #64748b; text-align: center; }
      .pct-classify-btn-visible { display: inline-flex !important; align-items: center !important; gap: 6px !important; }
      .pct-eq-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .pct-eq-chip {
        display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px;
        border-radius: 999px; background: #eff6ff; border: 1px solid #bfdbfe;
        color: #1e3a8a; font-size: 12px; font-weight: 600;
      }
      .pct-eq-chip button {
        border: none; background: transparent; color: #dc2626; cursor: pointer;
        font-weight: 800; font-size: 14px; line-height: 1; padding: 0 2px;
      }
    `;
    document.head.appendChild(st);
  }

  function normEq(e) {
    return {
      id: e.id,
      name: e.name || e.equipment_name || e.category || `Unit #${e.id}`,
      model: e.model || '',
      serial_number: e.serial_number || e.serial || 'N/A',
      status: e.status || ''
    };
  }
  function normEmp(emp) {
    return {
      id: emp.id,
      full_name: emp.full_name || emp.name || emp.username || `Staff #${emp.id}`,
      department: emp.department || emp.role || '',
      staff_categories: Array.isArray(emp.staff_categories)
        ? emp.staff_categories
        : String(emp.staff_category || 'general').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    };
  }
  function normVeh(v) {
    return {
      id: v.id,
      plate_number: v.plate_number || v.plate || v.license_plate || `Unit #${v.id}`,
      make: v.make || v.brand || v.vehicle_type || '',
      model: v.model || ''
    };
  }
  function normPart(p) {
    return {
      id: p.id,
      description: p.description || p.name || `Part #${p.id}`,
      category: p.category || 'Accessory / Supply',
      quantity: p.stock_quantity ?? p.quantity ?? p.stock ?? 0
    };
  }
  function normCont(c) {
    return {
      id: c.id,
      name: c.company_name || c.name || c.full_name || `Contractor #${c.id}`,
      specialty: c.specialty || '',
      is_active: c.is_active !== false
    };
  }

  async function fetchCatalogData() {
    try {
      const [lkRes, stRes, ctRes] = await Promise.all([
        fetch('/api/operations/lookups', { credentials: 'include' }).catch(() => null),
        fetch('/api/staff-options', { credentials: 'include' }).catch(() => null),
        fetch('/api/contractors', { credentials: 'include' }).catch(() => null)
      ]);
      const raw = lkRes && lkRes.ok ? await lkRes.json().catch(() => ({})) : {};
      const stRaw = stRes && stRes.ok ? await stRes.json().catch(() => []) : [];
      const ctRaw = ctRes && ctRes.ok ? await ctRes.json().catch(() => []) : [];
      const ctArr = Array.isArray(ctRaw) ? ctRaw : (ctRaw.contractors || ctRaw.data || []);
      const stArr = Array.isArray(stRaw) ? stRaw : (stRaw.staff || stRaw.employees || []);
      const empFallback = (raw.employees || []).map(normEmp);

      cachedCatalog = {
        equipment: (raw.equipment || []).map(normEq),
        employees: empFallback.length ? empFallback : stArr.map(normEmp),
        staff: stArr.length ? stArr.map(normEmp) : empFallback,
        vehicles: (raw.vehicles || []).map(normVeh),
        spare_parts: (raw.spare_parts || []).map(normPart),
        contractors: ctArr.map(normCont)
      };
      return cachedCatalog;
    } catch (e) {
      console.warn('Error loading dispatch catalog:', e);
      return cachedCatalog;
    }
  }

  function getStaffByCategory(category, selectedIds) {
    const all = cachedCatalog.staff && cachedCatalog.staff.length ? cachedCatalog.staff : (cachedCatalog.employees || []);
    const selSet = new Set(parseIdList(selectedIds));
    const filtered = all.filter(s =>
      (Array.isArray(s.staff_categories) && s.staff_categories.includes(category)) || selSet.has(String(s.id))
    );
    return filtered.length ? filtered : all;
  }

  function createDropdownPicker(container, config) {
    injectDispatchDropdownStyles();
    container.innerHTML = '';
    const isMulti = !!config.multiple;
    let selected = parseIdList(config.initialValues);
    if (!isMulti && selected.length > 1) selected = [selected[0]];

    const picker = document.createElement('div');
    picker.className = 'pct-dd-picker';
    picker.dataset.pickerKey = config.key || '';

    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    hidden.id = config.inputId;
    hidden.value = isMulti ? selected.join(',') : (selected[0] || '');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pct-dd-trigger placeholder';

    const menu = document.createElement('div');
    menu.className = 'pct-dd-menu';
    menu.innerHTML = `<input type="text" class="pct-dd-filter" placeholder="${escHtml(config.searchPlaceholder || 'Search...')}" /><div class="pct-dd-list"></div>`;

    const chipsBox = config.showChips ? document.createElement('div') : null;
    if (chipsBox) chipsBox.className = 'pct-eq-chips';

    picker.appendChild(hidden);
    picker.appendChild(trigger);
    picker.appendChild(menu);
    container.appendChild(picker);
    if (chipsBox) container.appendChild(chipsBox);

    const filterInput = menu.querySelector('.pct-dd-filter');
    const listBox = menu.querySelector('.pct-dd-list');

    function resolveItem(id) {
      const items = config.getItems(selected);
      return items.find(it => String(it.id) === String(id))
        || (config.allItems ? config.allItems().find(it => String(it.id) === String(id)) : null);
    }

    function renderChips() {
      if (!chipsBox) return;
      if (!selected.length) {
        chipsBox.innerHTML = '<span style="font-size:12px;color:#64748b;">No additional equipment selected.</span>';
        return;
      }
      chipsBox.innerHTML = selected.map(id => {
        const it = resolveItem(id);
        const label = it ? `${it.label}${it.meta ? ' — ' + it.meta : ''}` : `Equipment #${id}`;
        return `<span class="pct-eq-chip"><span>${escHtml(label)}</span><button type="button" data-rm-id="${escHtml(id)}" title="Remove">&times;</button></span>`;
      }).join('');
      chipsBox.querySelectorAll('button[data-rm-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const rmId = btn.getAttribute('data-rm-id');
          selected = selected.filter(x => x !== rmId);
          hidden.value = isMulti ? selected.join(',') : (selected[0] || '');
          updateLabel();
          renderList();
          renderChips();
        });
      });
    }

    function updateLabel() {
      if (!selected.length) {
        trigger.textContent = config.placeholder || '-- Select --';
        trigger.classList.add('placeholder');
        return;
      }
      const names = selected.map(id => {
        const found = resolveItem(id);
        return found ? found.label : `#${id}`;
      });
      trigger.textContent = isMulti && names.length > 2
        ? `${names.length} selected: ${names.slice(0, 2).join(', ')}...`
        : names.join(', ');
      trigger.classList.remove('placeholder');
    }

    function renderList() {
      const q = (filterInput.value || '').trim().toLowerCase();
      const items = config.getItems(selected).filter(it => {
        if (!q) return true;
        return (`${it.label} ${it.meta || ''}`).toLowerCase().includes(q);
      });

      if (!items.length) {
        listBox.innerHTML = '<div class="pct-dd-empty">No options available.</div>';
        return;
      }

      let html = '';
      if (!isMulti) {
        html += `<label class="pct-dd-opt"><input type="radio" name="${escHtml(config.inputId)}_rad" value="" ${!selected.length ? 'checked' : ''} /><span>-- None / Unassigned --</span></label>`;
      }
      html += items.map(it => {
        const idStr = String(it.id);
        const chk = selected.includes(idStr) ? 'checked' : '';
        const inputType = isMulti ? 'checkbox' : 'radio';
        const nameAttr = isMulti ? '' : `name="${escHtml(config.inputId)}_rad"`;
        return `<label class="pct-dd-opt">
          <input type="${inputType}" ${nameAttr} value="${escHtml(idStr)}" ${chk} />
          <span>${escHtml(it.label)}${it.meta ? `<span class="pct-dd-meta">(${escHtml(it.meta)})</span>` : ''}</span>
        </label>`;
      }).join('');
      listBox.innerHTML = html;

      listBox.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('change', () => {
          if (isMulti) {
            const val = inp.value;
            const idx = selected.indexOf(val);
            if (inp.checked && idx === -1) selected.push(val);
            if (!inp.checked && idx !== -1) selected.splice(idx, 1);
            hidden.value = selected.join(',');
          } else {
            selected = inp.value ? [inp.value] : [];
            hidden.value = selected[0] || '';
            picker.classList.remove('open');
          }
          updateLabel();
          renderChips();
        });
      });
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !picker.classList.contains('open');
      document.querySelectorAll('.pct-dd-picker.open').forEach(p => p.classList.remove('open'));
      picker.classList.toggle('open', willOpen);
      if (willOpen) {
        renderList();
        filterInput.focus();
      }
    });

    menu.addEventListener('click', (e) => e.stopPropagation());
    filterInput.addEventListener('input', renderList);

    picker._refresh = () => {
      selected = parseIdList(hidden.value);
      if (!isMulti && selected.length > 1) selected = [selected[0]];
      updateLabel();
      renderList();
      renderChips();
    };

    updateLabel();
    renderList();
    renderChips();
    return picker;
  }

  document.addEventListener('click', () => {
    document.querySelectorAll('.pct-dd-picker.open').forEach(p => p.classList.remove('open'));
  });

  function openClassifyStaffModal(onSaved) {
    let modal = document.getElementById('pctClassifyStaffModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'pctClassifyStaffModal';
    modal.className = 'pct-modal-backdrop';
    modal.style.cssText = 'display:flex;position:fixed;inset:0;background:rgba(15,23,42,0.72);z-index:11000;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div class="pct-ops-card" style="max-width:780px;width:95vw;max-height:88vh;display:flex;flex-direction:column;margin:0;padding:0;overflow:hidden;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:#003B6F;color:#fff;">
          <div>
            <h3 style="margin:0;font-size:1.05rem;color:#fff;">Classify Staff Roles</h3>
            <small style="color:#cbd5e1;">Assign Technician, Installation Operator, or Transport roles to filter Dispatch dropdowns.</small>
          </div>
          <button type="button" id="pctClassifyCloseX" style="background:transparent;border:none;color:#fff;font-size:22px;cursor:pointer;line-height:1;">&times;</button>
        </div>
        <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
          <input type="text" id="pctClassifySearch" class="pct-ops-input" placeholder="Search employee by name or department..." style="width:100%;" />
        </div>
        <div id="pctClassifyList" style="padding:14px 18px;overflow-y:auto;flex:1;">Loading staff...</div>
        <div style="padding:12px 18px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
          <span id="pctClassifyMsg" style="font-size:0.84rem;color:#005596;"></span>
          <button type="button" id="pctClassifyDone" class="pct-ops-btn pct-ops-btn-primary">Done</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = async () => {
      modal.remove();
      await fetchCatalogData();
      document.querySelectorAll('.pct-dd-picker').forEach(p => { if (typeof p._refresh === 'function') p._refresh(); });
      if (typeof onSaved === 'function') onSaved();
    };

    modal.querySelector('#pctClassifyCloseX').addEventListener('click', close);
    modal.querySelector('#pctClassifyDone').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    const listEl = modal.querySelector('#pctClassifyList');
    const searchEl = modal.querySelector('#pctClassifySearch');
    const msgEl = modal.querySelector('#pctClassifyMsg');

    let staffRows = [];
    const catsDef = [
      { key: 'technician', label: 'Technician' },
      { key: 'installation_operator', label: 'Installation Operator' },
      { key: 'transport', label: 'Transport' },
      { key: 'general', label: 'General' }
    ];

    function renderRows() {
      const q = (searchEl.value || '').trim().toLowerCase();
      const visible = staffRows.filter(r => !q || (`${r.name} ${r.role || ''}`).toLowerCase().includes(q));
      if (!visible.length) {
        listEl.innerHTML = '<div class="pct-dd-empty">No employees found.</div>';
        return;
      }
      listEl.innerHTML = `
        <table style="width:100%;border-collapse:collapse;font-size:0.86rem;">
          <thead>
            <tr style="text-align:left;border-bottom:2px solid #cbd5e1;color:#003B6F;">
              <th style="padding:8px 6px;">Employee</th>
              ${catsDef.map(c => `<th style="padding:8px 6px;text-align:center;">${escHtml(c.label)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${visible.map(emp => {
              const cats = Array.isArray(emp.staff_categories) ? emp.staff_categories : ['general'];
              return `<tr data-emp-id="${emp.id}" style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px 6px;">
                  <strong>${escHtml(emp.name)}</strong>
                  ${emp.role ? `<div style="font-size:0.75rem;color:#64748b;">${escHtml(emp.role)}</div>` : ''}
                </td>
                ${catsDef.map(c => `<td style="padding:8px 6px;text-align:center;">
                  <input type="checkbox" class="pct-cls-cb" data-cat="${c.key}" ${cats.includes(c.key) ? 'checked' : ''} style="width:16px;height:16px;cursor:pointer;" />
                </td>`).join('')}
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      `;

      listEl.querySelectorAll('tr[data-emp-id]').forEach(tr => {
        const empId = tr.getAttribute('data-emp-id');
        tr.querySelectorAll('.pct-cls-cb').forEach(cb => {
          cb.addEventListener('change', async () => {
            let selectedCats = Array.from(tr.querySelectorAll('.pct-cls-cb:checked')).map(x => x.getAttribute('data-cat'));
            if (cb.getAttribute('data-cat') === 'general' && cb.checked) {
              selectedCats = ['general'];
              tr.querySelectorAll('.pct-cls-cb').forEach(x => { x.checked = (x.getAttribute('data-cat') === 'general'); });
            } else if (cb.getAttribute('data-cat') !== 'general' && cb.checked) {
              selectedCats = selectedCats.filter(x => x !== 'general');
              const gCb = tr.querySelector('.pct-cls-cb[data-cat="general"]');
              if (gCb) gCb.checked = false;
            }
            if (!selectedCats.length) {
              selectedCats = ['general'];
              const gCb = tr.querySelector('.pct-cls-cb[data-cat="general"]');
              if (gCb) gCb.checked = true;
            }

            msgEl.textContent = 'Saving...';
            try {
              const res = await fetch(`/api/staff-options/${empId}/category`, {
                method: 'PATCH',
                headers: authHeaders(),
                credentials: 'include',
                body: JSON.stringify({ staff_categories: selectedCats })
              });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const updated = await res.json();
              const rowObj = staffRows.find(r => String(r.id) === String(empId));
              if (rowObj) rowObj.staff_categories = updated.staff_categories || selectedCats;
              msgEl.textContent = 'Saved.';
            } catch (err) {
              msgEl.textContent = 'Error saving: ' + (err.message || err);
            }
          });
        });
      });
    }

    searchEl.addEventListener('input', renderRows);

    fetch('/api/staff-options', { credentials: 'include' })
      .then(r => r.json())
      .then(rows => {
        staffRows = Array.isArray(rows) ? rows : [];
        renderRows();
      })
      .catch(err => {
        listEl.innerHTML = `<div class="pct-dd-empty" style="color:#dc2626;">Error loading staff: ${escHtml(err.message || err)}</div>`;
      });
  }

  function buildStaffBlockHtml(prefix) {
    return `
      <div class="pct-form-section" id="${prefix}StaffSection">
        <div class="pct-form-section-title">
          <span>Staff & Contractor Classification</span>
          <button type="button" id="${prefix}BtnClassifyStaff" class="pct-ops-btn pct-ops-btn-primary pct-classify-btn-visible" style="padding:5px 12px;font-size:0.8rem;text-transform:none;">
            ⚙ Classify Staff
          </button>
        </div>
        <div class="pct-grid-4">
          <div class="pct-field">
            <label>Technician</label>
            <div id="${prefix}TechWrap"></div>
          </div>
          <div class="pct-field">
            <label>Installation Operators</label>
            <div id="${prefix}InstallersWrap"></div>
          </div>
          <div class="pct-field">
            <label>Transport Employees</label>
            <div id="${prefix}TranspEmpWrap"></div>
          </div>
          <div class="pct-field">
            <label>Transport Contractors</label>
            <div id="${prefix}TranspContWrap"></div>
          </div>
        </div>
      </div>
    `;
  }

  function mountExtraEquipmentPicker(wrapEl, inputId, initialIds, fallbackList) {
    if (!wrapEl) return;
    const eqMap = new Map();
    (cachedCatalog.equipment || []).forEach(e => eqMap.set(String(e.id), e));
    (Array.isArray(fallbackList) ? fallbackList : []).forEach(e => {
      if (e && e.id && !eqMap.has(String(e.id))) eqMap.set(String(e.id), normEq(e));
    });
    const allEqItems = () => Array.from(eqMap.values()).map(e => ({
      id: e.id,
      label: e.name,
      meta: `S/N: ${e.serial_number}${e.status ? ' · ' + e.status : ''}`
    }));

    createDropdownPicker(wrapEl, {
      key: inputId,
      inputId: inputId,
      multiple: true,
      showChips: true,
      placeholder: '-- Add / Select Additional Equipment Units --',
      searchPlaceholder: 'Search equipment by name or S/N...',
      initialValues: initialIds || [],
      allItems: allEqItems,
      getItems: allEqItems
    });
  }

  function populateStaffDropdowns(prefix, initialData) {
    const d = initialData || {};
    const instInitial = parseIdList(d.installer_ids).length ? d.installer_ids : d.installation_operator_ids;

    const allStaffAsItems = () => (cachedCatalog.staff || cachedCatalog.employees || []).map(s => ({
      id: s.id,
      label: s.full_name,
      meta: s.department
    }));

    const techWrap = document.getElementById(`${prefix}TechWrap`);
    if (techWrap) {
      createDropdownPicker(techWrap, {
        key: `${prefix}_tech`,
        inputId: `${prefix}TechVal`,
        multiple: false,
        placeholder: '-- Select Technician --',
        searchPlaceholder: 'Search technician...',
        initialValues: d.technician_id ? [String(d.technician_id)] : [],
        allItems: allStaffAsItems,
        getItems: (sel) => getStaffByCategory('technician', sel).map(s => ({ id: s.id, label: s.full_name, meta: s.department }))
      });
    }

    const instWrap = document.getElementById(`${prefix}InstallersWrap`);
    if (instWrap) {
      createDropdownPicker(instWrap, {
        key: `${prefix}_inst`,
        inputId: `${prefix}InstallersVal`,
        multiple: true,
        placeholder: '-- Select Installation Operators --',
        searchPlaceholder: 'Search operator...',
        initialValues: instInitial,
        allItems: allStaffAsItems,
        getItems: (sel) => getStaffByCategory('installation_operator', sel).map(s => ({ id: s.id, label: s.full_name, meta: s.department }))
      });
    }

    const empWrap = document.getElementById(`${prefix}TranspEmpWrap`);
    if (empWrap) {
      createDropdownPicker(empWrap, {
        key: `${prefix}_tr_emp`,
        inputId: `${prefix}TranspEmpVal`,
        multiple: true,
        placeholder: '-- Select Transport Employees --',
        searchPlaceholder: 'Search transport employee...',
        initialValues: d.transport_employee_ids,
        allItems: allStaffAsItems,
        getItems: (sel) => getStaffByCategory('transport', sel).map(s => ({ id: s.id, label: s.full_name, meta: s.department }))
      });
    }

    const contWrap = document.getElementById(`${prefix}TranspContWrap`);
    if (contWrap) {
      const buildContItems = (sel) => {
        const selSet = new Set(parseIdList(sel));
        const list = (cachedCatalog.contractors || []).filter(c => c && c.id != null);
        const activeOrSelected = list.filter(c => c.is_active !== false || selSet.has(String(c.id)));
        const poolList = activeOrSelected.length ? activeOrSelected : list;
        return poolList.map(c => ({
          id: c.id,
          label: c.name || `Contractor #${c.id}`,
          meta: c.specialty || 'Contractor'
        }));
      };
      createDropdownPicker(contWrap, {
        key: `${prefix}_tr_cont`,
        inputId: `${prefix}TranspContVal`,
        multiple: true,
        showChips: true,
        placeholder: '-- Select Transport Contractors --',
        searchPlaceholder: 'Search contractor...',
        initialValues: d.transport_contractor_ids,
        allItems: () => buildContItems(document.getElementById(`${prefix}TranspContVal`)?.value || d.transport_contractor_ids),
        getItems: (sel) => buildContItems(sel)
      });
    }

    const btn = document.getElementById(`${prefix}BtnClassifyStaff`);
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openClassifyStaffModal();
      });
    }
  }

  function readStaffValues(prefix) {
    const tVal = document.getElementById(`${prefix}TechVal`)?.value || '';
    const iVal = document.getElementById(`${prefix}InstallersVal`)?.value || '';
    const eVal = document.getElementById(`${prefix}TranspEmpVal`)?.value || '';
    const cVal = document.getElementById(`${prefix}TranspContVal`)?.value || '';
    return {
      technician_id: tVal ? Number(tVal) : null,
      installer_ids: parseIdList(iVal).join(','),
      installation_operator_ids: parseIdList(iVal).join(','),
      transport_employee_ids: parseIdList(eVal).join(','),
      transport_contractor_ids: parseIdList(cVal).join(',')
    };
  }

  if (!window._pctDispatchFetchPatched) {
    window._pctDispatchFetchPatched = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        const method = init && init.method ? String(init.method).toUpperCase() : 'GET';
        if (url.endsWith('/api/internal-orders') && method === 'POST' && init && typeof init.body === 'string') {
          const parsed = JSON.parse(init.body);
          const st = readStaffValues('pctCreate');
          parsed.technician_id = st.technician_id;
          parsed.installer_ids = st.installer_ids;
          parsed.installation_operator_ids = st.installation_operator_ids;
          parsed.transport_employee_ids = st.transport_employee_ids;
          parsed.transport_contractor_ids = st.transport_contractor_ids;

          const extraEqIds = parseIdList(document.getElementById('pctCreateExtraEqVal')?.value || '');
          const mergedEqs = Array.from(new Set([
            ...(parsed.equipment_id ? [String(parsed.equipment_id)] : []),
            ...extraEqIds
          ])).map(Number).filter(Boolean);
          parsed.equipment_ids = mergedEqs;
          if (!parsed.equipment_id && mergedEqs.length) parsed.equipment_id = mergedEqs[0];

          init = Object.assign({}, init, { body: JSON.stringify(parsed) });
        }
      } catch (_e) {}
      return origFetch(input, init);
    };
  }

  window._pctMountDispatchStaff = async function mountCreateFormStaffBlock() {
    const form = document.getElementById('pctOrderForm');
    if (!form) return;

    await fetchCatalogData();

    // Montar selector de equipos adicionales en Create Dispatch Order
    if (!document.getElementById('pctCreateExtraEqBox')) {
      const eqField = document.getElementById('ioEquipment')?.closest('.pct-field');
      const grid = eqField?.parentElement;
      if (grid) {
        const extraBox = document.createElement('div');
        extraBox.id = 'pctCreateExtraEqBox';
        extraBox.className = 'pct-field pct-span-2';
        extraBox.innerHTML = `
          <label>Additional Equipment Units (Multi-Equipment Dispatch)</label>
          <div id="pctCreateExtraEqWrap"></div>
        `;
        grid.appendChild(extraBox);
        mountExtraEquipmentPicker(extraBox.querySelector('#pctCreateExtraEqWrap'), 'pctCreateExtraEqVal', [], []);
      }
    }

    if (!document.getElementById('pctCreateStaffSection')) {
      const submitRow = form.querySelector('div[style*="justify-content:flex-end"]');
      const wrapper = document.createElement('div');
      wrapper.innerHTML = buildStaffBlockHtml('pctCreate');
      if (submitRow && submitRow.parentElement === form) {
        form.insertBefore(wrapper.firstElementChild, submitRow);
      } else {
        form.appendChild(wrapper.firstElementChild);
      }
      populateStaffDropdowns('pctCreate', {
        technician_id: document.getElementById('pctCreateTechVal')?.value || '',
        installer_ids: document.getElementById('pctCreateInstallersVal')?.value || '',
        transport_employee_ids: document.getElementById('pctCreateTranspEmpVal')?.value || '',
        transport_contractor_ids: document.getElementById('pctCreateTranspContVal')?.value || ''
      });
    } else {
      const sec = document.getElementById('pctCreateStaffSection');
      sec.style.display = '';
      Array.from(sec.querySelectorAll('*')).forEach(el => {
        if (/(AUTO-FILLED FROM QUOTATION|ASSIGNED CREW)/i.test(el.textContent || '') && el.children.length === 0) {
          const box = el.closest('div[style*="border"]') || el;
          box.remove();
        }
      });
    }
  };

  function getPartsOptionsHtml() {
    const parts = cachedCatalog.spare_parts || [];
    return ['<option value="">-- Select from Warehouse Catalog --</option>'].concat(
      parts.map(p => `<option value="${escHtml(p.id)}" data-desc="${escHtml(p.description)}" data-cat="${escHtml(p.category)}">${escHtml(p.description)} (Stock: ${escHtml(p.quantity)})</option>`)
    ).join('');
  }

  function addDispatchPartRow(tbody, item) {
    const it = item || {};
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:1.3fr 1.1fr 2fr 85px 95px 38px;gap:8px;align-items:center;margin-bottom:8px;';
    row.innerHTML = `
      <select class="pct-ops-input pct-io-wh-select">${getPartsOptionsHtml()}</select>
      <input type="text" class="pct-ops-input pct-io-part-cat" value="${escHtml(it.category || 'Accessory / Supply')}" placeholder="Category" />
      <input type="text" class="pct-ops-input pct-io-part-desc" value="${escHtml(it.description || '')}" placeholder="Item description" />
      <input type="number" step="0.01" min="0.01" class="pct-ops-input pct-io-part-qty" value="${escHtml(it.quantity != null ? it.quantity : 1)}" />
      <input type="text" class="pct-ops-input pct-io-part-unit" value="${escHtml(it.unit || 'Unit')}" placeholder="Unit" />
      <button type="button" class="pct-ops-btn pct-ops-btn-outline pct-io-part-del" style="padding:6px 8px;color:#dc2626;" title="Remove">&times;</button>
    `;

    const whSel = row.querySelector('.pct-io-wh-select');
    const catInp = row.querySelector('.pct-io-part-cat');
    const descInp = row.querySelector('.pct-io-part-desc');

    // Auto-seleccionar en Warehouse Catalog si coincide con la descripcion guardada
    const targetDesc = String(it.description || '').trim().toLowerCase();
    if (targetDesc) {
      const matchOpt = Array.from(whSel.options).find(opt =>
        String(opt.getAttribute('data-desc') || '').trim().toLowerCase() === targetDesc
      );
      if (matchOpt) whSel.value = matchOpt.value;
    }

    whSel.addEventListener('change', () => {
      const opt = whSel.selectedOptions[0];
      if (!opt || !opt.value) return;
      const d = opt.getAttribute('data-desc') || '';
      const c = opt.getAttribute('data-cat') || '';
      if (d) descInp.value = d;
      if (c) catInp.value = c;
    });
    row.querySelector('.pct-io-part-del').addEventListener('click', () => row.remove());
    tbody.appendChild(row);
  }

  function ensureEditModal() {
    let modal = document.getElementById('pctEditIoModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'pctEditIoModal';
    modal.className = 'pct-modal-backdrop';
    modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(15,23,42,0.7);z-index:10050;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div class="pct-ops-card" style="max-width:1180px;width:96vw;max-height:94vh;overflow-y:auto;margin:0;padding:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 20px;background:#003B6F;color:#ffffff;border-radius:10px 10px 0 0;">
          <div>
            <h3 id="pctEditIoTitle" style="margin:0;font-size:1.08rem;color:#ffffff;">Edit Internal Dispatch Order</h3>
            <small id="pctEditIoSub" style="color:#cbd5e1;"></small>
          </div>
          <button type="button" id="pctEditIoCloseX" style="background:transparent;border:none;color:#ffffff;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>
        <form id="pctEditIoForm" style="padding:20px;">
          <input type="hidden" id="pctEditIoId" />

          <div class="pct-form-section">
            <div class="pct-form-section-title"><span>1. Equipment, Field Crew & Logistics Schedule</span></div>
            <div class="pct-grid-4">
              <div class="pct-field">
                <label>Primary Equipment Unit</label>
                <select id="pctEditIoEq" class="pct-ops-input"></select>
              </div>
              <div class="pct-field">
                <label>Status</label>
                <select id="pctEditIoStatus" class="pct-ops-input">
                  <option value="Staged / Prepared">Staged / Prepared</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Rented">Rented</option>
                  <option value="Returned / Completed">Returned / Completed</option>
                </select>
              </div>
              <div class="pct-field">
                <label>Delivery Driver / Transporter</label>
                <select id="pctEditIoDeliv" class="pct-ops-input"></select>
              </div>
              <div class="pct-field">
                <label>Installing Technician / Operator</label>
                <select id="pctEditIoInst" class="pct-ops-input"></select>
              </div>
              <div class="pct-field">
                <label>Fleet Vehicle / Truck</label>
                <select id="pctEditIoVeh" class="pct-ops-input"></select>
              </div>
              <div class="pct-field">
                <label>Scheduled Delivery Date</label>
                <input type="date" id="pctEditIoSched" class="pct-ops-input" />
              </div>
              <div class="pct-field">
                <label>Expected Return Date</label>
                <input type="date" id="pctEditIoReturn" class="pct-ops-input" />
              </div>
              <div class="pct-field" style="grid-column: 1 / -1;">
                <label>Additional Equipment Units Assigned to This Dispatch Order</label>
                <div id="pctEditExtraEqWrap"></div>
              </div>
              <div class="pct-field pct-span-2">
                <label>Delivery Site Address</label>
                <input type="text" id="pctEditIoAddr" class="pct-ops-input" />
              </div>
              <div class="pct-field pct-span-2">
                <label>Logistics Notes</label>
                <input type="text" id="pctEditIoNotes" class="pct-ops-input" />
              </div>
            </div>
          </div>

          ${buildStaffBlockHtml('pctEdit')}

          <div class="pct-form-section" style="margin-bottom:0;">
            <div class="pct-form-section-title">
              <span>3. Staged Accessories, Hoses, Ducts, Cables & Supplies</span>
              <button type="button" id="pctEditIoAddPart" class="pct-ops-btn pct-ops-btn-outline" style="padding:5px 11px;font-size:0.8em;text-transform:none;">+ Add Supply/Accessory</button>
            </div>
            <div class="pct-items-header" style="grid-template-columns:1.3fr 1.1fr 2fr 85px 95px 38px;">
              <span>Warehouse Catalog</span><span>Category</span><span>Item Description</span><span>Qty</span><span>Unit</span><span></span>
            </div>
            <div id="pctEditIoPartsBody"></div>
          </div>

          <div id="pctEditIoMsg" style="margin-top:10px;font-size:0.85rem;color:#dc2626;min-height:18px;"></div>
          <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;padding-top:12px;border-top:1px solid #e2e8f0;">
            <button type="button" id="pctEditIoCancel" class="pct-ops-btn pct-ops-btn-outline">Cancel</button>
            <button type="submit" id="pctEditIoSave" class="pct-ops-btn pct-ops-btn-primary" style="padding:9px 18px;">Save Changes</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => { modal.style.display = 'none'; };
    modal.querySelector('#pctEditIoCloseX').addEventListener('click', closeModal);
    modal.querySelector('#pctEditIoCancel').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    modal.querySelector('#pctEditIoAddPart').addEventListener('click', () => {
      addDispatchPartRow(modal.querySelector('#pctEditIoPartsBody'), { category: 'Accessory / Supply', description: '', quantity: 1, unit: 'Unit' });
    });

    modal.querySelector('#pctEditIoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = modal.querySelector('#pctEditIoId').value;
      const msgEl = modal.querySelector('#pctEditIoMsg');
      const saveBtn = modal.querySelector('#pctEditIoSave');
      msgEl.textContent = '';
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      const items = Array.from(modal.querySelectorAll('#pctEditIoPartsBody > div')).map(row => ({
        category: row.querySelector('.pct-io-part-cat').value.trim(),
        description: row.querySelector('.pct-io-part-desc').value.trim(),
        quantity: Number(row.querySelector('.pct-io-part-qty').value) || 1,
        unit: row.querySelector('.pct-io-part-unit').value.trim() || 'Unit',
        packed: true
      })).filter(it => it.description.length > 0);

      const st = readStaffValues('pctEdit');
      const primaryEq = modal.querySelector('#pctEditIoEq').value || null;
      const extraEqIds = parseIdList(modal.querySelector('#pctEditExtraEqVal')?.value || '');
      const mergedEqIds = Array.from(new Set([
        ...(primaryEq ? [String(primaryEq)] : []),
        ...extraEqIds
      ])).map(Number).filter(Boolean);

      const payload = {
        equipment_id: primaryEq ? Number(primaryEq) : (mergedEqIds[0] || null),
        equipment_ids: mergedEqIds,
        status: modal.querySelector('#pctEditIoStatus').value,
        delivered_by_id: modal.querySelector('#pctEditIoDeliv').value || null,
        installed_by_id: modal.querySelector('#pctEditIoInst').value || null,
        vehicle_id: modal.querySelector('#pctEditIoVeh').value || null,
        technician_id: st.technician_id,
        installer_ids: st.installer_ids,
        installation_operator_ids: st.installation_operator_ids,
        transport_employee_ids: st.transport_employee_ids,
        transport_contractor_ids: st.transport_contractor_ids,
        scheduled_delivery: modal.querySelector('#pctEditIoSched').value || null,
        expected_return: modal.querySelector('#pctEditIoReturn').value || null,
        site_address: modal.querySelector('#pctEditIoAddr').value,
        logistics_notes: modal.querySelector('#pctEditIoNotes').value,
        items
      };

      try {
        const res = await fetch(`/api/internal-orders/${id}`, {
          method: 'PUT',
          headers: authHeaders(),
          credentials: 'include',
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        closeModal();
        const navBtn = document.getElementById('nav-pct-dispatch');
        if (navBtn) {
          navBtn.click();
        } else {
          location.reload();
        }
      } catch (err) {
        msgEl.textContent = 'Error saving order: ' + (err.message || err);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Changes';
      }
    });

    return modal;
  }

  function ensureSelectOption(selectEl, val, fallbackLabel) {
    if (!selectEl || val == null || val === '') return;
    const strVal = String(val);
    const exists = Array.from(selectEl.options).some(opt => opt.value === strVal);
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = strVal;
      opt.textContent = fallbackLabel || `#${strVal}`;
      selectEl.appendChild(opt);
    }
    selectEl.value = strVal;
  }

  window._pctOpenEditOrderModal = async function (orderId) {
    const modal = ensureEditModal();
    const msgEl = modal.querySelector('#pctEditIoMsg');
    msgEl.textContent = 'Loading order & catalog...';
    modal.style.display = 'flex';

    try {
      const [cat, ordRes] = await Promise.all([
        fetchCatalogData(),
        fetch(`/api/internal-orders/${orderId}`, { credentials: 'include' })
      ]);
      const ordData = await ordRes.json().catch(() => ({}));
      if (!ordRes.ok) throw new Error(ordData.error || `HTTP ${ordRes.status}`);
      const o = ordData.order || ordData;
      const partsList = Array.isArray(ordData.items) ? ordData.items : (Array.isArray(o.items) ? o.items : []);
      const eqList = Array.isArray(ordData.equipment_list) ? ordData.equipment_list : (Array.isArray(o.equipment_list) ? o.equipment_list : []);
      const allEqIds = parseIdList(ordData.equipment_ids || o.equipment_ids || []);

      modal.querySelector('#pctEditIoId').value = o.id;
      modal.querySelector('#pctEditIoTitle').textContent = `Edit Internal Dispatch Order (${escHtml(o.order_number || '#' + o.id)})`;
      modal.querySelector('#pctEditIoSub').textContent = o.customer_name ? `Customer: ${o.customer_name}` : '';

      const eqSel = modal.querySelector('#pctEditIoEq');
      eqSel.innerHTML = ['<option value="">-- Select Equipment --</option>'].concat(
        (cat.equipment || []).map(e => `<option value="${e.id}">${escHtml(pctFormatEqUnitPrefix(e))}${escHtml(e.name)} | S/N: ${escHtml(e.serial_number)} (${escHtml(e.status)})</option>`)
      ).join('');
      ensureSelectOption(eqSel, o.equipment_id, o.equipment_name ? `${o.equipment_name} (S/N: ${o.equipment_serial || 'N/A'})` : `Equipment #${o.equipment_id}`);

      // Cargar todos los equipos adicionales (excluyendo el principal para evitar duplicacion visual)
      const extraInitial = allEqIds.filter(id => String(id) !== String(o.equipment_id || ''));
      mountExtraEquipmentPicker(modal.querySelector('#pctEditExtraEqWrap'), 'pctEditExtraEqVal', extraInitial, eqList);

      const empOpts = ['<option value="">-- Unassigned --</option>'].concat(
        (cat.employees || []).map(emp => `<option value="${emp.id}">${escHtml(emp.full_name)}${emp.department ? ' (' + escHtml(emp.department) + ')' : ''}</option>`)
      ).join('');

      const delivSel = modal.querySelector('#pctEditIoDeliv');
      delivSel.innerHTML = empOpts;
      ensureSelectOption(delivSel, o.delivered_by_id, o.delivered_by_name || `Staff #${o.delivered_by_id}`);

      const instSel = modal.querySelector('#pctEditIoInst');
      instSel.innerHTML = empOpts;
      ensureSelectOption(instSel, o.installed_by_id, o.installed_by_name || `Staff #${o.installed_by_id}`);

      const vehSel = modal.querySelector('#pctEditIoVeh');
      vehSel.innerHTML = ['<option value="">-- Select Truck/Trailer --</option>'].concat(
        (cat.vehicles || []).map(v => `<option value="${v.id}">${v.internal_id ? '[' + escHtml(v.internal_id) + '] ' : ''}${escHtml(v.plate_number)} - ${escHtml(v.make)} ${escHtml(v.model)}</option>`)
      ).join('');
      ensureSelectOption(vehSel, o.vehicle_id, o.vehicle_plate ? `${o.vehicle_plate} - ${o.vehicle_make || ''} ${o.vehicle_model || ''}` : `Vehicle #${o.vehicle_id}`);

      const statusSel = modal.querySelector('#pctEditIoStatus');
      ensureSelectOption(statusSel, o.status || 'Staged / Prepared', o.status || 'Staged / Prepared');

      populateStaffDropdowns('pctEdit', o);

      modal.querySelector('#pctEditIoSched').value = toDateInputVal(o.scheduled_delivery);
      modal.querySelector('#pctEditIoReturn').value = toDateInputVal(o.expected_return);
      modal.querySelector('#pctEditIoAddr').value = o.site_address || '';
      modal.querySelector('#pctEditIoNotes').value = o.logistics_notes || '';

      const tbody = modal.querySelector('#pctEditIoPartsBody');
      tbody.innerHTML = '';
      if (partsList.length) {
        partsList.forEach(it => addDispatchPartRow(tbody, it));
      } else {
        addDispatchPartRow(tbody, { category: 'Accessory / Supply', description: '', quantity: 1, unit: 'Unit' });
      }

      msgEl.textContent = '';
    } catch (err) {
      msgEl.textContent = 'Failed to load order: ' + (err.message || err);
    }
  };

  const domObs = new MutationObserver(() => {
    if (document.getElementById('pctOrderForm') && (!document.getElementById('pctCreateStaffSection') || !document.getElementById('pctCreateExtraEqBox'))) {
      window._pctMountDispatchStaff();
    }
  });
  if (document.body) {
    domObs.observe(document.body, { childList: true, subtree: true });
  }
  window._pctMountDispatchStaff();
})();

/* PCT_ORDER_DETAIL_EQ_VERIFY */
(function () {
  function escV(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window._pctRenderOrderEquipmentVerification = function (o) {
    if (!o) return '';
    let eqList = Array.isArray(o.equipment_list) ? o.equipment_list.slice() : [];
    if (!eqList.length && o.equipment_id) {
      eqList.push({
        id: o.equipment_id,
        name: o.equipment_name || ('Equipment #' + o.equipment_id),
        model: o.equipment_model || '',
        serial_number: o.equipment_serial || 'N/A',
        status: o.equipment_status || o.status || ''
      });
    }
    const items = Array.isArray(o.items) ? o.items : [];

    const eqRowsHtml = eqList.length
      ? eqList.map((eq, idx) => {
          const isPrimary = Number(eq.id) === Number(o.equipment_id);
          const roleBadge = isPrimary
            ? '<span style="background:#DBEAFE;color:#1E40AF;padding:2px 7px;border-radius:999px;font-size:0.72rem;font-weight:700;">Primary</span>'
            : '<span style="background:#F1F5F9;color:#334155;padding:2px 7px;border-radius:999px;font-size:0.72rem;font-weight:600;">Additional</span>';
          return `
            <tr style="border-bottom:1px solid #E2E8F0;">
              <td style="padding:7px 8px;font-weight:600;color:#475569;">${idx + 1}</td>
              <td style="padding:7px 8px;">${roleBadge}</td>
              <td style="padding:7px 8px;"><strong>${escV(eq.name || ('Equipment #' + eq.id))}</strong></td>
              <td style="padding:7px 8px;color:#475569;">${escV(eq.model || '-')}</td>
              <td style="padding:7px 8px;">
                <span style="font-family:monospace;font-weight:700;background:#EFF6FF;color:#003B6F;padding:2px 7px;border-radius:5px;border:1px solid #BFDBFE;">
                  ${escV(eq.serial_number || 'N/A')}
                </span>
              </td>
              <td style="padding:7px 8px;">${escV(eq.status || '-')}</td>
              <td style="padding:7px 8px;text-align:right;white-space:nowrap;">
                <button type="button" class="pct-ops-btn pct-ops-btn-outline" style="padding:3px 8px;font-size:0.75rem;"
                  onclick="window._pctShowEquipmentHistory && window._pctShowEquipmentHistory(${Number(eq.id)})">
                  Traceability
                </button>
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="7" style="padding:10px;color:#64748b;text-align:center;">No equipment units assigned to this order.</td></tr>';

    const itemsRowsHtml = items.length
      ? items.map((it, idx) => `
          <tr style="border-bottom:1px solid #E2E8F0;">
            <td style="padding:6px 8px;color:#475569;">${idx + 1}</td>
            <td style="padding:6px 8px;color:#475569;">${escV(it.category || 'Accessory / Supply')}</td>
            <td style="padding:6px 8px;"><strong>${escV(it.description || '')}</strong></td>
            <td style="padding:6px 8px;font-weight:700;color:#003B6F;">${escV(it.quantity != null ? it.quantity : 1)}</td>
            <td style="padding:6px 8px;">${escV(it.unit || 'Unit')}</td>
            <td style="padding:6px 8px;text-align:center;">
              ${it.packed !== false
                ? '<span style="background:#DCFCE7;color:#166534;padding:2px 7px;border-radius:999px;font-size:0.72rem;font-weight:700;">Staged</span>'
                : '<span style="background:#FEF3C7;color:#92400E;padding:2px 7px;border-radius:999px;font-size:0.72rem;font-weight:700;">Pending</span>'}
            </td>
          </tr>
        `).join('')
      : '<tr><td colspan="6" style="padding:10px;color:#64748b;text-align:center;">No staged accessories or supplies listed.</td></tr>';

    return `
      <div id="sec-assigned-equipment" class="pct-ops-card" style="border-left:4px solid #003B6F;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div>
            <h4 style="margin:0;color:#003B6F;font-size:1rem;">0. Assigned Equipment & Staged Parts to Verify</h4>
            <small style="color:#64748b;">Corroborate serial numbers, units, and staged accessories before completing the checklist below.</small>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="background:#EFF6FF;color:#003B6F;border:1px solid #BFDBFE;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:700;">
              ${eqList.length} Equipment Unit${eqList.length === 1 ? '' : 's'} &middot; ${items.length} Staged Item${items.length === 1 ? '' : 's'}
            </span>
            <button type="button" class="pct-ops-btn pct-ops-btn-outline" style="padding:4px 10px;font-size:0.78rem;"
              onclick="var dm=document.getElementById('pctOrderDetailModal');if(dm)dm.style.display='none';if(window._pctOpenEditOrderModal)window._pctOpenEditOrderModal(${Number(o.id)});">
              Edit Units / Parts
            </button>
          </div>
        </div>

        <div style="margin-bottom:12px;">
          <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:#334155;margin-bottom:6px;">Assigned Equipment Units</div>
          <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:0.84rem;background:#ffffff;border:1px solid #E2E8F0;border-radius:6px;overflow:hidden;">
              <thead>
                <tr style="background:#003B6F;color:#ffffff;text-align:left;font-size:0.78rem;">
                  <th style="padding:7px 8px;width:36px;">#</th>
                  <th style="padding:7px 8px;">Role</th>
                  <th style="padding:7px 8px;">Equipment</th>
                  <th style="padding:7px 8px;">Model</th>
                  <th style="padding:7px 8px;">Serial Number (S/N)</th>
                  <th style="padding:7px 8px;">Status</th>
                  <th style="padding:7px 8px;text-align:right;">History</th>
                </tr>
              </thead>
              <tbody>${eqRowsHtml}</tbody>
            </table>
          </div>
        </div>

        <div>
          <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:#334155;margin-bottom:6px;">Staged Accessories, Hoses, Cables & Supplies</div>
          <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:0.84rem;background:#ffffff;border:1px solid #E2E8F0;border-radius:6px;overflow:hidden;">
              <thead>
                <tr style="background:#334155;color:#ffffff;text-align:left;font-size:0.78rem;">
                  <th style="padding:6px 8px;width:36px;">#</th>
                  <th style="padding:6px 8px;">Category</th>
                  <th style="padding:6px 8px;">Item Description</th>
                  <th style="padding:6px 8px;">Qty</th>
                  <th style="padding:6px 8px;">Unit</th>
                  <th style="padding:6px 8px;text-align:center;">Status</th>
                </tr>
              </thead>
              <tbody>${itemsRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };
})();


/* PCT_SINGLE_BUTTON_DISPATCH_WORKFLOW */
(function () {
  function getStageMeta(status) {
    const s = String(status || 'Staged / Prepared').trim();
    if (s === 'Dispatched') {
      return {
        step: 2,
        nextStatus: 'Delivered',
        btnLabel: 'Confirm Customer Delivery & Start Rental',
        btnBg: '#16A34A',
        helper: 'Equipment is currently Dispatched. Once delivered and accepted by the customer on-site, click here to mark Work Order as "Delivered to Customer" and activate the Rental.',
        confirmText: 'Confirm equipment delivery to customer? This will mark the Work Order as "Delivered to Customer" and start the Rental as "Active".'
      };
    }
    if (s === 'Delivered' || s === 'Rented') {
      return {
        step: 3,
        nextStatus: 'Returned / Completed',
        btnLabel: 'Confirm Equipment Return & Complete Order',
        btnBg: '#0F172A',
        helper: 'Delivered to customer & Rental is Active. Click here when equipment returns to warehouse to close Work Order & Rental and release units to Available.',
        confirmText: 'Confirm equipment return? This will close the Work Order and Rental as Completed and return all equipment units to Available.'
      };
    }
    if (s === 'Returned / Completed') {
      return {
        step: 4,
        nextStatus: null,
        btnLabel: null,
        btnBg: '#15803D',
        helper: 'Cycle completed: Dispatch Order, Work Order, and Rental are closed and equipment units are back to Available.'
      };
    }
    return {
      step: 1,
      nextStatus: 'Dispatched',
      btnLabel: 'Confirm Equipment Dispatch',
      btnBg: '#003B6F',
      helper: 'Verify equipment units, serial numbers, and pre-departure checklist above. Click here to dispatch: the Work Order will update to "Dispatched" with full details while Rental remains "Pending Delivery".',
      confirmText: 'Confirm Equipment Dispatch? This will mark the Dispatch Order, Work Order (with all equipment & parts), and units as "Dispatched".'
    };
  }

  window._pctRenderLifecycleStepper = function (o) {
    if (!o) return '';
    const meta = getStageMeta(o.status);
    const steps = [
      { n: 1, label: 'Staged / Prepared' },
      { n: 2, label: 'Dispatched' },
      { n: 3, label: 'Delivered & Rental Active' },
      { n: 4, label: 'Returned / Completed' }
    ];

    setTimeout(() => {
      if (typeof window._pctMountWorkflowFooter === 'function') {
        window._pctMountWorkflowFooter(o);
      }
    }, 0);

    const pills = steps.map(st => {
      const done = meta.step > st.n;
      const active = meta.step === st.n;
      const bg = active ? '#003B6F' : (done ? '#DCFCE7' : '#FFFFFF');
      const color = active ? '#FFFFFF' : (done ? '#166534' : '#64748B');
      const border = active ? '#003B6F' : (done ? '#86EFAC' : '#CBD5E1');
      const prefix = done ? '✓ ' : `${st.n}. `;
      return `<span style="display:inline-flex;align-items:center;padding:5px 11px;border-radius:999px;font-size:0.8rem;font-weight:700;background:${bg};color:${color};border:1px solid ${border};">${prefix}${st.label}</span>`;
    }).join('<span style="color:#94A3B8;font-weight:700;">→</span>');

    return `
      <div class="pct-ops-card" style="background:#F8FAFC;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <strong style="color:#003B6F;font-size:0.9rem;">Equipment & Dispatch Lifecycle Progress:</strong>
            <div style="margin-top:8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${pills}</div>
          </div>
          ${o.equipment_id ? `<button type="button" class="pct-ops-btn pct-ops-btn-outline" onclick="window._pctShowEquipmentHistory(${Number(o.equipment_id)})">View Equipment Traceability</button>` : ''}
        </div>
      </div>
    `;
  };

  window._pctMountWorkflowFooter = function (o) {
    const box = document.getElementById('pctOrderDetailContent');
    if (!box || !o) return;

    const oldBar = box.querySelector('#pctWorkflowFooterBar');
    if (oldBar) oldBar.remove();

    // Aclarar el texto del boton de firma para que no compita con el boton unico de avance
    const sigBtn = box.querySelector('#btnSaveSig');
    if (sigBtn) {
      sigBtn.textContent = 'Save Customer Signature';
    }

    const meta = getStageMeta(o.status);
    const bar = document.createElement('div');
    bar.id = 'pctWorkflowFooterBar';
    bar.className = 'pct-ops-card';
    bar.style.cssText = 'margin-top:16px;margin-bottom:0;background:#F8FAFC;border:2px solid #003B6F;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;padding:16px 18px;';

    if (meta.nextStatus) {
      bar.innerHTML = `
        <div style="flex:1;min-width:260px;">
          <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:#003B6F;letter-spacing:0.03em;">Next Operational Step</div>
          <div style="font-size:0.86rem;color:#334155;margin-top:3px;">${meta.helper}</div>
        </div>
        <div>
          <button type="button" id="pctSingleWorkflowBtn" class="pct-ops-btn" style="background:${meta.btnBg};color:#FFFFFF;border:none;padding:11px 22px;font-size:0.94rem;font-weight:700;border-radius:8px;cursor:pointer;box-shadow:0 3px 8px rgba(15,23,42,0.18);">
            ${meta.btnLabel}
          </button>
        </div>
      `;

      const actionBtn = bar.querySelector('#pctSingleWorkflowBtn');
      actionBtn.addEventListener('click', async () => {
        if (!confirm(meta.confirmText)) return;
        actionBtn.disabled = true;
        actionBtn.textContent = 'Processing...';
        try {
          // Si hay checklist en pantalla, guardar los checks antes de despachar/entregar
          const chkRows = box.querySelectorAll('tr[data-chk-id]');
          if (chkRows.length) {
            const checklist = Array.from(chkRows).map(tr => ({
              id: Number(tr.getAttribute('data-chk-id')),
              pre_departure_ok: Boolean(tr.querySelector('.chk-pre')?.checked),
              customer_verified_ok: Boolean(tr.querySelector('.chk-cust')?.checked),
              remarks: tr.querySelector('.chk-rem')?.value || ''
            }));
            await fetch(`/api/internal-orders/${o.id}/checklist`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ checklist })
            }).catch(() => {});
          }

          const res = await fetch(`/api/internal-orders/${o.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ status: meta.nextStatus })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

          if (typeof window._pctOpenOrderDetail === 'function') {
            await window._pctOpenOrderDetail(o.id);
          }
          const navBtn = document.getElementById('nav-pct-dispatch');
          if (navBtn && typeof window.loadOrdersTable === 'function') {
            await window.loadOrdersTable();
          }
        } catch (err) {
          alert('Error updating status: ' + (err.message || err));
          actionBtn.disabled = false;
          actionBtn.textContent = meta.btnLabel;
        }
      });
    } else {
      bar.style.borderColor = '#16A34A';
      bar.style.background = '#F0FDF4';
      bar.innerHTML = `
        <div style="font-size:0.9rem;font-weight:700;color:#166534;">✓ ${meta.helper}</div>
      `;
    }

    box.appendChild(bar);
  };
})();
