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
  try {
    let nextSeq = '1';
    let editingQuotationId = null;
    let scanTimer = null;

    async function loadNextSeq() {
      try {
        const res = await fetch('/api/quotations', { credentials: 'include' });
        if (!res.ok) return;
        const data = await res.json();
        const rows = Array.isArray(data) ? data : (data.quotations || data.rows || data.data || []);
        const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
        nextSeq = String(maxId + 1);
      } catch (_) {}
    }

    function findPaymentTermsInput() {
      const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
      const byAttr = inputs.find((el) => {
        const meta = `${el.id || ''} ${el.name || ''} ${el.placeholder || ''} ${el.ariaLabel || ''}`.toLowerCase();
        return meta.includes('payment') || meta.includes('terms');
      });
      if (byAttr) return byAttr;
      const labels = Array.from(document.querySelectorAll('label'));
      const payLabel = labels.find((lbl) => (lbl.textContent || '').toLowerCase().includes('payment terms'));
      if (payLabel && payLabel.parentElement) {
        return payLabel.parentElement.querySelector('input, select') || null;
      }
      return null;
    }

    function ensureAccountingAndAssignmentFields() {
      if (!document.body) return;
      const payInput = findPaymentTermsInput();
      if (!payInput) return;
      const anchor = payInput.closest('.form-group, .pct-field, .col-md-6, .col-md-4, .col-md-3, .mb-3, .field, div') || payInput;
      if (!anchor || !anchor.parentElement) return;

      if (!document.getElementById('pctApprovedAccountingQuote')) {
        const w = document.createElement('div');
        w.className = anchor.className || 'pct-field';
        w.style.marginTop = '8px';
        w.innerHTML = `
          <label for="pctApprovedAccountingQuote" style="display:block;font-weight:600;margin-bottom:4px;">Cotización Contable (Accounting Quote #)</label>
          <input type="text" id="pctApprovedAccountingQuote" name="approved_accounting_quote" class="form-control pct-ops-input" value="0" />
        `;
        anchor.parentElement.insertBefore(w, anchor.nextSibling);
      }

      if (!document.getElementById('pctExtraOpsBar')) {
        const bar = document.createElement('div');
        bar.id = 'pctExtraOpsBar';
        bar.style.cssText = 'margin-top:12px;padding:10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;';
        bar.innerHTML = `
          <div>
            <label style="display:block;font-size:12px;font-weight:600;">Technician ID</label>
            <input type="text" id="pctTechId" class="form-control" placeholder="e.g. 1" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;">Installation Operators (IDs)</label>
            <input type="text" id="pctInstallers" class="form-control" placeholder="e.g. 2, 3" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;">Transport Employees (IDs)</label>
            <input type="text" id="pctTranspEmp" class="form-control" placeholder="e.g. 4" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;">Transport Contractors (IDs)</label>
            <input type="text" id="pctTranspCont" class="form-control" placeholder="e.g. 1" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;">Signed By</label>
            <input type="text" id="pctSignedBy" class="form-control" placeholder="Signer name" />
          </div>
          <div style="display:flex;align-items:flex-end;gap:6px;">
            <button type="button" id="pctBtnSignDoc" class="btn btn-primary" style="padding:6px 10px;font-size:12px;">Sign Document</button>
            <button type="button" id="pctBtnContractorModal" class="btn btn-secondary" style="padding:6px 10px;font-size:12px;">+ Contractor</button>
            <button type="button" id="pctBtnEqQr" class="btn btn-secondary" style="padding:6px 10px;font-size:12px;">Equipment QR</button>
          </div>
        `;
        anchor.parentElement.insertBefore(bar, anchor.nextSibling);

        document.getElementById('pctBtnContractorModal').addEventListener('click', async () => {
          const name = prompt('Contractor Name:');
          if (!name) return;
          const specialty = prompt('Specialty (Transport / Installation):', 'Transport / Installation') || 'Transport / Installation';
          const phone = prompt('Phone:') || '';
          const res = await fetch('/api/contractors', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ name, specialty, phone })
          });
          alert(res.ok ? 'Contractor saved.' : 'Error saving contractor.');
        });

        document.getElementById('pctBtnEqQr').addEventListener('click', async () => {
          const eqId = prompt('Equipment ID to assign/view QR:');
          if (!eqId) return;
          const qrVal = `PCT-EQ-${eqId}`;
          await fetch(`/api/equipment/${encodeURIComponent(eqId)}/qr`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ qr_code: qrVal })
          });
          const targetUrl = `${window.location.origin}/equipment-qr.html?code=${encodeURIComponent(qrVal)}`;
          window.open(`https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(targetUrl)}`, '_blank');
        });

        document.getElementById('pctBtnSignDoc').addEventListener('click', async () => {
          const signer = (document.getElementById('pctSignedBy')?.value || '').trim() || prompt('Signed by:') || '';
          if (!signer) return;
          const targetId = editingQuotationId || prompt('Quotation or Work Order ID to sign:');
          if (!targetId) return;
          const isWo = /work.?order/i.test(location.href + document.body.innerText);
          const endpoint = isWo ? `/api/work-orders/${encodeURIComponent(targetId)}/sign` : `/api/quotations/${encodeURIComponent(targetId)}/sign`;
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ signed_by: signer, signature_data: `SIGNED:${signer}:${Date.now()}` })
          });
          alert(res.ok ? 'Document signed.' : 'Error signing document.');
        });
      }
    }

    function addEditButtonsToRows() {
      if (!document.body) return;
      document.querySelectorAll('.pct-edit-q-btn').forEach((el) => el.remove());
    }

    function parseIds(val) {
      return String(val || '').split(',').map(s => s.trim()).filter(Boolean);
    }

    const origFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      let url = typeof input === 'string' ? input : (input && input.url) || '';
      let method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();

      if (/\/api\/quotations(?:\/\d+)?$/i.test(url) && (method === 'POST' || method === 'PUT') && init && typeof init.body === 'string') {
        try {
          const body = JSON.parse(init.body);
          const acc = document.getElementById('pctApprovedAccountingQuote');
          body.approved_accounting_quote = (acc && acc.value.trim() !== '') ? acc.value.trim() : '0';
          body.technician_id = (document.getElementById('pctTechId')?.value || '').trim() || null;
          body.installer_ids = parseIds(document.getElementById('pctInstallers')?.value);
          body.transport_employee_ids = parseIds(document.getElementById('pctTranspEmp')?.value);
          body.transport_contractor_ids = parseIds(document.getElementById('pctTranspCont')?.value);
          body.signed_by = null;
          if (method === 'POST') body.quote_number = nextSeq;
          if (editingQuotationId && method === 'POST') {
            url = `/api/quotations/${editingQuotationId}`;
            method = 'PUT';
            init = Object.assign({}, init, { method: 'PUT', body: JSON.stringify(body) });
          } else {
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        } catch (_) {}
      }

      const resp = await origFetch(input, init);
      if (resp.ok && /\/api\/quotations(?:\/\d+)?$/i.test(url) && (method === 'POST' || method === 'PUT')) {
        editingQuotationId = null;
        await loadNextSeq();
        const acc = document.getElementById('pctApprovedAccountingQuote');
        if (acc) acc.value = '0';
      }
      return resp;
    };

    const scheduleRunAll = () => {
      if (scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = null;
        try {
          ensureAccountingAndAssignmentFields();
          addEditButtonsToRows();
        } catch (_) {}
      }, 150);
    };

    const boot = async () => {
      scheduleRunAll();
      await loadNextSeq();
      if (document.body) {
        const obs = new MutationObserver(scheduleRunAll);
        obs.observe(document.body, { childList: true, subtree: true });
      }
    };

    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
  } catch (_) {}
})();

/* PCT_QUOTE_LAYOUT_FIX */
(function () {
  function injectQuoteFixStyles() {
    if (document.getElementById('pctQuoteLayoutFixCss')) return;
    var st = document.createElement('style');
    st.id = 'pctQuoteLayoutFixCss';
    st.textContent =
      '.pct-quote-ops-bar{' +
        'grid-column:1 / -1 !important;flex:1 0 100% !important;width:100% !important;' +
        'box-sizing:border-box !important;display:grid !important;' +
        'grid-template-columns:repeat(3,minmax(0,1fr)) !important;gap:14px 16px !important;' +
        'padding:16px 18px !important;margin:6px 0 4px !important;' +
        'background:#f8fafc !important;border:1px solid #e2e8f0 !important;border-radius:10px !important;' +
        'align-items:end !important;' +
      '}' +
      '@media(max-width:900px){.pct-quote-ops-bar{grid-template-columns:repeat(2,minmax(0,1fr)) !important;}}' +
      '@media(max-width:560px){.pct-quote-ops-bar{grid-template-columns:1fr !important;}}' +
      '.pct-quote-ops-bar > div{margin:0 !important;min-width:0 !important;width:100% !important;}' +
      '.pct-quote-ops-bar label{' +
        'display:block !important;font-size:12px !important;font-weight:600 !important;' +
        'color:#334155 !important;margin:0 0 6px !important;line-height:1.25 !important;' +
      '}' +
      '.pct-quote-ops-bar input,.pct-quote-ops-bar select{' +
        'width:100% !important;height:38px !important;box-sizing:border-box !important;' +
        'padding:8px 12px !important;border:1px solid #cbd5e1 !important;border-radius:8px !important;' +
        'font-size:14px !important;background:#ffffff !important;color:#0f172a !important;margin:0 !important;' +
      '}' +
      '.pct-quote-ops-bar input:focus,.pct-quote-ops-bar select:focus{' +
        'outline:none !important;border-color:#003b6f !important;box-shadow:0 0 0 3px rgba(0,59,111,0.14) !important;' +
      '}' +
      '.pct-quote-ops-actions{' +
        'grid-column:1 / -1 !important;display:flex !important;flex-wrap:wrap !important;' +
        'align-items:center !important;justify-content:flex-start !important;gap:10px !important;' +
        'padding-top:12px !important;margin-top:2px !important;border-top:1px solid #e2e8f0 !important;' +
      '}' +
      '.pct-quote-ops-actions button{' +
        'padding:8px 16px !important;font-size:13px !important;font-weight:600 !important;' +
        'border-radius:8px !important;white-space:nowrap !important;width:auto !important;' +
        'height:36px !important;line-height:1 !important;cursor:pointer !important;' +
      '}';
    document.head.appendChild(st);
  }

  function fixQuoteLayout() {
    var signBtn = document.getElementById('pctBtnSignDoc');
    if (!signBtn) return;
    injectQuoteFixStyles();

    var actionsRow = signBtn.parentElement;
    var bar = actionsRow ? actionsRow.parentElement : null;
    if (!bar) return;

    bar.classList.add('pct-quote-ops-bar');
    actionsRow.classList.add('pct-quote-ops-actions');

    var scope = bar.parentElement || document;
    var labels = scope.querySelectorAll('label');
    for (var i = 0; i < labels.length; i++) {
      var lbl = labels[i];
      var txt = (lbl.textContent || '').trim();
      if (/Cotizaci|Accounting Quote/i.test(txt)) {
        if (txt !== 'Accounting Quote #') lbl.textContent = 'Accounting Quote #';
        var fieldWrap = lbl.parentElement;
        if (fieldWrap && fieldWrap !== bar && fieldWrap.parentElement !== bar && !fieldWrap.contains(bar)) {
          bar.insertBefore(fieldWrap, actionsRow);
        }
      }
    }
  }

  var t = null;
  function scheduleFix() {
    if (t) return;
    t = setTimeout(function () {
      t = null;
      try { fixQuoteLayout(); } catch (e) {}
    }, 120);
  }

  document.addEventListener('DOMContentLoaded', function () {
    scheduleFix();
    if (document.body) {
      new MutationObserver(scheduleFix).observe(document.body, { childList: true, subtree: true });
    }
  });
  scheduleFix();
})();

