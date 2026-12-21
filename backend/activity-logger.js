function sanitizePayload(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 3) return obj;
  if (Array.isArray(obj)) return obj.slice(0, 20).map(item => sanitizePayload(item, depth + 1));
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (/password|pass|token|secret|authorization/i.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (/signature|image|photo|base64|file_data/i.test(k) && typeof v === 'string' && v.length > 120) {
      clean[k] = `[MEDIA_DATA:${v.length}_chars]`;
    } else if (typeof v === 'string' && v.length > 400) {
      clean[k] = v.slice(0, 400) + '...';
    } else if (v && typeof v === 'object') {
      clean[k] = sanitizePayload(v, depth + 1);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function decodeJwtFallback(req) {
  try {
    const auth = req.headers.authorization || '';
    const cookieHeader = req.headers.cookie || '';
    let token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token && cookieHeader) {
      const m = cookieHeader.match(/(?:token|jwt|auth_token)=([^;]+)/i);
      if (m) token = decodeURIComponent(m[1]);
    }
    if (!token || token.split('.').length < 2) return null;
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
    return payload && typeof payload === 'object' ? payload : null;
  } catch (_) {
    return null;
  }
}

function classifyRequest(method, path) {
  const cleanPath = String(path || '').split('?')[0];
  const segments = cleanPath.split('/').filter(Boolean);
  const idSeg = segments.find(s => /^\d+$/.test(s)) || null;

  let moduleName = 'General';
  if (/login|auth|logout/i.test(cleanPath)) moduleName = 'Authentication';
  else if (/\/users/i.test(cleanPath)) moduleName = 'Users & Roles';
  else if (/\/quotations/i.test(cleanPath)) moduleName = 'Quotations';
  else if (/\/internal-orders|dispatch/i.test(cleanPath)) moduleName = 'Dispatch & Orders';
  else if (/\/equipment/i.test(cleanPath)) moduleName = 'Equipment Fleet';
  else if (/\/inventory/i.test(cleanPath)) moduleName = 'Inventory & Parts';
  else if (/\/customers|contacts/i.test(cleanPath)) moduleName = 'Customers';
  else if (/\/work-orders|work_orders/i.test(cleanPath)) moduleName = 'Work Orders';
  else if (/\/rentals/i.test(cleanPath)) moduleName = 'Rentals';
  else if (/\/purchase-orders|purchase_orders/i.test(cleanPath)) moduleName = 'Purchase Orders';
  else if (/\/settlement/i.test(cleanPath)) moduleName = 'Monthly Settlement';
  else if (/\/backup/i.test(cleanPath)) moduleName = 'System Backup';

  let action = method;
  if (/login/i.test(cleanPath)) action = 'LOGIN';
  else if (/logout/i.test(cleanPath)) action = 'LOGOUT';
  else if (/handover|sign/i.test(cleanPath)) action = 'SIGN_OFF';
  else if (/checklist/i.test(cleanPath)) action = 'CHECKLIST';
  else if (/photo|upload/i.test(cleanPath)) action = 'UPLOAD_PHOTO';
  else if (/expense|part/i.test(cleanPath)) action = 'ADD_COST_PART';
  else if (/status/i.test(cleanPath)) action = 'STATUS_CHANGE';
  else if (/password/i.test(cleanPath)) action = 'PASSWORD_RESET';
  else if (/backup/i.test(cleanPath)) action = 'BACKUP';
  else if (method === 'POST') action = 'CREATE';
  else if (method === 'PUT' || method === 'PATCH') action = 'UPDATE';
  else if (method === 'DELETE') action = 'DELETE';

  const entityType = segments[1] || 'system';
  return { moduleName, action, entityType, entityId: idSeg, cleanPath };
}

function registerActivityLogger(app, poolRef) {
  const pool = { query: (...args) => (typeof poolRef === "function" ? poolRef() : poolRef).query(...args) };
  // Global Express audit middleware for all mutating & auth requests
  app.use((req, res, next) => {
    const method = (req.method || 'GET').toUpperCase();
    const origUrl = req.originalUrl || req.url || '';
    if (!origUrl.startsWith('/api/')) return next();
    if (method === 'GET' && !/\/backup|export/i.test(origUrl)) return next();
    if (/\/api\/activity-logs/i.test(origUrl)) return next();

    const bodySnapshot = sanitizePayload(req.body || {});
    const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim();
    const ua = (req.headers['user-agent'] || '').toString().slice(0, 300);

    res.on('finish', async () => {
      try {
        const status = res.statusCode || 200;
        const { moduleName, action, entityType, entityId, cleanPath } = classifyRequest(method, origUrl);

        let u = req.user || (req.session && req.session.user) || decodeJwtFallback(req) || {};
        let userId = u.id || u.userId || null;
        let username = u.username || u.user || (bodySnapshot && bodySnapshot.username) || null;
        let fullName = u.full_name || u.fullName || u.name || null;

        if (!fullName && username) {
          const uRes = await pool.query(
            'SELECT id, username, full_name FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1) LIMIT 1',
            [username]
          );
          if (uRes.rows.length) {
            userId = userId || uRes.rows[0].id;
            username = uRes.rows[0].username;
            fullName = uRes.rows[0].full_name;
          }
        }

        const actor = fullName ? `${fullName} (${username})` : (username || 'Anonymous / System');
        const outcome = status >= 400 ? `FAILED (${status})` : 'OK';
        const targetLabel = entityId ? `${entityType} #${entityId}` : entityType;
        const desc = `${actor} executed ${action} on ${moduleName} [${targetLabel}] -> ${outcome}`;

        await pool.query(
          `INSERT INTO user_activity_logs
           (user_id, username, full_name, action, module, entity_type, entity_id, description, ip_address, user_agent, request_method, request_path, status_code, payload_summary)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            userId,
            username || 'unknown',
            fullName || username || 'Unknown User',
            status >= 400 && action === 'LOGIN' ? 'LOGIN_FAILED' : action,
            moduleName,
            entityType,
            entityId,
            desc,
            ip,
            ua,
            method,
            cleanPath,
            status,
            JSON.stringify(bodySnapshot)
          ]
        );
      } catch (err) {
        console.warn('Activity log write skipped:', err.message);
      }
    });

    next();
  });

  // Query logs with filters
  app.get('/api/activity-logs', async (req, res) => {
    try {
      const { user, module, action, from, to, q, limit } = req.query;
      const where = [];
      const params = [];

      if (user) {
        params.push(user);
        where.push(`LOWER(username) = LOWER($${params.length})`);
      }
      if (module) {
        params.push(module);
        where.push(`module = $${params.length}`);
      }
      if (action) {
        params.push(action);
        where.push(`action = $${params.length}`);
      }
      if (from) {
        params.push(`${from} 00:00:00`);
        where.push(`created_at >= $${params.length}::timestamptz`);
      }
      if (to) {
        params.push(`${to} 23:59:59`);
        where.push(`created_at <= $${params.length}::timestamptz`);
      }
      if (q && String(q).trim()) {
        params.push(`%${String(q).trim()}%`);
        where.push(`(description ILIKE $${params.length} OR username ILIKE $${params.length} OR full_name ILIKE $${params.length} OR request_path ILIKE $${params.length})`);
      }

      const maxRows = Math.min(Math.max(Number(limit) || 200, 10), 1000);
      params.push(maxRows);
      const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const [logsRes, usersRes, modulesRes, actionsRes] = await Promise.all([
        pool.query(`SELECT * FROM user_activity_logs ${sqlWhere} ORDER BY created_at DESC LIMIT $${params.length}`, params),
        pool.query(`SELECT DISTINCT username, COALESCE(full_name, username) AS full_name FROM user_activity_logs WHERE username IS NOT NULL ORDER BY username ASC`),
        pool.query(`SELECT DISTINCT module FROM user_activity_logs WHERE module IS NOT NULL ORDER BY module ASC`),
        pool.query(`SELECT DISTINCT action FROM user_activity_logs WHERE action IS NOT NULL ORDER BY action ASC`)
      ]);

      res.json({
        logs: logsRes.rows,
        filters: {
          users: usersRes.rows,
          modules: modulesRes.rows.map(r => r.module),
          actions: actionsRes.rows.map(r => r.action)
        }
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Export filtered logs to CSV
  app.get('/api/activity-logs/export.csv', async (req, res) => {
    try {
      const { rows } = await pool.query(
        'SELECT id, created_at, username, full_name, action, module, entity_type, entity_id, description, ip_address, request_method, request_path, status_code FROM user_activity_logs ORDER BY created_at DESC LIMIT 5000'
      );
      const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['ID', 'Timestamp', 'Username', 'Full Name', 'Action', 'Module', 'Entity', 'Entity ID', 'Description', 'IP Address', 'Method', 'Path', 'Status'];
      const lines = [header.join(',')].concat(
        rows.map(r => [
          r.id,
          new Date(r.created_at).toISOString(),
          r.username,
          r.full_name,
          r.action,
          r.module,
          r.entity_type,
          r.entity_id,
          r.description,
          r.ip_address,
          r.request_method,
          r.request_path,
          r.status_code
        ].map(esc).join(','))
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="ProCoating_Activity_Audit_${new Date().toISOString().slice(0,10)}.csv"`);
      res.send(lines.join('\n'));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = registerActivityLogger;
