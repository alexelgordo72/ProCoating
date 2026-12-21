const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

const app = express();
app.set('trust proxy', 1);
const PORT = 5000;
const JWT_SECRET = 'procoating_secret';

// CORS
app.use(cors({ origin: (origin, cb) => cb(null, !origin || /^https?:\/\/(192\.168\.80\.10|10\.147\.20\.1|localhost|127\.0\.0\.1|[a-z0-9-]+\.trycloudflare\.com|app\.procoatingpr\.com)(:\d+)?$/.test(origin)), credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '15mb' }));

// PCT_SIG_MW_START
app.use('/api/quotations', (req, res, next) => {
    if ((req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') && req.body && (req.body.signature_image !== undefined || req.body.signed_by !== undefined)) {
        const sigImg = req.body.signature_image ? String(req.body.signature_image) : null;
        const sigBy = req.body.signed_by ? String(req.body.signed_by).trim() : null;
        if (sigImg || sigBy) {
            const origJson = res.json.bind(res);
            res.json = function (payload) {
                res.json = origJson;
                const mId = (req.path || '').match(/^\/(\d+)/);
                const qId = (payload && (payload.id || (payload.quotation && payload.quotation.id))) || (mId ? parseInt(mId[1], 10) : null);
                if (qId && res.statusCode >= 200 && res.statusCode < 300) {
                    pool.query(
                        `UPDATE quotations
                         SET signature_image = COALESCE($1, signature_image),
                             signed_by = COALESCE($2, signed_by),
                             signed_at = CASE WHEN $1 IS NOT NULL THEN CURRENT_TIMESTAMP ELSE signed_at END
                         WHERE id = $3`,
                        [sigImg, sigBy, qId]
                    ).then(() => {
                        if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
                            const target = (payload.quotation && typeof payload.quotation === 'object') ? payload.quotation : payload;
                            if (sigImg) target.signature_image = sigImg;
                            if (sigBy) target.signed_by = sigBy;
                        }
                        origJson(payload);
                    }).catch(() => origJson(payload));
                    return res;
                }
                return origJson(payload);
            };
        }
    }
    next();
});
// PCT_SIG_MW_END

// PCT_QUOTE_CREW_SAVE_MW_START
app.use('/api/quotations', (req, res, next) => {
    if ((req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') && req.body) {
        const b = req.body;
        const hasCrew = b.technician_id !== undefined ||
                        b.installation_operator_ids !== undefined ||
                        b.transport_employee_ids !== undefined ||
                        b.transport_contractor_ids !== undefined;
        if (hasCrew) {
            const qMeta = {"id": "integer", "quote_number": "character varying", "customer_id": "integer", "contact_id": "integer", "service_type": "character varying", "issue_date": "date", "valid_until": "date", "status": "character varying", "subtotal": "numeric", "tax_rate": "numeric", "tax_amount": "numeric", "total_amount": "numeric", "payment_terms": "character varying", "notes": "text", "created_by": "character varying", "created_at": "timestamp without time zone", "approved_accounting_quote": "character varying", "technician_id": "integer", "installer_ids": "text", "transport_employee_ids": "text", "transport_contractor_ids": "text", "signature_data": "text", "signed_by": "character varying", "signed_at": "timestamp without time zone", "signature_image": "text"};
            const fmt = (col, val) => {
                const dt = String(qMeta[col] || '').toLowerCase();
                const ids = (Array.isArray(val) ? val : String(val || '').replace(/^[\[\{]+\vert{}[\]\}]+$/g, '').split(/[\s,]+/))
                    .map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0);
                const uniq = Array.from(new Set(ids));
                if (dt === 'array') return uniq;
                if (dt === 'json' || dt === 'jsonb') return JSON.stringify(uniq);
                return uniq.length ? uniq.join(',') : null;
            };
            const origJson = res.json.bind(res);
            res.json = function (payload) {
                res.json = origJson;
                const mId = (req.path || '').match(/^\/(\d+)/);
                const qId = (payload && (payload.id || (payload.quotation && payload.quotation.id))) || (mId ? parseInt(mId[1], 10) : null);
                if (qId && res.statusCode >= 200 && res.statusCode < 300) {
                    const sets = [];
                    const params = [];
                    const add = (col, val) => {
                        if (!Object.prototype.hasOwnProperty.call(qMeta, col)) return;
                        params.push(val);
                        sets.push(`${col} = $${params.length}`);
                    };
                    if (b.technician_id !== undefined) {
                        const tid = parseInt(b.technician_id, 10);
                        add('technician_id', Number.isInteger(tid) && tid > 0 ? tid : null);
                    }
                    if (b.installation_operator_ids !== undefined) add('installation_operator_ids', fmt('installation_operator_ids', b.installation_operator_ids));
                    if (b.transport_employee_ids !== undefined) add('transport_employee_ids', fmt('transport_employee_ids', b.transport_employee_ids));
                    if (b.transport_contractor_ids !== undefined) add('transport_contractor_ids', fmt('transport_contractor_ids', b.transport_contractor_ids));
                    if (sets.length) {
                        params.push(qId);
                        pool.query(`UPDATE quotations SET ${sets.join(', ')} WHERE id = $${params.length}`, params)
                            .then(() => origJson(payload))
                            .catch(() => origJson(payload));
                        return res;
                    }
                }
                return origJson(payload);
            };
        }
    }
    next();
});
// PCT_QUOTE_CREW_SAVE_MW_END


// PCT_DISPATCH_CREW_MW_START
app.use('/api/internal-orders', (req, res, next) => {
    if (req.method === 'POST' && req.body && req.body.quotation_id) {
        const qId = parseInt(req.body.quotation_id, 10);
        if (Number.isInteger(qId) && qId > 0) {
            const origJson = res.json.bind(res);
            res.json = function (payload) {
                res.json = origJson;
                const oId = payload && (payload.id || (payload.order && payload.order.id));
                if (oId && res.statusCode >= 200 && res.statusCode < 300) {
                    pool.query(
                        `SELECT q.installer_ids AS inst_ids,
                                q.transport_employee_ids AS te_ids,
                                q.transport_contractor_ids AS tc_ids
                         FROM quotations q WHERE q.id = $1`,
                        [qId]
                    ).then(r => {
                        const row = r.rows[0] || {};
                        const toStr = (v) => Array.isArray(v) ? v.join(',') : (v == null ? null : String(v));
                        return pool.query(
                            `UPDATE internal_orders
                             SET installation_operator_ids = COALESCE($1, installation_operator_ids),
                                 transport_employee_ids = COALESCE($2, transport_employee_ids),
                                 transport_contractor_ids = COALESCE($3, transport_contractor_ids)
                             WHERE id = $4`,
                            [toStr(row.inst_ids), toStr(row.te_ids), toStr(row.tc_ids), oId]
                        );
                    }).then(() => origJson(payload)).catch(() => origJson(payload));
                    return res;
                }
                return origJson(payload);
            };
        }
    }
    next();
});
// PCT_DISPATCH_CREW_MW_END


const registerActivityLogger = require('./activity-logger');
registerActivityLogger(app, () => pool);
const { registerAutoRentalHook } = require('./auto-rental');
registerAutoRentalHook(app, () => pool);


// Multer para archivos
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, unique + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

// PostgreSQL
const pool = new Pool({
    host: 'localhost',
    port: 5432,
    user: 'procoatuser',
    password: 'Gonda0216*',
    database: 'procoatingdb',
});

// ============ HEALTH ============
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'API running' });
});

// ============ AUTH ============
const bcryptLib = require('bcrypt');

app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const result = await pool.query(`
            SELECT u.*, r.name AS role_name
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.id
            WHERE u.username = $1 AND u.is_active = TRUE
        `, [username]);
        if (result.rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });
        const user = result.rows[0];
        const valid = user.password.startsWith('$2')
            ? await bcryptLib.compare(password, user.password)
            : crypto.createHash('md5').update(password).digest('hex') === user.password;
        if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

        await pool.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);
        const role = user.role_name || 'operator';
        const token = jwt.sign(
            { id: user.id, username: user.username, full_name: user.full_name, role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie('token', token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: isHttps,
        maxAge: 24 * 60 * 60 * 1000
    });
        res.json({
            success: true,
            token,
            user: { id: user.id, username: user.username, full_name: user.full_name, role }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/auth/me', async (req, res) => {
    const authHeader = req.headers['authorization'] || '';
const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
const token = (req.cookies && req.cookies.token) || bearerToken || req.headers['x-auth-token'] || '';
    if (!token) return res.status(401).json({ error: 'Not authenticated' });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        res.json({
            id: decoded.id,
            username: decoded.username,
            full_name: decoded.full_name || decoded.username,
            role: decoded.role || 'operator'
        });
    } catch (err) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

app.post('/api/auth/logout', (req, res) => {
    const isHttpsLogout = req.secure || req.headers['x-forwarded-proto'] === 'https';
res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsLogout
});
    res.json({ success: true });
});

// ============ CUSTOMERS ============
app.get('/api/customers', async (req, res) => {
    const result = await pool.query('SELECT * FROM customers ORDER BY id');
    res.json(result.rows);
});