/* PCT_CONTRACTOR_SELECTOR_FIX */
(function () {
  var contractorsList = [];
  var lastFetch = 0;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectPickerStyles() {
    if (document.getElementById('pctContractorPickerCss')) return;
    var st = document.createElement('style');
    st.id = 'pctContractorPickerCss';
    st.textContent =
      '.pct-ct-picker{position:relative;width:100%;}' +
      '.pct-ct-trigger{' +
        'width:100% !important;height:38px !important;box-sizing:border-box !important;' +
        'padding:0 30px 0 12px !important;border:1px solid #cbd5e1 !important;border-radius:8px !important;' +
        'background:#ffffff !important;color:#0f172a !important;font-size:14px !important;' +
        'text-align:left !important;cursor:pointer !important;white-space:nowrap !important;' +
        'overflow:hidden !important;text-overflow:ellipsis !important;position:relative !important;' +
        'font-weight:400 !important;' +
      '}' +
      '.pct-ct-trigger.placeholder{color:#64748b !important;}' +
      '.pct-ct-trigger::after{' +
        'content:"▾";position:absolute;right:10px;top:50%;transform:translateY(-50%);' +
        'color:#475569;font-size:12px;pointer-events:none;' +
      '}' +
      '.pct-ct-menu{' +
        'display:none;position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:2500;' +
        'background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;' +
        'box-shadow:0 12px 28px rgba(15,23,42,0.16);max-height:240px;overflow-y:auto;padding:6px;' +
      '}' +
      '.pct-ct-picker.open .pct-ct-menu{display:block;}' +
      '.pct-ct-filter{' +
        'width:100% !important;height:32px !important;padding:4px 8px !important;' +
        'margin:0 0 6px !important;font-size:13px !important;border:1px solid #cbd5e1 !important;' +
        'border-radius:6px !important;' +
      '}' +
      '.pct-ct-opt{' +
        'display:flex !important;align-items:center !important;gap:8px !important;' +
        'padding:7px 8px !important;border-radius:6px !important;cursor:pointer !important;' +
        'margin:0 !important;font-size:13px !important;font-weight:500 !important;color:#0f172a !important;' +
      '}' +
      '.pct-ct-opt:hover{background:#f1f5f9 !important;}' +
      '.pct-ct-opt input[type="checkbox"]{' +
        'width:16px !important;height:16px !important;min-width:16px !important;' +
        'margin:0 !important;padding:0 !important;cursor:pointer !important;' +
      '}' +
      '.pct-ct-spec{font-size:11px;color:#64748b;font-weight:400;}' +
      '.pct-ct-empty{padding:10px;font-size:13px;color:#64748b;text-align:center;}';
    document.head.appendChild(st);
  }

  function parseIdList(val) {
    return String(val || '')
      .split(',')
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return /^\d+$/.test(x); });
  }

  async function fetchContractors(force) {
    if (!force && contractorsList.length && (Date.now() - lastFetch) < 10000) {
      return contractorsList;
    }
    try {
      var h = {};
      var tok = sessionStorage.getItem('token') || localStorage.getItem('token');
      if (tok) h['Authorization'] = 'Bearer ' + tok;
      var res = await fetch('/api/contractors', { headers: h, credentials: 'include' });
      if (!res.ok) return contractorsList;
      var data = await res.json();
      if (Array.isArray(data)) {
        contractorsList = data;
        lastFetch = Date.now();
      }
    } catch (e) {}
    return contractorsList;
  }

  function updateTriggerLabel(picker, hiddenInput) {
    var btn = picker.querySelector('.pct-ct-trigger');
    if (!btn) return;
    var ids = parseIdList(hiddenInput.value);
    if (!ids.length) {
      btn.textContent = '-- Select Contractor --';
      btn.classList.add('placeholder');
      return;
    }
    var names = ids.map(function (id) {
      var c = contractorsList.find(function (x) { return String(x.id) === id; });
      return c ? c.name : ('#' + id);
    });
    btn.textContent = names.join(', ');
    btn.classList.remove('placeholder');
  }

  function renderOptions(picker, hiddenInput, filterText) {
    var listBox = picker.querySelector('.pct-ct-list');
    if (!listBox) return;
    var selected = parseIdList(hiddenInput.value);
    var q = String(filterText || '').trim().toLowerCase();
    var items = contractorsList.filter(function (c) {
      var activeOrSelected = (c.is_active !== false) || (selected.indexOf(String(c.id)) !== -1);
      if (!activeOrSelected) return false;
      if (!q) return true;
      return (String(c.name || '') + ' ' + String(c.specialty || '')).toLowerCase().indexOf(q) !== -1;
    });

    if (!items.length) {
      listBox.innerHTML = '<div class="pct-ct-empty">No contractors available.</div>';
      return;
    }

    listBox.innerHTML = items.map(function (c) {
      var idStr = String(c.id);
      var chk = selected.indexOf(idStr) !== -1 ? ' checked' : '';
      return '<label class="pct-ct-opt">' +
        '<input type="checkbox" value="' + esc(idStr) + '"' + chk + ' />' +
        '<span>' + esc(c.name) + (c.specialty ? ' <span class="pct-ct-spec">(' + esc(c.specialty) + ')</span>' : '') + '</span>' +
      '</label>';
    }).join('');

    listBox.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var cur = parseIdList(hiddenInput.value);
        var val = cb.value;
        var idx = cur.indexOf(val);
        if (cb.checked && idx === -1) cur.push(val);
        if (!cb.checked && idx !== -1) cur.splice(idx, 1);
        hiddenInput.value = cur.join(', ');
        picker.dataset.syncedVal = hiddenInput.value;
        hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
        hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        updateTriggerLabel(picker, hiddenInput);
      });
    });
  }

  async function mountContractorSelector() {
    var hiddenInput = document.getElementById('pctTranspCont');
    if (!hiddenInput) return;
    injectPickerStyles();

    var wrap = hiddenInput.parentElement;
    if (!wrap) return;

    var lbl = wrap.querySelector('label');
    if (lbl && /Transport Contractors/i.test(lbl.textContent || '')) {
      lbl.textContent = 'Transport Contractors';
    }

    var picker = wrap.querySelector('.pct-ct-picker');
    if (picker) {
      if (picker.dataset.syncedVal !== hiddenInput.value) {
        picker.dataset.syncedVal = hiddenInput.value;
        updateTriggerLabel(picker, hiddenInput);
        var fInp = picker.querySelector('.pct-ct-filter');
        renderOptions(picker, hiddenInput, fInp ? fInp.value : '');
      }
      return;
    }

    hiddenInput.style.display = 'none';
    picker = document.createElement('div');
    picker.className = 'pct-ct-picker';
    picker.dataset.syncedVal = hiddenInput.value;
    picker.innerHTML =
      '<button type="button" class="pct-ct-trigger placeholder">-- Select Contractor --</button>' +
      '<div class="pct-ct-menu">' +
        '<input type="text" class="pct-ct-filter" placeholder="Search contractor..." />' +
        '<div class="pct-ct-list"></div>' +
      '</div>';
    wrap.appendChild(picker);

    var trigger = picker.querySelector('.pct-ct-trigger');
    var filterInput = picker.querySelector('.pct-ct-filter');

    trigger.addEventListener('click', async function (e) {
      e.stopPropagation();
      var willOpen = !picker.classList.contains('open');
      picker.classList.toggle('open', willOpen);
      if (willOpen) {
        await fetchContractors(true);
        renderOptions(picker, hiddenInput, filterInput.value);
        updateTriggerLabel(picker, hiddenInput);
        filterInput.focus();
      }
    });

    picker.querySelector('.pct-ct-menu').addEventListener('click', function (e) {
      e.stopPropagation();
    });

    filterInput.addEventListener('input', function () {
      renderOptions(picker, hiddenInput, filterInput.value);
    });

    await fetchContractors(false);
    renderOptions(picker, hiddenInput, '');
    updateTriggerLabel(picker, hiddenInput);
  }

  document.addEventListener('click', function () {
    document.querySelectorAll('.pct-ct-picker.open').forEach(function (p) {
      p.classList.remove('open');
    });
  });

  var t2 = null;
  function scheduleMount() {
    if (t2) return;
    t2 = setTimeout(function () {
      t2 = null;
      mountContractorSelector();
    }, 150);
  }

  document.addEventListener('DOMContentLoaded', function () {
    scheduleMount();
    if (document.body) {
      new MutationObserver(scheduleMount).observe(document.body, { childList: true, subtree: true });
    }
  });
  scheduleMount();
})();

