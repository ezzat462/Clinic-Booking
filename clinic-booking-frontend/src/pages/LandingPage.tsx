import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doctorsApi, doctorName, type Doctor } from '../api';
import DoctorPhoto from '../components/DoctorPhoto';
import { useLanguage } from '../language';
import { toNumber } from '../api';

export default function LandingPage() {
  const { t, lang } = useLanguage();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [featured, setFeatured] = useState<Doctor[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    doctorsApi
      .specialties()
      .then(setSpecialties)
      .catch(() => setError(t('common.error')));
    doctorsApi
      .list({ sort: 'rating', limit: 4 })
      .then((res) => setFeatured(res.items))
      .catch(() => setError(t('common.error')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <section className="hero">
        <h1>{t('landing.heroTitle')}</h1>
        <p>{t('landing.heroSubtitle')}</p>
        <Link to="/doctors" className="btn btn-primary">
          {t('landing.heroCta')}
        </Link>
        <Link to="/appointments" className="btn btn-ghost">
          {t('landing.heroSecondary')}
        </Link>
      </section>

      {error && <p className="error">{error}</p>}

      <h2 className="section-title">{t('landing.specialtiesTitle')}</h2>
      <div className="date-row">
        {specialties.map((s) => (
          <Link
            key={s}
            to={`/doctors?specialty=${encodeURIComponent(s)}`}
            className="date-chip"
          >
            {t('specialty.' + s)}
          </Link>
        ))}
        {specialties.length === 0 && <span className="muted">{t('common.loading')}</span>}
      </div>

      <h2 className="section-title">{t('landing.featured')}</h2>
      <div className="grid">
        {featured.map((d) => (
          <article key={d.id} className="card doctor-card">
            <DoctorPhoto photoUrl={d.photoUrl} name={doctorName(d, lang)} />
            <h3>{doctorName(d, lang)}</h3>
            <span className="specialty-tag">{t('specialty.' + d.specialty)}</span>
            <span className="stars">
              {d.reviewCount > 0
                ? t('doctors.rating', { rating: d.rating, count: d.reviewCount })
                : t('doctors.noRating')}
            </span>
            <span className="fee">{t('doctors.fee', { fee: toNumber(d.consultationFee) })}</span>
            <Link to={`/doctors/${d.id}`} className="btn btn-primary">
              {t('doctors.viewBook')}
            </Link>
          </article>
        ))}
      </div>
      <p style={{ marginTop: '1rem' }}>
        <Link to="/doctors">{t('landing.viewAll')} →</Link>
      </p>

      <h2 className="section-title">{t('landing.howTitle')}</h2>
      <div className="steps">
        <div className="card">
          <h3>{t('landing.how1Title')}</h3>
          <p className="muted">{t('landing.how1Text')}</p>
        </div>
        <div className="card">
          <h3>{t('landing.how2Title')}</h3>
          <p className="muted">{t('landing.how2Text')}</p>
        </div>
        <div className="card">
          <h3>{t('landing.how3Title')}</h3>
          <p className="muted">{t('landing.how3Text')}</p>
        </div>
      </div>
    </div>
  );
}
