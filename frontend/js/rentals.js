function ensurePctModernUiStyles() {
    if (document.getElementById('pctModernUiStyles')) return;
    const st = document.createElement('style');
    st.id = 'pctModernUiStyles';
    st.textContent = `
        .pct-ui-card { background:#fff; border:1px solid #E2E8F0; border-radius:14px; padding:22px; box-shadow:0 4px 20px rgba(15,23,42,0.05); }
        .pct-ui-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding-bottom:14px; margin-bottom:16px; border-bottom:2px solid #9EC63B; }
        .pct-ui-title { margin:0; font-size:1.35rem; font-weight:700; color:#003B6F; letter-spacing:-0.01em; }
        .pct-ui-sub { margin:3px 0 0; font-size:0.84rem; color:#64748B; }
        .pct-ui-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }

        .pct-btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; font-family:inherit; font-weight:600; font-size:0.88rem; padding:9px 16px; border-radius:9px; border:1px solid transparent; cursor:pointer; transition:all 0.18s ease; line-height:1.1; text-decoration:none; white-space:nowrap; }
        .pct-btn:hover { transform:translateY(-1px); }
        .pct-btn:active { transform:translateY(0); }
        .pct-btn-sm { padding:6px 11px; font-size:0.79rem; border-radius:7px; }
        .pct-btn-primary { background:linear-gradient(135deg,#003B6F,#005596); color:#fff; box-shadow:0 3px 10px rgba(0,59,111,0.22); }
        .pct-btn-primary:hover { background:linear-gradient(135deg,#002D57,#00467C); box-shadow:0 5px 14px rgba(0,59,111,0.3); }
        .pct-btn-sign { background:linear-gradient(135deg,#0F766E,#10B981); color:#fff; box-shadow:0 3px 10px rgba(16,185,129,0.24); }
        .pct-btn-sign:hover { background:linear-gradient(135deg,#0D655E,#059669); box-shadow:0 5px 14px rgba(16,185,129,0.32); }
        .pct-btn-success { background:linear-gradient(135deg,#15803D,#22C55E); color:#fff; box-shadow:0 3px 10px rgba(22,163,74,0.22); }
        .pct-btn-success:hover { background:linear-gradient(135deg,#166534,#16A34A); }
        .pct-btn-pdf { background:#FEF2F2; color:#B91C1C; border-color:#FECACA; }
        .pct-btn-pdf:hover { background:#FEE2E2; border-color:#FCA5A5; }
        .pct-btn-secondary { background:#F8FAFC; color:#334155; border-color:#CBD5E1; }
        .pct-btn-secondary:hover { background:#EFF6FF; color:#003B6F; border-color:#93C5FD; }
        .pct-btn-danger { background:linear-gradient(135deg,#DC2626,#EF4444); color:#fff; box-shadow:0 3px 10px rgba(220,38,38,0.22); }
        .pct-btn-danger:hover { background:linear-gradient(135deg,#B91C1C,#DC2626); }

        .pct-pill { display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:999px; font-size:0.76rem; font-weight:600; letter-spacing:0.01em; }
        .pct-pill-green { background:#DCFCE7; color:#166534; border:1px solid #BBF7D0; }
        .pct-pill-amber { background:#FEF3C7; color:#92400E; border:1px solid #FDE68A; }
        .pct-pill-blue { background:#DBEAFE; color:#1E40AF; border:1px solid #BFDBFE; }
        .pct-pill-red { background:#FEE2E2; color:#991B1B; border:1px solid #FECACA; }
        .pct-pill-slate { background:#F1F5F9; color:#475569; border:1px solid #E2E8F0; }

        .pct-ui-table { width:100%; border-collapse:separate; border-spacing:0; margin-top:6px; font-size:0.9rem; }
        .pct-ui-table thead th { background:#F8FAFC; color:#334155; font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; padding:12px 14px; border-bottom:2px solid #E2E8F0; text-align:left; }
        .pct-ui-table tbody td { padding:12px 14px; border-bottom:1px solid #F1F5F9; vertical-align:middle; color:#1E293B; }
        .pct-ui-table tbody tr:hover { background:#F8FAFC; }

        #woModal .modal-content, #newWoModal .modal-content, #rentalModal .modal-content, #rentalSigModal .modal-content {
            border-radius:16px !important; border:1px solid #E2E8F0 !important; padding:26px !important;
            box-shadow:0 24px 60px rgba(15,23,42,0.22) !important; max-width:780px; width:94%;
            max-height:90vh; overflow-y:auto; background:#FFFFFF; color:#1E293B;
            animation:pctModalIn 0.2s ease-out;
        }
        #rentalSigModal .modal-content { max-width:540px; }
        #newWoModal .modal-content, #rentalModal .modal-content { max-width:580px; }
        @keyframes pctModalIn { from { opacity:0; transform:translateY(10px) scale(0.98); } to { opacity:1; transform:translateY(0) scale(1); } }

        .pct-modal-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding-bottom:14px; margin-bottom:18px; border-bottom:2px solid #9EC63B; }
        .pct-modal-head h2, .pct-modal-head h3 { margin:0; color:#003B6F; font-size:1.28rem; font-weight:700; }
        .pct-modal-close { width:34px; height:34px; border-radius:50%; border:1px solid #E2E8F0; background:#F8FAFC; color:#475569; font-size:1.25rem; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:all 0.15s; flex-shrink:0; }
        .pct-modal-close:hover { background:#FEE2E2; color:#B91C1C; border-color:#FECACA; }

        .pct-field { margin-bottom:14px; }
        .pct-label { display:block; font-size:0.77rem; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#475569; margin-bottom:6px; }
        .pct-input, .pct-select, .pct-textarea {
            width:100%; box-sizing:border-box; padding:10px 13px; font-size:0.93rem; font-family:inherit;
            color:#0F172A; background:#F8FAFC; border:1.5px solid #CBD5E1; border-radius:10px;
            transition:border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease; outline:none;
        }
        .pct-input:hover, .pct-select:hover, .pct-textarea:hover { border-color:#94A3B8; }
        .pct-input:focus, .pct-select:focus, .pct-textarea:focus {
            background:#FFFFFF; border-color:#005596; box-shadow:0 0 0 3.5px rgba(0,85,150,0.14);
        }
        .pct-textarea { resize:vertical; min-height:76px; }
        .pct-form-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:14px; }

        .pct-section-box { background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:16px; margin:16px 0; }
        .pct-section-title { margin:0 0 12px; font-size:0.95rem; font-weight:700; color:#003B6F; display:flex; align-items:center; justify-content:space-between; gap:8px; }
        .pct-meta-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(175px,1fr)); gap:10px; margin-bottom:16px; }
        .pct-meta-item { background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; }
        .pct-meta-item small { display:block; font-size:0.71rem; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#64748B; margin-bottom:4px; }
        .pct-meta-item strong { color:#0F172A; font-size:0.92rem; }

        .pct-sig-card { background:linear-gradient(180deg,#F8FAFC 0%,#FFFFFF 100%); border:1.5px solid #CBD5E1; border-radius:14px; padding:18px; margin:18px 0; box-shadow:0 4px 14px rgba(15,23,42,0.04); }
        .pct-sig-verified { background:linear-gradient(135deg,#F0FDF4,#ECFDF5); border:1px solid #86EFAC; border-radius:12px; padding:12px 14px; margin-bottom:14px; display:flex; flex-direction:column; align-items:center; gap:8px; }
        .pct-sig-verified-meta { font-size:0.83rem; color:#166534; font-weight:600; text-align:center; }
        .pct-sig-verified img { max-height:84px; max-width:100%; background:#fff; padding:6px 14px; border-radius:8px; border:1px solid #BBF7D0; box-shadow:0 2px 6px rgba(22,101,52,0.08); }
        .pct-sig-pad-wrap { position:relative; background:#FFFFFF; border:2px dashed #94A3B8; border-radius:12px; overflow:hidden; transition:border-color 0.2s, box-shadow 0.2s; }
        .pct-sig-pad-wrap:hover, .pct-sig-pad-wrap:focus-within { border-color:#005596; box-shadow:0 0 0 3.5px rgba(0,85,150,0.1); }
        .pct-sig-pad-wrap::after { content:'Sign above the line'; position:absolute; left:20px; right:20px; bottom:24px; border-bottom:1px solid #CBD5E1; font-size:0.72rem; color:#94A3B8; text-align:right; padding-bottom:2px; pointer-events:none; user-select:none; }
        .pct-sig-canvas { width:100%; height:150px; display:block; touch-action:none; cursor:crosshair; position:relative; z-index:2; background:transparent; }
        .pct-sig-footer { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:12px; flex-wrap:wrap; }
        .pct-modal-footer { display:flex; justify-content:flex-end; align-items:center; gap:10px; flex-wrap:wrap; margin-top:20px; padding-top:14px; border-top:1px solid #E2E8F0; }
    `;
    document.head.appendChild(st);
}