/* PCT_STAFF_SELECTORS_FIX */
(function () {
  var staffList = [];
  var staffFetchedAt = 0;

  var CAT_LABELS = {
    technician: 'Technician',
    installation_operator: 'Installation Operator',
    transport: 'Transport Employee',
    general: 'General / Admin'
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getAuthHeaders(withJson) {
    var h = {};
    if (withJson) h['Content-Type'] = 'application/json';
    var tok = sessionStorage.getItem('token') || localStorage.getItem('token');
    if (tok) h['Authorization'] = 'Bearer ' + tok;
    return h;
  }

  function parseIds(val) {
    return String(val || '')
      .split(',')
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return /^\d+$/.test(x); });
  }

  function getCategories(u) {
    if (u && Array.isArray(u.staff_categories) && u.staff_categories.length) {
      return u.staff_categories.map(function (c) { return String(c).toLowerCase(); });
    }
    var raw = String((u && u.staff_category) || 'general')
      .split(',')
      .map(function (c) { return c.trim().toLowerCase(); })
      .filter(Boolean);
    return raw.length ? raw : ['general'];
  }

  function injectClassifyStyles() {
    if (document.getElementById('pctStaffClassifyCss')) return;
    var st = document.createElement('style');
    st.id = 'pctStaffClassifyCss';
    st.textContent =
      '.pct-sc-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.6);display:none;align-items:center;justify-content:center;z-index:9999;padding:16px;}' +
      '.pct-sc-backdrop.open{display:flex;}' +
      '.pct-sc-modal{background:#fff;color:#0f172a;border-radius:12px;width:100%;max-width:780px;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 20px 44px rgba(15,23,42,.28);overflow:hidden;}' +
      '.pct-sc-head{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;}' +
      '.pct-sc-head h3{margin:0;font-size:17px;color:#003b6f;}' +
      '.pct-sc-body{padding:14px 20px;overflow-y:auto;}' +
      '.pct-sc-table{width:100%;border-collapse:collapse;font-size:13px;}' +
      '.pct-sc-table th,.pct-sc-table td{padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:middle;}' +
      '.pct-sc-table th{background:#f8fafc;font-size:11px;text-transform:uppercase;color:#475569;}' +
      '.pct-sc-checks{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}' +
      '.pct-sc-pill{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:999px;font-size:12px;font-weight:600;color:#334155;background:#f8fafc;cursor:pointer;user-select:none;margin:0;}' +
      '.pct-sc-pill.checked{background:#e0f2fe;border-color:#0284c7;color:#0369a1;}' +
      '.pct-sc-pill input{margin:0;width:14px;height:14px;cursor:pointer;}' +
      '.pct-sc-status{font-size:11px;font-weight:700;color:#16a34a;margin-left:6px;white-space:nowrap;}' +
      '.pct-sc-foot{display:flex;justify-content:space-between;align-items:center;padding:12px 20px;background:#f8fafc;border-top:1px solid #e2e8f0;}';
    document.head.appendChild(st);
  }

  async function fetchStaff(force) {
    if (!force && staffList.length && (Date.now() - staffFetchedAt) < 15000) {
      return staffList;
    }
    try {
      var res = await fetch('/api/staff-options', { headers: getAuthHeaders(false), credentials: 'include' });
      if (!res.ok) return staffList;
      var data = await res.json();
      if (Array.isArray(data)) {
        staffList = data;
        staffFetchedAt = Date.now();
      }
    } catch (e) {}
    return staffList;
  }

  function byCategory(category, keepIds) {
    var keep = Array.isArray(keepIds) ? keepIds : [];
    return staffList.filter(function (u) {
      var cats = getCategories(u);
      return cats.indexOf(category) !== -1 || keep.indexOf(String(u.id)) !== -1;
    });
  }

  function listSignature(list) {
    return list.map(function (u) {
      return u.id + '|' + (u.name || '') + '|' + (u.role || '') + '|' + getCategories(u).join(',');
    }).join(';;');
  }

  function populateSingleSelect(sel, hiddenInput, placeholder, category, forceRebuild) {
    var cur = String(hiddenInput.value || '').trim();
    var list = byCategory(category, cur ? [cur] : []);
    var sig = listSignature(list);

    if (forceRebuild || sel.dataset.optSig !== sig) {
      var opts = '<option value="">' + esc(placeholder) + '</option>';
      if (!list.length) {
        opts += '<option value="" disabled>-- No ' + esc(CAT_LABELS[category] || category) + ' classified yet --</option>';
      } else {
        opts += list.map(function (u) {
          var label = u.name + (u.role ? (' (' + u.role + ')') : '');
          return '<option value="' + esc(u.id) + '">' + esc(label) + '</option>';
        }).join('');
      }
      sel.innerHTML = opts;
      sel.dataset.optSig = sig;
      sel.value = cur;
      sel.dataset.syncedVal = cur;
      return;
    }

    if (sel.dataset.syncedVal !== cur && document.activeElement !== sel) {
      sel.value = cur;
      sel.dataset.syncedVal = cur;
    }
  }

  function mountSingleStaff(wrap, hiddenInput, labelEl, newLabel, placeholder, category, forceRebuild) {
    if (labelEl && labelEl.textContent !== newLabel) labelEl.textContent = newLabel;
    var sel = wrap.querySelector('.pct-staff-single');
    if (sel) {
      populateSingleSelect(sel, hiddenInput, placeholder, category, forceRebuild);
      return;
    }
    hiddenInput.style.display = 'none';
    sel = document.createElement('select');
    sel.className = 'pct-staff-single';
    sel.dataset.category = category;
    wrap.appendChild(sel);
    populateSingleSelect(sel, hiddenInput, placeholder, category, true);

    sel.addEventListener('change', function () {
      hiddenInput.value = sel.value;
      sel.dataset.syncedVal = sel.value;
      hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
      hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function updateMultiLabel(picker, hiddenInput, placeholder) {
    var btn = picker.querySelector('.pct-ct-trigger');
    if (!btn) return;
    var ids = parseIds(hiddenInput.value);
    if (!ids.length) {
      btn.textContent = placeholder;
      btn.classList.add('placeholder');
      return;
    }
    var names = ids.map(function (id) {
      var u = staffList.find(function (x) { return String(x.id) === id; });
      return u ? u.name : ('#' + id);
    });
    btn.textContent = names.join(', ');
    btn.classList.remove('placeholder');
  }

  function renderMultiOptions(picker, hiddenInput, placeholder, category, filterText) {
    var box = picker.querySelector('.pct-ct-list');
    if (!box) return;
    var selected = parseIds(hiddenInput.value);
    var q = String(filterText || '').trim().toLowerCase();
    var items = byCategory(category, selected).filter(function (u) {
      if (!q) return true;
      return (String(u.name || '') + ' ' + String(u.role || '')).toLowerCase().indexOf(q) !== -1;
    });
    if (!items.length) {
      box.innerHTML = '<div class="pct-ct-empty">No employees classified as ' + esc(CAT_LABELS[category] || category) + '. Use "Classify Staff".</div>';
      return;
    }
    box.innerHTML = items.map(function (u) {
      var idStr = String(u.id);
      var chk = selected.indexOf(idStr) !== -1 ? ' checked' : '';
      return '<label class="pct-ct-opt">' +
        '<input type="checkbox" value="' + esc(idStr) + '"' + chk + ' />' +
        '<span>' + esc(u.name) + (u.role ? ' <span class="pct-ct-spec">(' + esc(u.role) + ')</span>' : '') + '</span>' +
      '</label>';
    }).join('');

    box.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var cur = parseIds(hiddenInput.value);
        var idx = cur.indexOf(cb.value);
        if (cb.checked && idx === -1) cur.push(cb.value);
        if (!cb.checked && idx !== -1) cur.splice(idx, 1);
        hiddenInput.value = cur.join(', ');
        picker.dataset.syncedVal = hiddenInput.value;
        hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
        hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        updateMultiLabel(picker, hiddenInput, placeholder);
      });
    });
  }

  function mountMultiStaff(wrap, hiddenInput, labelEl, newLabel, placeholder, category, forceRebuild) {
    if (labelEl && labelEl.textContent !== newLabel) labelEl.textContent = newLabel;
    var picker = wrap.querySelector('.pct-staff-multi');
    var selected = parseIds(hiddenInput.value);
    var sig = listSignature(byCategory(category, selected));

    if (picker) {
      if (forceRebuild || picker.dataset.optSig !== sig || picker.dataset.syncedVal !== hiddenInput.value) {
        picker.dataset.optSig = sig;
        picker.dataset.syncedVal = hiddenInput.value;
        var f = picker.querySelector('.pct-ct-filter');
        renderMultiOptions(picker, hiddenInput, placeholder, category, f ? f.value : '');
        updateMultiLabel(picker, hiddenInput, placeholder);
      }
      return;
    }

    hiddenInput.style.display = 'none';
    picker = document.createElement('div');
    picker.className = 'pct-ct-picker pct-staff-multi';
    picker.dataset.category = category;
    picker.dataset.optSig = sig;
    picker.dataset.syncedVal = hiddenInput.value;
    picker.innerHTML =
      '<button type="button" class="pct-ct-trigger placeholder">' + esc(placeholder) + '</button>' +
      '<div class="pct-ct-menu">' +
        '<input type="text" class="pct-ct-filter" placeholder="Search employee..." />' +
        '<div class="pct-ct-list"></div>' +
      '</div>';
    wrap.appendChild(picker);

    var trigger = picker.querySelector('.pct-ct-trigger');
    var filterInput = picker.querySelector('.pct-ct-filter');

    trigger.addEventListener('click', async function (e) {
      e.stopPropagation();
      var willOpen = !picker.classList.contains('open');
      document.querySelectorAll('.pct-ct-picker.open').forEach(function (p) { p.classList.remove('open'); });
      picker.classList.toggle('open', willOpen);
      if (willOpen) {
        await fetchStaff(true);
        picker.dataset.optSig = listSignature(byCategory(category, parseIds(hiddenInput.value)));
        renderMultiOptions(picker, hiddenInput, placeholder, category, filterInput.value);
        updateMultiLabel(picker, hiddenInput, placeholder);
        filterInput.focus();
      }
    });

    picker.querySelector('.pct-ct-menu').addEventListener('click', function (e) { e.stopPropagation(); });
    filterInput.addEventListener('input', function () {
      renderMultiOptions(picker, hiddenInput, placeholder, category, filterInput.value);
    });

    renderMultiOptions(picker, hiddenInput, placeholder, category, '');
    updateMultiLabel(picker, hiddenInput, placeholder);
  }

  async function openClassifyModal() {
    injectClassifyStyles();
    var m = document.getElementById('pctStaffClassifyModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'pctStaffClassifyModal';
      m.className = 'pct-sc-backdrop';
      m.innerHTML =
        '<div class="pct-sc-modal">' +
          '<div class="pct-sc-head">' +
            '<div><h3>Staff Classification</h3><div style="font-size:12px;color:#64748b;">Check all roles that apply to each employee (uncheck all for General / Admin)</div></div>' +
            '<button type="button" id="pctScCloseX" style="border:0;background:none;font-size:22px;cursor:pointer;color:#64748b;">&times;</button>' +
          '</div>' +
          '<div class="pct-sc-body">' +
            '<table class="pct-sc-table"><thead><tr><th>ID</th><th>Employee</th><th>Role</th><th>Classifications (Multi-select)</th></tr></thead>' +
            '<tbody id="pctScBody"></tbody></table>' +
          '</div>' +
          '<div class="pct-sc-foot">' +
            '<span style="font-size:12px;color:#64748b;">Changes are saved automatically.</span>' +
            '<button type="button" id="pctScDone" class="btn btn-primary" style="padding:8px 16px;">Done</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(m);
      var closeFn = function () { m.classList.remove('open'); mountAllStaffSelectors(true, true); };
      document.getElementById('pctScCloseX').addEventListener('click', closeFn);
      document.getElementById('pctScDone').addEventListener('click', closeFn);
      m.addEventListener('click', function (e) { if (e.target === m) closeFn(); });
    }

    var tbody = document.getElementById('pctScBody');
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:18px;">Loading employees...</td></tr>';
    window.pctSyncScopeCheckboxes('pctQeNotes', 'pctQeScopeOpts');
      m.classList.add('open');

    await fetchStaff(true);
    if (!staffList.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:18px;">No employees found.</td></tr>';
      return;
    }

    var opts = [
      { key: 'technician', label: 'Technician' },
      { key: 'installation_operator', label: 'Installer' },
      { key: 'transport', label: 'Transport' }
    ];

    tbody.innerHTML = staffList.map(function (u) {
      var cats = getCategories(u);
      var pills = opts.map(function (o) {
        var has = cats.indexOf(o.key) !== -1;
        return '<label class="pct-sc-pill' + (has ? ' checked' : '') + '">' +
          '<input type="checkbox" class="pct-sc-chk" data-staff-id="' + esc(u.id) + '" value="' + esc(o.key) + '"' + (has ? ' checked' : '') + ' />' +
          '<span>' + esc(o.label) + '</span>' +
        '</label>';
      }).join('');

      return '<tr>' +
        '<td>#' + esc(u.id) + '</td>' +
        '<td><strong>' + esc(u.name) + '</strong></td>' +
        '<td>' + esc(u.role || '-') + '</td>' +
        '<td><div class="pct-sc-checks" data-row-id="' + esc(u.id) + '">' + pills +
          '<span class="pct-sc-status" id="pctScSt-' + esc(u.id) + '"></span></div></td>' +
      '</tr>';
    }).join('');

    tbody.querySelectorAll('.pct-sc-chk').forEach(function (chk) {
      chk.addEventListener('change', async function () {
        var id = chk.getAttribute('data-staff-id');
        var pill = chk.closest('.pct-sc-pill');
        if (pill) pill.classList.toggle('checked', chk.checked);

        var rowBox = tbody.querySelector('.pct-sc-checks[data-row-id="' + id + '"]');
        var selected = [];
        if (rowBox) {
          rowBox.querySelectorAll('.pct-sc-chk:checked').forEach(function (c) {
            selected.push(c.value);
          });
        }
        if (!selected.length) selected = ['general'];

        var stEl = document.getElementById('pctScSt-' + id);
        if (stEl) { stEl.style.color = '#64748b'; stEl.textContent = 'Saving...'; }

        var res = await fetch('/api/staff-options/' + encodeURIComponent(id) + '/category', {
          method: 'PATCH',
          headers: getAuthHeaders(true),
          credentials: 'include',
          body: JSON.stringify({ staff_categories: selected })
        });
        if (res.ok) {
          var rec = staffList.find(function (x) { return String(x.id) === String(id); });
          if (rec) {
            rec.staff_categories = selected;
            rec.staff_category = selected.join(',');
          }
          if (stEl) { stEl.style.color = '#16a34a'; stEl.textContent = 'Saved'; }
          mountAllStaffSelectors(false, true);
        } else {
          if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = 'Error'; }
        }
      });
    });
  }

  async function mountAllStaffSelectors(forceFetch, forceRebuild) {
    var bar = document.querySelector('.pct-quote-ops-bar');
    if (!bar) return;
    await fetchStaff(Boolean(forceFetch));

    var actionsRow = bar.querySelector('.pct-quote-ops-actions');
    if (actionsRow && !document.getElementById('pctBtnClassifyStaff')) {
      var cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.id = 'pctBtnClassifyStaff';
      cBtn.className = 'btn btn-secondary';
      cBtn.textContent = 'Classify Staff';
      cBtn.addEventListener('click', openClassifyModal);
      actionsRow.appendChild(cBtn);
    }

    var boxes = Array.prototype.slice.call(bar.children);
    boxes.forEach(function (wrap) {
      var lbl = wrap.querySelector('label');
      var inp = wrap.querySelector('input:not([type="checkbox"]):not(.pct-ct-filter)');
      if (!lbl || !inp || inp.id === 'pctTranspCont') return;
      var txt = (lbl.textContent || '').trim();
      if (/^Technician/i.test(txt)) {
        mountSingleStaff(wrap, inp, lbl, 'Technician', '-- Select Technician --', 'technician', forceRebuild);
      } else if (/^Installation Operators/i.test(txt)) {
        mountMultiStaff(wrap, inp, lbl, 'Installation Operators', '-- Select Operators --', 'installation_operator', forceRebuild);
      } else if (/^Transport Employees/i.test(txt)) {
        mountMultiStaff(wrap, inp, lbl, 'Transport Employees', '-- Select Employees --', 'transport', forceRebuild);
      }
    });
  }

  var ts = null;
  function scheduleStaff(mutations) {
    if (mutations && mutations.length) {
      var onlyInternal = mutations.every(function (m) {
        var t = m.target;
        return t && t.closest && (t.closest('.pct-staff-single') || t.closest('.pct-ct-picker') || t.closest('.pct-sc-backdrop'));
      });
      if (onlyInternal) return;
    }
    if (ts) return;
    ts = setTimeout(function () {
      ts = null;
      mountAllStaffSelectors(false, false);
    }, 180);
  }

  document.addEventListener('DOMContentLoaded', function () {
    scheduleStaff();
    if (document.body) {
      new MutationObserver(scheduleStaff).observe(document.body, { childList: true, subtree: true });
    }
  });
  scheduleStaff();
})();

