import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { doctorsApi, doctorBio, doctorName, toNumber, type Doctor } from '../api';
import DoctorPhoto from '../components/DoctorPhoto';
import { useLanguage } from '../language';

export default function DoctorsPage() {
  const { t, lang } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const specialty = searchParams.get('specialty') || '';
  const q = searchParams.get('q') || '';
  const sort = (searchParams.get('sort') as 'rating' | 'fee_asc' | 'fee_desc' | 'newest') || 'rating';
  const page = Number(searchParams.get('page') || 1);

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  }

  useEffect(() => {
    doctorsApi.specialties().then(setSpecialties).catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    doctorsApi
      .list({ specialty: specialty || undefined, q: q || undefined, sort, page, limit: 12 })
      .then((res) => {
        setDoctors(res.items);
        setTotal(res.total);
        setPages(res.pages);
        setError('');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [specialty, q, sort, page]);

  return (
    <div>
      <h1>{t('doctors.title')}</h1>

      <div className="filters">
        <div className="field">
          <label>{t('common.search')}</label>
          <input
            className="input"
            value={q}
            placeholder={t('doctors.searchPlaceholder')}
            onChange={(e) => updateParam('q', e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t('doctors.specialty')}</label>
          <select
            className="input"
            value={specialty}
            onChange={(e) => updateParam('specialty', e.target.value)}
          >
            <option value="">{t('doctors.allSpecialties')}</option>
            {specialties.map((s) => (
              <option key={s} value={s}>
                {t('specialty.' + s)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{t('doctors.sort')}</label>
          <select
            className="input"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
          >
            <option value="rating">{t('doctors.sort_rating')}</option>
            <option value="fee_asc">{t('doctors.sort_fee_asc')}</option>
            <option value="fee_desc">{t('doctors.sort_fee_desc')}</option>
            <option value="newest">{t('doctors.sort_newest')}</option>
          </select>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">{t('common.loading')}</p>}
      {!loading && doctors.length === 0 && <p className="muted">{t('doctors.noDoctors')}</p>}

      {doctors.map((d) => (
        <article key={d.id} className="find-card">
          <div className="find-card-head">
            <DoctorPhoto photoUrl={d.photoUrl} name={doctorName(d, lang)} size={64} />
            <div>
              <h3>{doctorName(d, lang)}</h3>
              <span className="muted">
                {t('specialty.' + d.specialty)} ·{' '}
                <span className="stars">
                  {d.reviewCount > 0
                    ? t('doctors.rating', { rating: d.rating, count: d.reviewCount })
                    : t('doctors.noRating')}
                </span>
              </span>
            </div>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            {doctorBio(d, lang)}
          </p>
          <span className="fee">{t('doctors.fee', { fee: toNumber(d.consultationFee) })}</span>
          <Link to={`/doctors/${d.id}`} className="btn btn-primary btn-block">
            {t('doctors.viewBook')}
          </Link>
        </article>
      ))}

      {pages > 1 && (
        <div className="pagination">
          <button
            className="btn btn-ghost"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
          >
            ←
          </button>
          <span>{t('common.pageOf', { page, pages })}</span>
          <button
            className="btn btn-ghost"
            disabled={page >= pages}
            onClick={() => updateParam('page', String(page + 1))}
          >
            →
          </button>
        </div>
      )}
      {!loading && total > 0 && <p className="muted">{t('doctors.total', { total })}</p>}
    </div>
  );
}
