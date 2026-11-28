import { Link, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { useLanguage } from './language';
import LandingPage from './pages/LandingPage';
import DoctorsPage from './pages/DoctorsPage';
import DoctorPage from './pages/DoctorPage';
import AppointmentsPage from './pages/AppointmentsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t } = useLanguage();

  return (
    <div>
      <header className="topbar">
        <Link to="/" className="logo">
          ✚ {t('app.name')}
        </Link>
        <nav className="nav">
          <Link to="/">{t('nav.home')}</Link>
          <Link to="/doctors">{t('nav.doctors')}</Link>
          {user && <Link to="/appointments">{t('nav.appointments')}</Link>}
          {(user?.role === 'ADMIN' || user?.role === 'DOCTOR') && (
            <Link to="/dashboard">{t('nav.dashboard')}</Link>
          )}
        </nav>
        <div className="user-area">
          <button className="btn btn-ghost" onClick={toggleLang}>
            {lang === 'ar' ? t('lang.switchToEnglish') : t('lang.switchToArabic')}
          </button>
          {user ? (
            <>
              <span>
                {t('nav.hello', { name: user.name })}{' '}
                {user.role === 'ADMIN'
                  ? t('nav.adminBadge')
                  : user.role === 'DOCTOR'
                    ? t('nav.doctorBadge')
                    : ''}
              </span>
              <button className="btn btn-ghost" onClick={logout}>
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn btn-primary">
                {t('nav.register')}
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/doctors" element={<DoctorsPage />} />
          <Route path="/doctors/:id" element={<DoctorPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<p>{t('app.notFound')}</p>} />
        </Routes>
      </main>

      <footer className="footer">{t('app.footer')}</footer>
    </div>
  );
}
