(function () {
  const _origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/') !== -1 || url.startsWith('/api')) {
        const tok = sessionStorage.getItem('pct_jwt') || '';
        if (tok) {
          init = Object.assign({}, init);
          const hdrs = new Headers(init.headers || (typeof input !== 'string' && input && input.headers) || {});
          if (!hdrs.has('Authorization')) {
            hdrs.set('Authorization', 'Bearer ' + tok);
          }
          init.headers = hdrs;
          if (init.credentials === undefined) init.credentials = 'include';
        }
      }
    } catch (_) {}
    return _origFetch(input, init);
  };
})();

function pctAuthHeaders(extra = {}) {
  let tok = '';
  try { tok = sessionStorage.getItem('pct_jwt') || ''; } catch (_) {}
  return tok ? Object.assign({ 'Authorization': 'Bearer ' + tok }, extra) : extra;
}

let currentUser = null;
let charts = {};

(function () {
    if (window.__pctAuthFetchWrapped) return;
    window.__pctAuthFetchWrapped = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        try {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            if (url.startsWith('/api/') || url.includes('/api/')) {
                init = Object.assign({}, init || {});
                if (!init.credentials) init.credentials = 'include';
                const tok = sessionStorage.getItem('pct_jwt') || localStorage.getItem('pct_jwt') || sessionStorage.getItem('token') || localStorage.getItem('token') || '';
                if (tok) {
                    const h = new Headers(init.headers || {});
                    if (!h.has('Authorization')) h.set('Authorization', 'Bearer ' + tok);
                    init.headers = h;
                }
            }
        } catch (_) {}
        return origFetch(input, init);
    };
})();

async function checkAuth() {
    try {
        const tok = sessionStorage.getItem('pct_jwt') || localStorage.getItem('pct_jwt') || sessionStorage.getItem('token') || localStorage.getItem('token') || '';
        const headers = tok ? { 'Authorization': 'Bearer ' + tok } : {};
        const res = await fetch('/api/auth/me', { credentials: 'include', headers });
        if (!res.ok) {
            try {
                ['pct_jwt', 'token'].forEach(k => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
            } catch (_) {}
            window.location.href = '/login.html';
            return false;
        }
        currentUser = await res.json();
        try {
            const uEl = document.getElementById('userName');
            const rEl = document.getElementById('userRole');
            if (uEl) uEl.innerText = currentUser.username || currentUser.full_name || '';
            if (rEl) rEl.innerText = currentUser.role || '';
            if (typeof loadNotifications === 'function') loadNotifications();
        } catch (uiErr) {
            console.error('UI init warning after auth:', uiErr);
        }
        return true;
    } catch (error) {
        console.error('checkAuth failed:', error);
        window.location.href = '/login.html';
        return false;
    }
}

async function logout() {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (_) {}
    try {
        ['pct_jwt', 'token'].forEach(k => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
    } catch (_) {}
    window.location.href = '/login.html';
}

async function loadPage(page) {
    if (!currentUser) return;
    if (page === 'dashboard') { if (typeof loadDashboard === 'function') await loadDashboard(); }
    else if (page === 'customers') await loadCustomers();
    else if (page === 'equipment') await loadEquipment();
    else if (page === 'vehicles') await loadVehicles();
    else if (page === 'rentals') await loadRentals();
    else if (page === 'workorders') await loadWorkOrders();
    else if (page === 'maintenance') { if (typeof loadMaintenanceModule === 'function') await loadMaintenanceModule(); }
    else if (page === 'inventory') await loadInventory();
    else if (page === 'purchaseorders') await loadPurchaseOrders();
    else if (page === 'reports') await loadReports();
    else if (page === 'backup') await loadBackup();
    else if (page === 'audit') loadAuditLogs();
}

function openModal(id) { document.getElementById(id).style.display = 'flex'; }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }
function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }

