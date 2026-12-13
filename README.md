# GLOW & GO STUDIO — 3D Ladies Beauty Salon Billing to Revenue System

Exclusive Ladies Beauty Salon & Makeup Studio multi-branch management portal connecting **Branch 01 – Nidadavole**, **Branch 02 – Tadepalligudem**, and the **Main Super Admin**.

## Quick Start

1. Start both backend API (`http://localhost:5600`) and React frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
2. Open `http://localhost:5173` in your browser.

## Default Portal Credentials

| Role | Email | Password |
| --- | --- | --- |
| **Super Admin (Both Branches)** | `superadmin@glowandgo.studio` | `Admin@123` |
| **Nidadavole Branch Admin** | `nidadavole@glowandgo.studio` | `Glow@123` |
| **Tadepalligudem Branch Admin** | `tadepalligudem@glowandgo.studio` | `Glow@123` |

## Database Mode

- **Automatic Local Persistence**: Works immediately out of the box using `server/data/glowandgo-db.json` if no MongoDB instance is running.
- **MongoDB + Mongoose**: Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to connect to MongoDB Atlas or local MongoDB.

## Core Features Implemented

- **Luxury Feminine 3D Interface**: Black, champagne-gold & blush-pink theme with Three.js / React Three Fiber 3D emblem, interactive 3D revenue bar & donut charts, 3D tilt KPI & service cards, `100dvh` full-viewport responsive layout with zero horizontal overflow.
- **Walk-in Smart Billing (Optional Customer Details)**: Select ladies beauty services → Billing cart → Optional customer name/mobile (defaults to Walk-in Customer) → Payment (`UPI`, `Cash`, `Card`, or Partial/Pending) → Generate Receipt.
- **Two Prominent Receipt Options**:
  1. **Print / Download Receipt**: Thermal 80mm & A4 invoice preview, browser print, and `jsPDF` download.
  2. **Share on WhatsApp**: Prefilled WhatsApp message + secure receipt link (`/receipt/:billNo`), mobile Web Share API PDF file sharing where supported, and inline mobile number prompt **only** when a phone number wasn't entered during billing.
- **Branch Isolation & Super Admin**: Identical modules for Nidadavole & Tadepalligudem with strict branch scoping, plus combined revenue, branch comparisons, PDF/Excel reports, audit logs, and JSON database backups for Super Admin.
- **Connected Payroll & Expenses**: Marking a staff salary as Paid automatically records an expense under `Staff salaries` and updates Net Operating Profit in real time via Socket.IO.
