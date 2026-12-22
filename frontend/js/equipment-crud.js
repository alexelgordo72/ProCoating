(function () {
  let timer = null;
  let cachedEquipment = [];
  let lastFetchTs = 0;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function injectStyles() {
    if (document.getElementById('pctEqCrudStyles')) return;
    const style = document.createElement('style');
    style.id = 'pctEqCrudStyles';
    style.textContent = `
      .pct-modal-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6);
        backdrop-filter: blur(2px); display: none; align-items: center;
        justify-content: center; z-index: 9999; padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .pct-modal-backdrop.open { display: flex; }
      .pct-modal-card {
        background: #ffffff; color: #0f172a; border-radius: 14px;
        width: 100%; max-width: 640px; max-height: 90vh; overflow-y: auto;
        box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28);
        border: 1px solid #e2e8f0;
      }
      .pct-modal-card.qr-card { max-width: 440px; text-align: center; }
      .pct-modal-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 18px 22px; border-bottom: 1px solid #e2e8f0; background: #f8fafc;
        border-radius: 14px 14px 0 0;
      }
      .pct-modal-header h3 { margin: 0; font-size: 18px; font-weight: 700; color: #0f172a; }
      .pct-modal-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
      .pct-modal-close {
        border: 0; background: transparent; font-size: 22px; line-height: 1;
        color: #64748b; cursor: pointer; padding: 4px 8px; border-radius: 6px;
      }
      .pct-modal-close:hover { background: #e2e8f0; color: #0f172a; }
      .pct-modal-body { padding: 20px 22px; }
      .pct-form-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 16px;
      }
      @media (max-width: 560px) { .pct-form-grid { grid-template-columns: 1fr; } }
      .pct-field { display: flex; flex-direction: column; gap: 5px; }
      .pct-field.full { grid-column: 1 / -1; }
      .pct-field label {
        font-size: 12px; font-weight: 600; color: #334155; letter-spacing: 0.01em;
      }
      .pct-field input, .pct-field select, .pct-field textarea {
        width: 100%; box-sizing: border-box; padding: 9px 12px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px;
        color: #0f172a; background: #ffffff; transition: border-color .15s, box-shadow .15s;
      }
      .pct-field input:focus, .pct-field select:focus, .pct-field textarea:focus {
        outline: none; border-color: #003b6f; box-shadow: 0 0 0 3px rgba(0, 59, 111, 0.14);
      }
      .pct-modal-footer {
        display: flex; justify-content: flex-end; gap: 10px;
        padding: 14px 22px; border-top: 1px solid #e2e8f0; background: #f8fafc;
        border-radius: 0 0 14px 14px;
      }
      .pct-btn {
        padding: 9px 16px; border-radius: 8px; font-size: 13px; font-weight: 600;
        cursor: pointer; border: 1px solid transparent; transition: opacity .15s, background .15s;
      }
      .pct-btn:hover { opacity: 0.92; }
      .pct-btn-primary { background: #003b6f; color: #ffffff; }
      .pct-btn-accent { background: #ea580c; color: #ffffff; }
      .pct-btn-secondary { background: #ffffff; color: #334155; border-color: #cbd5e1; }
      .pct-btn-danger { background: #ffffff; color: #dc2626; border-color: #fca5a5; }
      .pct-qr-box {
        display: inline-flex; padding: 14px; background: #ffffff;
        border: 1px solid #e2e8f0; border-radius: 12px; margin: 12px 0;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
      }
      .pct-qr-box img { width: 240px; height: 240px; display: block; }
      .pct-qr-url {
        font-size: 11px; color: #475569; word-break: break-all;
        background: #f1f5f9; padding: 8px 10px; border-radius: 8px; margin: 8px 0 14px;
      }
      .pct-card-btn {
        padding: 5px 10px; font-size: 12px; font-weight: 600; border-radius: 6px;
        cursor: pointer; border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b;
      }
      .pct-card-btn.qr { border-color: #003b6f; color: #003b6f; }
      .pct-card-btn.del { border-color: #dc2626; color: #dc2626; }
    `;
    document.head.appendChild(style);
  }

  async function fetchEquipmentList(force = false) {
    if (!force && cachedEquipment.length && Date.now() - lastFetchTs < 5000) {
      return cachedEquipment;
    }
    try {
      const res = await fetch('/api/equipment', { credentials: 'include' });
      if (!res.ok) return cachedEquipment;
      const data = await res.json();
      cachedEquipment = Array.isArray(data) ? data : (data.equipment || data.rows || []);
      lastFetchTs = Date.now();
      return cachedEquipment;
    } catch (_) {
      return cachedEquipment;
    }
  }

  function findCardContainer(btn) {
    let el = btn.parentElement;
    let depth = 0;
    while (el && el !== document.body && depth < 6) {
      const txt = el.textContent || '';
      if (/S\/N:/i.test(txt) || /Unit\s*#:/i.test(txt)) return el;
      el = el.parentElement;
      depth++;
    }
    return btn.parentElement;
  }

  function matchEquipmentRecord(btn, card, rows) {
    const norm = v => String(v || '').trim().toLowerCase();

    const onclickAttr = btn.getAttribute('onclick') || '';
    const idMatch = onclickAttr.match(/\((\d+)\)/) || onclickAttr.match(/['"](\d+)['"]/);
    if (idMatch) {
      const byId = rows.find(r => String(r.id) === String(idMatch[1]));
      if (byId) return byId;
    }

    const dataId = btn.dataset?.id || card?.dataset?.id || card?.dataset?.equipmentId;
    if (dataId) {
      const byData = rows.find(r => String(r.id) === String(dataId));
      if (byData) return byData;
    }

    const txt = card ? (card.textContent || '') : '';
    const qrMatch = txt.match(/PCT-EQ-\d+/i);
    if (qrMatch) {
      const qrVal = norm(qrMatch[0]);
      const byQr = rows.find(r => norm(r.qr_code) === qrVal);
      if (byQr) return byQr;
    }

    const snMatch = txt.match(/S\/N:\s*([^|\n\r]+)/i);
    const unitMatch = txt.match(/Unit\s*#?:\s*([^|\n\r]+)/i);
    const modelMatch = txt.match(/Model:\s*([^|\n\r]+)/i);

    const snVal = snMatch ? norm(snMatch[1]) : '';
    const unitVal = unitMatch ? norm(unitMatch[1]) : '';
    const modelVal = modelMatch ? norm(modelMatch[1]) : '';

    if (unitVal && modelVal) {
      const byUnitModel = rows.find(r =>
        norm(r.unit_number) === unitVal &&
        norm(r.model) === modelVal
      );
      if (byUnitModel) return byUnitModel;
    }

    if (snVal && snVal !== 'n/a' && snVal !== '-') {
      const snMatches = rows.filter(r => norm(r.serial_number) === snVal);
      if (snMatches.length === 1) return snMatches[0];
    }

    if (unitVal && unitVal !== 'n/a' && unitVal !== '-') {
      const unitMatches = rows.filter(r => norm(r.unit_number) === unitVal);
      if (unitMatches.length === 1) return unitMatches[0];
    }

    return null;
  }
  function openQrModal(eq) {
    injectStyles();
    let modal = document.getElementById('pctEqQrModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pctEqQrModal';
      modal.className = 'pct-modal-backdrop';
      modal.innerHTML = `
        <div class="pct-modal-card qr-card">
          <div class="pct-modal-header">
            <div style="text-align:left;">
              <h3 id="pctQrTitle">Equipment QR Code</h3>
              <div id="pctQrSub" class="pct-modal-sub"></div>
            </div>
            <button type="button" class="pct-modal-close" id="pctQrClose">&times;</button>
          </div>
          <div class="pct-modal-body">
            <div class="pct-qr-box">
              <img id="pctQrImg" alt="QR Code" />
            </div>
            <div id="pctQrCodeBadge" style="font-weight:700;font-size:15px;color:#003b6f;"></div>
            <div id="pctQrUrlText" class="pct-qr-url"></div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <a id="pctQrOpenLink" target="_blank" rel="noopener" class="pct-btn pct-btn-primary" style="text-decoration:none;">Open Profile</a>
              <button type="button" id="pctQrPrintBtn" class="pct-btn pct-btn-secondary">Print QR</button>
              <button type="button" id="pctQrDoneBtn" class="pct-btn pct-btn-secondary">Close</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(modal);
      const closeFn = () => modal.classList.remove('open');
      document.getElementById('pctQrClose').addEventListener('click', closeFn);
      document.getElementById('pctQrDoneBtn').addEventListener('click', closeFn);
      modal.addEventListener('click', (e) => { if (e.target === modal) closeFn(); });
    }

    const qrCode = (eq && eq.qr_code) ? eq.qr_code : (eq && eq.id ? `PCT-EQ-${eq.id}` : '');
    const targetUrl = `${window.location.origin}/equipment-qr.html?code=${encodeURIComponent(qrCode)}`;
    const primaryQrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(targetUrl)}`;
    const fallbackQrSrc = `https://quickchart.io/qr?size=260&text=${encodeURIComponent(targetUrl)}`;

    document.getElementById('pctQrTitle').textContent = eq?.name || eq?.model || `Equipment #${eq?.id || ''}`;
    document.getElementById('pctQrSub').textContent = `Unit #: ${eq?.unit_number || '-'} | S/N: ${eq?.serial_number || '-'}`;
    document.getElementById('pctQrCodeBadge').textContent = qrCode || 'No code assigned';
    document.getElementById('pctQrUrlText').textContent = targetUrl;
    document.getElementById('pctQrOpenLink').href = targetUrl;

    const img = document.getElementById('pctQrImg');
    img.onerror = function () {
      if (this.src !== fallbackQrSrc) this.src = fallbackQrSrc;
    };
    img.src = primaryQrSrc;

    const printBtn = document.getElementById('pctQrPrintBtn');
    printBtn.onclick = () => {
      const w = window.open('', '_blank', 'width=420,height=520');
      if (!w) return;
      w.document.write(`<!DOCTYPE html><html><head><title>QR ${escapeHtml(qrCode)}</title>
        <style>body{font-family:sans-serif;text-align:center;padding:24px;}img{width:240px;height:240px;}h2{margin:8px 0 4px;font-size:18px;}p{margin:4px 0;color:#334155;font-size:13px;}</style>
        </head><body>
        <h2>${escapeHtml(eq?.name || eq?.model || '')}</h2>
        <p>Unit #: ${escapeHtml(eq?.unit_number || '-')} | S/N: ${escapeHtml(eq?.serial_number || '-')}</p>
        <img src="${escapeHtml(img.src)}" onload="window.print()" />
        <p style="font-weight:700;font-size:15px;">${escapeHtml(qrCode)}</p>
        </body></html>`);
      w.document.close();
    };

    modal.classList.add('open');
  }


  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '0 KB';
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function renderEquipmentDocsList(docs, container) {
    if (!container) return;
    if (!Array.isArray(docs) || !docs.length) {
      container.innerHTML = `<div style="padding:10px 12px;border:1px dashed #cbd5e1;border-radius:8px;color:#64748b;font-size:12.5px;background:#f8fafc;">No PDF documents attached to this equipment yet. Select one or multiple PDFs above and upload them.</div>`;
      return;
    }
    container.innerHTML = docs.map(doc => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;margin-bottom:8px;">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;font-size:13px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(doc.title || doc.original_name || 'PDF Document')}</div>
          <div style="font-size:11.5px;color:#64748b;margin-top:2px;">
            <span style="display:inline-block;padding:1px 7px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-weight:600;margin-right:6px;">${escapeHtml(doc.doc_type || 'PDF')}</span>
            <span>${escapeHtml(doc.original_name || '')}</span>
            <span> · ${escapeHtml(formatBytes(doc.file_size))}</span>
          </div>
        </div>
        <div style="display:inline-flex;gap:6px;flex-shrink:0;">
          <a href="${escapeHtml(doc.view_url || `/api/equipment/documents/${doc.id}/view`)}" target="_blank" rel="noopener noreferrer" style="padding:6px 11px;border-radius:6px;background:#003B6F;color:#fff;font-size:12px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:4px;">View PDF</a>
          <button type="button" data-del-doc="${doc.id}" style="padding:6px 10px;border-radius:6px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:600;cursor:pointer;">Delete</button>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('button[data-del-doc]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const docId = btn.getAttribute('data-del-doc');
        if (!docId || !confirm('Remove this PDF document from the equipment?')) return;
        btn.disabled = true;
        try {
          const r = await fetch(`/api/equipment/documents/${docId}`, { method: 'DELETE', credentials: 'include' });
          if (!r.ok) {
            const err = await r.json().catch(() => ({}));
            throw new Error(err.error || `HTTP ${r.status}`);
          }
          const eqId = document.getElementById('pctEqId')?.value;
          if (eqId) await loadAndRenderEqDocs(eqId);
        } catch (e) {
          alert('Error deleting PDF: ' + e.message);
          btn.disabled = false;
        }
      });
    });
  }

  function loadAndRenderEqDocs(eqId) {
    const listEl = document.getElementById('pctEqDocsList');
    if (!listEl) return Promise.resolve();
    if (!eqId) {
      listEl.innerHTML = `<div style="padding:10px 12px;border:1px dashed #cbd5e1;border-radius:8px;color:#64748b;font-size:12.5px;background:#f8fafc;">Save the equipment first, or select PDFs here to attach them right after saving.</div>`;
      return Promise.resolve();
    }
    listEl.innerHTML = `<div style="padding:8px 12px;color:#64748b;font-size:12.5px;">Loading attached PDFs...</div>`;
    return fetch(`/api/equipment/${eqId}/documents`, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(docs => {
        renderEquipmentDocsList(docs, listEl);
      })
      .catch(e => {
        listEl.innerHTML = `<div style="padding:8px 12px;color:#b91c1c;font-size:12.5px;">Could not load PDFs: ${escapeHtml(e.message)}</div>`;
      });
  }

  async function uploadSelectedEqPdfs(eqId) {
    const inputEl = document.getElementById('pctEqPdfFiles');
    if (!inputEl || !inputEl.files || !inputEl.files.length) return [];
    if (!eqId) throw new Error('Equipment ID is required before uploading PDFs');
    const formData = new FormData();
    formData.append('doc_type', document.getElementById('pctEqDocType')?.value || 'Technical Manual (IOM)');
    const titleVal = (document.getElementById('pctEqDocTitle')?.value || '').trim();
    if (titleVal) formData.append('title', titleVal);
    Array.from(inputEl.files).forEach(file => formData.append('files', file));

    const r = await fetch(`/api/equipment/${eqId}/documents`, {
      method: 'POST',
      credentials: 'include',
      body: formData
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    inputEl.value = '';
    const titleInput = document.getElementById('pctEqDocTitle');
    if (titleInput) titleInput.value = '';
    await loadAndRenderEqDocs(eqId);
    return data.documents || [];
  }

  async function openEquipmentDocsModal(eq) {
    if (!eq || !eq.id) return;
    injectStyles();
    let qModal = document.getElementById('pctEqQuickDocsModal');
    if (!qModal) {
      qModal = document.createElement('div');
      qModal.id = 'pctEqQuickDocsModal';
      qModal.className = 'pct-modal-backdrop';
      qModal.innerHTML = `
        <div class="pct-modal-card" style="max-width:740px;">
          <div class="pct-modal-header">
            <div>
              <h3 id="pctQuickDocsTitle">Equipment PDF Documents</h3>
              <div id="pctQuickDocsSub" class="pct-modal-sub"></div>
            </div>
            <button type="button" class="pct-modal-close" id="pctQuickDocsClose">&times;</button>
          </div>
          <div class="pct-modal-body">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
              <div class="pct-field">
                <label for="pctQuickDocType">Document Category</label>
                <select id="pctQuickDocType">
                  <option value="Technical Manual (IOM)">Technical Manual (IOM)</option>
                  <option value="Submittal / Datasheet">Submittal / Datasheet</option>
                  <option value="Electrical &amp; Wiring">Electrical &amp; Wiring</option>
                  <option value="Rigging &amp; Dimensions">Rigging &amp; Dimensions</option>
                  <option value="Maintenance / Certificate">Maintenance / Certificate</option>
                </select>
              </div>
              <div class="pct-field">
                <label for="pctQuickDocTitleInput">Document Label (Optional)</label>
                <input id="pctQuickDocTitleInput" placeholder="e.g. YORK YVAA IOM Form 201.28-NM1.1" />
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px;">
              <input id="pctQuickDocFiles" type="file" accept="application/pdf,.pdf" multiple style="flex:1;min-width:220px;" />
              <button type="button" id="pctQuickUploadBtn" class="pct-btn pct-btn-primary" style="padding:7px 14px;font-size:12.5px;">Upload PDF(s)</button>
            </div>
            <div id="pctQuickDocsList"></div>
          </div>
          <div class="pct-modal-footer">
            <button type="button" id="pctQuickDocsDone" class="pct-btn pct-btn-secondary">Close</button>
          </div>
        </div>`;
      document.body.appendChild(qModal);

      const closeQuick = () => qModal.classList.remove('open');
      document.getElementById('pctQuickDocsClose').addEventListener('click', closeQuick);
      document.getElementById('pctQuickDocsDone').addEventListener('click', closeQuick);
      qModal.addEventListener('click', (e) => { if (e.target === qModal) closeQuick(); });
    }

    qModal.dataset.eqId = String(eq.id);
    document.getElementById('pctQuickDocsTitle').textContent = `PDF Documents · ${eq.name || eq.model || 'Equipment #' + eq.id}`;
    document.getElementById('pctQuickDocsSub').textContent = `S/N: ${eq.serial_number || '-'} · Unit #: ${eq.unit_number || '-'}`;
    const fInput = document.getElementById('pctQuickDocFiles');
    if (fInput) fInput.value = '';
    const tInput = document.getElementById('pctQuickDocTitleInput');
    if (tInput) tInput.value = '';

    const refreshQuickList = async () => {
      const listEl = document.getElementById('pctQuickDocsList');
      if (!listEl) return;
      listEl.innerHTML = `<div style="padding:8px 12px;color:#64748b;font-size:12.5px;">Loading attached PDFs...</div>`;
      try {
        const r = await fetch(`/api/equipment/${eq.id}/documents`, { credentials: 'include' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const docs = await r.json();
        if (!Array.isArray(docs) || !docs.length) {
          listEl.innerHTML = `<div style="padding:10px 12px;border:1px dashed #cbd5e1;border-radius:8px;color:#64748b;font-size:12.5px;background:#f8fafc;">No PDF documents attached yet.</div>`;
          return;
        }
        listEl.innerHTML = docs.map(doc => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;margin-bottom:8px;">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;font-size:13px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(doc.title || doc.original_name || 'PDF Document')}</div>
              <div style="font-size:11.5px;color:#64748b;margin-top:2px;">
                <span style="display:inline-block;padding:1px 7px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-weight:600;margin-right:6px;">${escapeHtml(doc.doc_type || 'PDF')}</span>
                <span>${escapeHtml(doc.original_name || '')}</span>
                <span> · ${escapeHtml(formatBytes(doc.file_size))}</span>
              </div>
            </div>
            <div style="display:inline-flex;gap:6px;flex-shrink:0;">
              <a href="${escapeHtml(doc.view_url || `/api/equipment/documents/${doc.id}/view`)}" target="_blank" rel="noopener noreferrer" style="padding:6px 11px;border-radius:6px;background:#003B6F;color:#fff;font-size:12px;font-weight:600;text-decoration:none;">View PDF</a>
              <button type="button" data-qdel-doc="${doc.id}" style="padding:6px 10px;border-radius:6px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:600;cursor:pointer;">Delete</button>
            </div>
          </div>
        `).join('');

        listEl.querySelectorAll('button[data-qdel-doc]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const docId = btn.getAttribute('data-qdel-doc');
            if (!docId || !confirm('Remove this PDF document from the equipment?')) return;
            btn.disabled = true;
            try {
              const dr = await fetch(`/api/equipment/documents/${docId}`, { method: 'DELETE', credentials: 'include' });
              if (!dr.ok) {
                const err = await dr.json().catch(() => ({}));
                throw new Error(err.error || `HTTP ${dr.status}`);
              }
              await refreshQuickList();
            } catch (e) {
              alert('Error deleting PDF: ' + e.message);
              btn.disabled = false;
            }
          });
        });
      } catch (e) {
        listEl.innerHTML = `<div style="padding:8px 12px;color:#b91c1c;font-size:12.5px;">Could not load PDFs: ${escapeHtml(e.message)}</div>`;
      }
    };

    const qUpBtn = document.getElementById('pctQuickUploadBtn');
    if (qUpBtn && !qUpBtn.dataset.bound) {
      qUpBtn.dataset.bound = '1';
      qUpBtn.addEventListener('click', async () => {
        const currentEqId = qModal.dataset.eqId;
        const files = document.getElementById('pctQuickDocFiles')?.files;
        if (!currentEqId) return;
        if (!files || !files.length) {
          alert('Please select at least one PDF file first.');
          return;
        }
        qUpBtn.disabled = true;
        const origTxt = qUpBtn.textContent;
        qUpBtn.textContent = 'Uploading...';
        try {
          const fd = new FormData();
          fd.append('doc_type', document.getElementById('pctQuickDocType')?.value || 'Technical Manual (IOM)');
          const lbl = (document.getElementById('pctQuickDocTitleInput')?.value || '').trim();
          if (lbl) fd.append('title', lbl);
          Array.from(files).forEach(f => fd.append('files', f));
          const ur = await fetch(`/api/equipment/${currentEqId}/documents`, {
            method: 'POST',
            credentials: 'include',
            body: fd
          });
          const ud = await ur.json().catch(() => ({}));
          if (!ur.ok) throw new Error(ud.error || `HTTP ${ur.status}`);
          document.getElementById('pctQuickDocFiles').value = '';
          if (document.getElementById('pctQuickDocTitleInput')) document.getElementById('pctQuickDocTitleInput').value = '';
          await refreshQuickList();
        } catch (err) {
          alert('Error uploading PDF: ' + err.message);
        } finally {
          qUpBtn.disabled = false;
          qUpBtn.textContent = origTxt || 'Upload PDF(s)';
        }
      });
    }

    await refreshQuickList();
    qModal.classList.add('open');
  }

  function openEquipmentModal(eq = null) {
    injectStyles();
    let modal = document.getElementById('pctEqCrudModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pctEqCrudModal';
      modal.className = 'pct-modal-backdrop';
      modal.innerHTML = `
        <div class="pct-modal-card">
          <div class="pct-modal-header">
            <div>
              <h3 id="pctEqModalTitle">New Equipment</h3>
              <div id="pctEqModalSub" class="pct-modal-sub">Complete the equipment technical details</div>
            </div>
            <button type="button" class="pct-modal-close" id="pctEqClose">&times;</button>
          </div>
          <form id="pctEqCrudForm">
            <div class="pct-modal-body">
              <input type="hidden" id="pctEqId" />
              <div class="pct-form-grid">
                <div class="pct-field"><label for="pctEqModel">Model *</label><input id="pctEqModel" required placeholder="Classic Plus 14" /></div>
                <div class="pct-field"><label for="pctEqName">Name</label><input id="pctEqName" placeholder="Classic Plus 14 13,200 BTU" /></div>
                <div class="pct-field"><label for="pctEqBrand">Brand</label><input id="pctEqBrand" placeholder="MovinCool / Carrier" /></div>
                <div class="pct-field"><label for="pctEqType">Type</label><input id="pctEqType" value="HVAC / Industrial" /></div>
                <div class="pct-field"><label for="pctEqUnit">Unit #</label><input id="pctEqUnit" placeholder="1" /></div>
                <div class="pct-field"><label for="pctEqSn">Serial # (S/N)</label><input id="pctEqSn" placeholder="PCT 1.2T-001" /></div>
                <div class="pct-field"><label for="pctEqTons">Tons</label><input id="pctEqTons" type="number" step="0.1" placeholder="1.2" /></div>
                <div class="pct-field"><label for="pctEqBtu">BTU/h</label><input id="pctEqBtu" type="number" placeholder="13200" /></div>
                <div class="pct-field"><label for="pctEqVolt">Voltage</label><input id="pctEqVolt" placeholder="115" /></div>
                <div class="pct-field"><label for="pctEqRate">Daily Rate ($)</label><input id="pctEqRate" type="number" step="0.01" placeholder="0.00" /></div>
                <div class="pct-field"><label for="pctEqStatus">Status</label>
                  <select id="pctEqStatus">
                    <option value="available">AVAILABLE</option>
                    <option value="rented">RENTED</option>
                    <option value="maintenance">MAINTENANCE</option>
                    <option value="out_of_service">OUT OF SERVICE</option>
                  </select>
                </div>
                <div class="pct-field"><label for="pctEqQr">QR Code</label><input id="pctEqQr" placeholder="Auto: PCT-EQ-ID" /></div>
                <div class="pct-field full"><label for="pctEqSpecs">Specs / Description</label><textarea id="pctEqSpecs" rows="3" placeholder="AMPS: 15 | PH: 1 | R: 22"></textarea></div>
              </div>
              <div id="pctEqDocsSection" style="margin-top:16px;padding-top:14px;border-top:1px solid #e2e8f0;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
                  <div>
                    <div style="font-weight:700;font-size:13.5px;color:#003B6F;">Technical Datasheets, IOM Manuals &amp; Documents (PDF)</div>
                    <div style="font-size:11.5px;color:#64748b;">Upload one or multiple PDFs per unit and open them anytime in your browser.</div>
                  </div>
                </div>
                <div class="pct-form-grid" style="margin-bottom:10px;">
                  <div class="pct-field">
                    <label for="pctEqDocType">Document Category</label>
                    <select id="pctEqDocType">
                      <option value="Technical Manual (IOM)">Technical Manual (IOM)</option>
                      <option value="Submittal / Datasheet">Submittal / Datasheet</option>
                      <option value="Electrical &amp; Wiring">Electrical &amp; Wiring</option>
                      <option value="Rigging &amp; Dimensions">Rigging &amp; Dimensions</option>
                      <option value="Maintenance / Certificate">Maintenance / Certificate</option>
                    </select>
                  </div>
                  <div class="pct-field">
                    <label for="pctEqDocTitle">Document Label (Optional)</label>
                    <input id="pctEqDocTitle" placeholder="e.g. YORK YVAA IOM Form 201.28-NM1.1" />
                  </div>
                  <div class="pct-field full">
                    <label for="pctEqPdfFiles">Select PDF Files (Multiple allowed)</label>
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                      <input id="pctEqPdfFiles" type="file" accept="application/pdf,.pdf" multiple style="flex:1;min-width:220px;" />
                      <button type="button" id="pctEqUploadPdfBtn" class="pct-btn pct-btn-primary" style="padding:7px 14px;font-size:12.5px;">Upload PDF(s)</button>
                    </div>
                  </div>
                </div>
                <div id="pctEqDocsList"></div>
              </div>
            </div>
            <div class="pct-modal-footer">
              <button type="button" id="pctEqCancel" class="pct-btn pct-btn-secondary">Cancel</button>
              <button type="submit" id="pctEqSaveBtn" class="pct-btn pct-btn-accent">Save Changes</button>
            </div>
          </form>
        </div>`;
      document.body.appendChild(modal);
      const closeFn = () => modal.classList.remove('open');
      document.getElementById('pctEqClose').addEventListener('click', closeFn);
      document.getElementById('pctEqCancel').addEventListener('click', closeFn);
      modal.addEventListener('click', (e) => { if (e.target === modal) closeFn(); });

      document.getElementById('pctEqCrudForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('pctEqSaveBtn');
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        try {
          const id = document.getElementById('pctEqId').value.trim();
          const payload = {
            model: document.getElementById('pctEqModel').value.trim(),
            name: document.getElementById('pctEqName').value.trim() || document.getElementById('pctEqModel').value.trim(),
            brand: document.getElementById('pctEqBrand').value.trim() || null,
            type: document.getElementById('pctEqType').value.trim() || null,
            unit_number: document.getElementById('pctEqUnit').value.trim() || null,
            serial_number: document.getElementById('pctEqSn').value.trim() || null,
            tons: document.getElementById('pctEqTons').value.trim(),
            btu_h: document.getElementById('pctEqBtu').value.trim(),
            voltage: document.getElementById('pctEqVolt').value.trim() || null,
            daily_rate: document.getElementById('pctEqRate').value.trim(),
            status: document.getElementById('pctEqStatus').value,
            qr_code: document.getElementById('pctEqQr').value.trim() || null,
            specs: document.getElementById('pctEqSpecs').value.trim() || null
          };
          const res = await fetch(id ? `/api/equipment/${id}` : '/api/equipment', {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload)
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `HTTP ${res.status}`);
          }
          const savedEq = await res.json().catch(() => ({}));
          const targetEqId = id || savedEq?.id || savedEq?.equipment?.id;
          if (targetEqId && document.getElementById('pctEqPdfFiles')?.files?.length) {
            await uploadSelectedEqPdfs(targetEqId);
          }
          modal.classList.remove('open');
          await fetchEquipmentList(true);
          if (typeof loadEquipment === 'function') loadEquipment();
          else location.reload();
        } catch (err) {
          alert('Error saving equipment: ' + err.message);
        } finally {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save Changes';
        }
      });
    }

    const isEdit = Boolean(eq && eq.id);
    document.getElementById('pctEqModalTitle').textContent = isEdit ? `Edit Equipment #${eq.id}` : 'New Equipment';
    document.getElementById('pctEqModalSub').textContent = isEdit
      ? `S/N: ${eq.serial_number || '-'} · Unit #: ${eq.unit_number || '-'}`
      : 'Add a new equipment unit to the catalog';
    document.getElementById('pctEqSaveBtn').textContent = isEdit ? 'Save Changes' : 'Create Equipment';

    document.getElementById('pctEqId').value = eq?.id || '';
    document.getElementById('pctEqModel').value = eq?.model || '';
    document.getElementById('pctEqName').value = eq?.name || eq?.model || '';
    document.getElementById('pctEqBrand').value = eq?.brand || '';
    document.getElementById('pctEqType').value = eq?.type || 'HVAC / Industrial';
    document.getElementById('pctEqUnit').value = eq?.unit_number || '';
    document.getElementById('pctEqSn').value = eq?.serial_number || '';
    document.getElementById('pctEqTons').value = eq?.tons ?? '';
    document.getElementById('pctEqBtu').value = eq?.btu_h ?? '';
    document.getElementById('pctEqVolt').value = eq?.voltage || '';
    document.getElementById('pctEqRate').value = eq?.daily_rate ?? '';
    const stVal = String(eq?.status || 'available').toLowerCase();
    const stSel = document.getElementById('pctEqStatus');
    stSel.value = Array.from(stSel.options).some(o => o.value === stVal) ? stVal : 'available';
    document.getElementById('pctEqQr').value = eq?.qr_code || '';
    document.getElementById('pctEqSpecs').value = eq?.specs || '';
    const pdfInput = document.getElementById('pctEqPdfFiles');
    if (pdfInput) pdfInput.value = '';
    const docTitleInput = document.getElementById('pctEqDocTitle');
    if (docTitleInput) docTitleInput.value = '';

    const uploadBtn = document.getElementById('pctEqUploadPdfBtn');
    if (uploadBtn && !uploadBtn.dataset.bound) {
      uploadBtn.dataset.bound = '1';
      uploadBtn.addEventListener('click', async () => {
        const currentId = document.getElementById('pctEqId')?.value?.trim();
        const files = document.getElementById('pctEqPdfFiles')?.files;
        if (!files || !files.length) {
          alert('Please select at least one PDF file first.');
          return;
        }
        if (!currentId) {
          alert('Please save the new equipment first (or click Save Changes), then upload or attach PDFs to its record.');
          return;
        }
        uploadBtn.disabled = true;
        const prevTxt = uploadBtn.textContent;
        uploadBtn.textContent = 'Uploading...';
        try {
          await uploadSelectedEqPdfs(currentId);
        } catch (errUpload) {
          alert('Error uploading PDF: ' + errUpload.message);
        } finally {
          uploadBtn.disabled = false;
          uploadBtn.textContent = prevTxt || 'Upload PDF(s)';
        }
      });
    }

    loadAndRenderEqDocs(eq?.id || '');

    modal.classList.add('open');
  }

  async function enhanceEquipmentSection() {
if (!document.body) return;
injectStyles();

const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div'));
const fleetHdr = headings.find(el => {
  if (el.closest('#pctEqCrudModal, #pctEqQrModal, #pctEqQuickDocsModal')) return false;
  if (el.children.length > 3) return false;
  const t = (el.textContent || '').trim();
  return /Equipment Fleet & Catalog|Equipment Catalog/i.test(t) && t.length < 160;
});

if (fleetHdr) {
  const host = fleetHdr.tagName === 'H2' && fleetHdr.parentElement ? fleetHdr.parentElement : fleetHdr;
  if (!document.getElementById('pctAddEquipmentBtn')) {
    const btn = document.createElement('button');
    btn.id = 'pctAddEquipmentBtn';
    btn.type = 'button';
    btn.textContent = '+ New Equipment';
    btn.className = 'pct-btn pct-btn-primary';
    btn.style.marginLeft = '12px';
    btn.addEventListener('click', () => openEquipmentModal(null));
    host.appendChild(btn);
  }
  if (!document.getElementById('pctGenAllQrBtn')) {
    const batchBtn = document.createElement('button');
    batchBtn.id = 'pctGenAllQrBtn';
    batchBtn.type = 'button';
    batchBtn.textContent = 'Sync All QRs';
    batchBtn.className = 'pct-btn pct-btn-secondary';
    batchBtn.style.marginLeft = '8px';
    batchBtn.addEventListener('click', async () => {
      const r = await fetch('/api/equipment/qr/generate-all', { method: 'POST', credentials: 'include' });
      const d = await r.json().catch(() => ({}));
      await fetchEquipmentList(true);
      alert(r.ok ? `QRs synced for ${d.count} units (active domain: ${window.location.origin}).` : 'Error syncing QRs');
    });
    host.appendChild(batchBtn);
  }
}

const scope = (fleetHdr && (fleetHdr.closest('.card') || fleetHdr.parentElement)) || document.getElementById('mainContent');
if (!scope) return;

const allDivs = Array.from(scope.querySelectorAll('div'));
const cards = allDivs.filter(d => {
  if (d.closest('#pctEqCrudModal, #pctEqQrModal, #pctEqQuickDocsModal')) return false;
  if (d.classList && (d.classList.contains('pct-card-footer') || d.classList.contains('pct-eq-actions'))) return false;
  const h3s = d.querySelectorAll('h3');
  if (h3s.length !== 1) return false;
  const txt = d.textContent || '';
  if (!/S\/N:|Model:|Unit #:|Voltage:/i.test(txt) || txt.length > 2000) return false;
  const hasNestedCard = Array.from(d.querySelectorAll('div')).some(
    ch => ch !== d && ch.querySelectorAll('h3').length === 1 && /S\/N:|Model:|Unit #:|Voltage:/i.test(ch.textContent || '')
  );
  return !hasNestedCard;
});

if (!cards.length) return;
await fetchEquipmentList();

cards.forEach(cardEl => {
  const bars = Array.from(cardEl.querySelectorAll('.pct-eq-actions'));
  if (bars.length > 1) bars.slice(1).forEach(b => b.remove());
  if (cardEl.querySelector('.pct-eq-actions')) return;

  let footer = cardEl.querySelector('.pct-card-footer');
  if (!footer) {
    footer = document.createElement('div');
    footer.className = 'pct-card-footer';
    footer.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid #eef2f6;display:flex;justify-content:flex-end;align-items:center;gap:6px;flex-wrap:wrap;';
    cardEl.appendChild(footer);
  }

  const anchorEl = cardEl.querySelector('h3') || cardEl;
  const wrap = document.createElement('span');
  wrap.className = 'pct-eq-actions';
  wrap.style.cssText = 'display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.textContent = 'Edit';
  editBtn.className = 'pct-card-btn';
  editBtn.addEventListener('click', async () => {
    const latestRows = await fetchEquipmentList(true);
    const found = matchEquipmentRecord(anchorEl, cardEl, latestRows);
    if (!found) {
      alert('Could not identify the equipment record in the database.');
      return;
    }
    openEquipmentModal(found);
  });

  const docsBtn = document.createElement('button');
  docsBtn.type = 'button';
  docsBtn.textContent = 'Docs / Manuals';
  docsBtn.className = 'pct-card-btn';
  docsBtn.style.cssText = 'background:#eff6ff;color:#003B6F;border-color:#bfdbfe;';
  docsBtn.addEventListener('click', async () => {
    const latestRows = await fetchEquipmentList(true);
    const found = matchEquipmentRecord(anchorEl, cardEl, latestRows);
    if (!found) {
      alert('Could not identify the equipment record in the database.');
      return;
    }
    await openEquipmentDocsModal(found);
  });

  const qrBtn = document.createElement('button');
  qrBtn.type = 'button';
  qrBtn.textContent = 'QR';
  qrBtn.className = 'pct-card-btn qr';
  qrBtn.addEventListener('click', async () => {
    const latestRows = await fetchEquipmentList(true);
    const found = matchEquipmentRecord(anchorEl, cardEl, latestRows);
    if (!found) {
      alert('Equipment record not found to generate its QR code.');
      return;
    }
    openQrModal(found);
  });

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.textContent = 'Delete';
  delBtn.className = 'pct-card-btn del';
  delBtn.addEventListener('click', async () => {
    const latestRows = await fetchEquipmentList(true);
    const found = matchEquipmentRecord(anchorEl, cardEl, latestRows);
    if (!found) return alert('Equipment record not found for deletion.');
    if (!confirm(`Delete equipment #${found.id} (${found.model || found.name})?`)) return;
    const dRes = await fetch(`/api/equipment/${found.id}`, { method: 'DELETE', credentials: 'include' });
    if (dRes.ok) {
      await fetchEquipmentList(true);
      if (typeof loadEquipment === 'function') loadEquipment();
      else location.reload();
    } else {
      alert('Cannot delete: this equipment has associated rentals or work orders.');
    }
  });

  wrap.appendChild(editBtn);
  wrap.appendChild(docsBtn);
  wrap.appendChild(qrBtn);
  wrap.appendChild(delBtn);
  footer.appendChild(wrap);
});
}

  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; try { enhanceEquipmentSection(); } catch (_) {} }, 200);
  };

  document.addEventListener('DOMContentLoaded', () => {
    schedule();
    if (document.body) new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('pctEqCrudModal')?.classList.remove('open');
      document.getElementById('pctEqQrModal')?.classList.remove('open');
      document.getElementById('pctEqQuickDocsModal')?.classList.remove('open');
    }
  });
})();
