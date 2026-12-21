# Pro-Coating Management System

Web application built with **Node.js**, **PostgreSQL**, and a modular **Vanilla JS** frontend, served behind **Nginx** and managed with **PM2**.

## Maintenance Management Module

Implemented to manage preventive, corrective, and predictive maintenance across Pro-Coating operations:

- **Catalogs & Checklist Templates**:
  - Configurable maintenance types (`Preventivo`, `Correctivo`, `Emergencia`, and custom types).
  - Equipment categories with trigger criteria (`hours`, `mileage`, `calendar`, `condition`) and dynamic filtering by category in checklist template tasks.
- **Service Origins & Work Contexts**:
  - Support for **Internal Fleet** (`internal_procoating`), **Work Order** (`work_order`), **Rental** (`rental`), and **Client Shop** (`client_shop`, customer drop-off at the office/shop).
- **Order Execution & Checklists**:
  - Order creation with automatic checklist task assignment, meter readings (`meter_reading` / `next_due_meter`), technician assignment, closing supervisor, and notes.
  - Per-task **OK / Not OK** radio buttons for fast confirmation or recording measurements and findings when not OK.
  - Order deletion allowed while status is not `closed` (automatically reversing deducted spare parts stock and logging inventory reversal movements).
- **Spare Parts, Purchase Orders, Photos & Signatures**:
  - Spare parts assignment/deduction with automatic or forced purchase order creation and PO receipt handling.
  - Photo attachments per order.
  - Digital signature capture for **Technician**, **Closing Supervisor (Jefe Procoating)**, and **Client** (for work orders or equipment received at the office), included in **Excel** and **PDF** exports.
- **Post-Closure Alerts & Dashboard Overview**:
  - Next scheduled maintenance tracking upon order closure with alert intervals at **≤ 7 days**, **8–15 days**, and **16–30 days**, plus one-click scheduling of the next order.
  - **Dashboard** section displaying completed maintenance in the current month, upcoming maintenance windows, and monthly completed vs. scheduled/next activity.

## Backups & Operations

- Database and code backups are stored under `~/backups/procoating/` (`pg_dump` custom/gzipped dumps and code archives).
- Backend process runs under **PM2** (`procoating-backend`).
