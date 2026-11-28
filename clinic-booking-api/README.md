# Clinic Booking API

A NestJS + TypeScript + PostgreSQL (Prisma) API for booking doctor appointments — a portfolio project for learning backend development.

Patients browse doctors, check real available time slots, and book appointments. The hard part — and the point of the project — is that **booking is correct under concurrency**: no doctor can be double-booked, no patient can be in two places at once, and nothing can be booked in the past.

## How to run

### Quick way — Docker

```bash
cp .env.example .env
docker compose up --build
# in a second terminal:
docker compose exec api npx prisma migrate dev
docker compose exec api npm run seed
```

### Manual way — on your machine

```bash
# 1. Start Postgres and Redis (Redis is optional)
docker compose up postgres redis -d

# 2. Install packages and generate the Prisma client
npm install
npx prisma generate

# 3. Run the migration and the seed (6 doctors, 6 specialties)
npm run prisma:migrate
npm run seed

# 4. Start the server
npm run start:dev
```

- API: `http://localhost:3000`
- Swagger docs: `http://localhost:3000/api/docs`
- Demo accounts (created by the seed):
  - Admin: `admin@clinic.local` / `Admin123!`
  - Patient: `patient@clinic.local` / `Patient123!`
  - Doctors: `<firstname>.<lastname>@clinic.local` / `Doctor123!` (e.g. `ahmed.hassan@clinic.local`)

### Tests

```bash
npm test          # all tests (mocked Prisma — no database needed)
npm run build     # make sure the code builds cleanly
```

---

## Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | Register (role defaults to PATIENT, returns JWT) |
| POST | `/auth/login` | — | Login (returns JWT) |
| GET | `/doctors` | — | Doctors, filter by `specialty`, search `q` by name, sort `rating` / `fee_asc` / `fee_desc`, pagination |
| GET | `/doctors/specialties` | — | All specialties |
| GET | `/doctors/me` | Doctor | The logged-in doctor's own profile + schedule |
| GET | `/doctors/:id` | — | One doctor + weekly schedule + latest reviews |
| POST | `/doctors` | Admin / Doctor (own profile) | Create a doctor profile |
| POST | `/doctors/with-user` | Admin | Create a doctor account + profile in one call |
| PATCH | `/doctors/:id` | Admin | Update a doctor |
| DELETE | `/doctors/:id` | Admin | Delete a doctor (blocked if upcoming appointments exist) |
| GET | `/doctors/:doctorId/slots?date=YYYY-MM-DD` | — | Bookable 30-minute slots for a day (booked/past slots marked unavailable) |
| GET | `/doctors/:doctorId/schedules` | — | Weekly working schedule |
| POST | `/doctors/:doctorId/schedules` | Admin / owning Doctor | Add a working schedule |
| PATCH | `/schedules/:id` | Admin / owning Doctor | Update a schedule |
| DELETE | `/schedules/:id` | Admin / owning Doctor | Delete a schedule |
| POST | `/appointments` | Patient (any logged-in user) | Book an appointment (doctor + date + slot) |
| GET | `/appointments` | Patient / Doctor / Admin | Appointments — scoped by role; filter `status`, `dateFrom`, `dateTo`; pagination; `tookMs` |
| GET | `/appointments/:id` | Owner / Admin | One appointment |
| PATCH | `/appointments/:id/cancel` | Patient (own) | Cancel your own upcoming appointment |
| PATCH | `/appointments/:id/status` | Doctor (own) / Admin | Confirm / complete / no-show / cancel |
| GET | `/doctors/:doctorId/reviews` | — | Reviews for a doctor |
| POST | `/appointments/:appointmentId/reviews` | Patient (own, completed) | Rate a doctor 1–5 after a completed appointment |

Example — check slots, then book:

```bash
curl "http://localhost:3000/doctors/<doctorId>/slots?date=2026-12-07"

curl -X POST http://localhost:3000/appointments \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"doctorId":"<doctorId>","date":"2026-12-07","startTime":"10:00","reason":"Follow-up"}'
```

---

## Architecture

```
src/
├── main.ts                 # Bootstrap + ValidationPipe + Swagger
├── app.module.ts           # Module wiring
├── prisma/                 # PrismaService (database connection)
├── cache/                  # CacheService (Redis if present, else in-memory)
├── common/
│   ├── guards/             # JwtAuthGuard + RolesGuard
│   ├── decorators/         # @Roles() + @CurrentUser()
│   └── time.ts             # Date/time helpers (UTC days, HH:MM slots)
├── auth/                   # Register/login, bcrypt, JWT, roles
├── doctors/                # Doctor profiles (specialty, bio, fee, rating)
├── availability/           # Weekly schedules + generated time slots
├── appointments/           # Booking — transactions + double-booking protection
└── reviews/                # Doctor reviews + average rating recompute

prisma/
├── schema.prisma           # Tables, relations, unique constraints
├── seed.ts                 # 6 doctors, 6 specialties, sample appointments
└── migrations/             # Initial migration SQL
```