/* PCT_SIGNATURE_PAD_FIX */
(function () {
  window.__pctPendingSignature = '';
  var activeTargetQuoteId = null;

  function injectSigStyles() {
    if (document.getElementById('pctSigPadCss')) return;
    var st = document.createElement('style');
    st.id = 'pctSigPadCss';
    st.textContent =
      '.pct-sig-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.65);display:none;align-items:center;justify-content:center;z-index:10000;padding:14px;}' +
      '.pct-sig-backdrop.open{display:flex;}' +
      '.pct-sig-modal{background:#fff;color:#0f172a;border-radius:14px;width:100%;max-width:560px;box-shadow:0 24px 48px rgba(15,23,42,.3);overflow:hidden;}' +
      '.pct-sig-head{display:flex;justify-content:space-between;align-items:center;padding:15px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;}' +
      '.pct-sig-head h3{margin:0;font-size:17px;color:#003b6f;}' +
      '.pct-sig-body{padding:16px 18px;}' +
      '.pct-sig-body label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:5px;}' +
      '.pct-sig-input{width:100%;box-sizing:border-box;height:38px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:12px;}' +
      '.pct-sig-pad-wrap{border:2px dashed #94a3b8;border-radius:10px;background:#ffffff;position:relative;overflow:hidden;}' +
      '.pct-sig-canvas{display:block;width:100%;height:210px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:crosshair;}' +
      '.pct-sig-hint{font-size:11px;color:#64748b;margin-top:6px;text-align:center;}' +
      '.pct-sig-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 18px;background:#f8fafc;border-top:1px solid #e2e8f0;flex-wrap:wrap;}' +
      '.pct-sig-preview{display:inline-flex;align-items:center;gap:8px;padding:4px 10px;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;color:#166534;font-weight:600;}' +
      '.pct-sig-preview img{height:30px;max-width:110px;object-fit:contain;border-right:1px solid #e2e8f0;padding-right:8px;}';
    document.head.appendChild(st);
  }

  function findSignedByInput() {
    var bar = document.querySelector('.pct-quote-ops-bar');
    if (!bar) return null;
    var labels = bar.querySelectorAll('label');
    for (var i = 0; i < labels.length; i++) {
      if (/^Signed By/i.test((labels[i].textContent || '').trim())) {
        return labels[i].parentElement ? labels[i].parentElement.querySelector('input') : null;
      }
    }
    return null;
  }

  function renderPreviewBadge() {
    var actionsRow = document.querySelector('.pct-quote-ops-actions');
    if (!actionsRow) return;
    var badge = document.getElementById('pctSigPreviewBadge');
    if (!window.__pctPendingSignature) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'pctSigPreviewBadge';
      badge.className = 'pct-sig-preview';
      actionsRow.appendChild(badge);
    }
    badge.innerHTML =
      '<img src="' + window.__pctPendingSignature + '" alt="Signature" />' +
      '<span>Signed</span>' +
      '<button type="button" id="pctSigClearDraft" style="border:0;background:none;color:#dc2626;font-weight:700;cursor:pointer;padding:0 4px;">&times;</button>';
    document.getElementById('pctSigClearDraft').addEventListener('click', function () {
      window.__pctPendingSignature = '';
      renderPreviewBadge();
    });
  }

  function ensureSigModal() {
    injectSigStyles();
    var m = document.getElementById('pctSigPadModal');
    if (m) return m;

    m = document.createElement('div');
    m.id = 'pctSigPadModal';
    m.className = 'pct-sig-backdrop';
    m.innerHTML =
      '<div class="pct-sig-modal">' +
        '<div class="pct-sig-head">' +
          '<div><h3>Document Signature</h3><div style="font-size:12px;color:#64748b;">Sign with finger, stylus, or mouse</div></div>' +
          '<button type="button" id="pctSigCloseX" style="border:0;background:none;font-size:22px;cursor:pointer;color:#64748b;">&times;</button>' +
        '</div>' +
        '<div class="pct-sig-body">' +
          '<label for="pctSigSignerInput">Signer Name</label>' +
          '<input type="text" id="pctSigSignerInput" class="pct-sig-input" placeholder="Full name of signer" />' +
          '<label>Signature *</label>' +
          '<div class="pct-sig-pad-wrap"><canvas id="pctSigCanvas" class="pct-sig-canvas"></canvas></div>' +
          '<div class="pct-sig-hint">Draw your signature inside the box above</div>' +
        '</div>' +
        '<div class="pct-sig-foot">' +
          '<button type="button" id="pctSigClearBtn" class="btn btn-secondary">Clear</button>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="pctSigCancelBtn" class="btn btn-secondary">Cancel</button>' +
            '<button type="button" id="pctSigSaveBtn" class="btn btn-primary">Save Signature</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);

    var canvas = document.getElementById('pctSigCanvas');
    var ctx = canvas.getContext('2d');
    var drawing = false;
    var hasInk = false;

    function setupCanvas() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(280, Math.round(rect.width * dpr));
      canvas.height = Math.max(180, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      hasInk = false;
    }

    function getPos(e) {
      var rect = canvas.getBoundingClientRect();
      var pt = (e.touches && e.touches[0]) ? e.touches[0] : e;
      return { x: pt.clientX - rect.left, y: pt.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      drawing = true;
      hasInk = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      var p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 0.1, p.y + 0.1);
      ctx.stroke();
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      e.preventDefault();
      var p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });

    function stopDraw(e) {
      if (!drawing) return;
      e.preventDefault();
      drawing = false;
      ctx.closePath();
    }
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
    canvas.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

    m._resetPad = setupCanvas;

    var closeFn = function () { m.classList.remove('open'); activeTargetQuoteId = null; };
    document.getElementById('pctSigCloseX').addEventListener('click', closeFn);
    document.getElementById('pctSigCancelBtn').addEventListener('click', closeFn);
    document.getElementById('pctSigClearBtn').addEventListener('click', setupCanvas);
    m.addEventListener('click', function (e) { if (e.target === m) closeFn(); });

    document.getElementById('pctSigSaveBtn').addEventListener('click', async function () {
      if (!hasInk) {
        alert('Please draw your signature first.');
        return;
      }
      var dataUrl = canvas.toDataURL('image/png');
      var signerName = document.getElementById('pctSigSignerInput').value.trim();

      if (activeTargetQuoteId) {
        var h = { 'Content-Type': 'application/json' };
        var tok = sessionStorage.getItem('token') || localStorage.getItem('token');
        if (tok) h['Authorization'] = 'Bearer ' + tok;
        var res = await fetch('/api/quotations/' + encodeURIComponent(activeTargetQuoteId) + '/signature', {
          method: 'POST',
          headers: h,
          credentials: 'include',
          body: JSON.stringify({ signature_image: dataUrl, signed_by: signerName || null })
        });
        if (!res.ok) {
          alert('Error saving signature.');
          return;
        }
        closeFn();
        alert('Signature saved to quotation.');
        return;
      }

      window.__pctPendingSignature = dataUrl;
      var formSignedBy = findSignedByInput();
      if (formSignedBy && signerName) {
        formSignedBy.value = signerName;
        formSignedBy.dispatchEvent(new Event('input', { bubbles: true }));
        formSignedBy.dispatchEvent(new Event('change', { bubbles: true }));
      }
      renderPreviewBadge();
      closeFn();
    });

    return m;
  }

  window.openPctSignatureModal = function (quoteId, existingSigner) {
    activeTargetQuoteId = quoteId || null;
    var m = ensureSigModal();
    var formSignedBy = findSignedByInput();
    document.getElementById('pctSigSignerInput').value = existingSigner || (formSignedBy ? formSignedBy.value : '') || '';
    m.classList.add('open');
    requestAnimationFrame(function () { m._resetPad(); });
  };

  if (!window.__pctSigFetchWrapped) {
    window.__pctSigFetchWrapped = true;
    var origFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      try {
        var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        var method = String((init && init.method) || 'GET').toUpperCase();
        if (/\/api\/quotations(\/\d+)?(\?|$)/.test(url) && (method === 'POST' || method === 'PUT') && init && typeof init.body === 'string' && window.__pctPendingSignature) {
          var parsed = JSON.parse(init.body);
          parsed.signature_image = window.__pctPendingSignature;
          var sb = findSignedByInput();
          if (sb && sb.value.trim() && !parsed.signed_by) parsed.signed_by = sb.value.trim();
          init = Object.assign({}, init, { body: JSON.stringify(parsed) });
          var resp = await origFetch(input, init);
          if (resp.ok) {
            window.__pctPendingSignature = '';
            renderPreviewBadge();
          }
          return resp;
        }
      } catch (_) {}
      return origFetch(input, init);
    };
  }

  function bindSignButton() {
    var btn = document.getElementById('pctBtnSignDoc');
    if (!btn || btn.dataset.sigPadBound === '1') return;
    var clone = btn.cloneNode(true);
    clone.dataset.sigPadBound = '1';
    btn.parentNode.replaceChild(clone, btn);
    clone.addEventListener('click', function () {
      window.openPctSignatureModal(null, '');
    });
    renderPreviewBadge();
  }

  var tSig = null;
  function scheduleSig() {
    if (tSig) return;
    tSig = setTimeout(function () { tSig = null; bindSignButton(); }, 180);
  }
  document.addEventListener('DOMContentLoaded', function () {
    scheduleSig();
    if (document.body) new MutationObserver(scheduleSig).observe(document.body, { childList: true, subtree: true });
  });
  scheduleSig();
})();

