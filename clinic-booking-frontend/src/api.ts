// ============================================================
// api.ts — all communication with the clinic API goes through here.
// One apiFetch() helper knows the API address, attaches the JWT, and
// turns server errors into readable messages.
// ============================================================

export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:3000';

// ---------- Types (matching what the API actually returns) ----------

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: 'ADMIN' | 'DOCTOR' | 'PATIENT';
  createdAt?: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface Schedule {
  id: string;
  doctorId: string;
  dayOfWeek: number; // 0 = Sunday ... 6 = Saturday
  startTime: string; // "09:00"
  endTime: string; // "17:00"
  slotMinutes: number;
  isActive: boolean;
}

export interface Review {
  id: string;
  rating: number;
  comment?: string | null;
  patientId: string;
  patient?: { id: string; name: string };
  createdAt: string;
}

export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type DocumentType =
  | 'SYNDICATE_LICENSE'
  | 'DEGREE_CERTIFICATE'
  | 'NATIONAL_ID'
  | 'SPECIALTY_CERTIFICATE';

export interface DoctorDocument {
  id: string;
  doctorId: string;
  type: DocumentType;
  fileUrl: string;
  fileName: string;
  uploadedAt: string;
}

export interface VerificationState {
  doctor: Doctor;
  documents: DoctorDocument[];
  missingFields: string[];
  missingDocuments: DocumentType[];
  canSubmit: boolean;
  submitted: boolean;
}

export interface Doctor {
  id: string;
  userId: string;
  user: { id: string; name: string; email: string; phone?: string | null };
  specialty: string;
  bio?: string | null;
  bioAr?: string | null;
  nameAr?: string | null;
  photoUrl?: string | null;
  consultationFee: number | string;
  rating: number;
  reviewCount: number;
  licenseNumber?: string | null;
  nationalId?: string | null;
  university?: string | null;
  graduationYear?: number | null;
  specialtyCertificate?: string | null;
  verificationStatus: VerificationStatus;
  verificationNote?: string | null;
  verificationSubmittedAt?: string | null;
  schedules?: Schedule[];
  reviews?: Review[];
}

// Display name of a doctor for the current UI language: the Arabic name
// when the UI is Arabic and one is stored, otherwise the English name.
export function doctorName(d: Doctor, lang: string): string {
  return lang === 'ar' && d.nameAr ? d.nameAr : d.user.name;
}

// Same idea for the bio: Arabic bio in Arabic mode when one is stored,
// otherwise the English bio.
export function doctorBio(d: Doctor, lang: string): string | null | undefined {
  return lang === 'ar' && d.bioAr ? d.bioAr : d.bio;
}

export interface Slot {
  startTime: string;
  endTime: string;
  available: boolean;
}

export interface SlotsResponse {
  doctorId: string;
  date: string;
  slots: Slot[];
  tookMs: number;
}

export type AppointmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface Appointment {
  id: string;
  doctorId: string;
  doctor: Doctor;
  patientId: string;
  patient: { id: string; name: string; email: string; phone?: string | null };
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  reason?: string | null;
  notes?: string | null;
  review?: Review | null;
  createdAt: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  tookMs?: number;
}

export function toNumber(value: number | string | undefined): number {
  return Number(value ?? 0);
}

// ---------- API calls ----------

export function getToken(): string | null {
  return localStorage.getItem('clinic_token');
}

export async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.auth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(errorText(res.status, data));
  }
  return data as T;
}

// Same error handling as apiFetch, but for multipart/form-data uploads
// (document scans) where the browser must set the Content-Type itself.
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: form,
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(errorText(res.status, data));
  }
  return data as T;
}

function errorText(status: number, data: any): string {
  const isAr =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('clinic_lang') === 'ar';
  const msg = data?.message;
  const text = Array.isArray(msg)
    ? msg.join(isAr ? '، ' : ', ')
    : msg || (isAr ? `خطأ ${status}` : `Error ${status}`);
  return text;
}

