import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useLanguage } from '../language';

export default function RegisterPage() {
  const { register } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'PATIENT' | 'DOCTOR'>('PATIENT');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register(name, email, password, phone || undefined, role);
      // A new doctor still has to complete verification (specialty,
      // syndicate license, papers) — the dashboard shows that setup form.
      navigate(role === 'DOCTOR' ? '/dashboard' : '/');
    } catch (err: any) {
      setError(err.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: '0 auto' }}>
      <h1>{t('auth.registerTitle')}</h1>
      <form onSubmit={submit} className="form-row">
        <div>
          <label>{t('auth.name')}</label>
          <input
            className="input"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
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
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <label>{t('auth.phone')}</label>
          <input
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div>
          <label>{t('auth.role')}</label>
          <select
            className="input"
            value={role}
            onChange={(e) => setRole(e.target.value as 'PATIENT' | 'DOCTOR')}
          >
            <option value="PATIENT">{t('auth.rolePatient')}</option>
            <option value="DOCTOR">{t('auth.roleDoctor')}</option>
          </select>
          {role === 'DOCTOR' && <p className="info-box">{t('auth.roleDoctorHint')}</p>}
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {t('auth.register')}
        </button>
      </form>
      <p>
        <Link to="/login">{t('auth.hasAccount')}</Link>
      </p>
    </div>
  );
}