const darkModeToggle = document.getElementById('darkModeToggle');
function initDarkMode() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        if (darkModeToggle) darkModeToggle.textContent = '☀️';
    } else {
        document.body.classList.remove('dark-mode');
        if (darkModeToggle) darkModeToggle.textContent = '🌙';
    }
}
function toggleDarkMode() {
    if (document.body.classList.contains('dark-mode')) {
        document.body.classList.remove('dark-mode');
        localStorage.setItem('theme', 'light');
        if (darkModeToggle) darkModeToggle.textContent = '🌙';
    } else {
        document.body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
        if (darkModeToggle) darkModeToggle.textContent = '☀️';
    }
}
if (darkModeToggle) darkModeToggle.addEventListener('click', toggleDarkMode);
initDarkMode();

checkAuth().then(() => loadPage('dashboard'));

// ============ BACKUP FUNCTIONS ============
async function loadBackup() {
    try {
        const res = await fetch('/api/backup/list');
        const backups = await res.json();
        
        let backupsHtml = '';
        if (backups.length === 0) {
            backupsHtml = '<tr><td colspan="4" style="text-align:center;">No backups found. Click "Run Backup Now" to create one.</td></tr>';
        } else {
            backupsHtml = backups.map(b => `
                <tr>
                    <td>${b.name}</td>
                    <td>${b.date_str || '-'}</td>
                    <td>${b.size_mb ? b.size_mb + ' MB' : '-'}</td>
                    <td>
                        <button class="btn-secondary" onclick="window.downloadBackup('${b.name}')">Download</button>
                        <button class="btn-danger" onclick="window.deleteBackup('${b.name}')">Delete</button>
                    </td>
                </tr>
            `).join('');
        }
        
        document.getElementById('mainContent').innerHTML = `
            <div class="card">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
                    <h2>💾 Backup Management</h2>
                    <button class="btn btn-success" onclick="window.runBackup()" id="backupBtn">🔄 Run Backup Now</button>
                </div>
                <p style="margin-top:1rem;">Automatic backups run daily at 2:00 AM.</p>
            </div>
            
            <div class="card">
                <h3>📋 Available Backups</h3>
                <div id="backupStatus"></div>
                <div class="table-container">
                    <table style="width:100%">
                        <thead>
                            <tr><th>Backup Name</th><th>Date</th><th>Size</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${backupsHtml}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch(e) {
        document.getElementById('mainContent').innerHTML = `<div class="card">Error loading backup: ${e.message}</div>`;
    }
}

window.runBackup = async function() {
    const btn = document.getElementById('backupBtn');
    const statusDiv = document.getElementById('backupStatus');
    
    if (btn) {
        btn.innerHTML = 'Running...';
        btn.disabled = true;
    }
    if (statusDiv) statusDiv.innerHTML = '<div style="background:#cfe2ff; padding:10px; border-radius:8px;">Creating backup...</div>';
    
    try {
        const res = await fetch('/api/backup/run', { method: 'POST' });
        const data = await res.json();
        
        if (data.success) {
            if (statusDiv) statusDiv.innerHTML = '<div style="background:#d4edda; padding:10px; border-radius:8px;">Backup completed!</div>';
            setTimeout(() => loadBackup(), 1500);
        } else {
            if (statusDiv) statusDiv.innerHTML = '<div style="background:#f8d7da; padding:10px; border-radius:8px;">Backup failed: ' + data.error + '</div>';
        }
    } catch(e) {
        if (statusDiv) statusDiv.innerHTML = '<div style="background:#f8d7da; padding:10px; border-radius:8px;">Error: ' + e.message + '</div>';
    } finally {
        if (btn) {
            btn.innerHTML = 'Run Backup Now';
            btn.disabled = false;
        }
    }
};

window.downloadBackup = function(filename) {
    window.open('/api/backup/download/' + filename, '_blank');
};

window.deleteBackup = async function(filename) {
    if (confirm('Delete ' + filename + '?')) {
        const res = await fetch('/api/backup/delete/' + filename, { method: 'DELETE' });
        if (res.ok) {
            loadBackup();
            alert('Backup deleted');
        } else {
            alert('Error deleting backup');
        }
    }
};
