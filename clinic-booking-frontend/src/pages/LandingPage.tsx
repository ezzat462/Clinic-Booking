import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doctorsApi, doctorName, toNumber, type Doctor } from '../api';
import DoctorPhoto from '../components/DoctorPhoto';
import { useLanguage } from '../language';
import { formatDate, nextDays } from '../utils';

// Hero photo: a bright modern clinic consulting room with exam bed, desk
// and a large window (verified by viewing it). Served as a PNG.
const HERO_PHOTO_URL =
  'https://search.wellshare.com.au/images/marketing/medical-clinic-consulting-room.png';

export default function LandingPage() {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [error, setError] = useState('');
  const [filterSpec, setFilterSpec] = useState('');

  // Hero form state.
  const [heroSpecialty, setHeroSpecialty] = useState('');
  const [heroDay, setHeroDay] = useState('');
  const [heroDoctor, setHeroDoctor] = useState('');

  const days = nextDays(14);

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

  function submitHero(e: React.FormEvent) {
    e.preventDefault();
    if (heroDoctor) {
      navigate(`/doctors/${heroDoctor}${heroDay ? `?date=${heroDay}` : ''}`);
    } else if (heroSpecialty) {
      navigate(`/doctors?specialty=${encodeURIComponent(heroSpecialty)}`);
    } else {
      navigate('/doctors');
    }
  }

  const visibleDoctors = filterSpec
    ? doctors.filter((d) => d.specialty === filterSpec)
    : doctors;
  const doctorOptions = heroSpecialty
    ? doctors.filter((d) => d.specialty === heroSpecialty)
    : doctors;

  return (
    <div>
      <section className="hero-new">
        <div className="hero-panel">
          <h1>{t('landing.heroTitle')}</h1>
          <p>{t('landing.heroSubtitle')}</p>

          <form className="hero-form" onSubmit={submitHero}>
            <div className="hero-fields">
              <div className="hero-field">
                <label htmlFor="hero-specialty">{t('landing.formSpecialty')}</label>
                <select
                  id="hero-specialty"
                  className="input"
                  value={heroSpecialty}
                  onChange={(e) => {
                    setHeroSpecialty(e.target.value);
                    setHeroDoctor('');
                  }}
                >
                  <option value="">{t('landing.anySpecialty')}</option>
                  {specialties.map((s) => (
                    <option key={s} value={s}>
                      {t('specialty.' + s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="hero-field">
                <label htmlFor="hero-day">{t('landing.formDay')}</label>
                <select
                  id="hero-day"
                  className="input"
                  value={heroDay}
                  onChange={(e) => setHeroDay(e.target.value)}
                >
                  <option value="">{t('landing.anyDay')}</option>
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {formatDate(d, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="hero-field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="hero-doctor">{t('landing.formDoctor')}</label>
                <select
                  id="hero-doctor"
                  className="input"
                  value={heroDoctor}
                  onChange={(e) => setHeroDoctor(e.target.value)}
                >
                  <option value="">{t('landing.anyDoctor')}</option>
                  {doctorOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {doctorName(d, lang)} — {t('specialty.' + d.specialty)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary hero-submit">
              {t('landing.seeSlots')}
            </button>
          </form>

          {/* Mobile-only: the form above is hidden on small screens, so the
              hero gets a single button to the doctors page instead. */}
          <Link to="/doctors" className="btn btn-primary hero-submit hero-cta-mobile">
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
        <div className="hero-photo">
          <img src={HERO_PHOTO_URL} alt="" />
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
