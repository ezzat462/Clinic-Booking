import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useLanguage } from '../language';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(email: string, password: string) {
    setEmail(email);
    setPassword(password);
  }

  return (
    <div className="auth-card">
      <h1>{t('auth.loginTitle')}</h1>
      <form onSubmit={submit} className="form-row">
        <div>
          <label>{t('auth.email')}</label>
          <input
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label>{t('auth.password')}</label>
          <input
            className="input"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {t('auth.login')}
        </button>
      </form>
      <p>
        <Link to="/register">{t('auth.noAccount')}</Link>
      </p>

      <div className="demo-box">
        <strong>{t('auth.demoTitle')}</strong>
        <ul style={{ margin: '0.5rem 0 0', paddingInlineStart: '1.2rem' }}>
          <li>
            {t('auth.demoAdmin')}:{' '}
            <code>admin@clinic.local</code> / <code>Admin123!</code>{' '}
            <button className="btn btn-ghost btn-small" onClick={() => fillDemo('admin@clinic.local', 'Admin123!')}>
              {t('common.confirm')}
            </button>
          </li>
          <li>
            {t('auth.demoPatient')}:{' '}
            <code>patient@clinic.local</code> / <code>Patient123!</code>{' '}
            <button className="btn btn-ghost btn-small" onClick={() => fillDemo('patient@clinic.local', 'Patient123!')}>
              {t('common.confirm')}
            </button>
          </li>
          <li>
            {t('auth.demoDoctor')}:{' '}
            <code>ahmed.hassan@clinic.local</code> / <code>Doctor123!</code>{' '}
            <button className="btn btn-ghost btn-small" onClick={() => fillDemo('ahmed.hassan@clinic.local', 'Doctor123!')}>
              {t('common.confirm')}
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