window._pctRentalsCache = [];
window._pctActiveRentalSignId = null;

function initRentalSigPad(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0F172A';
    let drawing = false;
    let hasStroke = false;

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
    };
    const start = (e) => {
        e.preventDefault();
        drawing = true;
        hasStroke = true;
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
        if (!drawing) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    };
    const end = () => { drawing = false; };

    canvas.onpointerdown = start;
    canvas.onpointermove = move;
    canvas.onpointerup = end;
    canvas.onpointerleave = end;
    canvas.ontouchstart = start;
    canvas.ontouchmove = move;
    canvas.ontouchend = end;

    return {
        clear: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); hasStroke = false; },
        isEmpty: () => !hasStroke,
        toDataURL: () => canvas.toDataURL('image/png')
    };
}

function renderRentalStatusBadge(r) {
    const rawStatus = String(r.status || '').trim().toLowerCase();

    if (['returned', 'return'].includes(rawStatus) || Boolean(r.pickup_date)) {
        return '<span class="pct-pill" style="background:#DBEAFE;color:#1E40AF;">Returned</span>';
    }

    if (['completed', 'complete', 'finished', 'closed', 'ended'].includes(rawStatus)) {
        return '<span class="pct-pill" style="background:#E2E8F0;color:#334155;">Completed</span>';
    }

    if (['cancelled', 'canceled'].includes(rawStatus)) {
        return '<span class="pct-pill" style="background:#FEE2E2;color:#991B1B;">Cancelled</span>';
    }

    const endMs = r.end_date ? new Date(r.end_date).setHours(23, 59, 59, 999) : NaN;
    const isOverdue = Number.isFinite(endMs) && Date.now() > endMs;
    if (isOverdue) {
        return '<span class="pct-pill pct-pill-amber">Overdue / Running</span>';
    }

    const label = r.status ? String(r.status) : 'Running';
    const displayLabel = /^active$/i.test(label) ? 'Running' : label;
    return `<span class="pct-pill pct-pill-green">${displayLabel}</span>`;
}

