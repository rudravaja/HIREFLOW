## HR Admin Portal (/admin/login)

# Admin	
   # rudravaja776@gmail.com	
   # Rudra@9016

# Recruiter	
   # rudravaja776+recruiter@gmail.com	
   # Recruiter@123

# Interviewer
   # rudravaja776+interviewer@gmail.com	
   # Interviewer@123

## Intern Management Portal (/intern-management)

# Guide	rudravaja776+guide@gmail.com	    Guide@123
# Mentor	rudravaja776+mentor@gmail.com	Mentor@123
# Intern	rudravaja776+intern@gmail.com	Intern@123


# HireFlow — Recruitment, Internship & Employee Management System

HireFlow is a production-ready full-stack MERN (MongoDB, Express, React, Node.js) internal HR platform for managing the complete candidate-to-employee lifecycle:

1. **Candidate Management** — Manual candidate entry by Admin/Recruiter, PDF resume upload (max 5 MB, Cloudinary or local fallback), duplicate email + job guard, CSV export, and full candidate profile timeline.
2. **Recruitment Pipeline** — Interactive `@dnd-kit` drag-and-drop Kanban board across 6 stages (`Applied`, `Screening`, `Interview`, `Offer`, `Hired`, `Rejected`) with confirmation dialogs for critical transitions.
3. **Job Management** — Open, close, archive, and track applicants per job position.
4. **Interview Scheduling & Scorecards** — Multi-round interview scheduling with interviewer conflict detection and structured 1–5 rating scorecards.
5. **Dynamic Department Management** — Create, edit, and safely deactivate departments with live candidate, intern, employee, and open-job counts.
6. **Internship Management & Conversion** — Department-wise intern tracking, separate internship position catalog, progress notes, performance reviews, 7-day completion alerts, and atomic conversion to full-time Employee + 10-step Onboarding Checklist.
7. **Employee & Onboarding** — Track onboarding progress percentage, complete/waive tasks, and automatically transition employees to `Active` upon completion.
8. **RBAC, Automation, Reports & Audit Logs** — Strict backend-enforced permissions for `admin`, `recruiter`, and `interviewer`; real-DB analytics with CSV export & print support; immutable activity logs.

---

## Project Structure

```
hireflow/
├── backend/
│   ├── src/
│   │   ├── config/         # Env, MongoDB connection, Cloudinary config
│   │   ├── controllers/    # Route handlers for all 16 API modules
│   │   ├── jobs/           # Background automation checks (internship & interview alerts)
│   │   ├── middleware/     # JWT auth, RBAC authorize, Zod validate, Multer upload, error handler
│   │   ├── models/         # 12+ Mongoose schemas with indexes
│   │   ├── routes/         # Modular Express routers
│   │   ├── scripts/        # Idempotent seed script
│   │   ├── services/       # Activity logs, notifications, email (SMTP), storage
│   │   ├── utils/          # AppError, asyncHandler, apiResponse
│   │   ├── validators/     # Zod request schemas
│   │   ├── app.js
│   │   └── server.js
│   └── tests/              # Integration tests (node:test + supertest + mongodb-memory-server)
└── frontend/
    └── src/
        ├── components/     # Reusable UI components & AppLayout
        ├── context/        # AuthContext & ThemeContext
        ├── pages/          # All module pages (Dashboard, Candidates, Pipeline, Jobs, Interviews, Departments, Internships, Employees, Reports, Activity Logs, Users, Settings)
        ├── routes/         # ProtectedRoute with RBAC
        └── services/       # Axios client with HTTP-only cookie refresh interceptor
```

---

## Local Development Setup

### 1. Prerequisites
- Node.js 20+
- MongoDB Atlas URI or local MongoDB running on `mongodb://127.0.0.1:27017/hireflow`

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env with your MONGODB_URI and secrets (optional: CLOUDINARY_* and SMTP_*)
npm install
npm run seed
npm run dev
```

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`.

### 4. Seeded Demo Accounts
- **Admin (HR):** `admin@hireflow.local` / `Admin@123`
- **Recruiter:** `recruiter@hireflow.local` / `Recruiter@123`
- **Interviewer:** `interviewer@hireflow.local` / `Interviewer@123`

---

## Running Tests

```bash
cd backend
npm test
```

```bash
cd frontend
npm run build
```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default `5000`) |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `JWT_ACCESS_SECRET` | Yes | Secret for signing 15m access tokens |
| `JWT_REFRESH_SECRET` | Yes | Secret for signing 7d refresh tokens |
| `CLIENT_URL` | Yes | Allowed CORS origin (e.g. `http://localhost:5173`) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | No | Optional; falls back to local `backend/uploads/resumes` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | No | Optional; enables email notifications on interview scheduling |

### Frontend (`frontend/.env`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes | Backend API base URL (e.g. `http://localhost:5000/api` or `/api` with Vite proxy) |