export const authApi = {
  // POST /auth/register — { email, password, name, phone?, role? } -> { user, accessToken }
  register: (body: { email: string; password: string; name: string; phone?: string; role?: string }) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', body }),
  // POST /auth/login — { email, password } -> { user, accessToken }
  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', body }),
};

export interface ListDoctorsParams {
  specialty?: string;
  q?: string;
  sort?: 'rating' | 'fee_asc' | 'fee_desc' | 'newest';
  page?: number;
  limit?: number;
}

export const doctorsApi = {
  // GET /doctors?specialty=&q=&sort=&page=&limit= — APPROVED doctors only
  list: (p: ListDoctorsParams) => {
    const qs = new URLSearchParams();
    if (p.specialty) qs.set('specialty', p.specialty);
    if (p.q) qs.set('q', p.q);
    if (p.sort) qs.set('sort', p.sort);
    qs.set('page', String(p.page ?? 1));
    qs.set('limit', String(p.limit ?? 12));
    return apiFetch<Paged<Doctor>>(`/doctors?${qs.toString()}`);
  },
  // GET /doctors/specialties — specialties of APPROVED doctors only
  specialties: () => apiFetch<string[]>('/doctors/specialties'),
  // GET /doctors/me — the logged-in doctor's own profile
  me: () => apiFetch<Doctor>('/doctors/me', { auth: true }),
  // GET /doctors/:id — doctor + weekly schedule + latest reviews (APPROVED only)
  getById: (id: string) => apiFetch<Doctor>(`/doctors/${id}`),
  // POST /doctors — a doctor creates their own profile (starts PENDING)
  createProfile: (body: {
    userId: string;
    specialty: string;
    bio?: string;
    bioAr?: string;
    nameAr?: string;
    photoUrl?: string;
    consultationFee: number;
    licenseNumber?: string;
    nationalId?: string;
    university?: string;
    graduationYear?: number;
    specialtyCertificate?: string;
  }) => apiFetch<Doctor>('/doctors', { method: 'POST', body, auth: true }),
  // POST /doctors/with-user — admin creates a doctor account + profile (auto-APPROVED)
  createWithUser: (body: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    specialty: string;
    bio?: string;
    bioAr?: string;
    nameAr?: string;
    photoUrl?: string;
    consultationFee: number;
  }) => apiFetch<Doctor>('/doctors/with-user', { method: 'POST', body, auth: true }),
  // PATCH /doctors/:id — admin, or the owning doctor (to fix their papers)
  update: (id: string, body: { specialty?: string; bio?: string; bioAr?: string; nameAr?: string; photoUrl?: string; consultationFee?: number; licenseNumber?: string; nationalId?: string; university?: string; graduationYear?: number; specialtyCertificate?: string }) =>
    apiFetch<Doctor>(`/doctors/${id}`, { method: 'PATCH', body, auth: true }),
  // DELETE /doctors/:id — admin only (blocked while upcoming appointments exist)
  remove: (id: string) => apiFetch(`/doctors/${id}`, { method: 'DELETE', auth: true }),
  // GET /doctors/me/verification — own verification state + missing items
  meVerification: () => apiFetch<VerificationState>('/doctors/me/verification', { auth: true }),
  // POST /doctors/me/submit-verification — submit papers for admin review
  submitVerification: () =>
    apiFetch<Doctor>('/doctors/me/submit-verification', { method: 'POST', auth: true }),
  // POST /doctors/me/documents — upload one proof document (multipart)
  uploadDocument: (type: DocumentType, file: File) => {
    const form = new FormData();
    form.append('type', type);
    form.append('file', file);
    return apiUpload<DoctorDocument>('/doctors/me/documents', form);
  },
  // GET /doctors/admin/all — admin: every doctor, optional status filter
  listAllAdmin: (status?: VerificationStatus) => {
    const qs = status ? `?verificationStatus=${status}` : '';
    return apiFetch<Doctor[]>(`/doctors/admin/all${qs}`, { auth: true });
  },
  // GET /doctors/verification/pending — admin review queue
  listPendingVerifications: () =>
    apiFetch<(Doctor & { documents: DoctorDocument[] })[]>('/doctors/verification/pending', { auth: true }),
  // GET /doctors/:id/documents — admin, or the owning doctor
  getDocuments: (id: string) =>
    apiFetch<DoctorDocument[]>(`/doctors/${id}/documents`, { auth: true }),
  // PATCH /doctors/:id/verification — admin approve / reject (note required on reject)
  reviewVerification: (id: string, body: { status: 'APPROVED' | 'REJECTED'; note?: string }) =>
    apiFetch<Doctor>(`/doctors/${id}/verification`, { method: 'PATCH', body, auth: true }),
};