app.post('/api/customers', async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Customer name is required' });
        const phone = req.body.phone ? String(req.body.phone).trim() : null;
        const email = req.body.email ? String(req.body.email).trim() : null;
        const address = req.body.address ? String(req.body.address).trim() : null;
        const contact_person = req.body.contact_person ? String(req.body.contact_person).trim() : null;
        const result = await pool.query(
            'INSERT INTO customers (name, phone, email, address, contact_person) VALUES ($1,$2,$3,$4,$5) RETURNING *',
            [name, phone, email, address, contact_person]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/customers/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!id) return res.status(400).json({ error: 'Invalid customer ID' });
        const name = String(req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Customer name is required' });
        const phone = req.body.phone != null && String(req.body.phone).trim() !== '' ? String(req.body.phone).trim() : null;
        const email = req.body.email != null && String(req.body.email).trim() !== '' ? String(req.body.email).trim() : null;
        const address = req.body.address != null && String(req.body.address).trim() !== '' ? String(req.body.address).trim() : null;
        const contact_person = req.body.contact_person != null && String(req.body.contact_person).trim() !== '' ? String(req.body.contact_person).trim() : null;
        const result = await pool.query(
            `UPDATE customers
             SET name = $1, phone = $2, email = $3, address = $4, contact_person = COALESCE($5, contact_person)
             WHERE id = $6
             RETURNING *`,
            [name, phone, email, address, contact_person, id]
        );
        if (!result.rows.length) return res.status(404).json({ error: 'Customer not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/customers/:id', async (req, res) => {
    await pool.query('DELETE FROM customers WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// ============ EQUIPMENT ============
app.get('/api/public/equipment/qr/:code', async (req, res) => {
    try {
        const rawCode = String(req.params.code || '').trim();
        if (!rawCode) return res.status(400).json({ error: 'QR code is required' });
        const numMatch = rawCode.match(/^(?:PCT-EQ-)?(\d+)$/i);
        const numericId = numMatch ? parseInt(numMatch[1], 10) : -1;

        const eqRes = await pool.query(
            `SELECT * FROM equipment
             WHERE LOWER(TRIM(COALESCE(qr_code, ''))) = LOWER($1)
                OR LOWER(TRIM(COALESCE(serial_number, ''))) = LOWER($1)
                OR ($2 > 0 AND id = $2)
             LIMIT 1`,
            [rawCode, numericId]
        );
        if (!eqRes.rows.length) {
            return res.status(404).json({ error: 'Equipment not found' });
        }
        const eq = eqRes.rows[0];

        let rentals = [];
        try {
            const rRes = await pool.query(
                `SELECT r.*, c.name AS customer_name
                 FROM rentals r
                 LEFT JOIN customers c ON c.id = r.customer_id
                 WHERE r.equipment_id = $1
                 ORDER BY r.id DESC
                 LIMIT 25`,
                [eq.id]
            );
            rentals = rRes.rows;
        } catch (_) {}

        let work_orders = [];
        try {
            const wRes = await pool.query(
                'SELECT * FROM work_orders WHERE equipment_id = $1 ORDER BY id DESC LIMIT 25',
                [eq.id]
            );
            work_orders = wRes.rows;
        } catch (_) {}

        let status_history = [];
        try {
            const hRes = await pool.query(
                'SELECT * FROM equipment_status_history WHERE equipment_id = $1 ORDER BY id DESC LIMIT 25',
                [eq.id]
            );
            status_history = hRes.rows;
        } catch (_) {}

        res.json({ equipment: eq, rentals, work_orders, status_history });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PCT_SIG_ROUTES_START
app.get('/api/quotations/:id/signature', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const { rows } = await pool.query('SELECT id, signed_by, signed_at, signature_image FROM quotations WHERE id = $1', [id]);
        if (!rows.length) return res.status(404).json({ error: 'Quotation not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/quotations/:id/signature', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const signature_image = req.body.signature_image ? String(req.body.signature_image) : null;
        const signed_by = req.body.signed_by ? String(req.body.signed_by).trim() : null;
        if (!signature_image) return res.status(400).json({ error: 'signature_image is required' });
        const { rows } = await pool.query(
            `UPDATE quotations
             SET signature_image = $1,
                 signed_by = COALESCE($2, signed_by),
                 signed_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING id, signed_by, signed_at, signature_image`,
            [signature_image, signed_by, id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Quotation not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// PCT_SIG_ROUTES_END

// PCT_DISPATCH_CREW_START
const pctToIntIds = (val) => {
    if (val === null || val === undefined || val === '') return [];
    if (Array.isArray(val)) {
        return Array.from(new Set(val.map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0)));
    }
    const s = String(val).trim();
    if (!s) return [];
    const cleaned = s.replace(/^[\[\{]+|[\]\}]+$/g, '');
    return Array.from(new Set(cleaned.split(/[\s,]+/).map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0)));
};

app.get('/api/quotations/:id/dispatch-crew', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const { rows } = await pool.query(
            `SELECT q.id,
                    q.technician_id AS technician_id,
                    q.installer_ids AS installation_operator_ids,
                    q.transport_employee_ids AS transport_employee_ids,
                    q.transport_contractor_ids AS transport_contractor_ids
             FROM quotations q
             WHERE q.id = $1`,
            [id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Quotation not found' });
        const q = rows[0];

        const techIds = pctToIntIds(q.technician_id);
        const instIds = pctToIntIds(q.installation_operator_ids);
        const transpEmpIds = pctToIntIds(q.transport_employee_ids);
        const transpContIds = pctToIntIds(q.transport_contractor_ids);

        const allStaffIds = Array.from(new Set([...techIds, ...instIds, ...transpEmpIds]));
        const staffMap = {};
        if (allStaffIds.length) {
            const sRes = await pool.query(
                `SELECT id, COALESCE(NULLIF(TRIM(name::text), ''), NULLIF(TRIM(email::text), ''), 'ID #' || id::text) AS name FROM employees WHERE id = ANY($1::int[])`,
                [allStaffIds]
            );
            sRes.rows.forEach(r => { staffMap[String(r.id)] = { id: r.id, name: r.name }; });
        }

        const contMap = {};
        if (transpContIds.length) {
            const cRes = await pool.query(
                `SELECT id, name, specialty, phone FROM contractors WHERE id = ANY($1::int[])`,
                [transpContIds]
            );
            cRes.rows.forEach(r => { contMap[String(r.id)] = r; });
        }

        const mapStaff = (ids) => ids.map(i => staffMap[String(i)] || { id: i, name: `ID #${i}` });
        const mapCont = (ids) => ids.map(i => contMap[String(i)] || { id: i, name: `Contractor #${i}` });

        res.json({
            quotation_id: q.id,
            technician: techIds.length ? mapStaff([techIds[0]])[0] : null,
            installation_operators: mapStaff(instIds),
            transport_employees: mapStaff(transpEmpIds),
            transport_contractors: mapCont(transpContIds)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// PCT_DISPATCH_CREW_END

// PCT_STAFF_OPTIONS_START
const pctParseStaffCategories = (val) => {
    const allowed = ['technician', 'installation_operator', 'transport', 'general'];
    const raw = Array.isArray(val) ? val : String(val || '').split(',');
    let list = Array.from(new Set(raw.map(s => String(s || '').trim().toLowerCase()).filter(s => allowed.includes(s))));
    if (list.length > 1) list = list.filter(s => s !== 'general');
    return list.length ? list : ['general'];
};

app.get('/api/staff-options', async (req, res) => {
    try {
        const { rows } = await pool.query(`SELECT id, COALESCE(NULLIF(TRIM(name::text), ''), NULLIF(TRIM(email::text), ''), 'ID #' || id::text) AS name, COALESCE(role::text, '') AS role, COALESCE(NULLIF(TRIM(staff_category), ''), 'general') AS staff_category FROM employees WHERE COALESCE(is_active, true) = true ORDER BY name ASC`);
        const mapped = rows.map(r => {
            const cats = pctParseStaffCategories(r.staff_category);
            return { ...r, staff_category: cats.join(','), staff_categories: cats };
        });
        const cat = String(req.query.category || '').trim().toLowerCase();
        if (cat) {
            return res.json(mapped.filter(r => r.staff_categories.includes(cat)));
        }
        res.json(mapped);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.patch('/api/staff-options/:id/category', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const input = req.body.staff_categories !== undefined ? req.body.staff_categories : req.body.staff_category;
        const cats = pctParseStaffCategories(input);
        const joined = cats.join(',');
        const { rows } = await pool.query('UPDATE employees SET staff_category = $1 WHERE id = $2 RETURNING id, staff_category', [joined, id]);
        if (!rows.length) return res.status(404).json({ error: 'Staff record not found' });
        res.json({ id: rows[0].id, staff_category: joined, staff_categories: cats });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// PCT_STAFF_OPTIONS_END

app.get('/api/contractors', async (req, res) => {
    try {
        const { rows } = await pool.query(`
            SELECT c.id, c.name, c.specialty, c.phone, c.email, c.tax_id, c.is_active, c.created_at,
                   COALESCE(
                     (SELECT json_agg(
                        json_build_object(
                          'id', cc.id,
                          'contractor_id', cc.contractor_id,
                          'full_name', cc.full_name,
                          'phone', cc.phone,
                          'email', cc.email,
                          'created_at', cc.created_at
                        ) ORDER BY cc.id ASC
                      )
                      FROM contractor_contacts cc
                      WHERE cc.contractor_id = c.id),
                     '[]'::json
                   ) AS contacts
            FROM contractors c
            ORDER BY c.id DESC
        `);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/contractors', async (req, res) => {
    const client = await pool.connect();
    try {
        const name = String(req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Contractor name is required' });
        const specialty = String(req.body.specialty || 'Transport / Installation').trim() || 'Transport / Installation';
        const phone = req.body.phone ? String(req.body.phone).trim() : null;
        const email = req.body.email ? String(req.body.email).trim() : null;
        const tax_id = req.body.tax_id ? String(req.body.tax_id).trim() : null;
        const is_active = req.body.is_active === undefined ? true : Boolean(req.body.is_active);
        const initialContacts = Array.isArray(req.body.contacts) ? req.body.contacts : [];

        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO contractors (name, specialty, phone, email, tax_id, is_active)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, name, specialty, phone, email, tax_id, is_active, created_at`,
            [name, specialty, phone, email, tax_id, is_active]
        );
        const contractor = rows[0];
        const insertedContacts = [];

        for (const ct of initialContacts) {
            const fullName = String((ct && (ct.full_name || ct.name)) || '').trim();
            if (!fullName) continue;
            const cPhone = ct.phone ? String(ct.phone).trim() : null;
            const cEmail = ct.email ? String(ct.email).trim() : null;
            const cRes = await client.query(
                `INSERT INTO contractor_contacts (contractor_id, full_name, phone, email)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id, contractor_id, full_name, phone, email, created_at`,
                [contractor.id, fullName, cPhone, cEmail]
            );
            insertedContacts.push(cRes.rows[0]);
        }

        await client.query('COMMIT');
        res.status(201).json({ ...contractor, contacts: insertedContacts });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.put('/api/contractors/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const name = String(req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Contractor name is required' });
        const specialty = String(req.body.specialty || 'Transport / Installation').trim() || 'Transport / Installation';
        const phone = req.body.phone ? String(req.body.phone).trim() : null;
        const email = req.body.email ? String(req.body.email).trim() : null;
        const tax_id = req.body.tax_id ? String(req.body.tax_id).trim() : null;
        const is_active = req.body.is_active === undefined ? true : Boolean(req.body.is_active);
        const { rows } = await pool.query(
            `UPDATE contractors
             SET name = $1, specialty = $2, phone = $3, email = $4, tax_id = $5, is_active = $6
             WHERE id = $7
             RETURNING id, name, specialty, phone, email, tax_id, is_active, created_at`,
            [name, specialty, phone, email, tax_id, is_active, id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Contractor not found' });
        const cRes = await pool.query(
            'SELECT id, contractor_id, full_name, phone, email, created_at FROM contractor_contacts WHERE contractor_id = $1 ORDER BY id ASC',
            [id]
        );
        res.json({ ...rows[0], contacts: cRes.rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/contractors/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const { rowCount } = await pool.query('DELETE FROM contractors WHERE id = $1', [id]);
        if (!rowCount) return res.status(404).json({ error: 'Contractor not found' });
        res.json({ ok: true, id });
    } catch (err) {
        if (err.code === '23503') {
            return res.status(409).json({ error: 'Contractor is linked to existing records' });
        }
        res.status(500).json({ error: err.message });
    }
});

// Contractor Employees / Multiple Contacts CRUD
app.get('/api/contractors/:id/contacts', async (req, res) => {
    try {
        const contractorId = parseInt(req.params.id, 10);
        if (!contractorId) return res.status(400).json({ error: 'Invalid contractor ID' });
        const { rows } = await pool.query(
            'SELECT id, contractor_id, full_name, phone, email, created_at FROM contractor_contacts WHERE contractor_id = $1 ORDER BY id ASC',
            [contractorId]
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/contractors/:id/contacts', async (req, res) => {
    try {
        const contractorId = parseInt(req.params.id, 10);
        if (!contractorId) return res.status(400).json({ error: 'Invalid contractor ID' });
        const full_name = String(req.body.full_name || req.body.name || '').trim();
        if (!full_name) return res.status(400).json({ error: 'Contact name is required' });
        const phone = req.body.phone ? String(req.body.phone).trim() : null;
        const email = req.body.email ? String(req.body.email).trim() : null;

        const { rows } = await pool.query(
            `INSERT INTO contractor_contacts (contractor_id, full_name, phone, email)
             VALUES ($1, $2, $3, $4)
             RETURNING id, contractor_id, full_name, phone, email, created_at`,
            [contractorId, full_name, phone, email]
        );
        res.status(201).json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/contractors/:id/contacts/:contactId', async (req, res) => {
    try {
        const contractorId = parseInt(req.params.id, 10);
        const contactId = parseInt(req.params.contactId, 10);
        if (!contractorId || !contactId) return res.status(400).json({ error: 'Invalid ID' });
        const full_name = String(req.body.full_name || req.body.name || '').trim();
        if (!full_name) return res.status(400).json({ error: 'Contact name is required' });
        const phone = req.body.phone ? String(req.body.phone).trim() : null;
        const email = req.body.email ? String(req.body.email).trim() : null;

        const { rows } = await pool.query(
            `UPDATE contractor_contacts
             SET full_name = $1, phone = $2, email = $3
             WHERE id = $4 AND contractor_id = $5
             RETURNING id, contractor_id, full_name, phone, email, created_at`,
            [full_name, phone, email, contactId, contractorId]
        );
        if (!rows.length) return res.status(404).json({ error: 'Contact not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/contractors/:id/contacts/:contactId', async (req, res) => {
    try {
        const contractorId = parseInt(req.params.id, 10);
        const contactId = parseInt(req.params.contactId, 10);
        if (!contractorId || !contactId) return res.status(400).json({ error: 'Invalid ID' });
        const { rowCount } = await pool.query(
            'DELETE FROM contractor_contacts WHERE id = $1 AND contractor_id = $2',
            [contactId, contractorId]
        );
        if (!rowCount) return res.status(404).json({ error: 'Contact not found' });
        res.json({ ok: true, id: contactId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/equipment', async (req, res) => {
    const result = await pool.query('SELECT * FROM equipment ORDER BY id');
    res.json(result.rows);
});

app.put('/api/equipment/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!id) return res.status(400).json({ error: 'Invalid equipment ID' });

        const {
            name,
            model,
            brand,
            type,
            tons,
            btu_h,
            voltage,
            daily_rate,
            status,
            serial_number,
            unit_number,
            specs,
            qr_code,
            equipment_class
        } = req.body || {};

        const result = await pool.query(
            `UPDATE equipment SET
                name = COALESCE($1, name),
                model = COALESCE($2, model),
                brand = COALESCE($3, brand),
                type = COALESCE($4, type),
                tons = COALESCE($5, tons),
                btu_h = COALESCE($6, btu_h),
                voltage = COALESCE($7, voltage),
                daily_rate = COALESCE($8, daily_rate),
                status = COALESCE($9, status),
                serial_number = COALESCE($10, serial_number),
                unit_number = COALESCE($11, unit_number),
                specs = COALESCE($12, specs),
                qr_code = COALESCE($13, qr_code),
                equipment_class = COALESCE($14, equipment_class)
             WHERE id = $15
             RETURNING *`,
            [
                name === '' ? null : (name ?? null),
                model === '' ? null : (model ?? null),
                brand === '' ? null : (brand ?? null),
                type === '' ? null : (type ?? null),
                (tons === '' || tons === undefined || tons === null) ? null : Number(tons),
                (btu_h === '' || btu_h === undefined || btu_h === null) ? null : parseInt(btu_h, 10),
                voltage === '' ? null : (voltage ?? null),
                (daily_rate === '' || daily_rate === undefined || daily_rate === null) ? null : Number(daily_rate),
                status === '' ? null : (status ?? null),
                serial_number === '' ? null : (serial_number ?? null),
                unit_number === '' ? null : (unit_number ?? null),
                specs === '' ? null : (specs ?? null),
                qr_code === '' ? null : (qr_code ?? null),
                equipment_class === '' ? null : (equipment_class ?? null),
                id
            ]
        );

        if (!result.rowCount) {
            return res.status(404).json({ error: 'Equipment not found' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============ RENTALS ============
app.get('/api/rentals', async (req, res) => {
    const result = await pool.query(`
        SELECT r.*, c.name as customer_name, e.model as equipment_model
        FROM rentals r
        JOIN customers c ON r.customer_id = c.id
        JOIN equipment e ON r.equipment_id = e.id
        ORDER BY r.id DESC
    `);
    res.json(result.rows);
});

app.post('/api/rentals', async (req, res) => {
    const { rental_number, customer_id, equipment_id, start_date, end_date, notes } = req.body;
    const start = new Date(start_date);
    const end = end_date ? new Date(end_date) : null;
    const total_days = end ? Math.ceil((end - start) / (1000*60*60*24)) : 1;
    const equipRes = await pool.query('SELECT daily_rate FROM equipment WHERE id = $1', [equipment_id]);
    const daily_rate = equipRes.rows[0]?.daily_rate || 0;
    const subtotal = daily_rate * total_days;
    const result = await pool.query(
        `INSERT INTO rentals (rental_number, customer_id, equipment_id, start_date, end_date, total_days, subtotal, notes, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Active') RETURNING *`,
        [rental_number, customer_id, equipment_id, start_date, end_date, total_days, subtotal, notes]
    );
    if (equipment_id) {
        await pool.query(`UPDATE equipment SET status = 'Rented' WHERE id = $1`, [equipment_id]);
    }
    res.json(result.rows[0]);
});

app.get('/api/rentals/:id/pdf', async (req, res) => {
    try {
        const { id } = req.params;
        const esc = (v) => String(v == null ? '' : v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const fmtDate = (d) => {
            if (!d) return '—';
            const dt = new Date(d);
            return Number.isNaN(dt.getTime()) ? String(d) : dt.toLocaleDateString('en-US');
        };
        const fmtDateTime = (d) => {
            if (!d) return '';
            const dt = new Date(d);
            return Number.isNaN(dt.getTime()) ? String(d) : dt.toLocaleString('en-US');
        };
        const parseIds = (val) => {
            if (!val) return [];
            if (Array.isArray(val)) return Array.from(new Set(val.map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n > 0)));
            const s = String(val).trim();
            if (!s) return [];
            try {
                const p = JSON.parse(s);
                if (Array.isArray(p)) return Array.from(new Set(p.map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n > 0)));
            } catch (_e) {}
            return Array.from(new Set(s.split(',').map(x => parseInt(x.trim(), 10)).filter(n => Number.isInteger(n) && n > 0)));
        };

        const result = await pool.query(`
            SELECT r.*,
                   c.name AS customer_name, c.address AS customer_address, c.phone AS customer_phone,
                   e.id AS eq_id, e.name AS equipment_name, e.model AS equipment_model,
                   e.serial_number AS equipment_serial, e.tons, e.btu_h, e.specs AS equipment_specs, e.status AS equipment_status
            FROM rentals r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN equipment e ON r.equipment_id = e.id
            WHERE r.id = $1
        `, [id]);

        if (!result.rows.length) return res.status(404).send('Rental not found');
        const r = result.rows[0];

        // Buscar Internal Dispatch Order vinculada (por numero IO-... en notes o por cliente/equipo)
        let io = null;
        const ioMatch = String(r.notes || '').match(/IO-\d{4}-\d+/i);
        const ioQueryBase = `
            SELECT io.*,
                   q.quote_number, q.approved_accounting_quote, q.service_type,
                   cc.full_name AS contact_name, cc.phone AS contact_phone, cc.email AS contact_email,
                   ed.name AS delivered_by_name,
                   ei.name AS installed_by_name,
                   et.name AS technician_name,
                   v.plate AS vehicle_plate, COALESCE(v.vehicle_type, '') AS vehicle_type, COALESCE(v.model, '') AS vehicle_model
            FROM internal_orders io
            LEFT JOIN quotations q ON q.id = io.quotation_id
            LEFT JOIN customer_contacts cc ON cc.id = io.contact_id
            LEFT JOIN employees ed ON ed.id = io.delivered_by_id
            LEFT JOIN employees ei ON ei.id = io.installed_by_id
            LEFT JOIN employees et ON et.id = io.technician_id
            LEFT JOIN vehicles v ON v.id = io.vehicle_id
        `;

        if (ioMatch) {
            const ioRes = await pool.query(ioQueryBase + ' WHERE io.order_number = $1 LIMIT 1', [ioMatch[0]]);
            if (ioRes.rows.length) io = ioRes.rows[0];
        }
        if (!io && r.customer_id && r.equipment_id) {
            const ioRes = await pool.query(
                ioQueryBase + ' WHERE io.customer_id = $1 AND io.equipment_id = $2 ORDER BY io.id DESC LIMIT 1',
                [r.customer_id, r.equipment_id]
            );
            if (ioRes.rows.length) io = ioRes.rows[0];
        }

        // Buscar Work Order vinculada
        let wo = null;
        if (io && io.order_number) {
            const woNum = String(io.order_number).replace(/^IO-/i, 'WO-');
            const woRes = await pool.query('SELECT * FROM work_orders WHERE wo_number = $1 LIMIT 1', [woNum]);
            if (woRes.rows.length) wo = woRes.rows[0];
        } else if (r.customer_id && r.equipment_id) {
            const woRes = await pool.query(
                'SELECT * FROM work_orders WHERE customer_id = $1 AND equipment_id = $2 ORDER BY id DESC LIMIT 1',
                [r.customer_id, r.equipment_id]
            );
            if (woRes.rows.length) wo = woRes.rows[0];
        }

        // Equipos entregados (multi-equipo + equipo principal)
        const eqMap = new Map();
        if (io) {
            const eqRes = await pool.query(`
                SELECT e.id, e.name, e.model, e.serial_number, e.tons, e.btu_h, e.specs, e.status
                FROM internal_order_equipment ioe
                JOIN equipment e ON e.id = ioe.equipment_id
                WHERE ioe.order_id = $1
                ORDER BY ioe.id ASC
            `, [io.id]);
            for (const row of eqRes.rows) eqMap.set(Number(row.id), row);
        }
        if (r.eq_id && !eqMap.has(Number(r.eq_id))) {
            eqMap.set(Number(r.eq_id), {
                id: r.eq_id,
                name: r.equipment_name,
                model: r.equipment_model,
                serial_number: r.equipment_serial,
                tons: r.tons,
                btu_h: r.btu_h,
                specs: r.equipment_specs,
                status: r.equipment_status
            });
        }
        const equipmentList = Array.from(eqMap.values());

        // Partes / accesorios / suministros entregados
        let dispatchItems = [];
        let checklistRows = [];
        let photoRows = [];
        if (io) {
            const [itRes, chkRes, phRes] = await Promise.all([
                pool.query('SELECT * FROM internal_order_items WHERE order_id = $1 ORDER BY id ASC', [io.id]),
                pool.query('SELECT * FROM internal_order_checklists WHERE order_id = $1 ORDER BY item_order ASC, id ASC', [io.id]),
                pool.query('SELECT * FROM internal_order_photos WHERE order_id = $1 ORDER BY id ASC', [io.id]).catch(() => ({ rows: [] }))
            ]);
            dispatchItems = itRes.rows || [];
            checklistRows = chkRes.rows || [];
            photoRows = phRes.rows || [];
        }

        // Resolver nombres de personal clasificado y contratistas
        const instIds = io ? parseIds(io.installer_ids || io.installation_operator_ids) : [];
        const transpEmpIds = io ? parseIds(io.transport_employee_ids) : [];
        const transpContIds = io ? parseIds(io.transport_contractor_ids) : [];

        const allEmpIds = Array.from(new Set([...instIds, ...transpEmpIds]));
        const empNameMap = new Map();
        if (allEmpIds.length) {
            const eRes = await pool.query(`SELECT id, COALESCE(NULLIF(TRIM(name::text), ''), 'Staff #' || id::text) AS name FROM employees WHERE id = ANY($1::int[])`, [allEmpIds]);
            for (const row of eRes.rows) empNameMap.set(Number(row.id), row.name);
        }
        const contNameList = [];
        if (transpContIds.length) {
            const cRes = await pool.query(`SELECT id, name, specialty FROM contractors WHERE id = ANY($1::int[])`, [transpContIds]);
            for (const row of cRes.rows) contNameList.push(row.specialty ? `${row.name} (${row.specialty})` : row.name);
        }

        const instNames = instIds.map(x => empNameMap.get(x) || `#${x}`);
        const transpEmpNames = transpEmpIds.map(x => empNameMap.get(x) || `#${x}`);
        const vehicleLabel = (io && (io.vehicle_plate || io.vehicle_model))
            ? `${io.vehicle_plate || ''}${io.vehicle_type ? ' - ' + io.vehicle_type : ''}${io.vehicle_model ? ' ' + io.vehicle_model : ''}`.trim()
            : '—';

        const totalVal = Number(r.subtotal || (io ? io.monthly_rate : 0) || 0);
        const siteAddress = (io && io.site_address) || r.customer_address || '—';

        // Construir filas de equipos
        const primaryEqId = Number((io && io.equipment_id) || r.equipment_id || 0);
        const eqRowsHtml = equipmentList.length
            ? equipmentList.map((eq, idx) => {
                const capParts = [];
                if (eq.tons) capParts.push(`${eq.tons} Tons`);
                if (eq.btu_h) capParts.push(`${eq.btu_h} BTU/h`);
                const cap = capParts.join(' / ') || eq.specs || '—';
                const roleTag = Number(eq.id) === primaryEqId ? 'Primary' : 'Additional';
                return `<tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td><span class="tag">${roleTag}</span></td>
                    <td><strong>${esc(eq.name || eq.model || ('Equipment #' + eq.id))}</strong></td>
                    <td>${esc(eq.model || '—')}</td>
                    <td><span class="sn">${esc(eq.serial_number || 'N/A')}</span></td>
                    <td>${esc(cap)}</td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="6" style="text-align:center;color:#64748b;">No equipment assigned</td></tr>';

        // Construir filas de partes / accesorios
        const itemsRowsHtml = dispatchItems.length
            ? dispatchItems.map((it, idx) => `<tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>${esc(it.category || 'Accessory / Supply')}</td>
                <td><strong>${esc(it.description || '')}</strong></td>
                <td style="text-align:center;font-weight:700;">${esc(it.quantity != null ? it.quantity : 1)}</td>
                <td>${esc(it.unit || 'Unit')}</td>
                <td style="text-align:center;">${it.packed !== false ? '<span class="ok">Delivered</span>' : '<span class="warn">Pending</span>'}</td>
            </tr>`).join('')
            : '<tr><td colspan="6" style="text-align:center;color:#64748b;">No additional parts or accessories recorded</td></tr>';

        // Construir filas de checklist
        const checklistHtml = checklistRows.length ? `
            <div class="section">
                <div class="section-title">Pre-Departure &amp; Customer On-Site Verification Checklist</div>
                <table>
                    <thead>
                        <tr>
                            <th>Inspection Item</th>
                            <th style="width:115px;text-align:center;">Pre-Departure</th>
                            <th style="width:125px;text-align:center;">On-Site Verified</th>
                            <th style="width:210px;">Remarks</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${checklistRows.map(ch => `<tr>
                            <td>${esc(ch.check_label || ch.item_label || '')}</td>
                            <td style="text-align:center;">${ch.pre_departure_ok ? '<span class="ok">✓ OK</span>' : '<span class="muted">—</span>'}</td>
                            <td style="text-align:center;">${ch.customer_verified_ok ? '<span class="ok">✓ Verified</span>' : '<span class="muted">—</span>'}</td>
                            <td>${esc(ch.remarks || '—')}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
            </div>
        ` : '';

        // Fotos de evidencia (si existen)
        const photosHtml = photoRows.length ? `
            <div class="section">
                <div class="section-title">Delivery &amp; Pre-Departure Photo Evidence</div>
                <div class="photo-grid">
                    ${photoRows.slice(0, 6).map(p => {
                        const srcUrl = p.photo_url || p.file_path || p.image_url || '';
                        if (!srcUrl) return '';
                        return `<div class="photo-card">
                            <img src="${esc(srcUrl)}" alt="Evidence" />
                            <div class="photo-cap">${esc(p.caption || p.photo_type || 'Photo Evidence')}</div>
                        </div>`;
                    }).join('')}
                </div>
            </div>
        ` : '';

        // Firmas: Cliente (Rental o Handover de Dispatch) + ProCoating Rep + Work Order (si existe y difiere)
        const custSigImg = r.signature_image || (io && io.customer_signature_data) || null;
        const custSigBy = r.signed_by || (io && io.customer_signed_name) || (io && io.contact_name) || 'Customer';
        const custSigAt = r.signed_at || (io && io.signed_at) || null;

        const repSigImg = r.rep_signature_image || null;
        const repSigBy = r.rep_signed_by || (io && (io.delivered_by_name || io.installed_by_name || io.technician_name || io.created_by)) || 'ProCoating Representative';
        const repSigAt = r.rep_signed_at || (io && io.actual_delivery_at) || null;

        const custSigBlock = custSigImg
            ? `<div class="sig-img-wrap"><img src="${custSigImg}" alt="Customer Signature" /></div>
               <div class="sig-line"></div>
               <div class="sig-role">Customer Receiver Signature</div>
               <div class="sig-meta"><strong>Name:</strong> ${esc(custSigBy)}${custSigAt ? `<br><strong>Date:</strong> ${esc(fmtDateTime(custSigAt))}` : ''}</div>`
            : `<div class="sig-empty"></div>
               <div class="sig-line"></div>
               <div class="sig-role">Customer Receiver Signature</div>
               <div class="sig-meta"><strong>Name:</strong> ${esc(custSigBy)}</div>`;

        const repSigBlock = repSigImg
            ? `<div class="sig-img-wrap"><img src="${repSigImg}" alt="ProCoating Rep Signature" /></div>
               <div class="sig-line"></div>
               <div class="sig-role">Pro-Coating Treatments Representative</div>
               <div class="sig-meta"><strong>Name:</strong> ${esc(repSigBy)}${repSigAt ? `<br><strong>Date:</strong> ${esc(fmtDateTime(repSigAt))}` : ''}</div>`
            : `<div class="sig-empty"></div>
               <div class="sig-line"></div>
               <div class="sig-role">Pro-Coating Treatments Representative</div>
               <div class="sig-meta"><strong>Name:</strong> ${esc(repSigBy)}${repSigAt ? `<br><strong>Delivered:</strong> ${esc(fmtDateTime(repSigAt))}` : ''}</div>`;

        const dispatchSigNote = (io && io.customer_signature_data && r.signature_image && io.customer_signature_data !== r.signature_image)
            ? `<div class="extra-sig">
                 <div class="extra-sig-title">On-Site Dispatch Handover Signature (${esc(io.order_number)})</div>
                 <div style="display:flex;align-items:center;gap:14px;">
                   <img src="${io.customer_signature_data}" style="max-height:52px;border:1px solid #cbd5e1;padding:3px;border-radius:4px;background:#fff;" />
                   <div class="sig-meta"><strong>Signed by:</strong> ${esc(io.customer_signed_name || 'Customer')}${io.signed_at ? `<br><strong>Date:</strong> ${esc(fmtDateTime(io.signed_at))}` : ''}</div>
                 </div>
               </div>`
            : '';

        const woSigNote = (wo && wo.signature_image)
            ? `<div class="extra-sig">
                 <div class="extra-sig-title">Work Order Signature (${esc(wo.wo_number)})</div>
                 <div style="display:flex;align-items:center;gap:14px;">
                   <img src="${wo.signature_image}" style="max-height:52px;border:1px solid #cbd5e1;padding:3px;border-radius:4px;background:#fff;" />
                   <div class="sig-meta"><strong>Signed by:</strong> ${esc(wo.signed_by || 'Customer')}${wo.signed_at ? `<br><strong>Date:</strong> ${esc(fmtDateTime(wo.signed_at))}` : ''}</div>
                 </div>
               </div>`
            : '';

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Rental Delivery Receipt ${esc(r.rental_number || ('#' + r.id))}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 28px 34px; color: #1e293b; font-size: 12.5px; line-height: 1.45; }
  .no-print { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 14px; }
  .btn-print { padding: 8px 16px; background: #003B6F; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-weight: 700; font-size: 13px; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #003B6F; padding-bottom: 12px; margin-bottom: 14px; gap: 16px; }
  .header-left { display: flex; align-items: center; gap: 14px; }
  .header-logo { max-height: 56px; max-width: 170px; object-fit: contain; }
  .company { font-size: 20px; font-weight: 800; color: #003B6F; }
  .company-sub { font-size: 11.5px; color: #475569; }
  .doc-badge { text-align: right; }
  .doc-title { font-size: 16px; font-weight: 800; color: #003B6F; letter-spacing: 0.02em; }
  .doc-num { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; }
  .status-pill { display: inline-block; margin-top: 5px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #DCFCE7; color: #166534; border: 1px solid #86EFAC; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
  .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .card-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #003B6F; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 7px; letter-spacing: 0.04em; }
  .kv { margin: 3px 0; }
  .kv strong { color: #0f172a; }
  .section { margin-bottom: 15px; page-break-inside: avoid; }
  .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #003B6F; margin-bottom: 6px; padding-left: 8px; border-left: 4px solid #9EC63B; letter-spacing: 0.03em; }
  table { width: 100%; border-collapse: collapse; background: #fff; font-size: 12px; }
  th { background: #003B6F; color: #fff; text-align: left; padding: 6px 8px; font-size: 11px; text-transform: uppercase; }
  td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
  .sn { font-family: monospace; font-weight: 700; background: #eff6ff; color: #003B6F; padding: 2px 6px; border-radius: 4px; }
  .tag { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700; background: #e2e8f0; color: #1e293b; }
  .ok { color: #166534; font-weight: 700; }
  .warn { color: #92400e; font-weight: 700; }
  .muted { color: #94a3b8; }
  .crew-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 14px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #fff; }
  .photo-grid { display: flex; flex-wrap: wrap; gap: 12px; justify-content: flex-start; }
  .photo-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; text-align: center; background: #fff; width: 3.15in; box-sizing: border-box; page-break-inside: avoid; }
  .photo-card img { width: 3in; height: 3in; max-width: 100%; object-fit: cover; border-radius: 4px; display: block; margin: 0 auto; }
  .photo-cap { font-size: 10.5px; color: #475569; margin-top: 4px; }
  .legal-box { font-size: 11px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; margin-bottom: 14px; }
  .sig-row { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 12px; page-break-inside: avoid; }
  .sig-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; background: #fff; }
  .sig-img-wrap { height: 74px; display: flex; align-items: flex-end; justify-content: flex-start; margin-bottom: 4px; }
  .sig-img-wrap img { max-height: 70px; max-width: 260px; object-fit: contain; }
  .sig-empty { height: 74px; }
  .sig-line { border-bottom: 1.5px solid #334155; margin-bottom: 6px; }
  .sig-role { font-weight: 800; color: #003B6F; font-size: 12px; }
  .sig-meta { font-size: 11px; color: #475569; margin-top: 3px; }
  .extra-sig { margin-top: 10px; border: 1px dashed #94a3b8; border-radius: 8px; padding: 8px 12px; background: #f8fafc; page-break-inside: avoid; }
  .extra-sig-title { font-size: 11px; font-weight: 700; color: #003B6F; margin-bottom: 5px; }
  .footer-note { margin-top: 16px; text-align: center; font-size: 10.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  @media print {
    body { margin: 14px 18px; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">Print / Save PDF</button>
  </div>

  <div class="header">
    <div class="header-left">
      <img src="/assets/logo-procoating.png" class="header-logo" onerror="this.style.display='none'" alt="Pro-Coating Logo" />
      <div>
        <div class="company">Pro-Coating Treatments Inc.</div>
        <div class="company-sub">1498 Camino Los Gonzalez Apt 3, San Juan, PR 00926-8802</div>
        <div class="company-sub">Tel: (787) 604-4347 / (787) 309-8738</div>
      </div>
    </div>
    <div class="doc-badge">
      <div class="doc-title">RENTAL EQUIPMENT DELIVERY &amp; HANDOVER</div>
      <div class="doc-num">Rental #: ${esc(r.rental_number || ('RNT-' + r.id))}</div>
      <div class="status-pill">${esc(r.status || 'Active')}</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="card">
      <div class="card-title">Customer &amp; Site Information</div>
      <div class="kv"><strong>Customer:</strong> ${esc(r.customer_name || '—')}</div>
      <div class="kv"><strong>Delivery Site:</strong> ${esc(siteAddress)}</div>
      <div class="kv"><strong>On-Site Contact:</strong> ${esc((io && io.contact_name) || custSigBy || '—')}</div>
      <div class="kv"><strong>Contact Phone / Email:</strong> ${esc([io && io.contact_phone, io && io.contact_email].filter(Boolean).join(' | ') || r.customer_phone || '—')}</div>
    </div>
    <div class="card">
      <div class="card-title">Document Traceability &amp; Schedule</div>
      <div class="kv"><strong>Dispatch Order #:</strong> ${esc((io && io.order_number) || '—')} &nbsp;|&nbsp; <strong>Work Order #:</strong> ${esc((wo && wo.wo_number) || '—')}</div>
      <div class="kv"><strong>Linked Quote #:</strong> ${esc((io && io.quote_number) || '—')}${io && io.approved_accounting_quote ? ` &nbsp;|&nbsp; <strong>Accounting Quote #:</strong> ${esc(io.approved_accounting_quote)}` : ''}</div>
      <div class="kv"><strong>Start / Delivery Date:</strong> ${esc(fmtDate(r.delivery_date || r.start_date))} &nbsp;|&nbsp; <strong>Expected End:</strong> ${esc(fmtDate(r.end_date || (io && io.expected_return)))}</div>
      <div class="kv"><strong>Rental Rate / Total:</strong> $${totalVal.toFixed(2)}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Delivered Equipment Units (${equipmentList.length})</div>
    <table>
      <thead>
        <tr>
          <th style="width:34px;text-align:center;">#</th>
          <th style="width:82px;">Role</th>
          <th>Equipment Name</th>
          <th>Model</th>
          <th>Serial Number (S/N)</th>
          <th>Capacity / Specs</th>
        </tr>
      </thead>
      <tbody>${eqRowsHtml}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Delivered Accessories, Hoses, Cables &amp; Supplies (${dispatchItems.length})</div>
    <table>
      <thead>
        <tr>
          <th style="width:34px;text-align:center;">#</th>
          <th style="width:160px;">Category</th>
          <th>Item Description</th>
          <th style="width:65px;text-align:center;">Qty</th>
          <th style="width:70px;">Unit</th>
          <th style="width:88px;text-align:center;">Status</th>
        </tr>
      </thead>
      <tbody>${itemsRowsHtml}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Assigned Personnel, Transport &amp; Contractors</div>
    <div class="crew-grid">
      <div class="kv"><strong>Delivery Driver:</strong><br>${esc((io && io.delivered_by_name) || '—')}</div>
      <div class="kv"><strong>Installing Tech / Operator:</strong><br>${esc((io && io.installed_by_name) || '—')}</div>
      <div class="kv"><strong>Lead Technician:</strong><br>${esc((io && io.technician_name) || '—')}</div>
      <div class="kv"><strong>Installation Operators:</strong><br>${esc(instNames.length ? instNames.join(', ') : '—')}</div>
      <div class="kv"><strong>Transport Employees:</strong><br>${esc(transpEmpNames.length ? transpEmpNames.join(', ') : '—')}</div>
      <div class="kv"><strong>Transport Contractors:</strong><br>${esc(contNameList.length ? contNameList.join(', ') : '—')}</div>
      <div class="kv"><strong>Fleet Vehicle / Truck:</strong><br>${esc(vehicleLabel)}</div>
      <div class="kv" style="grid-column: span 2;"><strong>Logistics &amp; Delivery Notes:</strong><br>${esc((io && io.logistics_notes) || r.notes || '—')}</div>
    </div>
  </div>

  ${checklistHtml}
  ${photosHtml}

  <div class="section">
    <div class="section-title">Handover Acceptance &amp; Signatures</div>
    <div class="legal-box">
      By signing below, the Customer confirms receipt of the equipment unit(s) and accessories listed above in satisfactory operating condition and accepts responsibility for proper care during the rental period.
    </div>
    <div class="sig-row">
      <div class="sig-box">${custSigBlock}</div>
      <div class="sig-box">${repSigBlock}</div>
    </div>
    ${dispatchSigNote}
    ${woSigNote}
  </div>

  <div class="footer-note">
    Pro-Coating Treatments Inc. &middot; Generated on ${esc(fmtDateTime(new Date()))} &middot; Ref: ${esc(r.rental_number || ('RNT-' + r.id))}
  </div>
</body>
</html>`;

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (err) {
        console.error('Error generating rental PDF:', err);
        res.status(500).send('Error generating rental PDF: ' + err.message);
    }
});

// ============ WORK ORDERS ============
app.get('/api/workorders', async (req, res) => {
    const result = await pool.query(`
        SELECT wo.*, c.name as customer_name, e.model as equipment_model
        FROM work_orders wo
        LEFT JOIN customers c ON wo.customer_id = c.id
        LEFT JOIN equipment e ON wo.equipment_id = e.id
        ORDER BY wo.id DESC
    `);
    res.json(result.rows);
});

app.get('/api/workorders/:id', async (req, res) => {
    const { id } = req.params;
    const result = await pool.query(`
        SELECT wo.*, c.name as customer_name, e.model as equipment_model
        FROM work_orders wo
        LEFT JOIN customers c ON wo.customer_id = c.id
        LEFT JOIN equipment e ON wo.equipment_id = e.id
        WHERE wo.id = $1
    `, [id]);
    res.json(result.rows[0] || null);
});

app.post('/api/workorders', async (req, res) => {
    const { wo_number, customer_id, equipment_id, priority, reported_issue, is_warranty } = req.body;
    const result = await pool.query(
        `INSERT INTO work_orders (wo_number, customer_id, equipment_id, priority, reported_issue, is_warranty, status)
         VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING *`,
        [wo_number, customer_id, equipment_id, priority || 'normal', reported_issue, is_warranty || false]
    );
    res.json(result.rows[0]);
});

app.put('/api/workorders/:id', async (req, res) => {
    const { id } = req.params;
    const { status, end_date, diagnosis, solution, internal_cost } = req.body;
    const result = await pool.query(
        `UPDATE work_orders SET status=$1, end_date=$2, diagnosis=$3, solution=$4, internal_cost=$5 WHERE id=$6 RETURNING *`,
        [status, end_date, diagnosis, solution, internal_cost, id]
    );
    res.json(result.rows[0]);
});

app.post('/api/workorders/:id/photos', upload.single('photo'), async (req, res) => {
    const { id } = req.params;
    const image_url = `/uploads/${req.file.filename}`;
    const result = await pool.query(
        'INSERT INTO work_order_photos (work_order_id, image_url) VALUES ($1, $2) RETURNING *',
        [id, image_url]
    );
    res.json(result.rows[0]);
});

app.post('/api/workorders/:id/costs', async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const woId = parseInt(req.params.id, 10);
        const rawType = String(req.body.item_type || 'Insumos').trim();
        const itemType = /^serv/i.test(rawType) ? 'Servicio' : 'Insumos';
        const qty = Math.max(0.01, Number(req.body.quantity) || 1);
        const qtyInt = Math.max(1, Math.round(qty));
        let partId = req.body.part_id ? parseInt(req.body.part_id, 10) : null;
        let description = String(req.body.description || '').trim();
        let unitPrice = req.body.unit_price !== undefined && req.body.unit_price !== '' ? Number(req.body.unit_price) : null;
        let totalAmount = req.body.amount !== undefined && req.body.amount !== '' ? Number(req.body.amount) : null;

        let partRow = null;
        if (partId) {
            const pRes = await client.query('SELECT * FROM spare_parts WHERE id = $1', [partId]);
            if (pRes.rows.length) {
                partRow = pRes.rows[0];
                if (!description) description = partRow.name || partRow.description || partRow.part_number;
                if (unitPrice === null || Number.isNaN(unitPrice)) unitPrice = Number(partRow.unit_price) || 0;
            } else {
                partId = null;
            }
        }

        if (!description) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Description or inventory item is required' });
        }
        if (unitPrice === null || Number.isNaN(unitPrice)) {
            unitPrice = (totalAmount !== null && !Number.isNaN(totalAmount)) ? (totalAmount / qty) : 0;
        }
        if (totalAmount === null || Number.isNaN(totalAmount)) {
            totalAmount = Number((qty * unitPrice).toFixed(2));
        }

        // Si no viene un part_id existente, buscar o crear automaticamente en spare_parts como Insumos o Servicio
        if (!partId) {
            const existing = await client.query(
                'SELECT * FROM spare_parts WHERE LOWER(name) = LOWER($1) AND LOWER(COALESCE(category, \'\')) = LOWER($2) LIMIT 1',
                [description, itemType]
            );
            if (existing.rows.length) {
                partRow = existing.rows[0];
                partId = partRow.id;
            } else {
                const prefix = itemType === 'Servicio' ? 'SRV' : 'INS';
                const sku = `${prefix}-WO-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
                const insPart = await client.query(
                    `INSERT INTO spare_parts
                     (part_number, name, description, category, location, stock_quantity, min_stock, max_stock, unit_price, notes)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     RETURNING *`,
                    [
                        sku,
                        description,
                        description,
                        itemType,
                        itemType === 'Servicio' ? 'Service Catalog' : 'Work Orders / Supplies',
                        0,
                        itemType === 'Servicio' ? 0 : 2,
                        itemType === 'Servicio' ? 0 : 50,
                        unitPrice,
                        `Auto-registered from Work Order #${woId}`
                    ]
                );
                partRow = insPart.rows[0];
                partId = partRow.id;
            }
        }

        // Descontar stock si es Insumo/Repuesto fisico y registrar movimiento en inventory_movements
        const isServiceItem = itemType === 'Servicio' || (partRow && /^serv/i.test(String(partRow.category || '')));
        if (partId && !isServiceItem) {
            await client.query(
                'UPDATE spare_parts SET stock_quantity = GREATEST(0, COALESCE(stock_quantity, 0) - $1) WHERE id = $2',
                [qtyInt, partId]
            );
        }
        if (partId) {
            await client.query(
                `INSERT INTO inventory_movements (part_id, type, quantity, reason, work_order_id)
                 VALUES ($1, 'out', $2, $3, $4)`,
                [partId, qtyInt, `Work Order #${woId} (${itemType}): ${description}`, woId]
            );
        }

        const result = await client.query(
            `INSERT INTO work_order_costs (work_order_id, part_id, item_type, description, quantity, unit_price, amount)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [woId, partId, itemType, description, qty, unitPrice, totalAmount]
        );
        await client.query(
            'UPDATE work_orders SET internal_cost = COALESCE(internal_cost, 0) + $1 WHERE id = $2',
            [totalAmount, woId]
        );

        await client.query('COMMIT');
        res.json({
            ...result.rows[0],
            part_number: partRow ? partRow.part_number : null,
            part_category: partRow ? partRow.category : itemType
        });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.delete('/api/workorders/photos/:id', async (req, res) => {
    await pool.query('DELETE FROM work_order_photos WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// ============ INVENTORY ============
app.get('/api/spare-parts', async (req, res) => {
    const result = await pool.query('SELECT * FROM spare_parts ORDER BY name');
    res.json(result.rows);
});

app.post('/api/spare-parts', async (req, res) => {
    const { part_number, name, description, category, location, stock_quantity, min_stock, max_stock, unit_price } = req.body;
    const result = await pool.query(
        `INSERT INTO spare_parts (part_number, name, description, category, location, stock_quantity, min_stock, max_stock, unit_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [part_number, name, description, category, location, stock_quantity || 0, min_stock || 5, max_stock || 100, unit_price || 0]
    );
    res.json(result.rows[0]);
});

app.put('/api/spare-parts/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const { part_number, name, description, category, location, min_stock, max_stock, unit_price } = req.body;
        if (!part_number || !name) {
            return res.status(400).json({ error: 'Part Number and Name are required' });
        }
        const result = await pool.query(
            `UPDATE spare_parts
             SET part_number = $1,
                 name = $2,
                 description = $3,
                 category = $4,
                 location = $5,
                 min_stock = COALESCE($6, min_stock),
                 max_stock = COALESCE($7, max_stock),
                 unit_price = COALESCE($8, unit_price)
             WHERE id = $9
             RETURNING *`,
            [
                String(part_number).trim(),
                String(name).trim(),
                description != null ? String(description).trim() : '',
                category != null ? String(category).trim() : '',
                location != null ? String(location).trim() : '',
                min_stock !== undefined && min_stock !== '' ? Number(min_stock) : null,
                max_stock !== undefined && max_stock !== '' ? Number(max_stock) : null,
                unit_price !== undefined && unit_price !== '' ? Number(unit_price) : null,
                id
            ]
        );
        if (!result.rows.length) return res.status(404).json({ error: 'Spare part not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/spare-parts/:id', async (req, res) => {
    await pool.query('DELETE FROM spare_parts WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// ============ SUPPLIERS ============
app.get('/api/suppliers', async (req, res) => {
    const result = await pool.query('SELECT * FROM suppliers WHERE is_active = true ORDER BY name');
    res.json(result.rows);
});

// ============ PURCHASE ORDERS ============
app.get('/api/purchase-orders', async (req, res) => {
    const result = await pool.query(`
        SELECT po.*, s.name as supplier_name
        FROM purchase_orders po
        LEFT JOIN suppliers s ON po.supplier_id = s.id
        ORDER BY po.id DESC
    `);
    res.json(result.rows);
});

app.post('/api/purchase-orders', async (req, res) => {
    const { po_number, supplier_id, order_date, expected_date, notes, items } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        let subtotal = 0;
        for (const item of items) subtotal += item.quantity_ordered * item.unit_price;
        const total = subtotal;
        const poResult = await client.query(
            `INSERT INTO purchase_orders (po_number, supplier_id, order_date, expected_date, subtotal, total, notes, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'pending') RETURNING *`,
            [po_number, supplier_id, order_date, expected_date, subtotal, total, notes]
        );
        const poId = poResult.rows[0].id;
        for (const item of items) {
            await client.query(
                `INSERT INTO purchase_order_items (purchase_order_id, spare_part_id, quantity_ordered, unit_price, total)
                 VALUES ($1,$2,$3,$4,$5)`,
                [poId, item.spare_part_id, item.quantity_ordered, item.unit_price, item.quantity_ordered * item.unit_price]
            );
        }
        await client.query('COMMIT');
        res.json(poResult.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.post('/api/purchase-orders/:id/receive', async (req, res) => {
    const { id } = req.params;
    const { received_date, items } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const item of items) {
            if (item.quantity_received > 0) {
                await client.query(`UPDATE purchase_order_items SET quantity_received = quantity_received + $1 WHERE id = $2`, [item.quantity_received, item.id]);
                await client.query(`UPDATE spare_parts SET stock_quantity = stock_quantity + $1, last_restocked = $2 WHERE id = $3`, [item.quantity_received, received_date, item.spare_part_id]);
            }
        }
        await client.query(`UPDATE purchase_orders SET status = 'received', received_date = $1 WHERE id = $2`, [received_date, id]);
        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.put('/api/purchase-orders/:id/cancel', async (req, res) => {
    const { id } = req.params;
    const result = await pool.query(`UPDATE purchase_orders SET status = 'cancelled' WHERE id = $1 RETURNING *`, [id]);
    res.json(result.rows[0]);
});

// ============ REPORTS (EXCEL) ============
const ExcelJS = require('exceljs');

app.get('/api/reports/rentals/excel', async (req, res) => {
    const { start_date, end_date } = req.query;
    let query = `SELECT r.rental_number, c.name as customer_name, e.model as equipment_model, r.start_date, r.end_date, r.total_days, r.subtotal, r.status FROM rentals r JOIN customers c ON r.customer_id = c.id JOIN equipment e ON r.equipment_id = e.id WHERE 1=1`;
    const params = [];
    if (start_date) { params.push(start_date); query += ` AND r.start_date >= $${params.length}`; }
    if (end_date) { params.push(end_date); query += ` AND r.start_date <= $${params.length}`; }
    query += ` ORDER BY r.created_at DESC`;
    const result = await pool.query(query, params);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Rentals Report');
    worksheet.columns = [
        { header: 'Rental #', key: 'rental_number', width: 15 },
        { header: 'Customer', key: 'customer_name', width: 25 },
        { header: 'Equipment', key: 'equipment_model', width: 25 },
        { header: 'Start Date', key: 'start_date', width: 15 },
        { header: 'End Date', key: 'end_date', width: 15 },
        { header: 'Days', key: 'total_days', width: 10 },
        { header: 'Subtotal', key: 'subtotal', width: 15 },
        { header: 'Status', key: 'status', width: 12 }
    ];
    result.rows.forEach(row => worksheet.addRow(row));
    const total = result.rows.reduce((sum, r) => sum + (parseFloat(r.subtotal) || 0), 0);
    worksheet.addRow({});
    worksheet.addRow({ rental_number: 'TOTAL', subtotal: total });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=rentals_report.xlsx');
    await workbook.xlsx.write(res);
    res.end();
});

app.get('/api/reports/workorders/excel', async (req, res) => {
    const { start_date, end_date, status } = req.query;
    let query = `SELECT wo.wo_number, c.name as customer_name, e.model as equipment_model, wo.priority, wo.status, wo.start_date, wo.end_date, wo.internal_cost FROM work_orders wo LEFT JOIN customers c ON wo.customer_id = c.id LEFT JOIN equipment e ON wo.equipment_id = e.id WHERE 1=1`;
    const params = [];
    if (start_date) { params.push(start_date); query += ` AND wo.start_date >= $${params.length}`; }
    if (end_date) { params.push(end_date); query += ` AND wo.start_date <= $${params.length}`; }
    if (status) { params.push(status); query += ` AND wo.status = $${params.length}`; }
    query += ` ORDER BY wo.created_at DESC`;
    const result = await pool.query(query, params);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Work Orders Report');
    worksheet.columns = [
        { header: 'WO #', key: 'wo_number', width: 15 },
        { header: 'Customer', key: 'customer_name', width: 25 },
        { header: 'Equipment', key: 'equipment_model', width: 25 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Start Date', key: 'start_date', width: 15 },
        { header: 'End Date', key: 'end_date', width: 15 },
        { header: 'Internal Cost', key: 'internal_cost', width: 15 }
    ];
    result.rows.forEach(row => worksheet.addRow(row));
    const totalCost = result.rows.reduce((sum, r) => sum + (parseFloat(r.internal_cost) || 0), 0);
    worksheet.addRow({});
    worksheet.addRow({ wo_number: 'TOTAL INTERNAL COST', internal_cost: totalCost });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=workorders_report.xlsx');
    await workbook.xlsx.write(res);
    res.end();
});

app.get('/api/reports/inventory/excel', async (req, res) => {
    const result = await pool.query(`SELECT part_number, name, category, location, stock_quantity, min_stock, max_stock, unit_price, CASE WHEN stock_quantity <= min_stock THEN 'Low Stock' ELSE 'OK' END as stock_status FROM spare_parts ORDER BY name`);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Inventory Report');
    worksheet.columns = [
        { header: 'Part #', key: 'part_number', width: 15 },
        { header: 'Name', key: 'name', width: 30 },
        { header: 'Category', key: 'category', width: 15 },
        { header: 'Location', key: 'location', width: 20 },
        { header: 'Stock', key: 'stock_quantity', width: 10 },
        { header: 'Min Stock', key: 'min_stock', width: 10 },
        { header: 'Max Stock', key: 'max_stock', width: 10 },
        { header: 'Unit Price', key: 'unit_price', width: 12 },
        { header: 'Status', key: 'stock_status', width: 12 }
    ];
    result.rows.forEach(row => worksheet.addRow(row));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=inventory_report.xlsx');
    await workbook.xlsx.write(res);
    res.end();
});

app.get('/api/reports/financial/excel', async (req, res) => {
    const { year, month } = req.query;
    let query = `SELECT DATE_TRUNC('month', r.start_date) as month, COUNT(r.id) as rental_count, COALESCE(SUM(r.subtotal), 0) as total_revenue, COALESCE(SUM(wo.internal_cost), 0) as total_internal_cost FROM rentals r LEFT JOIN work_orders wo ON wo.customer_id = r.customer_id WHERE r.status = 'active' OR r.status = 'completed'`;
    const params = [];
    if (year) { params.push(year); query += ` AND EXTRACT(YEAR FROM r.start_date) = $${params.length}`; }
    if (month) { params.push(month); query += ` AND EXTRACT(MONTH FROM r.start_date) = $${params.length}`; }
    query += ` GROUP BY DATE_TRUNC('month', r.start_date) ORDER BY month DESC`;
    const result = await pool.query(query, params);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Financial Report');
    worksheet.columns = [
        { header: 'Month', key: 'month', width: 15 },
        { header: 'Rental Count', key: 'rental_count', width: 15 },
        { header: 'Total Revenue', key: 'total_revenue', width: 18 },
        { header: 'Total Internal Cost', key: 'total_internal_cost', width: 18 },
        { header: 'Net Profit', key: 'net_profit', width: 18 }
    ];
    result.rows.forEach(row => {
        worksheet.addRow({
            month: row.month ? new Date(row.month).toLocaleDateString('en-US', { year: 'numeric', month: 'long' }) : '-',
            rental_count: row.rental_count,
            total_revenue: parseFloat(row.total_revenue) || 0,
            total_internal_cost: parseFloat(row.total_internal_cost) || 0,
            net_profit: (parseFloat(row.total_revenue) || 0) - (parseFloat(row.total_internal_cost) || 0)
        });
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=financial_report.xlsx');
    await workbook.xlsx.write(res);
    res.end();
});

// ============ CHARTS ============
app.get('/api/charts/rentals-by-month', async (req, res) => {
    const currentYear = new Date().getFullYear();
    const result = await pool.query(`
        SELECT EXTRACT(MONTH FROM start_date) as month, COUNT(*) as rental_count, COALESCE(SUM(subtotal), 0) as total_revenue
        FROM rentals WHERE EXTRACT(YEAR FROM start_date) = $1 AND status != 'cancelled'
        GROUP BY EXTRACT(MONTH FROM start_date) ORDER BY month ASC
    `, [currentYear]);
    const monthlyData = Array(12).fill(0);
    const revenueData = Array(12).fill(0);
    result.rows.forEach(row => {
        const monthIndex = parseInt(row.month) - 1;
        monthlyData[monthIndex] = parseInt(row.rental_count);
        revenueData[monthIndex] = parseFloat(row.total_revenue);
    });
    res.json({ year: currentYear, months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], rentals: monthlyData, revenue: revenueData });
});

app.get('/api/charts/workorders-status', async (req, res) => {
    const result = await pool.query(`SELECT status, COUNT(*) as count FROM work_orders GROUP BY status`);
    const statusMap = { pending: 0, in_progress: 0, completed: 0 };
    result.rows.forEach(row => {
        const st = String(row.status || '').trim().toLowerCase();
        const cnt = parseInt(row.count, 10) || 0;
        if (st === 'completed' || st === 'closed' || st === 'returned / completed') statusMap.completed += cnt;
        else if (st === 'in_progress' || st === 'in progress' || st === 'dispatched' || st === 'delivered to customer') statusMap.in_progress += cnt;
        else statusMap.pending += cnt;
    });
    res.json({ labels: ['Pending', 'In Progress', 'Completed'], data: [statusMap.pending, statusMap.in_progress, statusMap.completed] });
});

app.get('/api/charts/low-stock', async (req, res) => {
    const result = await pool.query(`SELECT COUNT(*) as count FROM spare_parts WHERE stock_quantity <= min_stock`);
    const totalResult = await pool.query(`SELECT COUNT(*) as total FROM spare_parts`);
    res.json({ low_stock: parseInt(result.rows[0].count), total_parts: parseInt(totalResult.rows[0].total) });
});

// ============ NOTIFICATIONS ============
app.get('/api/notifications', async (req, res) => {
    const result = await pool.query(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50`);
    res.json(result.rows);
});

app.get('/api/notifications/unread-count', async (req, res) => {
    const result = await pool.query(`SELECT COUNT(*) as count FROM notifications WHERE is_read = false`);
    res.json({ count: parseInt(result.rows[0].count) });
});

app.put('/api/notifications/:id/read', async (req, res) => {
    await pool.query('UPDATE notifications SET is_read = true WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

app.put('/api/notifications/read-all', async (req, res) => {
    await pool.query('UPDATE notifications SET is_read = true');
    res.json({ success: true });
});

app.post('/api/notifications/check-low-stock', async (req, res) => {
    const lowStock = await pool.query(`SELECT * FROM spare_parts WHERE stock_quantity <= min_stock`);
    for (const part of lowStock.rows) {
        await pool.query(`INSERT INTO notifications (type, title, message, link) VALUES ('low_stock', '⚠️ Low Stock Alert', $1, '/inventory')`, [`Part ${part.part_number} - ${part.name} has only ${part.stock_quantity} units left`]);
    }
    res.json({ message: `Checked ${lowStock.rows.length} low stock items` });
});

// ============ BACKUP ============
app.post('/api/backup/run', (req, res) => {
    exec('/root/backup_procoating.sh', (error, stdout, stderr) => {
        if (error) return res.status(500).json({ error: error.message });
        res.json({ success: true, output: stdout });
    });
});

app.get('/api/backup/list', (req, res) => {
    const backups = [];
    const backupDir = '/root/backups';
    if (!fs.existsSync(backupDir)) return res.json([]);
    const files = fs.readdirSync(backupDir);
    files.forEach(file => {
        if (file.endsWith('.tar.gz')) {
            const stats = fs.statSync(`${backupDir}/${file}`);
            const date = new Date(stats.mtime);
            backups.push({
                name: file,
                size: stats.size,
                size_mb: (stats.size / 1024 / 1024).toFixed(2),
                date: stats.mtime,
                date_str: `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}:${String(date.getSeconds()).padStart(2,'0')}`
            });
        }
    });
    backups.sort((a, b) => b.date - a.date);
    res.json(backups);
});

app.get('/api/backup/download/:filename', (req, res) => {
    const { filename } = req.params;
    const filePath = `/root/backups/${filename}`;
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Backup not found' });
    res.download(filePath, filename);
});

app.delete('/api/backup/delete/:filename', (req, res) => {
    const { filename } = req.params;
    const filePath = `/root/backups/${filename}`;
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Backup not found' });
    fs.unlinkSync(filePath);
    res.json({ success: true });
});

// ============ AUDIT LOGS ============
app.get('/api/audit-logs', async (req, res) => {
    const { limit = 100, offset = 0, action, entity_type, start_date, end_date } = req.query;
    try {
        let query = `SELECT al.*, u.username as user_name FROM audit_logs al LEFT JOIN users u ON al.user_id = u.id WHERE 1=1`;
        const params = [];
        if (action) { params.push(action); query += ` AND al.action = $${params.length}`; }
        if (entity_type) { params.push(entity_type); query += ` AND al.entity_type = $${params.length}`; }
        if (start_date) { params.push(start_date); query += ` AND al.created_at >= $${params.length}`; }
        if (end_date) { params.push(end_date); query += ` AND al.created_at <= $${params.length}`; }
        query += ` ORDER BY al.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(parseInt(limit), parseInt(offset));
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/audit-logs/count', async (req, res) => {
    const { action, entity_type, start_date, end_date } = req.query;
    try {
        let query = `SELECT COUNT(*) FROM audit_logs WHERE 1=1`;
        const params = [];
        if (action) { params.push(action); query += ` AND action = $${params.length}`; }
        if (entity_type) { params.push(entity_type); query += ` AND entity_type = $${params.length}`; }
        if (start_date) { params.push(start_date); query += ` AND created_at >= $${params.length}`; }
        if (end_date) { params.push(end_date); query += ` AND created_at <= $${params.length}`; }
        const result = await pool.query(query, params);
        res.json({ count: parseInt(result.rows[0].count) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/audit-logs/actions', async (req, res) => {
    const result = await pool.query('SELECT DISTINCT action FROM audit_logs ORDER BY action');
    res.json(result.rows.map(r => r.action));
});

app.get('/api/audit-logs/entities', async (req, res) => {
    const result = await pool.query('SELECT DISTINCT entity_type FROM audit_logs WHERE entity_type IS NOT NULL ORDER BY entity_type');
    res.json(result.rows.map(r => r.entity_type));
});

// ============ STATIC FILES ============
app.use('/uploads', express.static('uploads'));
app.use(express.static('/var/www/procoating'));


// === MULTI-CONTACT MANAGEMENT PER CUSTOMER ===
app.get('/api/customers/:id/contacts', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM customer_contacts WHERE customer_id = $1 ORDER BY is_primary DESC, id ASC',
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers/:id/contacts', async (req, res) => {
  const customerId = req.params.id;
  const { full_name, phone, email, position, is_primary } = req.body;
  if (!full_name || !full_name.trim()) {
    return res.status(400).json({ error: 'El nombre del contacto es obligatorio' });
  }
  try {
    const countRes = await pool.query('SELECT COUNT(*)::int AS total FROM customer_contacts WHERE customer_id = $1', [customerId]);
    const makePrimary = Boolean(is_primary) || countRes.rows[0].total === 0;
    if (makePrimary) {
      await pool.query('UPDATE customer_contacts SET is_primary = FALSE WHERE customer_id = $1', [customerId]);
    }
    const { rows } = await pool.query(
      `INSERT INTO customer_contacts (customer_id, full_name, phone, email, position, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [customerId, full_name.trim(), phone || null, email || null, position || null, makePrimary]
    );
    if (makePrimary) {
      await pool.query(
        'UPDATE customers SET contact_person = $1, phone = COALESCE($2, phone), email = COALESCE($3, email) WHERE id = $4',
        [full_name.trim(), phone || null, email || null, customerId]
      );
    }
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customer-contacts/:contactId', async (req, res) => {
  const { full_name, phone, email, position, is_primary } = req.body;
  if (!full_name || !full_name.trim()) {
    return res.status(400).json({ error: 'El nombre del contacto es obligatorio' });
  }
  try {
    const existing = await pool.query('SELECT customer_id FROM customer_contacts WHERE id = $1', [req.params.contactId]);
    if (!existing.rows.length) return res.status(404).json({ error: 'Contacto no encontrado' });
    const customerId = existing.rows[0].customer_id;
    if (is_primary) {
      await pool.query('UPDATE customer_contacts SET is_primary = FALSE WHERE customer_id = $1', [customerId]);
    }
    const { rows } = await pool.query(
      `UPDATE customer_contacts
       SET full_name = $1, phone = $2, email = $3, position = $4, is_primary = COALESCE($5, is_primary)
       WHERE id = $6 RETURNING *`,
      [full_name.trim(), phone || null, email || null, position || null, is_primary, req.params.contactId]
    );
    if (rows[0].is_primary) {
      await pool.query(
        'UPDATE customers SET contact_person = $1, phone = COALESCE($2, phone), email = COALESCE($3, email) WHERE id = $4',
        [full_name.trim(), phone || null, email || null, customerId]
      );
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer-contacts/:contactId', async (req, res) => {
  try {
    await pool.query('DELETE FROM customer_contacts WHERE id = $1', [req.params.contactId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// PCT_QUOTATION_CRUD_START
const PCT_Q_COLS = {"id": "integer", "quote_number": "character varying", "customer_id": "integer", "contact_id": "integer", "service_type": "character varying", "issue_date": "date", "valid_until": "date", "status": "character varying", "subtotal": "numeric", "tax_rate": "numeric", "tax_amount": "numeric", "total_amount": "numeric", "payment_terms": "character varying", "notes": "text", "created_by": "character varying", "created_at": "timestamp without time zone", "approved_accounting_quote": "character varying", "technician_id": "integer", "installer_ids": "text", "transport_employee_ids": "text", "transport_contractor_ids": "text", "signature_data": "text", "signed_by": "character varying", "signed_at": "timestamp without time zone", "signature_image": "text"};
const PCT_QI_COLS = new Set(["description", "equipment_id", "id", "item_type", "line_total", "quantity", "quotation_id", "spare_part_id", "unit_price"]);
const PCT_HAS_IO_QID = true;

const pctFormatIdCol = (colName, val) => {
    const dt = String(PCT_Q_COLS[colName] || '').toLowerCase();
    const ids = (Array.isArray(val) ? val : String(val || '').replace(/^[\[\{]+\vert{}[\]\}]+$/g, '').split(/[\s,]+/))
        .map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0);
    const uniq = Array.from(new Set(ids));
    if (dt === 'array') return uniq;
    if (dt === 'json' || dt === 'jsonb') return JSON.stringify(uniq);
    return uniq.length ? uniq.join(',') : null;
};

const pctCheckQuotationLock = async (id) => {
    const qRes = await pool.query('SELECT id, status FROM quotations WHERE id = $1', [id]);
    if (!qRes.rows.length) return { notFound: true };
    const status = String(qRes.rows[0].status || '').trim().toLowerCase();
    if (status === 'approved') {
        return { locked: true, code: 403, error: 'Approved quotations cannot be modified or deleted.' };
    }
    if (PCT_HAS_IO_QID) {
        const ioRes = await pool.query('SELECT 1 FROM internal_orders WHERE quotation_id = $1 LIMIT 1', [id]);
        if (ioRes.rows.length) {
            return { locked: true, code: 409, error: 'Quotation is linked to an Internal Dispatch Order and cannot be modified or deleted.' };
        }
    }
    return { locked: false };
};

app.get('/api/quotations/:id/full', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid quotation ID' });
        const qRes = await pool.query('SELECT * FROM quotations WHERE id = $1', [id]);
        if (!qRes.rows.length) return res.status(404).json({ error: 'Quotation not found' });
        const itemsRes = await pool.query('SELECT * FROM quotation_items WHERE quotation_id = $1 ORDER BY id ASC', [id]);
        const lockInfo = await pctCheckQuotationLock(id);
        res.json({
            ...qRes.rows[0],
            items: itemsRes.rows,
            is_locked: Boolean(lockInfo.locked),
            lock_reason: lockInfo.error || null
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/quotations/:id', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid quotation ID' });
    const client = await pool.connect();
    try {
        const lockInfo = await pctCheckQuotationLock(id);
        if (lockInfo.notFound) return res.status(404).json({ error: 'Quotation not found' });
        if (lockInfo.locked) return res.status(lockInfo.code).json({ error: lockInfo.error });

        const b = req.body || {};
        const curRes = await client.query('SELECT * FROM quotations WHERE id = $1', [id]);
        const cur = curRes.rows[0];

        await client.query('BEGIN');

        let subtotal = Number(cur.subtotal || 0);
        const taxRate = b.tax_rate !== undefined ? (parseFloat(b.tax_rate) || 0) : Number(cur.tax_rate || 0);

        if (Array.isArray(b.items)) {
            await client.query('DELETE FROM quotation_items WHERE quotation_id = $1', [id]);
            subtotal = 0;
            for (const it of b.items) {
                const desc = String(it.description || '').trim();
                const qty = parseFloat(it.quantity) || 0;
                const unitPrice = parseFloat(it.unit_price) || 0;
                if (!desc && qty === 0 && unitPrice === 0) continue;
                const lineTotal = Number((qty * unitPrice).toFixed(2));
                subtotal += lineTotal;

                const cols = ['quotation_id'];
                const vals = [id];
                const addIf = (col, v) => { if (PCT_QI_COLS.has(col)) { cols.push(col); vals.push(v); } };
                addIf('item_type', String(it.item_type || 'Equipment Rental').trim());
                addIf('description', desc || 'Service / Equipment');
                addIf('quantity', qty);
                addIf('unit_price', unitPrice);
                addIf('line_total', lineTotal);
                if (it.equipment_id) addIf('equipment_id', parseInt(it.equipment_id, 10) || null);
                if (it.inventory_id) addIf('inventory_id', parseInt(it.inventory_id, 10) || null);

                const ph = vals.map((_, i) => `$${i + 1}`).join(', ');
                await client.query(`INSERT INTO quotation_items (${cols.join(', ')}) VALUES (${ph})`, vals);
            }
        }

        subtotal = Number(subtotal.toFixed(2));
        const taxAmount = Number((subtotal * (taxRate / 100)).toFixed(2));
        const totalAmount = Number((subtotal + taxAmount).toFixed(2));

        const sets = [];
        const params = [];
        const setCol = (col, val) => {
            if (!Object.prototype.hasOwnProperty.call(PCT_Q_COLS, col)) return;
            params.push(val);
            sets.push(`${col} = $${params.length}`);
        };

        if (b.service_type !== undefined) setCol('service_type', String(b.service_type || '').trim());
        if (b.valid_until !== undefined) setCol('valid_until', b.valid_until ? String(b.valid_until).slice(0, 10) : null);
        if (b.payment_terms !== undefined) setCol('payment_terms', String(b.payment_terms || '').trim());
        if (b.approved_accounting_quote !== undefined) setCol('approved_accounting_quote', String(b.approved_accounting_quote || '').trim());
        if (b.notes !== undefined) setCol('notes', b.notes ? String(b.notes) : null);
        if (b.status !== undefined && String(b.status).trim()) setCol('status', String(b.status).trim());
        if (b.signed_by !== undefined) setCol('signed_by', b.signed_by ? String(b.signed_by).trim() : null);

        if (b.technician_id !== undefined) {
            const tid = parseInt(b.technician_id, 10);
            setCol('technician_id', Number.isInteger(tid) && tid > 0 ? tid : null);
        }
        if (b.installation_operator_ids !== undefined) {
            setCol('installation_operator_ids', pctFormatIdCol('installation_operator_ids', b.installation_operator_ids));
        }
        if (b.transport_employee_ids !== undefined) {
            setCol('transport_employee_ids', pctFormatIdCol('transport_employee_ids', b.transport_employee_ids));
        }
        if (b.transport_contractor_ids !== undefined) {
            setCol('transport_contractor_ids', pctFormatIdCol('transport_contractor_ids', b.transport_contractor_ids));
        }

        setCol('tax_rate', taxRate);
        setCol('subtotal', subtotal);
        setCol('tax_amount', taxAmount);
        setCol('total_amount', totalAmount);
        if (Object.prototype.hasOwnProperty.call(PCT_Q_COLS, 'updated_at')) {
            sets.push('updated_at = CURRENT_TIMESTAMP');
        }

        params.push(id);
        const updRes = await client.query(
            `UPDATE quotations SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params
        );
        const itemsOut = (await client.query('SELECT * FROM quotation_items WHERE quotation_id = $1 ORDER BY id ASC', [id])).rows;
        await client.query('COMMIT');
        res.json({ ...updRes.rows[0], items: itemsOut });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.delete('/api/quotations/:id', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid quotation ID' });
    const client = await pool.connect();
    try {
        const lockInfo = await pctCheckQuotationLock(id);
        if (lockInfo.notFound) return res.status(404).json({ error: 'Quotation not found' });
        if (lockInfo.locked) return res.status(lockInfo.code).json({ error: lockInfo.error });

        await client.query('BEGIN');
        await client.query('DELETE FROM quotation_items WHERE quotation_id = $1', [id]);
        await client.query('DELETE FROM quotations WHERE id = $1', [id]);
        await client.query('COMMIT');
        res.json({ ok: true, id });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        if (err.code === '23503') {
            return res.status(409).json({ error: 'Quotation is referenced by other records and cannot be deleted.' });
        }
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});
// PCT_QUOTATION_CRUD_END


// PCT_WO_RENTALS_SIGNATURES_START
app.post('/api/rentals/:id/signature', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const signature_image = req.body.signature_image ? String(req.body.signature_image) : null;
        const signed_by = req.body.signed_by ? String(req.body.signed_by).trim() : null;
        if (!signature_image) return res.status(400).json({ error: 'signature_image is required' });
        const { rows } = await pool.query(
            `UPDATE rentals
             SET signature_image = $1,
                 signed_by = COALESCE($2, signed_by, 'Customer'),
                 signed_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [signature_image, signed_by, id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Rental not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

async function saveWorkOrderSignatureHandler(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        const signature_image = req.body.signature_image ? String(req.body.signature_image) : (req.body.signature_data ? String(req.body.signature_data) : null);
        const signed_by = req.body.signed_by ? String(req.body.signed_by).trim() : null;
        if (!signature_image) return res.status(400).json({ error: 'signature_image is required' });
        const { rows } = await pool.query(
            `UPDATE work_orders
             SET signature_image = $1,
                 signature_data = $1,
                 signed_by = COALESCE($2, signed_by, 'Customer'),
                 signed_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [signature_image, signed_by, id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Work order not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}
app.post('/api/workorders/:id/signature', saveWorkOrderSignatureHandler);
app.post('/api/work-orders/:id/signature', saveWorkOrderSignatureHandler);

app.get('/api/workorders/:id/pdf', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const woRes = await pool.query(`
            SELECT wo.*, c.name AS customer_name, e.model AS equipment_model, e.serial_number AS equipment_serial
            FROM work_orders wo
            LEFT JOIN customers c ON wo.customer_id = c.id
            LEFT JOIN equipment e ON wo.equipment_id = e.id
            WHERE wo.id = $1
        `, [id]);
        if (!woRes.rows.length) return res.status(404).send('Work Order not found');
        const wo = woRes.rows[0];
        const costsRes = await pool.query('SELECT * FROM work_order_costs WHERE work_order_id = $1 ORDER BY id ASC', [id]).catch(() => ({ rows: [] }));
        const sigImg = (wo.signature_image && wo.signature_image.startsWith('data:image'))
            ? wo.signature_image
            : ((wo.signature_data && wo.signature_data.startsWith('data:image')) ? wo.signature_data : null);
        const sigBlock = sigImg
            ? `<div style="margin-bottom:6px;"><img src="${sigImg}" style="max-height:75px;max-width:260px;display:block;border-bottom:1px solid #334155;padding-bottom:4px;"/></div><div><strong>Customer Signature</strong><br><small>Signed by: ${wo.signed_by || 'Customer'}${wo.signed_at ? ' | ' + new Date(wo.signed_at).toLocaleString() : ''}</small></div>`
            : `<div style="padding-top:42px;border-bottom:1px solid #334155;width:240px;margin-bottom:6px;"></div><div>Customer Signature</div>`;
        const costsHtml = costsRes.rows.length
            ? `<ul>${costsRes.rows.map(c => `<li><strong>[${c.item_type || 'Insumos'}]</strong> ${c.description || ''} (Qty: ${Number(c.quantity || 1)}) — <strong>$${Number(c.amount || 0).toFixed(2)}</strong></li>`).join('')}</ul>`
            : '<p style="color:#64748b;">No additional costs recorded.</p>';
        const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Work Order ${wo.wo_number || wo.id}</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#1e293b;}.header{text-align:center;border-bottom:2px solid #0a2b4e;padding-bottom:12px;margin-bottom:20px;}.company{font-size:24px;font-weight:bold;color:#0a2b4e;}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;}.box{border:1px solid #cbd5e1;border-radius:6px;padding:10px;margin-bottom:10px;}.sig-row{display:flex;justify-content:space-between;align-items:flex-end;margin-top:40px;gap:30px;}.sig-box{width:45%;}.no-print{text-align:right;margin-bottom:15px;}@media print{.no-print{display:none;}}</style></head><body><div class="no-print"><button onclick="window.print()" style="padding:8px 16px;background:#0a2b4e;color:#fff;border:none;border-radius:6px;cursor:pointer;">Print / Save PDF</button></div><div class="header"><div class="company">Pro-Coating Treatments Inc.</div><div>1498 Camino Los Gonzalez Apt 3, San Juan, PR 00926-8802</div><div>Tel (787) 604-4347 / (787) 309-8738</div></div><h2 style="text-align:center;color:#0a2b4e;">WORK ORDER #${wo.wo_number || wo.id}</h2><div class="grid"><div><strong>Customer:</strong> ${wo.customer_name || '-'}</div><div><strong>Equipment:</strong> ${wo.equipment_model || '-'}${wo.equipment_serial ? ' (S/N: ' + wo.equipment_serial + ')' : ''}</div><div><strong>Priority:</strong> ${wo.priority || 'normal'}</div><div><strong>Status:</strong> ${wo.status || 'pending'}</div><div><strong>Start Date:</strong> ${wo.start_date ? new Date(wo.start_date).toLocaleDateString() : '-'}</div><div><strong>End Date:</strong> ${wo.end_date ? new Date(wo.end_date).toLocaleDateString() : '-'}</div></div><div class="box"><strong>Reported Issue:</strong><br>${wo.reported_issue || '-'}</div><div class="box"><strong>Diagnosis:</strong><br>${wo.diagnosis || '-'}</div><div class="box"><strong>Solution:</strong><br>${wo.solution || '-'}</div><div class="box"><strong>Costs:</strong>${costsHtml}</div><div class="sig-row"><div class="sig-box">${sigBlock}</div><div class="sig-box"><div style="padding-top:42px;border-bottom:1px solid #334155;width:240px;margin-bottom:6px;"></div><div>ProCoating Technician / Rep</div></div></div></body></html>`;
        res.setHeader('Content-Type', 'text/html');
        res.send(html);
    } catch (err) {
        res.status(500).send(err.message);
    }
});

app.get('/api/workorders/:id/photos', async (req, res) => {
    try {
        const { rows } = await pool.query('SELECT * FROM work_order_photos WHERE work_order_id = $1 ORDER BY id DESC', [req.params.id]);
        res.json(rows);
    } catch (err) {
        res.json([]);
    }
});

app.get('/api/workorders/:id/costs', async (req, res) => {
    try {
        const { rows } = await pool.query(`
            SELECT c.*, sp.part_number, sp.category AS part_category, sp.stock_quantity AS current_stock
            FROM work_order_costs c
            LEFT JOIN spare_parts sp ON sp.id = c.part_id
            WHERE c.work_order_id = $1
            ORDER BY c.id DESC
        `, [req.params.id]);
        res.json(rows);
    } catch (err) {
        res.json([]);
    }
});

// PCT_WO_RENTALS_SIGNATURES_END

const registerOperationsRoutes = require('./operations-routes');
registerOperationsRoutes(app, pool, null);

const registerMaintenanceRoutes = require('./maintenance-routes');
registerMaintenanceRoutes(app, pool);


// === EQUIPMENT TECHNICAL PDF DOCUMENTS ===
const eqDocsDir = path.join(process.cwd(), 'uploads', 'equipment-docs');
if (!fs.existsSync(eqDocsDir)) {
  fs.mkdirSync(eqDocsDir, { recursive: true });
}

const eqPdfStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, eqDocsDir),
  filename: (req, file, cb) => {
    const eqId = String(req.params.id || 'eq').replace(/[^a-zA-Z0-9_-]/g, '');
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `eq-${eqId}-${unique}.pdf`);
  }
});

const uploadEqPdf = multer({
  storage: eqPdfStorage,
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname || '');
    if (!isPdf) {
      return cb(new Error('Only PDF files (.pdf) are allowed'));
    }
    cb(null, true);
  }
});

async function ensureEquipmentDocsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS equipment_documents (
      id SERIAL PRIMARY KEY,
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      doc_type VARCHAR(80) NOT NULL DEFAULT 'Technical Manual (IOM)',
      title VARCHAR(255) NOT NULL,
      original_name VARCHAR(255) NOT NULL,
      stored_filename VARCHAR(255) NOT NULL,
      file_size BIGINT NOT NULL DEFAULT 0,
      mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
      uploaded_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_equipment_documents_eq_id ON equipment_documents(equipment_id);
  `);
}

app.get('/api/equipment/:id/documents', async (req, res) => {
  try {
    const eqId = parseInt(req.params.id, 10);
    if (!eqId) return res.status(400).json({ error: 'Invalid equipment ID' });
    await ensureEquipmentDocsTable();
    const { rows } = await pool.query(
      `SELECT id, equipment_id, doc_type, title, original_name, file_size, mime_type, uploaded_at
       FROM equipment_documents
       WHERE equipment_id = $1
       ORDER BY uploaded_at DESC, id DESC`,
      [eqId]
    );
    const enriched = rows.map(r => ({
      ...r,
      view_url: `/api/equipment/documents/${r.id}/view`
    }));
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/equipment/:id/documents', (req, res) => {
  uploadEqPdf.array('files', 25)(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error uploading PDF files' });
    }
    try {
      const eqId = parseInt(req.params.id, 10);
      if (!eqId) return res.status(400).json({ error: 'Invalid equipment ID' });

      const eqCheck = await pool.query('SELECT id FROM equipment WHERE id = $1', [eqId]);
      if (!eqCheck.rowCount) {
        return res.status(404).json({ error: 'Equipment not found' });
      }

      const files = Array.isArray(req.files) ? req.files : [];
      if (!files.length) {
        return res.status(400).json({ error: 'Please select at least one PDF file' });
      }

      await ensureEquipmentDocsTable();

      const docType = String(req.body?.doc_type || 'Technical Manual (IOM)').trim() || 'Technical Manual (IOM)';
      const customTitle = String(req.body?.title || '').trim();
      const inserted = [];

      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const cleanOrig = String(f.originalname || 'document.pdf').replace(/[\r\n]/g, '');
        const baseTitle = files.length === 1 && customTitle
          ? customTitle
          : (customTitle ? `${customTitle} (${i + 1})` : cleanOrig.replace(/\.pdf$/i, ''));

        const { rows } = await pool.query(
          `INSERT INTO equipment_documents
             (equipment_id, doc_type, title, original_name, stored_filename, file_size, mime_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, equipment_id, doc_type, title, original_name, file_size, mime_type, uploaded_at`,
          [eqId, docType, baseTitle, cleanOrig, f.filename, Number(f.size || 0), 'application/pdf']
        );
        inserted.push({
          ...rows[0],
          view_url: `/api/equipment/documents/${rows[0].id}/view`
        });
      }

      res.status(201).json({ ok: true, documents: inserted });
    } catch (dbErr) {
      res.status(500).json({ error: dbErr.message });
    }
  });
});

app.get('/api/equipment/documents/:docId/view', async (req, res) => {
  try {
    const docId = parseInt(req.params.docId, 10);
    if (!docId) return res.status(400).json({ error: 'Invalid document ID' });
    await ensureEquipmentDocsTable();
    const { rows } = await pool.query(
      'SELECT id, original_name, stored_filename, mime_type FROM equipment_documents WHERE id = $1',
      [docId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Document not found' });

    const doc = rows[0];
    const safeName = path.basename(doc.stored_filename || '');
    const fullPath = path.join(eqDocsDir, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'PDF file not found on disk' });
    }

    const downloadName = String(doc.original_name || `equipment-doc-${docId}.pdf`).replace(/[^a-zA-Z0-9._ -]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/equipment/documents/:docId', async (req, res) => {
  try {
    const docId = parseInt(req.params.docId, 10);
    if (!docId) return res.status(400).json({ error: 'Invalid document ID' });
    await ensureEquipmentDocsTable();
    const { rows } = await pool.query(
      'DELETE FROM equipment_documents WHERE id = $1 RETURNING id, stored_filename',
      [docId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Document not found' });

    const safeName = path.basename(rows[0].stored_filename || '');
    const fullPath = path.join(eqDocsDir, safeName);
    if (safeName && fs.existsSync(fullPath)) {
      try { fs.unlinkSync(fullPath); } catch (_) {}
    }
    res.json({ ok: true, id: docId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ============ VEHICLES ============
app.get('/api/vehicles', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT v.*,
             v.plate AS plate_number,
             COALESCE(v.vehicle_type, '') AS make,
             e.name AS assigned_employee_name
      FROM vehicles v
      LEFT JOIN employees e ON e.id = v.assigned_employee_id
      ORDER BY v.id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vehicles', async (req, res) => {
  try {
    const {
      internal_id, plate, model, year, vehicle_type, classification,
      status, assigned_employee_id, registration_number, tag_expiration,
      owner_name, inspection_ok, notes
    } = req.body;

    const cleanPlate = String(plate || '').trim();
    if (!cleanPlate) return res.status(400).json({ error: "Plate is required" });

    const cleanYear = year === null || year === undefined || year === "" ? null : parseInt(year, 10);
    const cleanEmpId = assigned_employee_id === null || assigned_employee_id === undefined || assigned_employee_id === "" ? null : parseInt(assigned_employee_id, 10);

    const result = await pool.query(`
      INSERT INTO vehicles (
        internal_id, plate, model, year, vehicle_type, classification,
        status, assigned_employee_id, registration_number, tag_expiration,
        owner_name, inspection_ok, notes
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10,
        $11, $12, $13
      )
      RETURNING *
    `, [
      internal_id || null,
      cleanPlate,
      model || null,
      Number.isNaN(cleanYear) ? null : cleanYear,
      vehicle_type || 'vehicle',
      classification || null,
      status || 'available',
      Number.isNaN(cleanEmpId) ? null : cleanEmpId,
      registration_number || null,
      tag_expiration || null,
      owner_name || null,
      Boolean(inspection_ok),
      notes || null
    ]);

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/vehicles/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid vehicle id" });

    const {
      internal_id, plate, model, year, vehicle_type, classification,
      status, assigned_employee_id, registration_number, tag_expiration,
      owner_name, inspection_ok, notes
    } = req.body;

    const cleanPlate = String(plate || '').trim();
    if (!cleanPlate) return res.status(400).json({ error: "Plate is required" });

    const cleanYear = year === null || year === undefined || year === "" ? null : parseInt(year, 10);
    const cleanEmpId = assigned_employee_id === null || assigned_employee_id === undefined || assigned_employee_id === "" ? null : parseInt(assigned_employee_id, 10);

    const result = await pool.query(`
      UPDATE vehicles
      SET internal_id = $1,
          plate = $2,
          model = $3,
          year = $4,
          vehicle_type = $5,
          classification = $6,
          status = $7,
          assigned_employee_id = $8,
          registration_number = $9,
          tag_expiration = $10,
          owner_name = $11,
          inspection_ok = $12,
          notes = $13
      WHERE id = $14
      RETURNING *
    `, [
      internal_id || null,
      cleanPlate,
      model || null,
      Number.isNaN(cleanYear) ? null : cleanYear,
      vehicle_type || 'vehicle',
      classification || null,
      status || 'available',
      Number.isNaN(cleanEmpId) ? null : cleanEmpId,
      registration_number || null,
      tag_expiration || null,
      owner_name || null,
      Boolean(inspection_ok),
      notes || null,
      id
    ]);

    if (result.rows.length === 0) return res.status(404).json({ error: "Vehicle not found" });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vehicles/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid vehicle id" });

    const result = await pool.query("DELETE FROM vehicles WHERE id = $1 RETURNING id", [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Vehicle not found" });
    res.json({ success: true, id: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});

// ============ SWAGGER API DOCS ============
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'ProCoating API',
            version: '1.0.0',
            description: 'API documentation for ProCoating Equipment Rental System'
        },
        servers: [
            { url: 'http://192.168.80.10:5000', description: 'Local Server' },
            { url: 'http://10.147.20.1:5000', description: 'ZeroTier Server' }
        ]
    },
    apis: ['/root/procoating-app/backend/server.js']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
});

console.log('✅ Swagger API Docs available at /api-docs');

/**
 * @swagger
 * /api/health:
 *   get:
 *     summary: Health check
 *     description: Returns API status
 *     responses:
 *       200:
 *         description: API is running
 */

/**
 * @swagger
 * /api/customers:
 *   get:
 *     summary: Get all customers
 *     description: Returns list of customers
 *     responses:
 *       200:
 *         description: List of customers
 *   post:
 *     summary: Create customer
 *     description: Adds a new customer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               phone:
 *                 type: string
 *               email:
 *                 type: string
 *               address:
 *                 type: string
 *     responses:
 *       200:
 *         description: Customer created
 */

/**
 * @swagger
 * /api/equipment:
 *   get:
 *     summary: Get all equipment
 *     description: Returns list of equipment
 *     responses:
 *       200:
 *         description: List of equipment
 */

/**
 * @swagger
 * /api/rentals:
 *   get:
 *     summary: Get all rentals
 *     description: Returns list of rentals
 *     responses:
 *       200:
 *         description: List of rentals
 *   post:
 *     summary: Create rental
 *     description: Creates a new equipment rental
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rental_number:
 *                 type: string
 *               customer_id:
 *                 type: integer
 *               equipment_id:
 *                 type: integer
 *               start_date:
 *                 type: string
 *                 format: date
 *               end_date:
 *                 type: string
 *                 format: date
 *               notes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Rental created
 */

/**
 * @swagger
 * /api/workorders:
 *   get:
 *     summary: Get all work orders
 *     description: Returns list of work orders
 *     responses:
 *       200:
 *         description: List of work orders
 *   post:
 *     summary: Create work order
 *     description: Creates a new work order
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               wo_number:
 *                 type: string
 *               customer_id:
 *                 type: integer
 *               equipment_id:
 *                 type: integer
 *               priority:
 *                 type: string
 *                 enum: [normal, emergency, scheduled]
 *               reported_issue:
 *                 type: string
 *               is_warranty:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Work order created
 */

/**
 * @swagger
 * /api/spare-parts:
 *   get:
 *     summary: Get all spare parts
 *     description: Returns inventory of spare parts
 *     responses:
 *       200:
 *         description: List of spare parts
 */

/**
 * @swagger
 * /api/suppliers:
 *   get:
 *     summary: Get all suppliers
 *     description: Returns list of suppliers
 *     responses:
 *       200:
 *         description: List of suppliers
 */

/**
 * @swagger
 * /api/purchase-orders:
 *   get:
 *     summary: Get all purchase orders
 *     description: Returns list of purchase orders
 *     responses:
 *       200:
 *         description: List of purchase orders
 */

/**
 * @swagger
 * /api/backup/list:
 *   get:
 *     summary: List backups
 *     description: Returns list of available backups
 *     responses:
 *       200:
 *         description: List of backups
 */

/**
 * @swagger
 * /api/backup/run:
 *   post:
 *     summary: Run manual backup
 *     description: Creates a new backup
 *     responses:
 *       200:
 *         description: Backup completed
 */

/**
 * @swagger
 * /api/audit-logs:
 *   get:
 *     summary: Get audit logs
 *     description: Returns system audit logs
 *     responses:
 *       200:
 *         description: List of audit logs
 */



// ============ INVENTORY MOVEMENTS ============
app.post('/api/inventory-movements', async (req, res) => {
    const { part_id, type, quantity, reason } = req.body;
    const qty = parseInt(quantity, 10);
    if (!part_id || !qty || qty <= 0 || !['in', 'out', 'adjustment'].includes(type)) {
        return res.status(400).json({ error: 'Invalid movement data' });
    }
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const partRes = await client.query('SELECT stock_quantity FROM spare_parts WHERE id = $1 FOR UPDATE', [part_id]);
        if (partRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Spare part not found' });
        }
        const current = partRes.rows[0].stock_quantity || 0;
        if (type === 'out' && current < qty) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `Insufficient stock (current: ${current})` });
        }
        const delta = type === 'out' ? -qty : qty;
        const updated = await client.query(
            `UPDATE spare_parts
             SET stock_quantity = stock_quantity + $1,
                 last_restocked = CASE WHEN $2 = 'in' THEN CURRENT_DATE ELSE last_restocked END
             WHERE id = $3 RETURNING *`,
            [delta, type, part_id]
        );
        await client.query(
            `INSERT INTO inventory_movements (part_id, type, quantity, reason)
             VALUES ($1, $2, $3, $4)`,
            [part_id, type, qty, reason || 'Manual stock adjustment']
        );
        await client.query('COMMIT');
        res.json({ success: true, part: updated.rows[0] });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// ============ PURCHASE ORDER DETAIL ============
app.get('/api/purchase-orders/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const poResult = await pool.query(`
            SELECT po.*, s.name as supplier_name, s.contact_name, s.phone, s.email
            FROM purchase_orders po
            LEFT JOIN suppliers s ON po.supplier_id = s.id
            WHERE po.id = $1
        `, [id]);
        if (poResult.rows.length === 0) {
            return res.status(404).json({ error: 'Purchase order not found' });
        }
        const itemsResult = await pool.query(`
            SELECT poi.*, sp.part_number, sp.name as part_name, sp.unit_price as current_price
            FROM purchase_order_items poi
            JOIN spare_parts sp ON poi.spare_part_id = sp.id
            WHERE poi.purchase_order_id = $1
        `, [id]);
        res.json({ purchase_order: poResult.rows[0], items: itemsResult.rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