/* PCT_ROW_SIGN_BTN */
(function () {
  function injectRowSignButtons() {
    var links = document.querySelectorAll('a[href^="/api/quotations/"][href$="/pdf"]');
    links.forEach(function (a) {
      if (a.dataset.pctRowSignAdded === '1') return;
      var m = (a.getAttribute('href') || '').match(/\/api\/quotations\/(\d+)\/pdf$/);
      if (!m) return;
      a.dataset.pctRowSignAdded = '1';
      var qId = m[1];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pct-ops-btn pct-ops-btn-outline';
      btn.style.cssText = 'padding:5px 9px;margin-left:4px;cursor:pointer;';
      btn.textContent = 'Sign';
      btn.addEventListener('click', function () {
        if (typeof window.openPctSignatureModal === 'function') {
          window.openPctSignatureModal(qId, '');
        }
      });
      a.parentNode.insertBefore(btn, a.nextSibling);
    });
  }

  var t = null;
  function sched() {
    if (t) return;
    t = setTimeout(function () { t = null; injectRowSignButtons(); }, 200);
  }
  document.addEventListener('DOMContentLoaded', function () {
    sched();
    if (document.body) new MutationObserver(sched).observe(document.body, { childList: true, subtree: true });
  });
  sched();
})();

/* PCT_DISPATCH_AUTOFILL_FROM_QUOTE */
(function () {
  var crewCache = {};

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function getHeaders() {
    var h = {};
    var tok = sessionStorage.getItem('token') || localStorage.getItem('token');
    if (tok) h['Authorization'] = 'Bearer ' + tok;
    return h;
  }

  function injectDispatchCrewCss() {
    if (document.getElementById('pctDispatchCrewCss')) return;
    var st = document.createElement('style');
    st.id = 'pctDispatchCrewCss';
    st.textContent =
      '.pct-dq-box{' +
        'grid-column:1 / -1;width:100%;box-sizing:border-box;' +
        'margin-top:12px;padding:12px 14px;border-radius:8px;' +
        'background:#f8fafc;border:1px solid #cbd5e1;' +
      '}' +
      '.pct-dq-title{' +
        'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;' +
        'color:#003b6f;margin:0 0 8px;' +
      '}' +
      '.pct-dq-grid{' +
        'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;' +
      '}' +
      '@media(max-width:720px){.pct-dq-grid{grid-template-columns:1fr;}}' +
      '.pct-dq-fld label{display:block;font-size:11px;font-weight:600;color:#475569;margin-bottom:4px;}' +
      '.pct-dq-val{' +
        'min-height:36px;padding:7px 10px;border-radius:6px;background:#eef2f6;' +
        'border:1px solid #cbd5e1;color:#0f172a;font-size:13px;font-weight:600;' +
        'display:flex;align-items:center;flex-wrap:wrap;gap:6px;' +
      '}' +
      '.pct-dq-empty{color:#64748b;font-weight:400;}';
    document.head.appendChild(st);
  }

  function findSelectByLabel(root, labelRegex) {
    var labels = root.querySelectorAll('label');
    for (var i = 0; i < labels.length; i++) {
      var txt = (labels[i].textContent || '').trim();
      if (!labelRegex.test(txt)) continue;
      var forId = labels[i].getAttribute('for');
      if (forId) {
        var byFor = document.getElementById(forId);
        if (byFor && byFor.tagName === 'SELECT') return byFor;
      }
      var p = labels[i].parentElement;
      if (p) {
        var s = p.querySelector('select');
        if (s) return s;
      }
      var sib = labels[i].nextElementSibling;
      if (sib && sib.tagName === 'SELECT') return sib;
    }
    return null;
  }

  function findSelectByOption(root, optRegex) {
    var sels = root.querySelectorAll('select');
    for (var i = 0; i < sels.length; i++) {
      var first = sels[i].options && sels[i].options[0];
      if (first && optRegex.test(first.textContent || '')) return sels[i];
    }
    return null;
  }

  function getDispatchContext() {
    var qSel = findSelectByLabel(document, /Linked Quotation/i);
    if (!qSel) return null;

    var root = qSel.closest('form') || document;
    if (root !== document) {
      var hasDriver = findSelectByLabel(root, /Delivery Driver|Transporter/i) || findSelectByOption(root, /Assign Driver/i);
      if (!hasDriver) root = document;
    }

    var driverSel = findSelectByLabel(root, /Delivery Driver|Transporter/i) || findSelectByOption(root, /Assign Driver/i);
    var techSel = findSelectByLabel(root, /Installing Technician|Operator/i) || findSelectByOption(root, /Assign Installer/i);
    return { root: root, qSel: qSel, driverSel: driverSel, techSel: techSel };
  }

  function selectMatchingOption(sel, staffObj) {
    if (!sel || !staffObj || !sel.options || sel.options.length <= 1) return false;
    var idStr = String(staffObj.id || '').trim();
    var targetName = norm(staffObj.name);
    var words = targetName.split(' ').filter(function (w) { return w.length >= 2; });
    var opts = Array.prototype.slice.call(sel.options);
    var match = null;

    if (idStr) {
      match = opts.find(function (o) { return String(o.value).trim() === idStr; });
    }
    if (!match && targetName) {
      match = opts.find(function (o) { return norm(o.textContent).indexOf(targetName) !== -1; });
    }
    if (!match && words.length >= 2) {
      match = opts.find(function (o) {
        var txt = norm(o.textContent);
        return txt.indexOf(words[0]) !== -1 && txt.indexOf(words[words.length - 1]) !== -1;
      });
    }
    if (match) {
      if (sel.value !== match.value) {
        sel.value = match.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
    return false;
  }

  function ensureCrewSummaryBox(driverSel, techSel) {
    injectDispatchCrewCss();
    var existing = document.getElementById('pctDispatchQuoteCrewBox');
    if (existing && document.body.contains(existing)) return existing;

    var ref = driverSel || techSel;
    if (!ref || !ref.parentElement || !ref.parentElement.parentElement) return null;
    var container = ref.parentElement.parentElement;

    var box = document.createElement('div');
    box.id = 'pctDispatchQuoteCrewBox';
    box.className = 'pct-dq-box';
    container.appendChild(box);
    return box;
  }

  function renderCrewSummary(box, data) {
    if (!box) return;
    box.innerHTML = '';
    if (box.style) box.style.display = 'none';
  }

  function applyCrewToForm(data) {
    var ctx = getDispatchContext();
    if (!ctx) return;

    var primaryDriver = (data.transport_employees && data.transport_employees[0]) || null;
    if (primaryDriver && ctx.driverSel && ctx.driverSel.dataset.pctUserTouched !== '1') {
      selectMatchingOption(ctx.driverSel, primaryDriver);
    }

    var primaryTech = data.technician || (data.installation_operators && data.installation_operators[0]) || null;
    if (primaryTech && ctx.techSel && ctx.techSel.dataset.pctUserTouched !== '1') {
      selectMatchingOption(ctx.techSel, primaryTech);
    }

    var box = ensureCrewSummaryBox(ctx.driverSel, ctx.techSel);
    renderCrewSummary(box, data);
  }

  async function syncDispatchFromQuotation(qSel, force) {
    var mId = String((qSel && qSel.value) || '').match(/\d+/);
    if (!mId) return;
    var qId = mId[0];

    if (!force && crewCache[qId] && qSel.dataset.pctCrewSyncedId === qId) {
      applyCrewToForm(crewCache[qId]);
      return;
    }
    qSel.dataset.pctCrewSyncedId = qId;

    try {
      var res = await fetch('/api/quotations/' + encodeURIComponent(qId) + '/dispatch-crew', {
        headers: getHeaders(),
        credentials: 'include'
      });
      if (!res.ok) return;
      var data = await res.json();
      crewCache[qId] = data;

      applyCrewToForm(data);
      setTimeout(function () { applyCrewToForm(data); }, 300);
      setTimeout(function () { applyCrewToForm(data); }, 800);
    } catch (e) {}
  }

  function bindDispatchAutoFill() {
    var ctx = getDispatchContext();
    if (!ctx) return;

    [ctx.driverSel, ctx.techSel].forEach(function (s) {
      if (s && s.dataset.pctTouchBound !== '1') {
        s.dataset.pctTouchBound = '1';
        s.addEventListener('change', function (ev) {
          if (ev.isTrusted) s.dataset.pctUserTouched = '1';
        });
      }
    });

    if (ctx.qSel.dataset.pctDispatchBound !== '1') {
      ctx.qSel.dataset.pctDispatchBound = '1';
      ctx.qSel.addEventListener('change', function () {
        if (ctx.driverSel) ctx.driverSel.dataset.pctUserTouched = '';
        if (ctx.techSel) ctx.techSel.dataset.pctUserTouched = '';
        syncDispatchFromQuotation(ctx.qSel, true);
      });
    }

    if (ctx.qSel.value) {
      syncDispatchFromQuotation(ctx.qSel, false);
    }
  }

  var td = null;
  function scheduleDispatch(mutations) {
    if (mutations && mutations.length) {
      var onlyOwn = mutations.every(function (m) {
        return m.target && m.target.closest && m.target.closest('#pctDispatchQuoteCrewBox');
      });
      if (onlyOwn) return;
    }
    if (td) return;
    td = setTimeout(function () {
      td = null;
      bindDispatchAutoFill();
    }, 180);
  }

  document.addEventListener('DOMContentLoaded', function () {
    scheduleDispatch();
    if (document.body) {
      new MutationObserver(scheduleDispatch).observe(document.body, { childList: true, subtree: true });
    }
  });
  scheduleDispatch();
})();

/* PCT_QUOTATION_CRUD_UI */
(function () {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getHeaders(withJson) {
    var h = {};
    if (withJson) h['Content-Type'] = 'application/json';
    var tok = sessionStorage.getItem('token') || localStorage.getItem('token');
    if (tok) h['Authorization'] = 'Bearer ' + tok;
    return h;
  }

  function toIdList(val) {
    if (Array.isArray(val)) return val.map(function (v) { return String(v).trim(); }).filter(function (v) { return /^\d+$/.test(v); });
    return String(val || '').replace(/^[\[\{]+|[\]\}]+$/g, '').split(/[\s,]+/)
      .map(function (v) { return v.trim(); }).filter(function (v) { return /^\d+$/.test(v); });
  }

  function getCats(u) {
    if (u && Array.isArray(u.staff_categories) && u.staff_categories.length) {
      return u.staff_categories.map(function (c) { return String(c).toLowerCase(); });
    }
    return String((u && u.staff_category) || 'general').split(',').map(function (c) { return c.trim().toLowerCase(); }).filter(Boolean);
  }

  function injectCrudCss() {
    if (document.getElementById('pctQCrudCss')) return;
    var st = document.createElement('style');
    st.id = 'pctQCrudCss';
    st.textContent =
      '.pct-qlock-tag{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;margin-left:4px;border-radius:6px;background:#f1f5f9;color:#64748b;font-size:11px;font-weight:700;border:1px solid #e2e8f0;vertical-align:middle;}' +
      '.pct-qbtn-edit{padding:5px 9px;margin-left:4px;border-radius:6px;border:1px solid #0284c7;background:#f0f9ff;color:#0369a1;font-size:12px;font-weight:600;cursor:pointer;}' +
      '.pct-qbtn-edit:hover{background:#e0f2fe;}' +
      '.pct-qbtn-del{padding:5px 9px;margin-left:4px;border-radius:6px;border:1px solid #fca5a5;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:600;cursor:pointer;}' +
      '.pct-qbtn-del:hover{background:#fee2e2;}' +
      '.pct-qe-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.65);display:none;align-items:center;justify-content:center;z-index:10010;padding:16px;}' +
      '.pct-qe-backdrop.open{display:flex;}' +
      '.pct-qe-modal{background:#fff;color:#0f172a;border-radius:12px;width:100%;max-width:920px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 48px rgba(15,23,42,.3);overflow:hidden;}' +
      '.pct-qe-head{display:flex;justify-content:space-between;align-items:center;padding:15px 20px;background:#003b6f;color:#fff;}' +
      '.pct-qe-head h3{margin:0;font-size:17px;}' +
      '.pct-qe-body{padding:18px 20px;overflow-y:auto;display:flex;flex-direction:column;gap:14px;}' +
      '.pct-qe-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 14px;}' +
      '@media(max-width:760px){.pct-qe-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}' +
      '@media(max-width:520px){.pct-qe-grid{grid-template-columns:1fr;}}' +
      '.pct-qe-fld label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:4px;}' +
      '.pct-qe-fld input,.pct-qe-fld select,.pct-qe-fld textarea{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;background:#fff;color:#0f172a;}' +
      '.pct-qe-chkbox{border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;max-height:110px;overflow-y:auto;background:#f8fafc;display:flex;flex-direction:column;gap:4px;}' +
      '.pct-qe-chkbox label{display:flex;align-items:center;gap:6px;margin:0;font-size:12px;font-weight:500;cursor:pointer;}' +
      '.pct-qe-chkbox input{width:14px;height:14px;margin:0;}' +
      '.pct-qe-items{width:100%;border-collapse:collapse;font-size:13px;}' +
      '.pct-qe-items th,.pct-qe-items td{padding:6px;border-bottom:1px solid #e2e8f0;text-align:left;}' +
      '.pct-qe-items th{background:#f8fafc;font-size:11px;text-transform:uppercase;color:#475569;}' +
      '.pct-qe-items input,.pct-qe-items select{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;}' +
      '.pct-qe-totals{display:flex;justify-content:flex-end;gap:18px;font-size:13px;padding:8px 10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;}' +
      '.pct-qe-foot{display:flex;justify-content:space-between;align-items:center;padding:12px 20px;background:#f8fafc;border-top:1px solid #e2e8f0;}';
    document.head.appendChild(st);
  }

  function refreshQuotationsView() {
    var nav = document.getElementById('nav-pct-quotations');
    if (nav) {
      nav.click();
    } else {
      window.location.reload();
    }
  }

  function isRowApproved(tr) {
    if (!tr) return false;
    var cells = tr.querySelectorAll('td, span');
    for (var i = 0; i < cells.length; i++) {
      if (/^approved$/i.test((cells[i].textContent || '').trim())) return true;
    }
    return false;
  }

  function buildCheckListHtml(list, selectedIds, cssClass, emptyMsg) {
    if (!list.length) return '<div style="font-size:12px;color:#64748b;">' + esc(emptyMsg) + '</div>';
    return list.map(function (item) {
      var idStr = String(item.id);
      var chk = selectedIds.indexOf(idStr) !== -1 ? ' checked' : '';
      return '<label><input type="checkbox" class="' + cssClass + '" value="' + esc(idStr) + '"' + chk + ' /><span>' + esc(item.name) + '</span></label>';
    }).join('');
  }

  function recalcEditTotals(modal) {
    var sub = 0;
    modal.querySelectorAll('#pctQeItemsBody tr').forEach(function (tr) {
      var q = parseFloat((tr.querySelector('.qe-qty') || {}).value) || 0;
      var p = parseFloat((tr.querySelector('.qe-price') || {}).value) || 0;
      var lt = q * p;
      sub += lt;
      var cell = tr.querySelector('.qe-line-total');
      if (cell) cell.textContent = '$' + lt.toFixed(2);
    });
    var rate = 0;
    var tax = sub * (rate / 100);
    var tot = sub + tax;
    var elSub = modal.querySelector('#pctQeSubVal');
    
    var elTot = modal.querySelector('#pctQeTotVal');
    if (elSub) elSub.textContent = '$' + sub.toFixed(2);
    if (elTax) elTax.textContent = '$' + tax.toFixed(2);
    if (elTot) elTot.textContent = '$' + tot.toFixed(2);
  }

  function addEditItemRow(modal, it) {
    var tbody = modal.querySelector('#pctQeItemsBody');
    var tr = document.createElement('tr');
    tr.dataset.equipmentId = (it && it.equipment_id) ? String(it.equipment_id) : '';
    tr.dataset.inventoryId = (it && it.inventory_id) ? String(it.inventory_id) : '';
    var types = ['Equipment Rental', 'Protective Coating', 'Installation / Labor', 'Transport / Rigging', 'Parts / Supplies', 'Service'];
    var curType = (it && it.item_type) ? String(it.item_type) : 'Equipment Rental';
    if (types.indexOf(curType) === -1) types.unshift(curType);
    var typeOpts = types.map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === curType ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');

    tr.innerHTML =
      '<td style="width:170px;"><select class="qe-type">' + typeOpts + '</select></td>' +
      '<td><input type="text" class="qe-desc" value="' + esc((it && it.description) || '') + '" placeholder="Description / Scope" /></td>' +
      '<td style="width:85px;"><input type="number" step="0.01" class="qe-qty" value="' + esc(it && it.quantity != null ? it.quantity : 1) + '" /></td>' +
      '<td style="width:110px;"><input type="number" step="0.01" class="qe-price" value="' + esc(it && it.unit_price != null ? it.unit_price : 0) + '" /></td>' +
      '<td class="qe-line-total" style="width:95px;font-weight:700;text-align:right;">$0.00</td>' +
      '<td style="width:38px;text-align:center;"><button type="button" class="qe-rm" style="border:1px solid #fca5a5;background:#fef2f2;color:#dc2626;border-radius:6px;padding:3px 8px;cursor:pointer;">&times;</button></td>';
    tbody.appendChild(tr);

    tr.querySelector('.qe-qty').addEventListener('input', function () { recalcEditTotals(modal); });
    tr.querySelector('.qe-price').addEventListener('input', function () { recalcEditTotals(modal); });
    tr.querySelector('.qe-rm').addEventListener('click', function () { tr.remove(); recalcEditTotals(modal); });
    recalcEditTotals(modal);
  }

  async function openEditQuotationModal(qId) {
    injectCrudCss();
    var m = document.getElementById('pctQuotationEditModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'pctQuotationEditModal';
      m.className = 'pct-qe-backdrop';
      m.innerHTML =
        '<div class="pct-qe-modal">' +
          '<div class="pct-qe-head">' +
            '<h3 id="pctQeTitle">Edit Quotation</h3>' +
            '<button type="button" id="pctQeCloseX" style="border:0;background:none;color:#fff;font-size:22px;cursor:pointer;">&times;</button>' +
          '</div>' +
          '<form id="pctQeForm" style="display:flex;flex-direction:column;min-height:0;flex:1;">' +
            '<input type="hidden" id="pctQeId" />' +
            '<div class="pct-qe-body">' +
              '<div class="pct-qe-grid">' +
                '<div class="pct-qe-fld"><label>Service Category</label><input id="pctQeService" required /></div>' +
                '<div class="pct-qe-fld"><label>Valid Until</label><input id="pctQeValid" type="date" /></div>' +
                
                '<div class="pct-qe-fld"><label>Payment Terms</label><input id="pctQeTerms" /></div>' +
                '<div class="pct-qe-fld"><label>Accounting Quote #</label><input id="pctQeAccQuote" /></div>' +
                '<div class="pct-qe-fld"><label>Status</label>' +
                  '<select id="pctQeStatus">' +
                    '<option value="Draft">Draft</option>' +
                    '<option value="Sent">Sent</option>' +
                    '<option value="Rejected">Rejected</option>' +
                    '<option value="Approved">Approved (Locks Edit/Delete)</option>' +
                  '</select></div>' +
                '<div class="pct-qe-fld"><label>Technician</label><select id="pctQeTech"></select></div>' +
                '<div class="pct-qe-fld"><label>Signed By</label><input id="pctQeSignedBy" placeholder="Signer name" /></div>' +
                '<div class="pct-qe-fld"><label>Transport Contractors</label><div id="pctQeContBox" class="pct-qe-chkbox"></div></div>' +
                '<div class="pct-qe-fld"><label>Installation Operators</label><div id="pctQeInstBox" class="pct-qe-chkbox"></div></div>' +
                '<div class="pct-qe-fld" style="grid-column:span 2;"><label>Transport Employees</label><div id="pctQeTranspBox" class="pct-qe-chkbox"></div></div>' +
              '</div>' +
              '<div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
                  '<strong style="font-size:13px;color:#003b6f;">Proposal Line Items</strong>' +
                  '<button type="button" id="pctQeAddItem" class="btn btn-secondary" style="padding:5px 10px;font-size:12px;">+ Add Line Item</button>' +
                '</div>' +
                '<table class="pct-qe-items"><thead><tr><th>Type</th><th>Description</th><th>Qty</th><th>Unit Rate</th><th style="text-align:right;">Total</th><th></th></tr></thead>' +
                '<tbody id="pctQeItemsBody"></tbody></table>' +
              '</div>' +
              '<div class="pct-qe-totals">' +
                '<span>Subtotal: <strong id="pctQeSubVal">$0.00</strong></span>' +
                '<span style="color:#003b6f;">TOTAL: <strong id="pctQeTotVal">$0.00</strong></span>' +
              '</div>' +
              '<div class="pct-qe-fld"><label>Scope of Work / Technical Notes</label>' + '<div id="pctQeScopeOpts" style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 8px 0;">' + "<label style=\"display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;\"><input type=\"checkbox\" data-scope-opt=\"Includes installation\" onchange=\"window.pctToggleScopeOption('pctQeNotes', 'Includes installation', this.checked)\" style=\"margin:0;cursor:pointer;\" /><span>Includes installation</span></label>" + "<label style=\"display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;\"><input type=\"checkbox\" data-scope-opt=\"Includes transportation\" onchange=\"window.pctToggleScopeOption('pctQeNotes', 'Includes transportation', this.checked)\" style=\"margin:0;cursor:pointer;\" /><span>Includes transportation</span></label>" + "<label style=\"display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;\"><input type=\"checkbox\" data-scope-opt=\"Includes water pump\" onchange=\"window.pctToggleScopeOption('pctQeNotes', 'Includes water pump', this.checked)\" style=\"margin:0;cursor:pointer;\" /><span>Includes water pump</span></label>" + "<label style=\"display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12.5px;font-weight:600;color:#0f172a;cursor:pointer;user-select:none;\"><input type=\"checkbox\" data-scope-opt=\"Includes transformer\" onchange=\"window.pctToggleScopeOption('pctQeNotes', 'Includes transformer', this.checked)\" style=\"margin:0;cursor:pointer;\" /><span>Includes transformer</span></label>" + '</div>' + '<textarea id="pctQeNotes" rows="3" oninput="window.pctSyncScopeCheckboxes(\'pctQeNotes\', \'pctQeScopeOpts\')"></textarea></div>' +
            '</div>' +
            '<div class="pct-qe-foot">' +
              '<span style="font-size:12px;color:#64748b;">Approved quotations are permanently locked for audit traceability.</span>' +
              '<div style="display:flex;gap:8px;">' +
                '<button type="button" id="pctQeCancel" class="btn btn-secondary">Cancel</button>' +
                '<button type="submit" id="pctQeSave" class="btn btn-primary">Save Changes</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>';
      document.body.appendChild(m);

      var closeFn = function () { m.classList.remove('open'); };
      document.getElementById('pctQeCloseX').addEventListener('click', closeFn);
      document.getElementById('pctQeCancel').addEventListener('click', closeFn);
      m.addEventListener('click', function (e) { if (e.target === m) closeFn(); });
      document.getElementById('pctQeAddItem').addEventListener('click', function () { addEditItemRow(m, null); });

      document.getElementById('pctQeForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        var id = document.getElementById('pctQeId').value;
        var newStatus = document.getElementById('pctQeStatus').value;
        if (newStatus === 'Approved' && !confirm('Setting status to Approved will lock this quotation from future edits or deletion. Continue?')) {
          return;
        }

        var items = [];
        m.querySelectorAll('#pctQeItemsBody tr').forEach(function (tr) {
          items.push({
            item_type: tr.querySelector('.qe-type').value,
            description: tr.querySelector('.qe-desc').value.trim(),
            quantity: parseFloat(tr.querySelector('.qe-qty').value) || 0,
            unit_price: parseFloat(tr.querySelector('.qe-price').value) || 0,
            equipment_id: tr.dataset.equipmentId ? parseInt(tr.dataset.equipmentId, 10) : null,
            inventory_id: tr.dataset.inventoryId ? parseInt(tr.dataset.inventoryId, 10) : null
          });
        });

        var collectChecked = function (cls) {
          var out = [];
          m.querySelectorAll('.' + cls + ':checked').forEach(function (c) { out.push(parseInt(c.value, 10)); });
          return out;
        };

        var payload = {
          service_type: document.getElementById('pctQeService').value.trim(),
          valid_until: document.getElementById('pctQeValid').value || null,
          payment_terms: document.getElementById('pctQeTerms').value.trim(),
          approved_accounting_quote: document.getElementById('pctQeAccQuote').value.trim(),
          status: newStatus,
          technician_id: document.getElementById('pctQeTech').value || null,
          signed_by: document.getElementById('pctQeSignedBy').value.trim() || null,
          installation_operator_ids: collectChecked('qe-inst-chk'),
          transport_employee_ids: collectChecked('qe-transp-chk'),
          transport_contractor_ids: collectChecked('qe-cont-chk'),
          notes: document.getElementById('pctQeNotes').value,
          items: items
        };

        var res = await fetch('/api/quotations/' + encodeURIComponent(id), {
          method: 'PUT',
          headers: getHeaders(true),
          credentials: 'include',
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          var err = await res.json().catch(function () { return {}; });
          alert(err.error || ('Error updating quotation (HTTP ' + res.status + ')'));
          return;
        }
        closeFn();
        refreshQuotationsView();
      });
    }

    try {
      var [qRes, sRes, cRes] = await Promise.all([
        fetch('/api/quotations/' + encodeURIComponent(qId) + '/full', { headers: getHeaders(false), credentials: 'include' }),
        fetch('/api/staff-options', { headers: getHeaders(false), credentials: 'include' }),
        fetch('/api/contractors', { headers: getHeaders(false), credentials: 'include' })
      ]);
      if (!qRes.ok) { alert('Could not load quotation #' + qId); return; }
      var q = await qRes.json();
      if (q.is_locked) {
        alert(q.lock_reason || 'Approved quotations cannot be modified.');
        return;
      }
      var staff = sRes.ok ? await sRes.json() : [];
      var contractors = cRes.ok ? await cRes.json() : [];
      if (!Array.isArray(staff)) staff = [];
      if (!Array.isArray(contractors)) contractors = [];

      document.getElementById('pctQeTitle').textContent = 'Edit Quotation #' + (q.quote_number || q.id);
      document.getElementById('pctQeId').value = q.id;
      document.getElementById('pctQeService').value = q.service_type || '';
      document.getElementById('pctQeValid').value = q.valid_until ? String(q.valid_until).slice(0, 10) : '';
      document.getElementById('pctQeTerms').value = q.payment_terms || 'Net 30 Days';
      document.getElementById('pctQeAccQuote').value = q.approved_accounting_quote != null ? q.approved_accounting_quote : '0';
      document.getElementById('pctQeSignedBy').value = q.signed_by || '';
      document.getElementById('pctQeNotes').value = q.notes || '';

      var stSel = document.getElementById('pctQeStatus');
      var curSt = q.status || 'Draft';
      if (!Array.prototype.some.call(stSel.options, function (o) { return o.value === curSt; })) {
        var extraOpt = document.createElement('option');
        extraOpt.value = curSt;
        extraOpt.textContent = curSt;
        stSel.insertBefore(extraOpt, stSel.firstChild);
      }
      stSel.value = curSt;

      var techId = q.technician_id ? String(q.technician_id) : '';
      var techs = staff.filter(function (u) { return getCats(u).indexOf('technician') !== -1 || String(u.id) === techId; });
      var techSel = document.getElementById('pctQeTech');
      techSel.innerHTML = '<option value="">-- Select Technician --</option>' + techs.map(function (u) {
        return '<option value="' + esc(u.id) + '">' + esc(u.name) + '</option>';
      }).join('');
      techSel.value = techId;

      var instSel = toIdList(q.installation_operator_ids);
      var instList = staff.filter(function (u) { return getCats(u).indexOf('installation_operator') !== -1 || instSel.indexOf(String(u.id)) !== -1; });
      document.getElementById('pctQeInstBox').innerHTML = buildCheckListHtml(instList, instSel, 'qe-inst-chk', 'No installers classified');

      var transpSel = toIdList(q.transport_employee_ids);
      var transpList = staff.filter(function (u) { return getCats(u).indexOf('transport') !== -1 || transpSel.indexOf(String(u.id)) !== -1; });
      document.getElementById('pctQeTranspBox').innerHTML = buildCheckListHtml(transpList, transpSel, 'qe-transp-chk', 'No transport staff classified');

      var contSel = toIdList(q.transport_contractor_ids);
      var activeConts = contractors.filter(function (c) { return c.is_active !== false || contSel.indexOf(String(c.id)) !== -1; });
      document.getElementById('pctQeContBox').innerHTML = buildCheckListHtml(activeConts, contSel, 'qe-cont-chk', 'No contractors available');

      var tbody = document.getElementById('pctQeItemsBody');
      tbody.innerHTML = '';
      if (Array.isArray(q.items) && q.items.length) {
        q.items.forEach(function (it) { addEditItemRow(m, it); });
      } else {
        addEditItemRow(m, null);
      }
      recalcEditTotals(m);
      m.classList.add('open');
    } catch (err) {
      alert('Error loading quotation: ' + err.message);
    }
  }

  async function deleteQuotationRow(qId, tr) {
    if (!confirm('Delete Quotation #' + qId + '? This action cannot be undone.')) return;
    var res = await fetch('/api/quotations/' + encodeURIComponent(qId), {
      method: 'DELETE',
      headers: getHeaders(false),
      credentials: 'include'
    });
    if (!res.ok) {
      var err = await res.json().catch(function () { return {}; });
      alert(err.error || ('Could not delete quotation (HTTP ' + res.status + ')'));
      return;
    }
    if (tr) tr.remove();
    refreshQuotationsView();
  }

  function injectQuotationCrudButtons() {
    injectCrudCss();
    var links = document.querySelectorAll('a[href^="/api/quotations/"][href$="/pdf"]');
    links.forEach(function (a) {
      var legacyCell = a.parentElement;
         if (legacyCell) {
           legacyCell.querySelectorAll('button').forEach(function (b) {
             if (!b.classList.contains('pct-qbtn-edit') && /^edit$/i.test((b.textContent || '').trim())) {
               b.style.setProperty('display', 'none', 'important');
             }
           });
         }
         if (a.dataset.pctCrudBound === '1') return;
      var m = (a.getAttribute('href') || '').match(/\/api\/quotations\/(\d+)\/pdf$/);
      if (!m) return;
      a.dataset.pctCrudBound = '1';

      var qId = m[1];
      var tr = a.closest('tr');
      var cell = a.parentElement;
      if (!cell) return;

      if (isRowApproved(tr)) {
        var lockTag = document.createElement('span');
        lockTag.className = 'pct-qlock-tag';
        lockTag.title = 'Approved quotations cannot be edited or deleted';
        lockTag.textContent = '🔒 Locked';
        cell.appendChild(lockTag);
        return;
      }

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'pct-qbtn-edit';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () { openEditQuotationModal(qId); });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'pct-qbtn-del';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function () { deleteQuotationRow(qId, tr); });

      cell.appendChild(editBtn);
      cell.appendChild(delBtn);
    });
  }

  var tc = null;
  function scheduleCrud() {
    if (tc) return;
    tc = setTimeout(function () { tc = null; injectQuotationCrudButtons(); }, 220);
  }
  document.addEventListener('DOMContentLoaded', function () {
    scheduleCrud();
    if (document.body) new MutationObserver(scheduleCrud).observe(document.body, { childList: true, subtree: true });
  });
  scheduleCrud();
})();

