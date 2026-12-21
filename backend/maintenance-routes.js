const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const photoDir = path.join(process.cwd(), 'uploads', 'maintenance-photos');
if (!fs.existsSync(photoDir)) {
  fs.mkdirSync(photoDir, { recursive: true });
}

const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, photoDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `maint-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`);
  }
});
const uploadPhoto = multer({ storage: photoStorage, limits: { fileSize: 10 * 1024 * 1024 } });

function decodeDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!m) return null;
  return Buffer.from(m[2], 'base64');
}

function registerMaintenanceRoutes(app, pool) {
  pool.query(`

    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS service_origin VARCHAR(40) DEFAULT 'internal_procoating';
    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS rental_id INTEGER;


    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS client_name VARCHAR(150);
    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS client_signature TEXT;
    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS client_signed_at TIMESTAMP;


    ALTER TABLE maintenance_equipment_types ADD COLUMN IF NOT EXISTS recurrence_days INTEGER DEFAULT 90;
    ALTER TABLE maintenance_orders ADD COLUMN IF NOT EXISTS next_scheduled_date DATE;

    CREATE TABLE IF NOT EXISTS maintenance_types (
      id SERIAL PRIMARY KEY, code VARCHAR(40) UNIQUE NOT NULL, name VARCHAR(100) NOT NULL,
      description TEXT, is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_equipment_types (
      id SERIAL PRIMARY KEY, code VARCHAR(50) UNIQUE NOT NULL, name VARCHAR(120) NOT NULL,
      trigger_mode VARCHAR(30) DEFAULT 'hours', default_interval NUMERIC(10,2),
      description TEXT, is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_checklist_templates (
      id SERIAL PRIMARY KEY, equipment_type_id INTEGER NOT NULL REFERENCES maintenance_equipment_types(id) ON DELETE CASCADE,
      maintenance_type_id INTEGER REFERENCES maintenance_types(id) ON DELETE SET NULL,
      item_order INTEGER DEFAULT 1, task_description TEXT NOT NULL,
      frequency_label VARCHAR(50) DEFAULT 'Preventivo', requires_measurement BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_orders (
      id SERIAL PRIMARY KEY, order_number VARCHAR(50) UNIQUE NOT NULL,
      work_order_id INTEGER REFERENCES work_orders(id) ON DELETE SET NULL,
      maintenance_type_id INTEGER NOT NULL REFERENCES maintenance_types(id) ON DELETE RESTRICT,
      equipment_type_id INTEGER NOT NULL REFERENCES maintenance_equipment_types(id) ON DELETE RESTRICT,
      equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL,
      vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
      trigger_mode VARCHAR(30) DEFAULT 'hours', meter_reading NUMERIC(12,2), next_due_meter NUMERIC(12,2),
      status VARCHAR(40) DEFAULT 'scheduled', scheduled_date DATE, started_at TIMESTAMP, completed_at TIMESTAMP,
      technician_id INTEGER REFERENCES employees(id) ON DELETE SET NULL, technician_name VARCHAR(150),
      technician_signature TEXT, technician_signed_at TIMESTAMP,
      supervisor_name VARCHAR(150), supervisor_signature TEXT, supervisor_signed_at TIMESTAMP,
      annotations TEXT, created_by VARCHAR(100), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_order_checklist (
      id SERIAL PRIMARY KEY, maintenance_order_id INTEGER NOT NULL REFERENCES maintenance_orders(id) ON DELETE CASCADE,
      template_item_id INTEGER REFERENCES maintenance_checklist_templates(id) ON DELETE SET NULL,
      item_order INTEGER DEFAULT 1, task_description TEXT NOT NULL,
      is_completed BOOLEAN DEFAULT FALSE, measurement_value VARCHAR(120), notes TEXT, completed_at TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_order_parts (
      id SERIAL PRIMARY KEY, maintenance_order_id INTEGER NOT NULL REFERENCES maintenance_orders(id) ON DELETE CASCADE,
      spare_part_id INTEGER REFERENCES spare_parts(id) ON DELETE SET NULL,
      part_description TEXT NOT NULL, quantity_required NUMERIC(10,2) NOT NULL DEFAULT 1,
      quantity_deducted NUMERIC(10,2) NOT NULL DEFAULT 0, unit_price NUMERIC(10,2) DEFAULT 0,
      source_status VARCHAR(40) DEFAULT 'from_stock', purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
      inventory_movement_id INTEGER REFERENCES inventory_movements(id) ON DELETE SET NULL,
      notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS maintenance_order_photos (
      id SERIAL PRIMARY KEY, maintenance_order_id INTEGER NOT NULL REFERENCES maintenance_orders(id) ON DELETE CASCADE,
      file_path TEXT NOT NULL, caption TEXT, uploaded_by VARCHAR(100), uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(err => console.error('Maint table init check:', err.message));

  app.get('/api/maintenance/catalogs', async (req, res) => {
    try {
      const [types, eqTypes, templates, equipment, vehicles, employees, spareParts, suppliers, purchaseOrders, workOrders, rentals] = await Promise.all([
        pool.query('SELECT * FROM maintenance_types WHERE is_active = TRUE ORDER BY id'),
        pool.query('SELECT * FROM maintenance_equipment_types WHERE is_active = TRUE ORDER BY id'),
        pool.query(`
          SELECT t.*, et.name AS equipment_type_name, mt.name AS maintenance_type_name
          FROM maintenance_checklist_templates t
          JOIN maintenance_equipment_types et ON et.id = t.equipment_type_id
          LEFT JOIN maintenance_types mt ON mt.id = t.maintenance_type_id
          WHERE t.is_active = TRUE
          ORDER BY t.equipment_type_id, t.item_order, t.id
        `),
        pool.query('SELECT id, name, model, serial_number, unit_number, status FROM equipment ORDER BY name'),
        pool.query('SELECT id, plate, model, year, status, vehicle_type FROM vehicles ORDER BY plate'),
        pool.query('SELECT id, name, name AS full_name, department, role FROM employees WHERE COALESCE(is_active, TRUE) = TRUE ORDER BY name'),
        pool.query('SELECT id, part_number, name, description, category, stock_quantity, unit_price, supplier_name FROM spare_parts ORDER BY name'),
        pool.query('SELECT id, name, contact_name, email, phone FROM suppliers ORDER BY name'),
        pool.query('SELECT id, po_number, status, order_date, expected_date, received_date, total FROM purchase_orders ORDER BY id DESC LIMIT 50'),
        pool.query('SELECT id, work_order_number, status, created_at FROM work_orders ORDER BY id DESC LIMIT 100').catch(() => ({ rows: [] })),
        pool.query('SELECT id, rental_number, status, start_date, end_date FROM rentals ORDER BY id DESC LIMIT 100').catch(() => ({ rows: [] }))
      ]);
      res.json({
        maintenance_types: types.rows,
        equipment_types: eqTypes.rows,
        checklist_templates: templates.rows,
        equipment: equipment.rows,
        vehicles: vehicles.rows,
        employees: employees.rows,
        spare_parts: spareParts.rows,
        suppliers: suppliers.rows,
        purchase_orders: purchaseOrders.rows,
        work_orders: workOrders.rows,
        rentals: rentals.rows
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/maintenance/types', async (req, res) => {
    try {
      const { code, name, description } = req.body;
      const cleanCode = String(code || name || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
      if (!name || !cleanCode) return res.status(400).json({ error: 'Name is required' });
      const { rows } = await pool.query(
        'INSERT INTO maintenance_types (code, name, description) VALUES ($1, $2, $3) RETURNING *',
        [cleanCode, String(name).trim(), description || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/maintenance/equipment-types', async (req, res) => {
    try {
      const { code, name, trigger_mode, default_interval, description } = req.body;
      const cleanCode = String(code || name || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
      if (!name || !cleanCode) return res.status(400).json({ error: 'Name is required' });
      const { rows } = await pool.query(
        `INSERT INTO maintenance_equipment_types (code, name, trigger_mode, default_interval, description)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [cleanCode, String(name).trim(), trigger_mode || 'hours', default_interval || null, description || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/maintenance/templates', async (req, res) => {
    try {
      const { equipment_type_id } = req.query;
      const params = [];
      let where = 'WHERE t.is_active = TRUE';
      if (equipment_type_id) {
        params.push(equipment_type_id);
        where += ` AND t.equipment_type_id = $${params.length}`;
      }
      const { rows } = await pool.query(`
        SELECT t.*, et.name AS equipment_type_name, mt.name AS maintenance_type_name
        FROM maintenance_checklist_templates t
        JOIN maintenance_equipment_types et ON et.id = t.equipment_type_id
        LEFT JOIN maintenance_types mt ON mt.id = t.maintenance_type_id
        ${where}
        ORDER BY t.item_order ASC, t.id ASC
      `, params);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/maintenance/templates', async (req, res) => {
    try {
      const { equipment_type_id, maintenance_type_id, item_order, task_description, frequency_label, requires_measurement } = req.body;
      if (!equipment_type_id || !task_description) {
        return res.status(400).json({ error: 'equipment_type_id and task_description are required' });
      }
      const { rows } = await pool.query(`
        INSERT INTO maintenance_checklist_templates
          (equipment_type_id, maintenance_type_id, item_order, task_description, frequency_label, requires_measurement)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
      `, [
        equipment_type_id,
        maintenance_type_id || null,
        Number(item_order) || 1,
        String(task_description).trim(),
        frequency_label || 'Preventivo',
        Boolean(requires_measurement)
      ]);
      res.status(201).json(rows[0]);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put('/api/maintenance/templates/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { item_order, task_description, frequency_label, requires_measurement, is_active } = req.body;
      const { rows } = await pool.query(`
        UPDATE maintenance_checklist_templates SET
          item_order = COALESCE($1, item_order),
          task_description = COALESCE($2, task_description),
          frequency_label = COALESCE($3, frequency_label),
          requires_measurement = COALESCE($4, requires_measurement),
          is_active = COALESCE($5, is_active),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $6 RETURNING *
      `, [
        item_order != null ? Number(item_order) : null,
        task_description != null ? String(task_description).trim() : null,
        frequency_label || null,
        requires_measurement != null ? Boolean(requires_measurement) : null,
        is_active != null ? Boolean(is_active) : null,
        id
      ]);
      if (!rows.length) return res.status(404).json({ error: 'Template item not found' });
      res.json(rows[0]);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/maintenance/templates/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query('UPDATE maintenance_checklist_templates SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id]);
      res.json({ deleted: true, id: Number(id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/maintenance/orders', async (req, res) => {
    try {
      const { rows } = await pool.query(`
        SELECT mo.*,
          mt.name AS maintenance_type_name,
          et.name AS equipment_type_name,
          eq.name AS equipment_name, eq.serial_number AS equipment_serial,
          v.plate AS vehicle_plate, v.model AS vehicle_model,
          (SELECT COUNT(*) FROM maintenance_order_checklist c WHERE c.maintenance_order_id = mo.id) AS total_tasks,
          (SELECT COUNT(*) FROM maintenance_order_checklist c WHERE c.maintenance_order_id = mo.id AND c.is_completed = TRUE) AS completed_tasks,
          (SELECT COUNT(*) FROM maintenance_order_parts p WHERE p.maintenance_order_id = mo.id) AS parts_count,
          (SELECT COUNT(*) FROM maintenance_order_photos ph WHERE ph.maintenance_order_id = mo.id) AS photos_count
        FROM maintenance_orders mo
        LEFT JOIN maintenance_types mt ON mt.id = mo.maintenance_type_id
        LEFT JOIN maintenance_equipment_types et ON et.id = mo.equipment_type_id
        LEFT JOIN equipment eq ON eq.id = mo.equipment_id
        LEFT JOIN vehicles v ON v.id = mo.vehicle_id
        ORDER BY mo.id DESC
      `);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/maintenance/orders/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const ordRes = await pool.query(`
        SELECT mo.*,
          mt.name AS maintenance_type_name,
          et.name AS equipment_type_name,
          eq.name AS equipment_name, eq.serial_number AS equipment_serial,
          v.plate AS vehicle_plate, v.model AS vehicle_model
        FROM maintenance_orders mo
        LEFT JOIN maintenance_types mt ON mt.id = mo.maintenance_type_id
        LEFT JOIN maintenance_equipment_types et ON et.id = mo.equipment_type_id
        LEFT JOIN equipment eq ON eq.id = mo.equipment_id
        LEFT JOIN vehicles v ON v.id = mo.vehicle_id
        WHERE mo.id = $1
      `, [id]);
      if (!ordRes.rows.length) return res.status(404).json({ error: 'Maintenance order not found' });

      const [checklist, parts, photos] = await Promise.all([
        pool.query('SELECT * FROM maintenance_order_checklist WHERE maintenance_order_id = $1 ORDER BY item_order, id', [id]),
        pool.query(`
          SELECT mp.*, sp.part_number, sp.stock_quantity AS current_stock, po.po_number, po.status AS po_status, po.expected_date
          FROM maintenance_order_parts mp
          LEFT JOIN spare_parts sp ON sp.id = mp.spare_part_id
          LEFT JOIN purchase_orders po ON po.id = mp.purchase_order_id
          WHERE mp.maintenance_order_id = $1 ORDER BY mp.id
        `, [id]),
        pool.query('SELECT * FROM maintenance_order_photos WHERE maintenance_order_id = $1 ORDER BY id', [id])
      ]);

      res.json({
        ...ordRes.rows[0],
        checklist: checklist.rows,
        parts: parts.rows,
        photos: photos.rows
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/maintenance/orders', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const {
        service_origin, rental_id, client_name, work_order_id, maintenance_type_id, equipment_type_id, equipment_id, vehicle_id,
        trigger_mode, meter_reading, next_due_meter, scheduled_date,
        technician_id, technician_name, supervisor_name, annotations, created_by,
        checklist_items
      } = req.body;

      if (!maintenance_type_id || !equipment_type_id) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'maintenance_type_id and equipment_type_id are required' });
      }

      const seqRes = await client.query("SELECT COALESCE(MAX(id), 0) + 1 AS next_num FROM maintenance_orders");
      const orderNumber = `MNT-${String(seqRes.rows[0].next_num).padStart(5, '0')}`;

      let techName = technician_name || null;
      if (!techName && technician_id) {
        const empR = await client.query('SELECT name FROM employees WHERE id = $1', [technician_id]);
        if (empR.rows.length) techName = empR.rows[0].name;
      }

      const insRes = await client.query(`
        INSERT INTO maintenance_orders (
          order_number, service_origin, work_order_id, rental_id, client_name,
          maintenance_type_id, equipment_type_id, equipment_id, vehicle_id,
          trigger_mode, meter_reading, next_due_meter, status, scheduled_date,
          technician_id, technician_name, supervisor_name, annotations, created_by
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, 'scheduled', $13,
          $14, $15, $16, $17, $18
        ) RETURNING *
      `, [
        orderNumber,
        service_origin || (work_order_id ? 'work_order' : (rental_id ? 'rental' : (client_name ? 'client_shop' : 'internal_procoating'))),
        work_order_id ? Number(work_order_id) : null,
        rental_id ? Number(rental_id) : null,
        client_name ? String(client_name).trim() : null,
        Number(maintenance_type_id),
        Number(equipment_type_id),
        equipment_id ? Number(equipment_id) : null,
        vehicle_id ? Number(vehicle_id) : null,
        trigger_mode || 'hours',
        meter_reading != null && meter_reading !== '' ? Number(meter_reading) : null,
        next_due_meter != null && next_due_meter !== '' ? Number(next_due_meter) : null,
        scheduled_date || new Date().toISOString().slice(0, 10),
        technician_id ? Number(technician_id) : null,
        techName,
        supervisor_name || null,
        annotations || null,
        created_by || 'system'
      ]);

      const order = insRes.rows[0];
      let tasks = Array.isArray(checklist_items) ? checklist_items : [];
      if (!tasks.length) {
        const tplRes = await client.query(
          'SELECT id, item_order, task_description FROM maintenance_checklist_templates WHERE equipment_type_id = $1 AND is_active = TRUE ORDER BY item_order, id',
          [Number(equipment_type_id)]
        );
        tasks = tplRes.rows.map((t, idx) => ({
          template_item_id: t.id,
          item_order: t.item_order || idx + 1,
          task_description: t.task_description
        }));
      }

      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        await client.query(`
          INSERT INTO maintenance_order_checklist
            (maintenance_order_id, template_item_id, item_order, task_description, is_completed, measurement_value, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          order.id,
          t.template_item_id || null,
          Number(t.item_order) || i + 1,
          String(t.task_description || '').trim(),
          Boolean(t.is_completed),
          t.measurement_value || null,
          t.notes || null
        ]);
      }

      await client.query('COMMIT');
      res.status(201).json(order);
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  app.put('/api/maintenance/orders/:id', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { id } = req.params;
      const {
        status, trigger_mode, meter_reading, next_due_meter, scheduled_date,
        technician_id, technician_name, technician_signature,
        supervisor_name, supervisor_signature, annotations,
        checklist
      } = req.body;

      const prevRes = await client.query('SELECT * FROM maintenance_orders WHERE id = $1', [id]);
      if (!prevRes.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Order not found' });
      }
      const prev = prevRes.rows[0];

      const nextStatus = status || prev.status;
      const techSig = technician_signature !== undefined ? technician_signature : prev.technician_signature;
      const supSig = supervisor_signature !== undefined ? supervisor_signature : prev.supervisor_signature;
      const techSignedAt = techSig && !prev.technician_signature ? new Date() : prev.technician_signed_at;
      const supSignedAt = supSig && !prev.supervisor_signature ? new Date() : prev.supervisor_signed_at;
      const completedAt = (nextStatus === 'completed' || nextStatus === 'closed') && !prev.completed_at ? new Date() : prev.completed_at;

      const updRes = await client.query(`
        UPDATE maintenance_orders SET
          status = $1,
          trigger_mode = COALESCE($2, trigger_mode),
          meter_reading = $3,
          next_due_meter = $4,
          scheduled_date = COALESCE($5, scheduled_date),
          technician_id = $6,
          technician_name = $7,
          technician_signature = $8,
          technician_signed_at = $9,
          supervisor_name = $10,
          supervisor_signature = $11,
          supervisor_signed_at = $12,
          completed_at = $13,
          annotations = $14,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $15 RETURNING *
      `, [
        nextStatus,
        trigger_mode || null,
        meter_reading != null && meter_reading !== '' ? Number(meter_reading) : null,
        next_due_meter != null && next_due_meter !== '' ? Number(next_due_meter) : null,
        scheduled_date || null,
        technician_id ? Number(technician_id) : null,
        technician_name !== undefined ? technician_name : prev.technician_name,
        techSig || null,
        techSignedAt,
        supervisor_name !== undefined ? supervisor_name : prev.supervisor_name,
        supSig || null,
        supSignedAt,
        completedAt,
        annotations !== undefined ? annotations : prev.annotations,
        id
      ]);

      if (Array.isArray(checklist)) {
        for (const item of checklist) {
          if (item.id) {
            await client.query(`
              UPDATE maintenance_order_checklist SET
                is_completed = $1,
                measurement_value = $2,
                notes = $3,
                completed_at = CASE WHEN $1 = TRUE AND completed_at IS NULL THEN CURRENT_TIMESTAMP ELSE completed_at END
              WHERE id = $4 AND maintenance_order_id = $5
            `, [Boolean(item.is_completed), item.measurement_value || null, item.notes || null, item.id, id]);
          } else if (item.task_description) {
            await client.query(`
              INSERT INTO maintenance_order_checklist
                (maintenance_order_id, item_order, task_description, is_completed, measurement_value, notes, completed_at)
              VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [
              id,
              Number(item.item_order) || 99,
              String(item.task_description).trim(),
              Boolean(item.is_completed),
              item.measurement_value || null,
              item.notes || null,
              item.is_completed ? new Date() : null
            ]);
          }
        }
      }

      await client.query('COMMIT');
      res.json(updRes.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  app.post('/api/maintenance/orders/:id/parts', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { id } = req.params;
      const { spare_part_id, part_description, quantity_required, create_po_if_missing, supplier_id, expected_date, notes, created_by } = req.body;

      const qtyReq = Number(quantity_required || 0);
      if (qtyReq <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'quantity_required must be greater than 0' });
      }

      let partRow = null;
      if (spare_part_id) {
        const spRes = await client.query('SELECT * FROM spare_parts WHERE id = $1 FOR UPDATE', [spare_part_id]);
        if (spRes.rows.length) partRow = spRes.rows[0];
      }

      const desc = part_description || (partRow ? `${partRow.part_number} - ${partRow.name}` : 'Repuesto / Insumo');
      const unitPrice = partRow ? Number(partRow.unit_price || 0) : 0;
      const available = partRow ? Number(partRow.stock_quantity || 0) : 0;

      let qtyDeducted = 0;
      let sourceStatus = 'from_stock';
      let poId = null;
      let movementId = null;

      if (partRow && available >= qtyReq && !create_po_if_missing) {
        qtyDeducted = qtyReq;
        await client.query('UPDATE spare_parts SET stock_quantity = stock_quantity - $1 WHERE id = $2', [qtyDeducted, partRow.id]);
        const movRes = await client.query(`
          INSERT INTO inventory_movements (part_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
          VALUES ($1, 'out', $2, 'maintenance_order', $3, $4, $5) RETURNING id
        `, [partRow.id, qtyDeducted, Number(id), notes || `Consumo mantenimiento #${id}`, created_by || 'maintenance']);
        movementId = movRes.rows[0].id;
        sourceStatus = 'from_stock';
      } else {
        const missingQty = (partRow && !create_po_if_missing) ? Math.max(0, qtyReq - available) : qtyReq;
        if (partRow && available > 0 && !create_po_if_missing) {
          qtyDeducted = available;
          await client.query('UPDATE spare_parts SET stock_quantity = 0 WHERE id = $1', [partRow.id]);
          const movRes = await client.query(`
            INSERT INTO inventory_movements (part_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
            VALUES ($1, 'out', $2, 'maintenance_order_partial', $3, $4, $5) RETURNING id
          `, [partRow.id, qtyDeducted, Number(id), notes || `Consumo parcial mantenimiento #${id}`, created_by || 'maintenance']);
          movementId = movRes.rows[0].id;
        }

        const poSeq = await client.query("SELECT COALESCE(MAX(id), 0) + 1 AS next_num FROM purchase_orders");
        const poNumber = `PO-MNT-${String(poSeq.rows[0].next_num).padStart(5, '0')}`;
        const lineTotal = Number((missingQty * unitPrice).toFixed(2));

        let resolvedSupplierId = supplier_id ? Number(supplier_id) : null;
        if (!resolvedSupplierId) {
          const supRes = await client.query('SELECT id FROM suppliers ORDER BY id ASC LIMIT 1');
          if (supRes.rows.length) resolvedSupplierId = supRes.rows[0].id;
        }

        const poRes = await client.query(`
          INSERT INTO purchase_orders (po_number, supplier_id, order_date, expected_date, status, subtotal, tax, total, notes, created_by)
          VALUES ($1, $2, CURRENT_DATE, $3, 'pending', $4, 0, $4, $5, $6) RETURNING id
        `, [
          poNumber,
          resolvedSupplierId,
          expected_date || null,
          lineTotal,
          `Generada desde Mantenimiento #${id}: ${desc} (Faltante: ${missingQty})`,
          created_by || 'maintenance'
        ]);
        poId = poRes.rows[0].id;

        if (partRow) {
          await client.query(`
            INSERT INTO purchase_order_items (purchase_order_id, spare_part_id, quantity_ordered, quantity_received, unit_price, total)
            VALUES ($1, $2, $3, 0, $4, $5)
          `, [poId, partRow.id, Math.ceil(missingQty), unitPrice, lineTotal]);
        }

        sourceStatus = 'po_ordered';
        await client.query("UPDATE maintenance_orders SET status = 'pending_parts' WHERE id = $1 AND status NOT IN ('completed','closed')", [id]);
      }

      const insPart = await client.query(`
        INSERT INTO maintenance_order_parts
          (maintenance_order_id, spare_part_id, part_description, quantity_required, quantity_deducted, unit_price, source_status, purchase_order_id, inventory_movement_id, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *
      `, [id, partRow ? partRow.id : null, desc, qtyReq, qtyDeducted, unitPrice, sourceStatus, poId, movementId, notes || null]);

      await client.query('COMMIT');
      res.status(201).json(insPart.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  app.post('/api/maintenance/parts/:partRowId/receive-po', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { partRowId } = req.params;
      const pRes = await client.query('SELECT * FROM maintenance_order_parts WHERE id = $1 FOR UPDATE', [partRowId]);
      if (!pRes.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Part line not found' });
      }
      const p = pRes.rows[0];
      const pendingQty = Math.max(0, Number(p.quantity_required) - Number(p.quantity_deducted));

      if (p.spare_part_id && pendingQty > 0) {
        await client.query('UPDATE spare_parts SET stock_quantity = stock_quantity + $1, last_restocked = CURRENT_DATE WHERE id = $2', [pendingQty, p.spare_part_id]);
        await client.query(`
          INSERT INTO inventory_movements (part_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
          VALUES ($1, 'in', $2, 'maintenance_po_receipt', $3, $4, 'maintenance')
        `, [p.spare_part_id, pendingQty, p.maintenance_order_id, `Recepción OC #${p.purchase_order_id || ''}`]);
      }

      if (p.purchase_order_id) {
        await client.query("UPDATE purchase_orders SET status = 'received', received_date = CURRENT_DATE WHERE id = $1", [p.purchase_order_id]);
        await client.query('UPDATE purchase_order_items SET quantity_received = quantity_ordered WHERE purchase_order_id = $1', [p.purchase_order_id]);
      }

      const upd = await client.query(`
        UPDATE maintenance_order_parts SET quantity_deducted = quantity_required, source_status = 'po_received' WHERE id = $1 RETURNING *
      `, [partRowId]);

      await client.query('COMMIT');
      res.json(upd.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  app.post('/api/maintenance/orders/:id/photos', uploadPhoto.single('photo'), async (req, res) => {
    try {
      const { id } = req.params;
      const caption = req.body?.caption || '';
      const uploadedBy = req.body?.uploaded_by || 'technician';
      let relPath = null;

      if (req.file) {
        relPath = `/uploads/maintenance-photos/${req.file.filename}`;
      } else if (req.body?.image_base64) {
        const buf = decodeDataUrl(req.body.image_base64);
        if (!buf) return res.status(400).json({ error: 'Invalid base64 image' });
        const fname = `maint-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.png`;
        fs.writeFileSync(path.join(photoDir, fname), buf);
        relPath = `/uploads/maintenance-photos/${fname}`;
      } else {
        return res.status(400).json({ error: 'Photo file or image_base64 required' });
      }

      const { rows } = await pool.query(`
        INSERT INTO maintenance_order_photos (maintenance_order_id, file_path, caption, uploaded_by)
        VALUES ($1, $2, $3, $4) RETURNING *
      `, [id, relPath, caption, uploadedBy]);
      res.status(201).json(rows[0]);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  app.delete('/api/maintenance/orders/:id', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { id } = req.params;
      const ordRes = await client.query('SELECT id, order_number, status FROM maintenance_orders WHERE id = $1 FOR UPDATE', [id]);
      if (!ordRes.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Maintenance order not found' });
      }
      const ord = ordRes.rows[0];
      if (String(ord.status || '').toLowerCase() === 'closed') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Closed maintenance orders cannot be deleted' });
      }

      const partsRes = await client.query('SELECT * FROM maintenance_order_parts WHERE maintenance_order_id = $1', [id]);
      for (const p of partsRes.rows) {
        const deducted = Number(p.quantity_deducted || 0);
        if (p.spare_part_id && deducted > 0) {
          await client.query(
            'UPDATE spare_parts SET stock_quantity = stock_quantity + $1, last_restocked = CURRENT_DATE WHERE id = $2',
            [deducted, p.spare_part_id]
          );
          await client.query(`
            INSERT INTO inventory_movements (part_id, movement_type, quantity, reference_type, reference_id, notes, created_by)
            VALUES ($1, 'in', $2, 'maintenance_order_delete', $3, $4, 'maintenance')
          `, [p.spare_part_id, deducted, Number(id), `Reversión por eliminación de ${ord.order_number}`]);
        }
      }

      await client.query('DELETE FROM maintenance_orders WHERE id = $1', [id]);
      await client.query('COMMIT');
      res.json({ deleted: true, id: Number(id), order_number: ord.order_number });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  });


  app.get('/api/maintenance/alerts', async (req, res) => {
    try {
      const { rows } = await pool.query(`
        SELECT mo.id, mo.order_number, mo.status, mo.scheduled_date, mo.completed_at,
          mo.next_scheduled_date, mo.trigger_mode, mo.meter_reading, mo.next_due_meter,
          mo.technician_name, mo.supervisor_name,
          mo.maintenance_type_id, mo.equipment_type_id, mo.equipment_id, mo.vehicle_id,
          mt.name AS maintenance_type_name,
          et.name AS equipment_type_name, et.recurrence_days,
          eq.name AS equipment_name, eq.serial_number AS equipment_serial,
          v.plate AS vehicle_plate, v.model AS vehicle_model,
          (mo.next_scheduled_date - CURRENT_DATE) AS days_until_due
        FROM maintenance_orders mo
        LEFT JOIN maintenance_types mt ON mt.id = mo.maintenance_type_id
        LEFT JOIN maintenance_equipment_types et ON et.id = mo.equipment_type_id
        LEFT JOIN equipment eq ON eq.id = mo.equipment_id
        LEFT JOIN vehicles v ON v.id = mo.vehicle_id
        WHERE mo.status = 'closed' AND mo.next_scheduled_date IS NOT NULL
        ORDER BY mo.next_scheduled_date ASC, mo.id ASC
      `);

      const d7 = [];
      const d15 = [];
      const d30 = [];
      const later = [];

      for (const r of rows) {
        const diff = Number(r.days_until_due);
        if (diff <= 7) d7.push(r);
        else if (diff <= 15) d15.push(r);
        else if (diff <= 30) d30.push(r);
        else later.push(r);
      }

      res.json({
        summary: {
          lte_7_days: d7.length,
          lte_15_days: d15.length,
          lte_30_days: d30.length,
          total_alerts: d7.length + d15.length + d30.length
        },
        lte_7_days: d7,
        lte_15_days: d15,
        lte_30_days: d30,
        later
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/maintenance/orders/:id/export/excel', async (req, res) => {
    try {
      const { id } = req.params;
      const ordRes = await pool.query(`
        SELECT mo.*, mt.name AS maintenance_type_name, et.name AS equipment_type_name,
          eq.name AS equipment_name, eq.serial_number AS equipment_serial, v.plate AS vehicle_plate
        FROM maintenance_orders mo
        LEFT JOIN maintenance_types mt ON mt.id = mo.maintenance_type_id
        LEFT JOIN maintenance_equipment_types et ON et.id = mo.equipment_type_id
        LEFT JOIN equipment eq ON eq.id = mo.equipment_id
        LEFT JOIN vehicles v ON v.id = mo.vehicle_id
        WHERE mo.id = $1
      `, [id]);
      if (!ordRes.rows.length) return res.status(404).send('Order not found');
      const o = ordRes.rows[0];

      const [chk, parts] = await Promise.all([
        pool.query('SELECT * FROM maintenance_order_checklist WHERE maintenance_order_id = $1 ORDER BY item_order, id', [id]),
        pool.query('SELECT * FROM maintenance_order_parts WHERE maintenance_order_id = $1 ORDER BY id', [id])
      ]);

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Maintenance Report');
      ws.addRow(['PROCOATING - REPORTE DE MANTENIMIENTO', o.order_number]);
      ws.addRow(['Tipo Mantenimiento', o.maintenance_type_name || '', 'Tipo Equipo', o.equipment_type_name || '']);
      ws.addRow(['Equipo / Vehículo', o.equipment_name ? `${o.equipment_name} (${o.equipment_serial || ''})` : (o.vehicle_plate || ''), 'Criterio / Lectura', `${o.trigger_mode || ''} / ${o.meter_reading ?? ''}`]);
      ws.addRow(['Estado', o.status, 'Fecha Programada', o.scheduled_date ? String(o.scheduled_date).slice(0, 10) : '']);
      ws.addRow(['Técnico Responsable', o.technician_name || '', 'Jefe Procoating (Cierre)', o.supervisor_name || '']);
      ws.addRow(['Cliente / Contacto', o.client_name || '', 'Firma Cliente Registrada', o.client_signature ? 'SI' : 'NO']);
      ws.addRow(['Anotaciones', o.annotations || '']);
      ws.addRow([]);

      ws.addRow(['CHECKLIST DE ACTIVIDADES', 'Completado', 'Medición / Lectura', 'Observaciones']);
      chk.rows.forEach(c => {
        ws.addRow([c.task_description, c.is_completed ? 'SI' : 'NO', c.measurement_value || '', c.notes || '']);
      });

      ws.addRow([]);
      ws.addRow(['REPUESTOS / INSUMOS', 'Solicitado', 'Descontado Stock', 'Estado / OC']);
      parts.rows.forEach(p => {
        ws.addRow([p.part_description, Number(p.quantity_required), Number(p.quantity_deducted), `${p.source_status}${p.purchase_order_id ? ' (PO #' + p.purchase_order_id + ')' : ''}`]);
      });

      ws.columns.forEach(col => { col.width = 36; });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${o.order_number}.xlsx"`);
      await wb.xlsx.write(res);
      res.end();
    } catch (err) {
      res.status(500).send(err.message);
    }
  });

  app.get('/api/maintenance/orders/:id/export/pdf', async (req, res) => {
    try {
      const { id } = req.params;
      const ordRes = await pool.query(`
        SELECT mo.*, mt.name AS maintenance_type_name, et.name AS equipment_type_name,
          eq.name AS equipment_name, eq.serial_number AS equipment_serial, v.plate AS vehicle_plate
        FROM maintenance_orders mo
        LEFT JOIN maintenance_types mt ON mt.id = mo.maintenance_type_id
        LEFT JOIN maintenance_equipment_types et ON et.id = mo.equipment_type_id
        LEFT JOIN equipment eq ON eq.id = mo.equipment_id
        LEFT JOIN vehicles v ON v.id = mo.vehicle_id
        WHERE mo.id = $1
      `, [id]);
      if (!ordRes.rows.length) return res.status(404).send('Order not found');
      const o = ordRes.rows[0];

      const [chk, parts, photos] = await Promise.all([
        pool.query('SELECT * FROM maintenance_order_checklist WHERE maintenance_order_id = $1 ORDER BY item_order, id', [id]),
        pool.query('SELECT * FROM maintenance_order_parts WHERE maintenance_order_id = $1 ORDER BY id', [id]),
        pool.query('SELECT * FROM maintenance_order_photos WHERE maintenance_order_id = $1 ORDER BY id', [id])
      ]);

      const doc = new PDFDocument({ margin: 40, size: 'LETTER' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${o.order_number}.pdf"`);
      doc.pipe(res);

      doc.fontSize(16).fillColor('#003B6F').text(`PROCOATING - ORDEN DE MANTENIMIENTO ${o.order_number}`);
      doc.moveDown(0.5);
      doc.fontSize(10).fillColor('#1e293b');
      doc.text(`Tipo: ${o.maintenance_type_name || '-'}  |  Categoría Equipo: ${o.equipment_type_name || '-'}  |  Estado: ${o.status}`);
      doc.text(`Activo: ${o.equipment_name ? `${o.equipment_name} (${o.equipment_serial || ''})` : (o.vehicle_plate || '-')}  |  Control: ${o.trigger_mode || '-'} (${o.meter_reading ?? '-'})`);
      doc.text(`Técnico: ${o.technician_name || '-'}  |  Jefe Procoating: ${o.supervisor_name || '-'}`);
      if (o.annotations) {
        doc.moveDown(0.3).text(`Anotaciones: ${o.annotations}`);
      }

      doc.moveDown(0.8).fontSize(12).fillColor('#003B6F').text('Lista de Chequeo');
      doc.fontSize(9).fillColor('#0f172a');
      chk.rows.forEach((c, idx) => {
        const mark = c.is_completed ? '[X]' : '[ ]';
        const extra = c.measurement_value ? ` (Lectura: ${c.measurement_value})` : '';
        doc.text(`${idx + 1}. ${mark} ${c.task_description}${extra}`);
      });

      doc.moveDown(0.8).fontSize(12).fillColor('#003B6F').text('Repuestos / Insumos y Compras');
      doc.fontSize(9).fillColor('#0f172a');
      if (!parts.rows.length) {
        doc.text('Sin repuestos registrados.');
      } else {
        parts.rows.forEach(p => {
          doc.text(`• ${p.part_description} — Req: ${p.quantity_required}, Descontado: ${p.quantity_deducted}, Estado: ${p.source_status}${p.purchase_order_id ? ` (PO #${p.purchase_order_id})` : ''}`);
        });
      }

      if (photos.rows.length) {
        doc.moveDown(0.8).fontSize(12).fillColor('#003B6F').text('Evidencias Fotográficas');
        for (const ph of photos.rows) {
          const fullImg = path.join(process.cwd(), ph.file_path.replace(/^\/+/, ''));
          if (fs.existsSync(fullImg)) {
            try {
              doc.image(fullImg, { fit: [220, 150] });
              if (ph.caption) doc.fontSize(8).text(ph.caption);
              doc.moveDown(0.4);
            } catch (_) {}
          }
        }
      }

      doc.moveDown(1);
      const ySig = doc.y;
      doc.fontSize(10).fillColor('#003B6F').text(`Firma Técnico: ${o.technician_name || ''}`, 40, ySig);
      const techBuf = decodeDataUrl(o.technician_signature);
      if (techBuf) {
        try { doc.image(techBuf, 40, ySig + 16, { fit: [160, 60] }); } catch (_) {}
      }

      doc.text(`Firma Cierre Jefe Procoating: ${o.supervisor_name || ''}`, 220, ySig);
      const supBuf = decodeDataUrl(o.supervisor_signature);
      if (supBuf) {
        try { doc.image(supBuf, 220, ySig + 16, { fit: [140, 55] }); } catch (_) {}
      }

      doc.text(`Firma Cliente: ${o.client_name || ''}`, 400, ySig);
      const cliBuf = decodeDataUrl(o.client_signature);
      if (cliBuf) {
        try { doc.image(cliBuf, 400, ySig + 16, { fit: [150, 55] }); } catch (_) {}
      }

      doc.end();
    } catch (err) {
      res.status(500).send(err.message);
    }
  });
}

module.exports = registerMaintenanceRoutes;
