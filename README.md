# ❄️ PRO-Coating Management System (`ProCoating`)

> **Enterprise Operations, Equipment Rental, Fleet Traceability, Maintenance Costing, User RBAC, Audit Logging & Automated Disaster Recovery Platform**  
> Built and deployed for **PRO-Coating Treatments Inc.**

[![Backend](docs/badges/backend.svg)](https://nodejs.org/)
[![Database](docs/badges/database.svg)](https://www.postgresql.org/)
[![Server](docs/badges/server.svg)](https://nginx.org/)
[![Backup](docs/badges/backup.svg)](https://rclone.org/)
[![UI Theme](docs/badges/ui-theme.svg)](#)

---

## 🎯 Executive Overview

**PRO-Coating Management System** centralizes the full commercial, logistical, technical, and financial lifecycle of industrial HVAC, chiller, dehumidification, and coating equipment rentals.

Every commercial quote (`Q-YYYY-XXXXX`) links directly to an internal dispatch order (`IO-YYYY-XXXXX`), warehouse staging accessories, pre-departure and on-site verification checklists, multi-stage photographic evidence, customer digital signature capture, preventive/corrective maintenance cost tracking, monthly financial settlement, and an immutable user activity audit trail.

---

## 🏗️ System Architecture & Production Topology

```mermaid
flowchart TB
    UI["🖥️ Web SPA (Desktop, Tablet & Mobile)<br/>Light & Dark Mode · Canvas Signature · Camera Upload"]
    NGINX["🌐 Nginx Reverse Proxy (Fedora 10.147.20.1)<br/>Static Assets (/var/www/procoating) + /api Proxy"]
    API["⚙️ Node.js + Express API (PM2: procoating-backend)<br/>server.js · activity-logger.js · operations-routes.js"]
    PG[("🗄️ PostgreSQL (procoatingdb)<br/>Relational Operations + Immutable Audit Logs")]
    GDRIVE["☁️ Google Drive (rclone)<br/>ProCoating-Backups/ (Daily 02:00 AM)"]

    UI <-->|HTTPS / JSON / Multipart| NGINX
    NGINX <-->|Proxy Pass :3000| API
    API <-->|Transactions & Audit Trail| PG
    API -->|Daily Cron + rclone sync| GDRIVE
```

---

## 🚀 What's New — Operational & Security Modules

### 1. End-to-End Quotation-to-Settlement Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Quotation: Create Commercial Quote (PDF)
    Quotation --> Staged: Approve & Dispatch (IO-YYYY-XXXXX)
    Staged --> Delivered: Pre-Departure Checklist & Warehouse Photos
    Delivered --> Rented: On-Site Verification + Customer Digital Signature
    Rented --> Maintenance: Preventive / Corrective Maintenance & Parts
    Maintenance --> Rented: Active on Customer Site
    Rented --> Returned: Equipment Return & Final Inspection
    Returned --> Settlement: Monthly Net Margin & Billing PDF
```

* **3-Section Aligned Dispatch Form (`frontend/js/operations-lifecycle.js`):**
  1. **Quotation & Customer Traceability:** Mandatory link to `quotation_id`, auto-filled customer account, and on-site contact selector.
  2. **Equipment, Field Crew & Logistics Schedule:** Equipment unit, monthly rate, scheduled delivery date, fleet truck/trailer, driver/transporter, installing technician, and site rigging notes.
  3. **Staged Accessories, Hoses, Ducts, Cables & Supplies:** Dynamic warehouse item picker with category, description, quantity, and unit.
* **4-Stage Field Execution Hub (`Checklist, Sign & Parts`):**
  1. **Pre-Departure & On-Site Checklist:** 6-point technical inspection signed off at **Warehouse** before departure and **On-Site** with the customer.
  2. **Multi-Stage Photo Evidence:** Camera/file uploads categorized by stage (*Pre-Departure*, *Delivery & Rigging*, *Installation & Startup*, *Preventive / Corrective Maintenance*).
  3. **Customer Handover & Digital Signature:** HTML5 canvas signature embedded into the downloadable Handover PDF, transitioning unit status to **`Rented`**.
  4. **Maintenance & Spare Parts Cost Log:** Logs preventive/corrective maintenance and automatically deducts warehouse inventory, consolidating net margins in **`💰 Monthly Settlement`**.

### 2. Fleet Traceability & Code 128B Barcode Labels
* **Equipment Fleet History (`frontend/js/equipment-history.js`):** Binds each unit card in **`❄️ Equipment Fleet & Catalog`** (`121+` units) by Serial Number (`S/N`) and opens an audit timeline of every status change (`Available` → `Staged / Prepared` → `Delivered` → `Rented` → `Returned / Completed`), operator, and order.
* **Warehouse Barcode Printing (`frontend/js/inventory-labels.js`):** Generates 2×5 Letter-size **Code 128B** PDF label sheets (`Print New Batch`, `Print Pending`, `Print Full Catalog`) plus single-SKU box labels (`272+` items).

### 3. User Administration (`Users & Roles`), Audit Trail (`Audit Logs`) & Dark Mode
* **User CRUD & Profile Security (`frontend/js/user-management.js`):** Manage administrator (`role_id = 1`: `admin`, `abarney` — Andrés Barney, `adbarney` — Adriana Barney) and operator (`role_id = 2`) accounts, reset passwords, toggle active status (`is_active`), and update personal profiles (`/api/users/me`).
* **Immutable Activity Audit Log (`backend/activity-logger.js` & `frontend/js/activity-audit.js`):** Global Express interceptor recording `LOGIN`, `CREATE`, `UPDATE`, `DELETE`, `SIGN_OFF`, `CHECKLIST`, `UPLOAD_PHOTO`, `ADD_COST_PART`, `PASSWORD_RESET`, and `BACKUP` in `user_activity_logs` with IP address, sanitized JSON payloads (`[REDACTED]` credentials), filters, and CSV export (`/api/activity-logs/export.csv`).
* **Adaptive Dark Mode (`frontend/js/theme-compat.js`):** High-contrast styling across warning banners (`Stock Alert`), forms, tables, and modals.

---

## 🗄️ Database Architecture & REST API Reference

| Table | Purpose | Key Endpoints |
| :--- | :--- | :--- |
| `quotations` | Commercial quotes linked to clients | `GET /api/operations/lookups` |
| `internal_orders` | Dispatch orders linked to quotations | `GET/POST /api/internal-orders`, `GET /api/internal-orders/:id/pdf` |
| `order_checklists` | Dual warehouse & on-site verification | `POST /api/internal-orders/:id/checklist` |
| `order_photos` | Stage-tagged delivery & service photos | `POST /api/internal-orders/:id/photos` |
| `order_handovers` | On-site receiver & digital signature | `POST /api/internal-orders/:id/handover` |
| `order_expenses` | Maintenance & spare parts cost log | `POST /api/internal-orders/:id/expenses`, `GET /api/settlement/monthly` |
| `equipment_status_history` | Equipment lifecycle audit trail | `GET /api/equipment/:id/history` |
| `users` & `roles` | RBAC accounts & profile security | `GET/PUT /api/users/me`, `GET/POST/PUT/DELETE /api/users`, `PATCH /api/users/:id/password` |
| `user_activity_logs` | Immutable user traceability trail | `GET /api/activity-logs`, `GET /api/activity-logs/export.csv` |

---

## 📁 Repository Structure & Disaster Recovery Runbook

```text
ProCoating/
├── backend/
│   ├── server.js                 # Express server entry point, auth & global audit hook
│   ├── activity-logger.js        # Global user traceability middleware & /api/activity-logs routes
│   └── operations-routes.js      # Dispatch, checklist, photos, handover, settlement & user CRUD API
├── frontend/
│   ├── index.html                # Main SPA shell & module script loader
│   └── js/
│       ├── operations-lifecycle.js  # Dispatch & Orders, 4-stage handover hub & Monthly Settlement UI
│       ├── equipment-history.js     # Equipment Fleet card Serial Number traceability integration
│       ├── inventory-labels.js      # Warehouse Code 128B barcode label toolbar & row actions
│       ├── user-management.js       # Users & Roles CRUD + My Account quick password update UI
│       ├── activity-audit.js        # Audit Logs filter console, JSON inspector & CSV export UI
│       └── theme-compat.js          # Dark Mode & Light Mode contrast compatibility stylesheet
├── scripts/
│   └── backup-procoating.sh      # Full-stack DB + Backend + Frontend backup & rclone Google Drive sync
└── README.md                     # Technical & operational documentation
```

### Automated Daily Backup & Restore (`rclone` + Google Drive)
Daily backups run at **`02:00 AM`** via `/usr/local/bin/backup-procoating.sh`, bundling PostgreSQL schema + data (`pg_dump`), Backend, and Frontend into `/var/backups/procoating/ProCoating_FULL_Backup_YYYY-MM-DD_HHMM.tar.gz` and syncing off-site to **`Google Drive / ProCoating-Backups`**.

```bash
# Run manual full-stack backup & Google Drive upload
sudo /usr/local/bin/backup-procoating.sh

# Verify Off-Site Google Drive Backups
sudo rclone ls gdrive_procoating:ProCoating-Backups/

# Restore database from full backup archive
tar -xzf ProCoating_FULL_Backup_YYYY-MM-DD_HHMM.tar.gz
sudo -u postgres psql -d procoatingdb -f ProCoating_FULL_Backup_*/1_database/procoatingdb_schema_and_data_*.sql
```
---

## Maintenance Management Module

- **Catalogs & Templates**: Maintenance types and equipment categories (`hours`, `mileage`, `calendar`, `condition`) with filtered checklist tasks.
- **Service Origins**: `internal_procoating`, `work_order`, `rental`, and `client_shop`.
- **Execution**: OK / Not OK radio buttons, meter readings, technician/supervisor/client signatures, photos, and deletion for non-`closed` orders with stock reversal.
- **Alerts & Dashboard**: Post-closure scheduling (≤ 7d, 8–15d, 16–30d) plus monthly completed vs. scheduled overview in Dashboard.

---

## Machine Learning & AI Integration

### System Architecture Diagram

```mermaid
flowchart LR
    M["Maintenance & Checklists"] --> API["REST API (Node.js)"]
    E["Equipment & Rentals"] --> API
    S["Spare Parts & POs"] --> API
    API <--> DB[("PostgreSQL: procoatingdb")]
    DB --> ETL["Feature Extraction"]
    ETL --> MOD["ML / AI Models"]
    MOD --> OUT["Risk & Next-Service Scores"]
    OUT --> API
    API --> UI["Dashboard & Maintenance UI"]

### Model Pipeline Diagram


---

## Machine Learning & AI Architecture (Producers, Pipeline & Consumers)

The ML and AI layer in Pro-Coating turns operational records from `procoatingdb` and maintenance workflows into proactive maintenance windows, risk flags, and decision support without blocking core transactional operations.

### 1. Data Producers (Sources & Event Emitters)
- **Maintenance Orders & Checklists (`maintenance_orders`, checklist items `OK / Not OK`)**: Produce service history, completion timestamps, meter readings (`meter_reading` / `next_due_meter`), technical findings, and recurring failure signals.
- **Equipment, Rentals & Work Orders (`equipment`, `rentals`, `work_orders`)**: Emit asset state changes, rental cycles, service origins (`internal_procoating`, `work_order`, `rental`, `client_shop`), and operational utilization context.
- **Spare Parts & Purchase Orders**: Generate part consumption patterns, stock depletion events, and purchase order lead times.

### 2. ML & AI Processing Layer
- **Ingestion & Feature Builder**: Extracts historical intervals between services, `Not OK` checklist ratios, meter deltas, spare part usage, and monthly/seasonal aggregations from PostgreSQL (`procoatingdb`).
- **Predictive & AI Evaluation**: Scores upcoming maintenance urgency (aligned with `≤ 7d`, `8–15d`, and `16–30d` windows), flags abnormal wear or recurring defects, and estimates next maintenance dates or operational risk.
- **Feedback Loop**: Captures actual closure outcomes and real service dates after technicians/supervisors complete orders so model thresholds and predictions stay aligned with field reality.

### 3. Consumers (Downstream Systems & Users)
- **Executive Dashboard (`dashboard.js`)**: Consumes monthly completed vs. scheduled/next-service series and upcoming alert counts (`≤ 7 Days`, `8–15 Days`, `16–30 Days`) for management visibility.
- **Maintenance Module & Alert Views (`maintenance.js` / `/api/maintenance/alerts`)**: Consumes prioritized due/upcoming items and one-click next-order scheduling cues to prevent overdue equipment stops.
- **Operations & Supervision Team**: Uses risk signals, checklist anomalies, and spare part trends to plan preventive interventions, purchase orders, and client/rental handoffs.

### Producers, ML/AI & Consumers Flow

```mermaid
flowchart LR
    subgraph Producers["Producers"]
        P1["Maintenance Orders & Checklists (OK/Not OK)"]
        P2["Equipment, Rentals & Work Orders"]
        P3["Spare Parts & Purchase Orders"]
    end

    subgraph Pipeline["ML & AI Engine"]
        F["Feature Extraction & Aggregations"]
        M["Predictive Risk, Forecasting & Anomaly Scoring"]
        FB["Closure & Actual Date Feedback"]
    end

    subgraph Consumers["Consumers"]
        C1["Dashboard (Monthly Chart & Alert Counters)"]
        C2["Maintenance Alerts & Next-Order Scheduling"]
        C3["Technicians, Supervisors & Management"]
    end

    P1 --> F
    P2 --> F
    P3 --> F
    F --> M
    M --> C1
    M --> C2
    M --> C3
    C3 --> FB
    FB -. "Retrain / Calibrate" .-> M

---

## Machine Learning & AI (Direct Database Architecture — No Broker)

This project does **not** use a message broker (no Kafka/RabbitMQ). The ML/AI layer works directly against **PostgreSQL (`procoatingdb`)** through SQL queries and REST endpoints.

### Data Producers (Modules writing to `procoatingdb`)
- **Maintenance Module (`maintenance.js` / `maintenance-routes.js`)**: Writes maintenance orders, `OK / Not OK` checklists, meter readings, findings, closure dates, and signatures.
- **Operations & Inventory**: Writes equipment records, rentals, work orders, service origins (`internal_procoating`, `work_order`, `rental`, `client_shop`), and spare part movements.

### Processing & Storage (`procoatingdb` as Central Store)
- **PostgreSQL (`procoatingdb`)**: Acts as the single source of truth for both transactional operations and ML/AI feature extraction.
- **ML / AI Logic**: Queries historical orders, checklist failure rates, intervals, and meter deltas directly from `procoatingdb` to score risk and estimate upcoming maintenance windows (`≤ 7d`, `8–15d`, `16–30d`).

### Data Consumers (Modules reading insights & predictions)
- **Dashboard (`dashboard.js`)**: Reads monthly completed vs. scheduled counts and upcoming alert buckets.
- **Maintenance Alerts (`/api/maintenance/alerts`)**: Reads prioritized due/upcoming items for scheduling the next order.
- **Technicians & Supervisors**: Consume the alerts and risk indicators to plan preventive work and update closures (closing the feedback loop directly in `procoatingdb`).

### Direct DB Flow (No Broker)

```mermaid
flowchart LR
    subgraph Producers["Producers (Write to DB)"]
        P1["Maintenance Orders & OK/Not OK"]
        P2["Equipment, Rentals & Work Orders"]
        P3["Spare Parts & POs"]
    end

    DB[("PostgreSQL: procoatingdb")]

    subgraph ML["ML & AI Layer (SQL / API)"]
        E["Direct Query & Feature Extraction"]
        M["Risk & Next-Service Scoring"]
    end

    subgraph Consumers["Consumers (Read from API/DB)"]
        C1["Dashboard Charts & Counters"]
        C2["Maintenance Alerts (7/15/30d)"]
        C3["Operations Team"]
    end

    P1 --> DB
    P2 --> DB
    P3 --> DB
    DB --> E
    E --> M
    M --> C1
    M --> C2
    M --> C3
    C3 -. "Closure & Actual Dates" .-> DB
