import { useEffect, useState } from 'react';
import {
  API_URL,
  appointmentsApi,
  availabilityApi,
  doctorsApi,
  doctorBio,
  doctorName,
  type Appointment,
  type AppointmentStatus,
  type Doctor,
  type DoctorDocument,
  type Schedule,
  type VerificationState,
} from '../api';
import { useAuth } from '../auth';
import DoctorPhoto from '../components/DoctorPhoto';
import DoctorVerificationSetup from '../components/DoctorVerificationSetup';
import { useLanguage } from '../language';
import { formatDate } from '../utils';

const ALL_STATUSES: AppointmentStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

const DAYS = [0, 1, 2, 3, 4, 5, 6];

export default function DashboardPage() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // ---- shared: appointments ----
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('');
  const [loadingAppts, setLoadingAppts] = useState(true);

  // ---- doctor view ----
  const [myProfile, setMyProfile] = useState<Doctor | null>(null);
  const [mySchedules, setMySchedules] = useState<Schedule[]>([]);
  const [verification, setVerification] = useState<VerificationState | null>(null);
  const [verificationLoaded, setVerificationLoaded] = useState(false);

  // ---- admin view ----
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [pendingVerifications, setPendingVerifications] = useState<
    (Doctor & { documents: DoctorDocument[] })[]
  >([]);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedSchedules, setSelectedSchedules] = useState<Schedule[]>([]);

  // ---- schedule form (used by both views) ----
  const [schedDay, setSchedDay] = useState(1);
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('13:00');
  const [schedMinutes, setSchedMinutes] = useState(30);

  // ---- add-doctor form (admin) ----
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newSpecialty, setNewSpecialty] = useState('');
  const [newBio, setNewBio] = useState('');
  const [newBioAr, setNewBioAr] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newFee, setNewFee] = useState(300);

  function loadAppointments() {
    setLoadingAppts(true);
    appointmentsApi
      .list({ status: statusFilter || undefined, limit: 20 })
      .then((res) => setAppointments(res.items))
      .catch((e: Error) => {
        // A doctor who registered but has no profile yet has no
        // appointments — that is expected, not an error.
        if (!e.message.includes('Doctor profile not found')) setError(e.message);
      })
      .finally(() => setLoadingAppts(false));
  }

  async function reloadVerification() {
    try {
      const v = await doctorsApi.meVerification();
      setVerification(v);
      setMyProfile(v.doctor);
      setMySchedules(await availabilityApi.schedules(v.doctor.id));
      setNotice(t('verification.submitSuccess'));
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  useEffect(loadAppointments, [statusFilter]);

  useEffect(() => {
    if (user?.role === 'DOCTOR') {
      doctorsApi
        .meVerification()
        .then((v) => {
          setVerification(v);
          setMyProfile(v.doctor);
          setVerificationLoaded(true);
          return availabilityApi.schedules(v.doctor.id);
        })
        .then(setMySchedules)
        .catch((e: Error) => {
          // Registered as a doctor but no profile yet — show the
          // verification setup form instead of an error.
          if (e.message === 'Doctor profile not found for this account') {
            setVerification(null);
            setVerificationLoaded(true);
          } else {
            setError(e.message);
          }
        });
      doctorsApi
        .specialties()
        .then(setSpecialties)
        .catch(() => undefined);
    }
    if (user?.role === 'ADMIN') {
      doctorsApi
        .listAllAdmin()
        .then(setDoctors)
        .catch((e: Error) => setError(e.message));
      doctorsApi
        .listPendingVerifications()
        .then(setPendingVerifications)
        .catch((e: Error) => setError(e.message));
      doctorsApi
        .specialties()
        .then((list) => {
          setSpecialties(list);
          if (list.length > 0) setNewSpecialty(list[0]);
        })
        .catch(() => undefined);
    }
  }, [user]);

  useEffect(() => {
    if (!selectedDoctorId) {
      setSelectedSchedules([]);
      return;
    }
    availabilityApi
      .schedules(selectedDoctorId)
      .then(setSelectedSchedules)
      .catch((e: Error) => setError(e.message));
  }, [selectedDoctorId]);

  async function changeStatus(id: string, status: AppointmentStatus) {
    try {
      await appointmentsApi.updateStatus(id, { status });
      setNotice(t('appointments.updated'));
      loadAppointments();
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function addSchedule(doctorId: string) {
    try {
      await availabilityApi.createSchedule(doctorId, {
        dayOfWeek: schedDay,
        startTime: schedStart,
        endTime: schedEnd,
        slotMinutes: schedMinutes,
      });
      setNotice(t('appointments.updated'));
      if (myProfile?.id === doctorId) {
        setMySchedules(await availabilityApi.schedules(doctorId));
      } else {
        setSelectedSchedules(await availabilityApi.schedules(doctorId));
      }
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function deleteSchedule(id: string, doctorId: string) {
    try {
      await availabilityApi.deleteSchedule(id);
      if (myProfile?.id === doctorId) {
        setMySchedules(await availabilityApi.schedules(doctorId));
      } else {
        setSelectedSchedules(await availabilityApi.schedules(doctorId));
      }
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function createDoctor(e: React.FormEvent) {
    e.preventDefault();
    try {
      await doctorsApi.createWithUser({
        name: newName,
        email: newEmail,
        password: newPassword,
        specialty: newSpecialty,
        bio: newBio || undefined,
        bioAr: newBioAr || undefined,
        nameAr: newNameAr || undefined,
        photoUrl: newPhotoUrl || undefined,
        consultationFee: newFee,
      });
      setNotice(t('dashboard.doctorCreated'));
      setNewName('');
      setNewNameAr('');
      setNewEmail('');
      setNewPassword('');
      setNewBio('');
      setNewBioAr('');
      setNewPhotoUrl('');
      setDoctors(await doctorsApi.listAllAdmin());
    } catch (err: any) {
      setError(err.message || t('common.error'));
    }
  }

  async function deleteDoctor(id: string) {
    try {
      await doctorsApi.remove(id);
      setDoctors(doctors.filter((d) => d.id !== id));
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function reviewDoctor(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      await doctorsApi.reviewVerification(id, {
        status,
        note: status === 'REJECTED' ? rejectNotes[id] : undefined,
      });
      setNotice(t('verification.reviewed'));
      setPendingVerifications(await doctorsApi.listPendingVerifications());
      setDoctors(await doctorsApi.listAllAdmin());
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function submitPendingVerification() {
    try {
      await doctorsApi.submitVerification();
      await reloadVerification();
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  if (!user) {
    return (
      <div>
        <h1>{t('dashboard.title')}</h1>
        <p className="info-box">{t('doctor.loginToBook')}</p>
      </div>
    );
  }

  const isDoctor = user.role === 'DOCTOR';
  const isAdmin = user.role === 'ADMIN';

  // Pending bookings are the doctor's (or admin's) action queue: every
  // PENDING appointment needs an Approve or a Reject decision.
  const pendingAppointments = appointments.filter((a) => a.status === 'PENDING');
  const otherAppointments = appointments.filter((a) => a.status !== 'PENDING');

  function scheduleForm(doctorId: string) {
    return (
      <div className="filters" style={{ marginTop: '0.75rem' }}>
        <div className="field" style={{ minWidth: 120 }}>
          <label>{t('dashboard.day')}</label>
          <select className="input" value={schedDay} onChange={(e) => setSchedDay(Number(e.target.value))}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {t(`days.${d}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ minWidth: 110 }}>
          <label>{t('dashboard.startTime')}</label>
          <input
            className="input"
            type="time"
            value={schedStart}
            onChange={(e) => setSchedStart(e.target.value)}
          />
        </div>
        <div className="field" style={{ minWidth: 110 }}>
          <label>{t('dashboard.endTime')}</label>
          <input
            className="input"
            type="time"
            value={schedEnd}
            onChange={(e) => setSchedEnd(e.target.value)}
          />
        </div>
        <div className="field" style={{ minWidth: 110 }}>
          <label>{t('dashboard.slotMinutes')}</label>
          <input
            className="input"
            type="number"
            min={10}
            max={120}
            value={schedMinutes}
            onChange={(e) => setSchedMinutes(Number(e.target.value))}
          />
        </div>
        <button className="btn btn-primary" onClick={() => addSchedule(doctorId)}>
          {t('dashboard.add')}
        </button>
      </div>
    );
  }

  function scheduleList(schedules: Schedule[], doctorId: string) {
    if (schedules.length === 0) return <p className="muted">{t('dashboard.noScheduleYet')}</p>;
    return (
      <div className="schedule-list">
        {schedules.map((s) => (
          <div key={s.id} className="schedule-row">
            <span>{t(`days.${s.dayOfWeek}`)}</span>
            <span>
              {s.startTime} – {s.endTime}
            </span>
            <span className="muted">{s.slotMinutes} {t('common.min')}</span>
            <button className="btn btn-ghost btn-small" onClick={() => deleteSchedule(s.id, doctorId)}>
              {t('common.delete')}
            </button>
          </div>
        ))}
      </div>
    );
  }

  function appointmentCard(a: Appointment) {
    return (
      <article key={a.id} className="card appt">
        <div className="appt-head">
          <div>
            <strong>{a.patient.name}</strong>
            <span className="muted"> · {doctorName(a.doctor, lang)} ({t('specialty.' + a.doctor.specialty)})</span>
            <div className="muted">
              {formatDate(a.date.slice(0, 10), lang)} · {a.startTime} – {a.endTime}
            </div>
            {a.reason && (
              <div className="muted">
                {t('appointments.reason')}: {a.reason}
              </div>
            )}
          </div>
          <span className={`badge badge-${a.status}`}>{t(`status.${a.status}`)}</span>
        </div>
        <div className="appt-actions">
          {a.status === 'PENDING' && (
            <>
              <button className="btn btn-small" onClick={() => changeStatus(a.id, 'CONFIRMED')}>
                {t('appointments.confirm')}
              </button>
              <button className="btn btn-danger btn-small" onClick={() => changeStatus(a.id, 'CANCELLED')}>
                {t('appointments.reject')}
              </button>
            </>
          )}
          {a.status === 'CONFIRMED' && (
            <>
              <button className="btn btn-small" onClick={() => changeStatus(a.id, 'COMPLETED')}>
                {t('appointments.complete')}
              </button>
              <button className="btn btn-ghost btn-small" onClick={() => changeStatus(a.id, 'NO_SHOW')}>
                {t('appointments.markNoShow')}
              </button>
              <button className="btn btn-danger btn-small" onClick={() => changeStatus(a.id, 'CANCELLED')}>
                {t('common.cancel')}
              </button>
            </>
          )}
        </div>
      </article>
    );
  }

  return (
    <div>
      <h1>{isDoctor ? t('dashboard.doctorTitle') : t('dashboard.adminTitle')}</h1>
      {error && <p className="error">{error}</p>}
      {notice && <p className="success">{notice}</p>}

      {isDoctor && verificationLoaded && !verification && (
        <DoctorVerificationSetup
          profile={null}
          existingDocs={[]}
          specialties={specialties}
          onDone={reloadVerification}
        />
      )}

      {isDoctor && verification && verification.doctor.verificationStatus === 'REJECTED' && (
        <>
          <div className="error">
            <strong>{t('verification.rejectedTitle')}</strong>
            <div>
              {t('verification.rejectedText')} {verification.doctor.verificationNote}
            </div>
          </div>
          <DoctorVerificationSetup
            profile={verification.doctor}
            existingDocs={verification.documents}
            specialties={specialties}
            onDone={reloadVerification}
          />
        </>
      )}

      {isDoctor &&
        verification &&
        verification.doctor.verificationStatus === 'PENDING' &&
        verification.submitted && (
          <p className="info-box">
            <strong>{t('verification.pendingTitle')}</strong>
            <br />
            {t('verification.pendingText')}
          </p>
        )}

      {isDoctor &&
        verification &&
        verification.doctor.verificationStatus === 'PENDING' &&
        !verification.submitted && (
          <div className="info-box">
            <strong>{t('verification.missing')}</strong>
            <ul>
              {verification.missingFields.map((f) => (
                <li key={f}>{t('verification.' + f)}</li>
              ))}
              {verification.missingDocuments.map((d) => (
                <li key={d}>{t('verification.docType.' + d)}</li>
              ))}
            </ul>
            <button className="btn btn-primary" onClick={submitPendingVerification}>
              {t('verification.submit')}
            </button>
          </div>
        )}

      {isDoctor && verification && verification.doctor.verificationStatus === 'APPROVED' && (
        <p className="info-box">{t('verification.approvedText')}</p>
      )}

      {isDoctor && myProfile && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <DoctorPhoto photoUrl={myProfile.photoUrl} name={doctorName(myProfile, lang)} size={72} />
            <div>
              <h2 style={{ margin: 0 }}>
                {doctorName(myProfile, lang)} · {t('specialty.' + myProfile.specialty)}
              </h2>
              <p className="muted" style={{ margin: '0.25rem 0 0' }}>{doctorBio(myProfile, lang)}</p>
            </div>
          </div>
          <h3>{t('dashboard.mySchedule')}</h3>
          {scheduleList(mySchedules, myProfile.id)}
          <h3>{t('dashboard.addSchedule')}</h3>
          {scheduleForm(myProfile.id)}
        </div>
      )}

      {isAdmin && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ marginTop: 0 }}>
            {t('verification.reviewTitle')} ({pendingVerifications.length})
          </h2>
          {pendingVerifications.length === 0 && (
            <p className="muted">{t('verification.noPending')}</p>
          )}
          {pendingVerifications.map((d) => (
            <div
              key={d.id}
              className="card"
              style={{ marginBottom: '1rem', background: 'var(--teal-light)' }}
            >
              <div>
                <strong>{doctorName(d, lang)}</strong> · {t('specialty.' + d.specialty)}
              </div>
              <div className="muted">
                {t('verification.licenseNumber')}: {d.licenseNumber ?? '—'} ·{' '}
                {t('verification.nationalId')}: {d.nationalId ?? '—'}
              </div>
              <div className="muted">
                {t('verification.university')}: {d.university ?? '—'} ·{' '}
                {t('verification.graduationYear')}: {d.graduationYear ?? '—'}
              </div>
              {d.specialtyCertificate && (
                <div className="muted">
                  {t('verification.specialtyCertificate')}: {d.specialtyCertificate}
                </div>
              )}
              <div style={{ margin: '0.5rem 0' }}>
                {d.documents.map((doc) => (
                  <span key={doc.id} style={{ marginInlineEnd: '1rem' }}>
                    {t('verification.docType.' + doc.type)}:{' '}
                    <a href={`${API_URL}${doc.fileUrl}`} target="_blank" rel="noreferrer">
                      {t('verification.viewDocument')} ({doc.fileName})
                    </a>
                  </span>
                ))}
              </div>
              <div>
                <input
                  className="input"
                  style={{ maxWidth: 320 }}
                  value={rejectNotes[d.id] ?? ''}
                  onChange={(e) =>
                    setRejectNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                  }
                  placeholder={t('verification.rejectNotePlaceholder')}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button className="btn btn-small" onClick={() => reviewDoctor(d.id, 'APPROVED')}>
                  {t('verification.approve')}
                </button>
                <button
                  className="btn btn-danger btn-small"
                  onClick={() => reviewDoctor(d.id, 'REJECTED')}
                >
                  {t('verification.reject')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isAdmin && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ marginTop: 0 }}>{t('dashboard.addDoctor')}</h2>
          <form onSubmit={createDoctor} className="form-row">
            <div>
              <label>{t('dashboard.doctorName')}</label>
              <input className="input" required value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.doctorNameAr')}</label>
              <input className="input" value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.doctorEmail')}</label>
              <input className="input" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.doctorPassword')}</label>
              <input className="input" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.specialty')}</label>
              <select
                className="input"
                value={newSpecialty}
                onChange={(e) => setNewSpecialty(e.target.value)}
              >
                {specialties.map((s) => (
                  <option key={s} value={s}>
                    {t('specialty.' + s)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>{t('dashboard.bio')}</label>
              <input className="input" value={newBio} onChange={(e) => setNewBio(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.bioAr')}</label>
              <input className="input" value={newBioAr} onChange={(e) => setNewBioAr(e.target.value)} />
            </div>
            <div>
              <label>{t('dashboard.photoUrl')}</label>
              <input
                className="input"
                type="url"
                value={newPhotoUrl}
                placeholder="https://images.unsplash.com/..."
                onChange={(e) => setNewPhotoUrl(e.target.value)}
              />
            </div>
            <div>
              <label>{t('dashboard.fee')}</label>
              <input className="input" type="number" min={0} value={newFee} onChange={(e) => setNewFee(Number(e.target.value))} />
            </div>
            <button className="btn btn-primary">{t('dashboard.createDoctor')}</button>
          </form>

          <h3>{t('dashboard.doctors')}</h3>
          {doctors.map((d) => (
            <div key={d.id} className="schedule-row" style={{ marginBottom: '0.5rem' }}>
              <span>
                <strong>{doctorName(d, lang)}</strong> · {t('specialty.' + d.specialty)}
              </span>
              <span style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn btn-ghost btn-small"
                  onClick={() => setSelectedDoctorId(selectedDoctorId === d.id ? '' : d.id)}
                >
                  {t('dashboard.mySchedule')}
                </button>
                <button className="btn btn-danger btn-small" onClick={() => deleteDoctor(d.id)}>
                  {t('common.delete')}
                </button>
              </span>
            </div>
          ))}

          {selectedDoctorId && (
            <div style={{ marginTop: '1rem' }}>
              <h3>{t('dashboard.mySchedule')}</h3>
              {scheduleList(selectedSchedules, selectedDoctorId)}
              {scheduleForm(selectedDoctorId)}
            </div>
          )}
        </div>
      )}

      {!loadingAppts && pendingAppointments.length > 0 && (
        <>
          <h2 className="section-title">
            {t('dashboard.pendingRequests')} ({pendingAppointments.length})
          </h2>
          {pendingAppointments.map(appointmentCard)}
        </>
      )}

      <h2 className="section-title">
        {isAdmin ? t('dashboard.allAppointments') : t('dashboard.upcoming')}
      </h2>
      <div className="filters">
        <div className="field" style={{ maxWidth: 220 }}>
          <label>{t('appointments.filterStatus')}</label>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AppointmentStatus | '')}
          >
            <option value="">{t('common.all')}</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {loadingAppts && <p className="muted">{t('common.loading')}</p>}
      {!loadingAppts && appointments.length === 0 && (
        <p className="muted">{t('dashboard.noAppointments')}</p>
      )}
      {otherAppointments.map(appointmentCard)}
    </div>
  );
}