/* PCT_DISABLE_QUOTE_SIGNATURE */
(function () {
  window.__pctPendingSignature = '';
  const st = document.createElement('style');
  st.textContent = '#pctBtnSignDoc, #pctBtnContractorModal, #pctBtnEqQr, #pctSignedBy, #pctSigPreviewWrap, #pctSigPreview, label[for="pctSignedBy"] { display: none !important; }';
  document.head.appendChild(st);
  function cleanQuoteSigUi() {
    window.__pctPendingSignature = '';
    const btn = document.getElementById('pctBtnSignDoc');
    if (btn) btn.style.display = 'none';
    const sb = document.getElementById('pctSignedBy');
    if (sb) {
      const wrap = sb.closest('.form-group') || sb.parentElement;
      if (wrap && /signed by/i.test(wrap.textContent || '')) wrap.style.display = 'none';
      else sb.style.display = 'none';
    }
    const prev = document.getElementById('pctSigPreviewWrap') || document.getElementById('pctSigPreview');
    if (prev) prev.style.display = 'none';
  }
  const obs = new MutationObserver(cleanQuoteSigUi);
  if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  else window.addEventListener('DOMContentLoaded', () => {
    cleanQuoteSigUi();
    obs.observe(document.body, { childList: true, subtree: true });
  });
})();