export const availabilityApi = {
  // GET /doctors/:doctorId/slots?date=YYYY-MM-DD
  slots: (doctorId: string, date: string) =>
    apiFetch<SlotsResponse>(`/doctors/${doctorId}/slots?date=${date}`),
  // GET /doctors/:doctorId/schedules
  schedules: (doctorId: string) => apiFetch<Schedule[]>(`/doctors/${doctorId}/schedules`),
  // POST /doctors/:doctorId/schedules — admin or the owning doctor
  createSchedule: (
    doctorId: string,
    body: { dayOfWeek: number; startTime: string; endTime: string; slotMinutes?: number },
  ) => apiFetch<Schedule>(`/doctors/${doctorId}/schedules`, { method: 'POST', body, auth: true }),
  // PATCH /schedules/:id
  updateSchedule: (
    id: string,
    body: { dayOfWeek?: number; startTime?: string; endTime?: string; slotMinutes?: number; isActive?: boolean },
  ) => apiFetch<Schedule>(`/schedules/${id}`, { method: 'PATCH', body, auth: true }),
  // DELETE /schedules/:id
  deleteSchedule: (id: string) =>
    apiFetch(`/schedules/${id}`, { method: 'DELETE', auth: true }),
};

export interface ListAppointmentsParams {
  status?: AppointmentStatus;
  doctorId?: string;
  patientId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export const appointmentsApi = {
  // POST /appointments { doctorId, date, startTime, reason? }
  book: (body: { doctorId: string; date: string; startTime: string; reason?: string }) =>
    apiFetch<Appointment>('/appointments', { method: 'POST', body, auth: true }),
  // GET /appointments — scoped by role on the server
  list: (p: ListAppointmentsParams = {}) => {
    const qs = new URLSearchParams();
    if (p.status) qs.set('status', p.status);
    if (p.doctorId) qs.set('doctorId', p.doctorId);
    if (p.patientId) qs.set('patientId', p.patientId);
    if (p.dateFrom) qs.set('dateFrom', p.dateFrom);
    if (p.dateTo) qs.set('dateTo', p.dateTo);
    qs.set('page', String(p.page ?? 1));
    qs.set('limit', String(p.limit ?? 20));
    return apiFetch<Paged<Appointment>>(`/appointments?${qs.toString()}`, { auth: true });
  },
  // GET /appointments/:id
  getById: (id: string) => apiFetch<Appointment>(`/appointments/${id}`, { auth: true }),
  // PATCH /appointments/:id/cancel — patient cancels their own upcoming appointment
  cancel: (id: string) =>
    apiFetch<Appointment>(`/appointments/${id}/cancel`, { method: 'PATCH', auth: true }),
  // PATCH /appointments/:id/status — doctor (own) or admin
  updateStatus: (id: string, body: { status: AppointmentStatus; notes?: string }) =>
    apiFetch<Appointment>(`/appointments/${id}/status`, {
      method: 'PATCH',
      body,
      auth: true,
    }),
};

export const reviewsApi = {
  // GET /doctors/:doctorId/reviews
  listForDoctor: (doctorId: string) => apiFetch<Review[]>(`/doctors/${doctorId}/reviews`),
  // POST /appointments/:appointmentId/reviews { rating 1-5, comment? }
  add: (appointmentId: string, body: { rating: number; comment?: string }) =>
    apiFetch<Review>(`/appointments/${appointmentId}/reviews`, {
      method: 'POST',
      body,
      auth: true,
    }),
};
