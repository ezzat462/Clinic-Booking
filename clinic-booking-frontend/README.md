# CareClinic — Clinic Booking Frontend

A React + TypeScript + Vite frontend for the NestJS clinic booking API (the project in `../clinic-booking-api/`). Every page calls the live API — no hardcoded doctors, slots, or appointments anywhere; all data (doctors, specialties, slots, appointments, reviews) comes from the backend.

> **English summary:** React + TypeScript + Vite frontend for the clinic booking API. Real data only — doctors, specialties, slots and appointments are all fetched from the API. Run with `npm install` then `npm run dev` (port 5173). The API URL is set via `VITE_API_URL` (default `http://localhost:3000`). Arabic/English switcher, English by default.

---

## Running it

### 1. Start the API first (from the API folder)

```bash
cd ../clinic-booking-api
docker compose up --build
# in a second terminal:
docker compose exec api npx prisma migrate dev
docker compose exec api npm run seed
npm run start:dev
# API on http://localhost:3000
```

### 2. Start the frontend (from here)

```bash
cp .env.example .env   # optional — default is http://localhost:3000
npm install
npm run dev            # frontend on http://localhost:5173
```

If the API runs on a different address, change `VITE_API_URL` in `.env`:

```bash
VITE_API_URL=http://localhost:3000
```

Note: the API has no prefix — routes start directly with `/doctors`, `/appointments`, `/auth` (the `/api/docs` path is only the Swagger docs page).

### Demo accounts (from the API seed)

- Admin: `admin@clinic.local` / `Admin123!`
- Patient: `patient@clinic.local` / `Patient123!`
- Doctor: `ahmed.hassan@clinic.local` / `Doctor123!`

---

## Pages

| Page | Route | What it does (real endpoints) |
|---|---|---|
| Home | `/` | Top-rated doctors (`GET /doctors?sort=rating`), specialties (`GET /doctors/specialties`), how booking works |
| Doctors | `/doctors` | Search by name + specialty filter + sort + pagination (`GET /doctors`) |
| Doctor details & booking | `/doctors/:id` | Doctor profile + schedule + reviews (`GET /doctors/:id`), live slot picker (`GET /doctors/:id/slots?date=`), booking (`POST /appointments`) |
| My Appointments | `/appointments` | Your appointments with status filter (`GET /appointments`), cancel (`PATCH /appointments/:id/cancel`), review a completed visit (`POST /appointments/:id/reviews`) |
| Dashboard (doctor) | `/dashboard` | Own profile (`GET /doctors/me`), own appointments, manage working schedule (`POST/DELETE /doctors/:id/schedules`), confirm/complete/cancel appointments (`PATCH /appointments/:id/status`) |
| Dashboard (admin) | `/dashboard` | All appointments, add a doctor account (`POST /doctors/with-user`), delete a doctor, manage any doctor's schedule |
| Login | `/login` | `POST /auth/login` — saves the JWT |
| Register | `/register` | `POST /auth/register` — patient or doctor, password at least 8 characters |

The language switcher in the top bar flips the whole interface between English (default) and Arabic; the choice is saved in `localStorage`. Doctor names, specialties and bios come from the API and are shown as stored.

---

## Code files

```
src/
├── main.tsx        # Entry point: Router + AuthProvider + LanguageProvider
├── App.tsx         # Top bar + route definitions
├── index.css       # All styling in one file
├── api.ts          # Every API call (fetch + types matching the backend)
├── auth.tsx        # Login session (JWT in localStorage)
├── language.tsx    # Language state + direction (LTR/RTL)
├── i18n.ts         # All UI strings in English and Arabic
├── utils.ts        # Date helpers (YYYY-MM-DD, next days, formatting)
└── pages/          # Landing, Doctors, Doctor, Appointments, Dashboard, Login, Register
```