/* PCT_HIDE_STAFF_FROM_QUOTATIONS */
(function () {
  var st = document.createElement('style');
  st.textContent = `
    #pctExtraOpsBar,
    [id*="pctTech"], [id*="pctInstall"], [id*="pctTransp"],
    label[for*="pctTech"], label[for*="pctInstall"], label[for*="pctTransp"] {
      display: none !important;
    }
  `;
  document.head.appendChild(st);

  function hideStaffInQuotationScope() {
    document.querySelectorAll('button, label, div, span').forEach(function (el) {
      if (el.closest('#pctDispatchView, #pctEditIoModal, #pctOrderDetailModal')) return;
      var t = (el.textContent || '').trim();
      if (t === 'Classify Staff' && el.tagName === 'BUTTON') {
        el.style.display = 'none';
      }
      if (el.tagName === 'LABEL' && /^(Technician|Installation Operators|Transport Employees|Transport Contractors)$/i.test(t)) {
        var box = el.closest('.pct-field, .form-group, .col-md-6, .col-md-4, .col-md-3, .mb-3, div');
        if (box && !box.querySelector('#pctApprovedAccountingQuote')) {
          box.style.display = 'none';
        }
      }
    });
  }

  var obs = new MutationObserver(hideStaffInQuotationScope);
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
  hideStaffInQuotationScope();
})();


