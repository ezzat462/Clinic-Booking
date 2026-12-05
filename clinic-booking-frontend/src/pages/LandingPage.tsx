import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doctorsApi, doctorName, toNumber, type Doctor } from '../api';
import DoctorPhoto from '../components/DoctorPhoto';
import { useLanguage } from '../language';

// Hero photo: a bright modern clinic consulting room with exam bed, desk
// and a large window (verified by viewing it). Served as a PNG.
const HERO_PHOTO_URL =
  'https://search.wellshare.com.au/images/marketing/medical-clinic-consulting-room.png';

export default function LandingPage() {
  const { t, lang } = useLanguage();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [error, setError] = useState('');
  const [filterSpec, setFilterSpec] = useState('');


  useEffect(() => {
    doctorsApi
      .specialties()
      .then(setSpecialties)
      .catch(() => setError(t('common.error')));
    doctorsApi
      .list({ sort: 'rating', limit: 50 })
      .then((res) => setDoctors(res.items))
      .catch(() => setError(t('common.error')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleDoctors = filterSpec
    ? doctors.filter((d) => d.specialty === filterSpec)
    : doctors;

  return (
    <div>
      <section className="hero-new">
        <div className="hero-photo">
          <img src={HERO_PHOTO_URL} alt="" />
        </div>
        <div className="hero-panel">
          <h1>{t('landing.heroTitle')}</h1>
          <p>{t('landing.heroSubtitle')}</p>

          <Link to="/doctors" className="btn btn-primary hero-submit">
            {t('landing.heroCta')}
          </Link>

          <div className="hero-avatars">
            <span className="avatar-stack">
              {doctors.slice(0, 5).map((d) => (
                <DoctorPhoto
                  key={d.id}
                  photoUrl={d.photoUrl}
                  name={doctorName(d, lang)}
                  size={32}
                />
              ))}
            </span>
            <span>{t('landing.heroVerified')}</span>
          </div>
        </div>
      </section>

      {error && <p className="error">{error}</p>}

      <h2 className="section-title">{t('landing.ourDoctors')}</h2>
      <p className="section-subtitle">{t('landing.ourDoctorsSub')}</p>

      <div className="spec-links">
        {specialties.map((s) => (
          <button
            key={s}
            type="button"
            className={filterSpec === s ? 'active' : ''}
            onClick={() => setFilterSpec(filterSpec === s ? '' : s)}
          >
            {t('specialty.' + s)}
          </button>
        ))}
        {specialties.length === 0 && <span className="muted">{t('common.loading')}</span>}
      </div>

      <div className="doc-rows">
        {visibleDoctors.map((d) => (
          <article key={d.id} className="doc-row">
            <DoctorPhoto photoUrl={d.photoUrl} name={doctorName(d, lang)} size={56} />
            <div className="doc-row-info">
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
            <span className="doc-row-fee">
              {t('doctors.fee', { fee: toNumber(d.consultationFee) })}
            </span>
            <Link to={`/doctors/${d.id}`} className="btn btn-ghost">
              {t('doctors.viewBook')}
            </Link>
          </article>
        ))}
      </div>
      {visibleDoctors.length === 0 && doctors.length > 0 && (
        <p className="muted">{t('doctors.noDoctors')}</p>
      )}
      <p style={{ marginTop: '1rem' }}>
        <Link to="/doctors">{t('landing.viewAll')} →</Link>
      </p>

      <h2 className="section-title">{t('landing.howTitle')}</h2>
      <div className="steps">
        <div className="step">
          <h3>{t('landing.how1Title')}</h3>
          <p className="muted">{t('landing.how1Text')}</p>
        </div>
        <div className="step">
          <h3>{t('landing.how2Title')}</h3>
          <p className="muted">{t('landing.how2Text')}</p>
        </div>
        <div className="step">
          <h3>{t('landing.how3Title')}</h3>
          <p className="muted">{t('landing.how3Text')}</p>
        </div>
      </div>
    </div>
  );
}
