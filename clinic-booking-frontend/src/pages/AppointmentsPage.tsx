import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  appointmentsApi,
  doctorName,
  reviewsApi,
  type Appointment,
  type AppointmentStatus,
} from '../api';
import { useAuth } from '../auth';
import { useLanguage } from '../language';
import { formatDate } from '../utils';

const ALL_STATUSES: AppointmentStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

export default function AppointmentsPage() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  function load() {
    setLoading(true);
    appointmentsApi
      .list({ status: statusFilter || undefined, limit: 20 })
      .then((res) => {
        setItems(res.items);
        setError('');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, [statusFilter]);

  async function cancel(id: string) {
    try {
      await appointmentsApi.cancel(id);
      setConfirmCancelId(null);
      setNotice(t('appointments.updated'));
      load();
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  async function submitReview(appointmentId: string) {
    try {
      await reviewsApi.add(appointmentId, { rating, comment: comment || undefined });
      setReviewFor(null);
      setComment('');
      setRating(5);
      setNotice(t('appointments.reviewAdded'));
      load();
    } catch (e: any) {
      setError(e.message || t('common.error'));
    }
  }

  if (!user) {
    return (
      <div>
        <h1>{t('appointments.title')}</h1>
        <p className="info-box">{t('doctor.loginToBook')}</p>
        <Link to="/login" className="btn btn-primary">
          {t('nav.login')}
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1>{t('appointments.title')}</h1>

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

      {error && <p className="error">{error}</p>}
      {notice && <p className="success">{notice}</p>}
      {loading && <p className="muted">{t('common.loading')}</p>}
      {!loading && items.length === 0 && <p className="muted">{t('appointments.noAppointments')}</p>}

      {items.map((a) => {
        const canCancel =
          user.role === 'PATIENT' && ['PENDING', 'CONFIRMED'].includes(a.status);
        const canReview =
          user.role === 'PATIENT' && a.status === 'COMPLETED' && !a.review;
        return (
          <article key={a.id} className="card appt">
            <div className="appt-head">
              <div>
                <strong>
                  {user.role === 'PATIENT' ? doctorName(a.doctor, lang) : a.patient.name}
                </strong>{' '}
                <span className="muted">
                  · {t('specialty.' + a.doctor.specialty)}
                </span>
                <div className="muted">
                  {formatDate(a.date.slice(0, 10), lang)} · {a.startTime} – {a.endTime}
                </div>
                {a.reason && (
                  <div className="muted">
                    {t('appointments.reason')}: {a.reason}
                  </div>
                )}
                {a.review && (
                  <div>
                    <span className="stars">{'★'.repeat(a.review.rating)}</span>{' '}
                    {a.review.comment}
                  </div>
                )}
              </div>
              <span className={`badge badge-${a.status}`}>{t(`status.${a.status}`)}</span>
            </div>

            <div className="appt-actions">
              {canCancel && confirmCancelId !== a.id && (
                <button className="btn btn-danger btn-small" onClick={() => setConfirmCancelId(a.id)}>
                  {t('appointments.cancel')}
                </button>
              )}
              {canCancel && confirmCancelId === a.id && (
                <>
                  <span>{t('appointments.confirmCancel')}</span>
                  <button className="btn btn-danger btn-small" onClick={() => cancel(a.id)}>
                    {t('common.confirm')}
                  </button>
                  <button className="btn btn-ghost btn-small" onClick={() => setConfirmCancelId(null)}>
                    {t('common.cancel')}
                  </button>
                </>
              )}
              {canReview && reviewFor !== a.id && (
                <button className="btn btn-small" onClick={() => setReviewFor(a.id)}>
                  {t('appointments.writeReview')}
                </button>
              )}
              {canReview && reviewFor === a.id && (
                <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="input"
                    style={{ width: 90 }}
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} ★
                      </option>
                    ))}
                  </select>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 180 }}
                    placeholder={t('appointments.commentPlaceholder')}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  <button className="btn btn-small" onClick={() => submitReview(a.id)}>
                    {t('appointments.submitReview')}
                  </button>
                </span>
              )}
              {a.review && <span className="muted">{t('appointments.reviewed')} ✓</span>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