```
Client → NestJS Controllers → Services → Prisma → PostgreSQL
                              ↘ CacheService → Redis (optional) / in-memory
```

---

## Booking — how double-booking is prevented

Booking is the core of this project, and it is protected on three levels, because each level alone is not enough:

### 1. Slot check
The requested `startTime` must be a real generated slot for that doctor on that day: inside working hours, the right length, not already passed today. A random time like `10:17` is rejected with 400.

### 2. Transaction re-check
Inside one `prisma.$transaction`, the service looks for an existing non-cancelled appointment for the doctor **and** for the patient at the same date + time, and refuses with 409 if either exists. Checking inside the transaction is what makes two requests racing each other safe.

### 3. Database unique constraints
The schema has `@@unique([doctorId, date, startTime])` and `@@unique([patientId, date, startTime])`. If a race ever slips past level 2, PostgreSQL itself refuses the write (error `P2002`), and the service turns it into a 409.

Other rules enforced by the service:

- Appointments cannot be booked in the past (date or time).
- Patients can only cancel their own **upcoming** appointments (PENDING or CONFIRMED).
- Status changes follow allowed transitions only: PENDING → CONFIRMED / CANCELLED, CONFIRMED → COMPLETED / CANCELLED / NO_SHOW. You cannot complete an appointment that was never confirmed.
- A doctor can only be deleted when they have no upcoming appointments.
- Reviews are only allowed after a COMPLETED appointment, one review per appointment; the doctor's average rating is recomputed from all their reviews.

Slot lists are cached for 60 seconds (Redis if running, otherwise in-memory) and the cache is invalidated whenever a booking is created or cancelled, or a schedule changes.

---

## Seed data

6 doctors across 6 specialties, each with a real weekly schedule:

| Doctor | Specialty | Fee (EGP) | Working days |
|---|---|---|---|
| Dr. Ahmed Hassan | Cardiology | 450 | Mon, Wed 09:00–13:00; Thu 16:00–20:00 |
| Dr. Sara Mahmoud | Dermatology | 350 | Sun, Tue, Thu 10:00–14:00 |
| Dr. Omar Khalil | Pediatrics | 300 | Mon, Tue 16:00–20:00; Fri 10:00–14:00 |
| Dr. Mona Adel | Orthopedics | 400 | Sun 16:00–20:00; Wed 16:00–20:00; Sat 10:00–13:00 |
| Dr. Karim Nasser | Ophthalmology | 350 | Mon, Thu 10:00–14:00; Sat 16:00–19:00 |
| Dr. Laila Ibrahim | Dentistry | 300 | Tue, Wed 09:00–13:00; Fri 16:00–20:00 |

Plus two sample appointments for the demo patient (one confirmed, one pending) and one completed appointment with a 5-star review.

---

## Study notes per module

| Module | What to study |
|---|---|
| **Auth** | bcrypt (why never store plain passwords), JWT (signing + expiry), Guards in NestJS, Authentication vs Authorization |
| **Doctors** | DTOs + ValidationPipe, relations (User ↔ Doctor), when to return 404 vs 409 |
| **Availability** | Generated vs stored slots, why slots are computed from schedules, caching + invalidation |
| **Appointments** | **Transactions**: why the re-check must be inside the transaction; unique constraints as a backstop; allowed status transitions as a small state machine |
| **Reviews** | Denormalisation: why the average rating is stored on the doctor instead of computed on every read |
| **Prisma** | Migrations, relations, `@db.Date`, `$transaction` |
| **Docker / CI** | docker-compose (services + healthcheck), GitHub Actions (install → generate → build → test) |

## What to say about this project in an interview

- "I built a clinic booking API in NestJS and PostgreSQL. The booking flow is protected on three levels: slot validation, a transactional re-check, and database unique constraints — so double-booking is impossible even when two requests race."
- "Slots are generated from each doctor's weekly schedule, not stored — booked and past slots are marked unavailable, and the list is cached for 60 seconds."
- "Appointment statuses follow a strict state machine: you can't complete an appointment that was never confirmed."
- "There are tests for the critical rules: double-booking, past bookings, patient double-booking, and slot availability."