/* PCT_ENSURE_ACCOUNTING_QUOTE_VISIBLE */
(function () {
  function findPaymentTermsContainer() {
    var direct = document.getElementById('qtTerms') || document.getElementById('pctQeTerms');
    if (direct && direct.parentElement) return direct.parentElement;

    var labels = Array.from(document.querySelectorAll('label'));
    var lbl = labels.find(function (el) {
      var t = (el.textContent || '').trim().toLowerCase();
      return t === 'payment terms' || t.indexOf('payment terms') !== -1;
    });
    if (lbl && lbl.parentElement) return lbl.parentElement;
    return null;
  }

  function injectAccountingQuoteField() {
    if (!document.body) return;
    var existingAcc = document.getElementById('pctApprovedAccountingQuote');
    if (existingAcc) {
      var existingWrap = existingAcc.closest('[data-pct-acc-quote="1"]');
      if (existingWrap && existingWrap.style.display === 'none') existingWrap.style.display = '';
      return;
    }

    var payBox = findPaymentTermsContainer();
    if (!payBox || !payBox.parentElement) return;

    var wrap = document.createElement('div');
    wrap.setAttribute('data-pct-acc-quote', '1');
    wrap.className = payBox.className || 'pct-field';
    wrap.style.cssText = 'margin-top:10px;display:block;';
    wrap.innerHTML = [
      '<label for="pctApprovedAccountingQuote" style="display:block;font-weight:600;margin-bottom:4px;color:#003B6F;">Accounting Quote #</label>',
      '<input type="text" id="pctApprovedAccountingQuote" name="approved_accounting_quote" class="pct-ops-input form-control" value="0" placeholder="0" />'
    ].join('');

    payBox.parentElement.insertBefore(wrap, payBox.nextSibling);
  }

  // Asegurar que POST /api/quotations incluya approved_accounting_quote si existe el input
  var prevFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/quotations') !== -1 && init && String(init.method || 'GET').toUpperCase() === 'POST' && init.body) {
        var accEl = document.getElementById('pctApprovedAccountingQuote');
        if (accEl) {
          var bodyObj = JSON.parse(init.body);
          if (bodyObj.approved_accounting_quote === undefined) {
            bodyObj.approved_accounting_quote = String(accEl.value || '0').trim() || '0';
            init = Object.assign({}, init, { body: JSON.stringify(bodyObj) });
          }
        }
      }
    } catch (e) {}
    return prevFetch(input, init);
  };

  var obs = new MutationObserver(function () {
    injectAccountingQuoteField();
  });

  function startObserver() {
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
      injectAccountingQuoteField();
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        obs.observe(document.body, { childList: true, subtree: true });
        injectAccountingQuoteField();
      });
    }
  }

  startObserver();
})();
