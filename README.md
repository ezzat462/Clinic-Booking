# Clinic Booking System (كير كلينيك)

A full-stack clinic and doctor appointment booking platform built with **NestJS**, **TypeScript**, **PostgreSQL (Prisma ORM)**, and **React (Vite)**. Features robust scheduling, race-condition prevention against double-booking, doctor verification workflows with document upload, reviews & ratings, and full English / Arabic (RTL) support.

---

## 📄 System Design & Architecture Document

The comprehensive system design diagram, ERD, and architecture specifications are available in the repository:

👉 **[View System Design PDF (docs/clinic-booking-system-design.pdf)](docs/clinic-booking-system-design.pdf)**

---

## 🌟 Features

### 1. Patients
- **Browse & Search Doctors**: Filter doctors by specialty, search by name, view ratings, consultation fees, and profile bios.
- **Real-Time Slot Discovery**: View available 30-minute booking slots dynamically computed from doctor working schedules and existing bookings.
- **Double-Booking Prevention**: Database-level unique constraints and service-layer checks prevent simultaneous double-booking of any slot.
- **Appointment Management**: View appointments under `My Appointments`, track status (`PENDING`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`), or cancel prior to appointment time.
- **Doctor Reviews & Ratings**: Submit a 1-5 star review and comment after an appointment is marked `COMPLETED`.

### 2. Doctors
- **Doctor Dashboard**: Manage incoming appointment requests, view upcoming schedules, and approve or complete visits.
- **Working Schedules**: Configure weekly recurring working hours per day of the week with custom slot durations.
- **Doctor Verification (Egyptian Medical Syndicate Flow)**:
  - Submit license number, national ID, university, graduation year, and specialty certificate.
  - Upload verification documents (`SYNDICATE_LICENSE`, `DEGREE_CERTIFICATE`, `NATIONAL_ID`).
  - Unverified doctors are hidden from public listings until reviewed and approved by an Admin.

### 3. Administrators
- **Admin Dashboard**: Clinic-wide statistics, active doctors, and appointment overview.
- **Doctor Verification Queue**: Review pending doctor documents and approve or reject with audit notes.
- **Direct Doctor Creation**: Instantly provision pre-approved doctors with user accounts and specialties.

### 4. Internationalization (i18n) & UI
- Complete bilingual support: **Arabic (RTL)** and **English (LTR)**.
- Dark / Light mode responsive layout.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | NestJS 11, TypeScript, Express, class-validator, class-transformer |
| **Database & ORM** | PostgreSQL 16, Prisma ORM 6 |
| **Caching** | Redis 7 (ioredis) with in-memory fallback |
| **Authentication** | JWT (JSON Web Tokens), bcryptjs password hashing, NestJS Guards (Roles / JWT) |
| **API Docs** | Swagger / OpenAPI (`/api/docs`) |
| **Frontend** | React 18, TypeScript, Vite 5, React Router v6, Pure Modern CSS (No bloated UI libraries) |
| **DevOps** | Docker, Docker Compose |

---

## 🏗️ Architecture & Database Schema

The backend follows clean layered architecture (`Controller -> Service -> Prisma ORM -> PostgreSQL`).

### Database Models (Prisma)
1. **`User`**: Account identity (`id`, `email`, `password`, `name`, `phone`, `role: ADMIN | DOCTOR | PATIENT`).
2. **`Doctor`**: Doctor profile linked to `User` (`specialty`, `consultationFee`, `rating`, `reviewCount`, `verificationStatus: PENDING | APPROVED | REJECTED`, `licenseNumber`, `nationalId`, `university`, `graduationYear`, `photoUrl`).
3. **`WorkingSchedule`**: Weekly doctor shifts (`doctorId`, `dayOfWeek: 0-6`, `startTime`, `endTime`, `slotMinutes: 30`).
4. **`Appointment`**: Visits booked (`doctorId`, `patientId`, `date`, `startTime`, `endTime`, `status: PENDING | CONFIRMED | COMPLETED | CANCELLED | NO_SHOW`, `reason`, `notes`).
   - *Double-booking protection backstop*: `@@unique([doctorId, date, startTime])` and `@@unique([patientId, date, startTime])`.
5. **`Review`**: Rating & feedback (`appointmentId`, `doctorId`, `patientId`, `rating: 1-5`, `comment`).
6. **`DoctorDocument`**: Uploaded verification files (`doctorId`, `type: SYNDICATE_LICENSE | DEGREE_CERTIFICATE | NATIONAL_ID`, `fileUrl`, `fileName`).

---

## 🚀 Setup & Installation

### Prerequisites
- Node.js (v18+ or v20+)
- Docker & Docker Compose

### 1. Clone the repository
```bash
git clone https://github.com/<your-username>/clinic-booking.git
cd clinic-booking
```

### 2. Start PostgreSQL & Redis
```bash
cd clinic-booking-api
docker compose up -d postgres redis
```

### 3. Backend Setup
```bash
# In clinic-booking-api
cp .env.example .env

# Install dependencies
npm install

# Run database migrations & seed initial demo data
npx prisma migrate dev
npm run seed

# Start the NestJS backend API
npm run start:dev
```
The API will run on **http://localhost:3000** (Swagger docs available at **http://localhost:3000/api/docs**).

### 4. Frontend Setup
In a new terminal window:
```bash
cd clinic-booking-frontend
cp .env.example .env

# Install dependencies
npm install

# Start Vite development server
npm run dev
```
The frontend will run on **http://localhost:5173**.

---

## 🔑 Demo Accounts (Seeded)

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@clinic.local` | `Admin@123456` *(or `Admin123!`)* |
| **Patient** | `patient@clinic.local` | `Patient123!` |
| **Doctor (Cardiology)** | `ahmed.hassan@clinic.local` | `Doctor123!` |
| **Doctor (Dentistry)** | `sara.mahmoud@clinic.local` | `Doctor123!` |
| **Doctor (Pediatrics)** | `omar.khalil@clinic.local` | `Doctor123!` |

---

## 📡 API Endpoints Summary

### Auth (`/auth`)
- `POST /auth/register` — Register patient or doctor user account.
- `POST /auth/login` — Authenticate and receive JWT access token.

### Doctors (`/doctors`)
- `GET /doctors` — Public listing of approved doctors (search & specialty filter).
- `GET /doctors/:id` — Doctor profile details.
- `GET /doctors/specialties` — Distinct list of approved specialties.
- `GET /doctors/:id/slots?date=YYYY-MM-DD` — Real-time available booking slots for a given day.
- `POST /doctors` — Create doctor profile (for logged-in doctor).
- `PATCH /doctors/me` — Update doctor profile.
- `POST /doctors/me/documents` — Upload verification document file (`multipart/form-data`).
- `POST /doctors/me/submit-verification` — Submit doctor verification papers for review.
- `GET /doctors/verification/pending` — [Admin] List doctors pending verification.
- `PATCH /doctors/:id/verification` — [Admin] Approve or reject doctor verification.
- `POST /doctors/with-user` — [Admin] Directly create a pre-approved doctor with user account.

### Appointments (`/appointments`)
- `POST /appointments` — Book a new appointment (`PENDING`).
- `GET /appointments` — List appointments for the authenticated user (patient or doctor).
- `GET /appointments/:id` — Get appointment by ID.
- `PATCH /appointments/:id/status` — Update appointment status (`CONFIRMED`, `COMPLETED`, `NO_SHOW`).
- `PATCH /appointments/:id/cancel` — Cancel appointment (frees slot back for booking).

### Reviews (`/appointments/:appointmentId/reviews`)
- `POST /appointments/:appointmentId/reviews` — Submit review for a completed appointment.
- `GET /doctors/:doctorId/reviews` — List reviews for a specific doctor.
