import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  appointmentsApi,
  availabilityApi,
  doctorsApi,
  doctorBio,
  doctorName,
  toNumber,
  type Doctor,
  type Slot,
} from '../api';
import { useAuth } from '../auth';
import DoctorPhoto from '../components/DoctorPhoto';
import { useLanguage } from '../language';
import { formatDate, nextDays, shortWeekday } from '../utils';

export default function DoctorPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { t, lang } = useLanguage();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const days = nextDays(14);
  // Honor ?date= from the home hero form when it is one of the next 14 days.
  const requestedDate = searchParams.get('date');
  const initialDate =
    requestedDate && days.includes(requestedDate) ? requestedDate : days[0];
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('');
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const [bookError, setBookError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    doctorsApi
      .getById(id)
      .then((d) => {
        setDoctor(d);
        setError('');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id || !selectedDate) return;
    setSlotsLoading(true);
    setSelectedSlot('');
    availabilityApi
      .slots(id, selectedDate)
      .then((res) => setSlots(res.slots))
      .catch(() => setSlots([]))
      .finally(() => setSlotsLoading(false));
  }, [id, selectedDate]);

  async function book() {
    if (!id || !selectedSlot) return;
    setBooking(true);
    setBookError('');
    try {
      await appointmentsApi.book({
        doctorId: id,
        date: selectedDate,
        startTime: selectedSlot,
        reason: reason || undefined,
      });
      setBooked(true);
      // Refresh slots so the booked time shows as unavailable right away.
      const res = await availabilityApi.slots(id, selectedDate);
      setSlots(res.slots);
      setSelectedSlot('');
    } catch (e: any) {
      setBookError(e.message || t('common.error'));
    } finally {
      setBooking(false);
    }
  }

  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (error || !doctor) return <p className="error">{error || t('common.error')}</p>;

  return (
    <div>
      <Link to="/doctors">← {t('common.back')}</Link>

      <div className="card" style={{ marginTop: '1rem' }}>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'start', flexWrap: 'wrap' }}>
          <DoctorPhoto photoUrl={doctor.photoUrl} name={doctorName(doctor, lang)} size={72} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1 style={{ margin: '0 0 0.25rem' }}>{doctorName(doctor, lang)}</h1>
            <span className="specialty-tag">{t('specialty.' + doctor.specialty)}</span>
            <p style={{ margin: '0.5rem 0' }}>
              <span className="stars">
                {doctor.reviewCount > 0
                  ? t('doctors.rating', { rating: doctor.rating, count: doctor.reviewCount })
                  : t('doctors.noRating')}
              </span>
              {' · '}
              <strong>{t('doctors.fee', { fee: toNumber(doctor.consultationFee) })}</strong>
            </p>
            {doctorBio(doctor, lang) && (
              <p>
                <strong>{t('doctor.about')}:</strong> {doctorBio(doctor, lang)}
              </p>
            )}
          </div>
        </div>

        <h3>{t('doctor.schedule')}</h3>
        {doctor.schedules && doctor.schedules.length > 0 ? (
          <div className="schedule-list">
            {doctor.schedules.map((s) => (
              <div key={s.id} className="schedule-row">
                <span>{t(`days.${s.dayOfWeek}`)}</span>
                <span>
                  {s.startTime} – {s.endTime}
                </span>
                <span className="muted">
                  {s.slotMinutes} {t('common.min')}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">{t('doctor.noSchedule')}</p>
        )}
      </div>

      <div className="card" style={{ marginTop: '1rem' }}>
        <h2 style={{ marginTop: 0 }}>{t('doctor.bookTitle')}</h2>
        {!user && <p className="info-box">{t('doctor.loginToBook')}</p>}

        <label>{t('doctor.selectDate')}</label>
        <div className="date-row">
          {days.map((d) => (
            <button
              key={d}
              className={`date-chip${d === selectedDate ? ' selected' : ''}`}
              onClick={() => setSelectedDate(d)}
            >
              <div>{shortWeekday(d, lang)}</div>
              <div>{formatDate(d, lang)}</div>
            </button>
          ))}
        </div>

        <label>{t('doctor.selectSlot')}</label>
        {slotsLoading && <p className="muted">{t('common.loading')}</p>}
        {!slotsLoading && slots.length === 0 && (
          <p className="muted">
            {t('doctor.noSlots')} {t('doctor.noSlotsHint')}
          </p>
        )}
        <div className="slot-grid">
          {slots.map((s) => (
            <button
              key={s.startTime}
              className={`slot-btn${s.startTime === selectedSlot ? ' selected' : ''}`}
              disabled={!s.available}
              onClick={() => setSelectedSlot(s.startTime)}
              title={`${s.startTime} – ${s.endTime}`}
            >
              {s.startTime}
            </button>
          ))}
        </div>

        <div className="form-row" style={{ marginTop: '0.75rem' }}>
          <div>
            <label>{t('doctor.reason')}</label>
            <input
              className="input"
              value={reason}
              placeholder={t('doctor.reasonPlaceholder')}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        {bookError && <p className="error">{bookError}</p>}
        {booked && (
          <div className="success">
            <strong>{t('doctor.booked')}</strong>
            <p style={{ margin: '0.25rem 0 0.5rem' }}>{t('doctor.bookedHint')}</p>
            <Link to="/appointments" className="btn btn-primary">
              {t('doctor.viewAppointments')}
            </Link>
          </div>
        )}

        {user && (
          <button
            className="btn btn-primary"
            disabled={!selectedSlot || booking}
            onClick={book}
          >
            {booking ? t('doctor.booking') : t('doctor.book')}
          </button>
        )}
        {!user && (
          <Link to="/login" className="btn btn-primary">
            {t('nav.login')}
          </Link>
        )}
      </div>

      <h2 className="section-title">{t('doctor.reviewsTitle')}</h2>
      {doctor.reviews && doctor.reviews.length > 0 ? (
        doctor.reviews.map((r) => (
          <div key={r.id} className="card" style={{ marginBottom: '0.75rem' }}>
            <span className="stars">{'★'.repeat(r.rating)}</span>{' '}
            <strong>{r.patient?.name}</strong>
            {r.comment && <p style={{ margin: '0.35rem 0 0' }}>{r.comment}</p>}
          </div>
        ))
      ) : (
        <p className="muted">{t('doctor.noReviews')}</p>
      )}
    </div>
  );
}