async function loadRentals() {
    ensurePctModernUiStyles();
    const res = await fetch('/api/rentals');
    const rentals = await res.json();
    const allRentals = Array.isArray(rentals) ? rentals : [];
    window._pctRentalsCache = allRentals.filter(r => {
        const st = String(r.status || '').trim().toLowerCase();
        return !['returned', 'return'].includes(st) && !r.pickup_date;
    });
    document.getElementById('mainContent').innerHTML = `
        <div class="pct-ui-card">
            <div class="pct-ui-header">
                <div>
                    <h2 class="pct-ui-title">Rentals &amp; Deliveries</h2>
                    <p class="pct-ui-sub">Manage equipment rentals, customer delivery signatures, and handover PDFs</p>
                </div>
                <div class="pct-ui-actions">
                    <button class="pct-btn pct-btn-primary" onclick="showNewRental()">+ New Rental</button>
                </div>
            </div>
            <div class="table-container">
                <table class="pct-ui-table">
                    <thead>
                        <tr><th>#</th><th>Customer</th><th>Equipment</th><th>Start</th><th>End</th><th>Status</th><th>Total</th><th>Signature</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        ${window._pctRentalsCache.map(r => `<tr>
                            <td data-label="#"><strong>${r.rental_number || '-'}</strong></td>
                            <td data-label="Customer">${r.customer_name || '-'}</td>
                            <td data-label="Equipment">${r.equipment_model || '-'}</td>
                            <td data-label="Start">${r.start_date ? new Date(r.start_date).toLocaleDateString() : '-'}</td>
                            <td data-label="End">${r.end_date ? new Date(r.end_date).toLocaleDateString() : '-'}</td>
                            <td data-label="Status">${renderRentalStatusBadge(r)}</td>
                            <td data-label="Total"><strong>$${Number(r.subtotal || 0).toFixed(2)}</strong></td>
                            <td data-label="Signature">${r.signature_image ? `<span class="pct-pill pct-pill-green">✓ ${r.signed_by || 'Signed'}</span>` : '<span class="pct-pill pct-pill-amber">Pending</span>'}</td>
                            <td data-label="Actions">
                                <div class="pct-ui-actions">
                                    <button class="pct-btn pct-btn-sign pct-btn-sm" onclick="openRentalSignModal(${r.id})">✍️ ${r.signature_image ? 'Re-Sign' : 'Sign'}</button>
                                    <button class="pct-btn pct-btn-secondary pct-btn-sm" onclick="openRentalPhotosModal(${r.id})">📷 Photos</button>
                                    <button class="pct-btn pct-btn-pdf pct-btn-sm" onclick="downloadPDF(${r.id})">📄 PDF</button>
                                </div>
                            </td>
                        </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748B;padding:24px;">No rentals recorded yet.</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>

        <div id="rentalModal" class="modal">
            <div class="modal-content">
                <div class="pct-modal-head">
                    <div>
                        <h3>New Equipment Rental</h3>
                        <p class="pct-ui-sub">Register a rental agreement and delivery schedule</p>
                    </div>
                    <button type="button" class="pct-modal-close" onclick="closeModal('rentalModal')">&times;</button>
                </div>
                <div class="pct-form-grid">
                    <div class="pct-field"><label class="pct-label">Rental #</label><input id="rentalNumber" class="pct-input" placeholder="e.g. RNT-2026-001"></div>
                    <div class="pct-field"><label class="pct-label">Customer</label><select id="customerId" class="pct-select"></select></div>
                    <div class="pct-field"><label class="pct-label">Equipment</label><select id="equipmentId" class="pct-select"></select></div>
                    <div class="pct-field"><label class="pct-label">Start Date</label><input type="date" id="startDate" class="pct-input"></div>
                    <div class="pct-field"><label class="pct-label">End Date</label><input type="date" id="endDate" class="pct-input"></div>
                </div>
                <div class="pct-field"><label class="pct-label">Delivery Notes</label><textarea id="rentalNotes" class="pct-textarea" placeholder="Site instructions, contacts, or accessories included..."></textarea></div>
                <div class="pct-modal-footer">
                    <button type="button" class="pct-btn pct-btn-secondary" onclick="closeModal('rentalModal')">Cancel</button>
                    <button type="button" class="pct-btn pct-btn-primary" onclick="saveRental()">Create Rental</button>
                </div>
            </div>
        </div>

        <div id="rentalSigModal" class="modal">
            <div class="modal-content">
                <div class="pct-modal-head">
                    <div>
                        <h3 id="rentalSigTitle">Rental Delivery Signature</h3>
                        <p class="pct-ui-sub">Sign using mouse, touch screen, or stylus</p>
                    </div>
                    <button type="button" class="pct-modal-close" onclick="closeModal('rentalSigModal')">&times;</button>
                </div>
                <div id="rentalExistingSigWrap"></div>
                <div class="pct-field">
                    <label class="pct-label">Signed By (Customer Representative) *</label>
                    <input id="rentalSignerName" class="pct-input" placeholder="Enter full name of person receiving equipment">
                </div>
                <div class="pct-field">
                    <label class="pct-label">Digital Signature *</label>
                    <div class="pct-sig-pad-wrap">
                        <canvas id="rentalSigCanvas" class="pct-sig-canvas" width="520" height="160"></canvas>
                    </div>
                </div>
                <div class="pct-field" style="margin-top:12px;padding-top:12px;border-top:1px dashed #cbd5e1;">
                    <label class="pct-label">ProCoating Representative Name</label>
                    <input id="rentalRepSignerName" class="pct-input" placeholder="Full name of ProCoating representative delivering equipment">
                </div>
                <div class="pct-field">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <label class="pct-label" style="margin:0;">ProCoating Rep Digital Signature</label>
                        <button type="button" class="pct-btn pct-btn-secondary pct-btn-sm" onclick="window._pctClearRentalRepSig && window._pctClearRentalRepSig()">↺ Clear Rep Pad</button>
                    </div>
                    <div class="pct-sig-pad-wrap">
                        <canvas id="rentalRepSigCanvas" class="pct-sig-canvas" width="520" height="130"></canvas>
                    </div>
                </div>
                <div class="pct-sig-footer">
                    <button type="button" class="pct-btn pct-btn-secondary" onclick="window._pctRentalSigPad && window._pctRentalSigPad.clear()">↺ Clear Pad</button>
                    <div class="pct-ui-actions">
                        <button type="button" class="pct-btn pct-btn-secondary" onclick="closeModal('rentalSigModal')">Cancel</button>
                        <button type="button" class="pct-btn pct-btn-sign" onclick="saveRentalSignature()">✓ Save Signature</button>
                    </div>
                </div>
            </div>
        </div>`;
    const customers = await (await fetch('/api/customers')).json();
    const equipment = await (await fetch('/api/equipment')).json();
    document.getElementById('customerId').innerHTML = '<option value="">Select Customer...</option>' + customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    document.getElementById('equipmentId').innerHTML = '<option value="">Select Equipment...</option>' + equipment.map(e => `<option value="${e.id}">${e.model} - $${e.daily_rate}/day</option>`).join('');
}

function showNewRental() { openModal('rentalModal'); }

function openRentalSignModal(id) {
    ensurePctModernUiStyles();
    const r = window._pctRentalsCache.find(x => Number(x.id) === Number(id));
    window._pctActiveRentalSignId = id;
    document.getElementById('rentalSigTitle').textContent = `Rental Signature — ${r ? r.rental_number : '#' + id}`;
    document.getElementById('rentalSignerName').value = (r && r.signed_by) ? r.signed_by : '';
    const prevWrap = document.getElementById('rentalExistingSigWrap');
    if (r && r.signature_image) {
        prevWrap.innerHTML = `<div class="pct-sig-verified">
            <div class="pct-sig-verified-meta">✓ Signed by ${r.signed_by || 'Customer'}${r.signed_at ? ' • ' + new Date(r.signed_at).toLocaleString() : ''}</div>
            <img src="${r.signature_image}" alt="Rental Signature">
        </div>`;
    } else {
        prevWrap.innerHTML = '';
    }
    openModal('rentalSigModal');
    requestAnimationFrame(() => {
        window._pctRentalSigPad = initRentalSigPad('rentalSigCanvas');
    });
}

async function saveRentalSignature() {
    const id = window._pctActiveRentalSignId;
    const signed_by = (document.getElementById('rentalSignerName').value || '').trim();
    if (!signed_by) { alert('Please enter signer name.'); return; }
    if (!window._pctRentalSigPad || window._pctRentalSigPad.isEmpty()) { alert('Please draw a signature first.'); return; }
    const res = await fetch(`/api/rentals/${id}/signature`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signed_by, signature_image: window._pctRentalSigPad.toDataURL() })
    });
    if (res.ok) {
        closeModal('rentalSigModal');
        await loadRentals();
        alert('Rental signature saved.');
    } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Error saving signature');
    }
}

async function saveRental() {
    const data = { rental_number: document.getElementById('rentalNumber').value, customer_id: document.getElementById('customerId').value, equipment_id: document.getElementById('equipmentId').value, start_date: document.getElementById('startDate').value, end_date: document.getElementById('endDate').value, notes: document.getElementById('rentalNotes').value };
    const res = await fetch('/api/rentals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (res.ok) { closeModal('rentalModal'); loadRentals(); alert('Rental created'); } else alert('Error');
}

function downloadPDF(id) { window.open(`/api/rentals/${id}/pdf`, '_blank'); }

/* PCT_RENTAL_REP_SIG_HELPER */
(function () {
    let repHasDrawn = false;
    let currentRepCanvas = null;

    function bindRepCanvas() {
        const canvas = document.getElementById('rentalRepSigCanvas');
        if (!canvas || canvas.dataset.repBound === '1') return;
        canvas.dataset.repBound = '1';
        currentRepCanvas = canvas;
        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        let drawing = false;
        const getPos = (e) => {
            const rect = canvas.getBoundingClientRect();
            const pt = e.touches && e.touches[0] ? e.touches[0] : e;
            return {
                x: (pt.clientX - rect.left) * (canvas.width / rect.width),
                y: (pt.clientY - rect.top) * (canvas.height / rect.height)
            };
        };
        const start = (e) => {
            drawing = true;
            repHasDrawn = true;
            const p = getPos(e);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            if (e.cancelable) e.preventDefault();
        };
        const move = (e) => {
            if (!drawing) return;
            const p = getPos(e);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            if (e.cancelable) e.preventDefault();
        };
        const end = () => { drawing = false; };

        canvas.addEventListener('mousedown', start);
        canvas.addEventListener('mousemove', move);
        window.addEventListener('mouseup', end);
        canvas.addEventListener('touchstart', start, { passive: false });
        canvas.addEventListener('touchmove', move, { passive: false });
        canvas.addEventListener('touchend', end);

        window._pctClearRentalRepSig = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            repHasDrawn = false;
        };
    }

    // Limpiar y prellenar nombre de Rep al abrir el modal de firma
    const origOpen = window.openRentalSignModal;
    if (typeof origOpen === 'function') {
        window.openRentalSignModal = function (rentalId) {
            const ret = origOpen.apply(this, arguments);
            setTimeout(() => {
                bindRepCanvas();
                if (window._pctClearRentalRepSig) window._pctClearRentalRepSig();
                const repInp = document.getElementById('rentalRepSignerName');
                if (repInp) {
                    const cached = Array.isArray(window._pctRentalsCache)
                        ? window._pctRentalsCache.find(x => Number(x.id) === Number(rentalId))
                        : null;
                    repInp.value = (cached && cached.rep_signed_by) ? cached.rep_signed_by : '';
                }
            }, 40);
            return ret;
        };
    }

    // Anexar firma y nombre del representante en POST /api/rentals/:id/signature
    if (!window._pctRentalRepFetchPatched) {
        window._pctRentalRepFetchPatched = true;
        const origFetch = window.fetch.bind(window);
        window.fetch = async function (input, init) {
            try {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                const method = init && init.method ? String(init.method).toUpperCase() : 'GET';
                if (/\/api\/rentals\/\d+\/signature$/i.test(url) && method === 'POST' && init && typeof init.body === 'string') {
                    const body = JSON.parse(init.body);
                    const repName = (document.getElementById('rentalRepSignerName')?.value || '').trim();
                    if (repName) body.rep_signed_by = repName;
                    if (repHasDrawn && currentRepCanvas) {
                        body.rep_signature_image = currentRepCanvas.toDataURL('image/png');
                    }
                    init = Object.assign({}, init, { body: JSON.stringify(body) });
                }
            } catch (_e) {}
            return origFetch(input, init);
        };
    }
})();
