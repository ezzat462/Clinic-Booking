import { useState } from 'react';
import {
  API_URL,
  doctorsApi,
  type Doctor,
  type DoctorDocument,
  type DocumentType,
} from '../api';
import { useAuth } from '../auth';
import { useLanguage } from '../language';

// The three documents every doctor MUST upload before submitting for
// review (Egyptian context). The specialty certificate is optional unless
// the doctor claims a specialist/consultant title.
const MANDATORY_DOCS: DocumentType[] = [
  'SYNDICATE_LICENSE',
  'DEGREE_CERTIFICATE',
  'NATIONAL_ID',
];
const ALL_DOCS: DocumentType[] = [...MANDATORY_DOCS, 'SPECIALTY_CERTIFICATE'];

interface Props {
  // null = first-time setup (no profile yet); set = a rejected doctor
  // fixing their papers and re-submitting.
  profile: Doctor | null;
  existingDocs: DoctorDocument[];
  specialties: string[];
  onDone: () => void;
}

export default function DoctorVerificationSetup({
  profile,
  existingDocs,
  specialties,
  onDone,
}: Props) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [specialty, setSpecialty] = useState(profile?.specialty ?? specialties[0] ?? '');
  const [licenseNumber, setLicenseNumber] = useState(profile?.licenseNumber ?? '');
  const [nationalId, setNationalId] = useState(profile?.nationalId ?? '');
  const [university, setUniversity] = useState(profile?.university ?? '');
  const [graduationYear, setGraduationYear] = useState(
    profile?.graduationYear ? String(profile.graduationYear) : '',
  );
  const [specialtyCertificate, setSpecialtyCertificate] = useState(
    profile?.specialtyCertificate ?? '',
  );
  const [fee, setFee] = useState(Number(profile?.consultationFee ?? 300));
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [bioAr, setBioAr] = useState(profile?.bioAr ?? '');
  const [nameAr, setNameAr] = useState(profile?.nameAr ?? '');
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl ?? '');
  const [files, setFiles] = useState<Partial<Record<DocumentType, File>>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const hasDoc = (type: DocumentType) =>
    existingDocs.some((d) => d.type === type) || !!files[type];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const fields = {
        specialty,
        licenseNumber: licenseNumber.trim(),
        nationalId: nationalId.trim(),
        university: university.trim(),
        graduationYear: Number(graduationYear),
        specialtyCertificate: specialtyCertificate.trim() || undefined,
        consultationFee: fee,
        bio: bio.trim() || undefined,
        bioAr: bioAr.trim() || undefined,
        nameAr: nameAr.trim() || undefined,
        photoUrl: photoUrl.trim() || undefined,
      };
      if (!profile) {
        // First-time setup: create the profile (starts PENDING), then
        // upload the papers, then submit for admin review.
        await doctorsApi.createProfile({ userId: user.id, ...fields });
      } else {
        // Rejected doctor fixing their papers: update, re-upload, re-submit.
        await doctorsApi.update(profile.id, fields);
      }
      for (const type of ALL_DOCS) {
        const file = files[type];
        if (file) await doctorsApi.uploadDocument(type, file);
      }
      await doctorsApi.submitVerification();
      onDone();
    } catch (err: any) {
      setError(err.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: '1.5rem' }}>
      <h2 style={{ marginTop: 0 }}>{t('verification.title')}</h2>
      <p className="muted">{t('verification.subtitle')}</p>
      <form onSubmit={submit} className="form-row">
        <div>
          <label>{t('dashboard.specialty')}</label>
          <select
            className="input"
            required
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
          >
            {specialties.map((s) => (
              <option key={s} value={s}>
                {t('specialty.' + s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>{t('verification.licenseNumber')}</label>
          <input
            className="input"
            required
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value)}
            placeholder={t('verification.licenseNumberHint')}
          />
        </div>
        <div>
          <label>{t('verification.nationalId')}</label>
          <input
            className="input"
            required
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value)}
            placeholder={t('verification.nationalIdHint')}
          />
        </div>
        <div>
          <label>{t('verification.university')}</label>
          <input
            className="input"
            required
            value={university}
            onChange={(e) => setUniversity(e.target.value)}
          />
        </div>
        <div>
          <label>{t('verification.graduationYear')}</label>
          <input
            className="input"
            type="number"
            required
            min={1950}
            max={2100}
            value={graduationYear}
            onChange={(e) => setGraduationYear(e.target.value)}
          />
        </div>
        <div>
          <label>{t('verification.specialtyCertificate')}</label>
          <input
            className="input"
            value={specialtyCertificate}
            onChange={(e) => setSpecialtyCertificate(e.target.value)}
            placeholder={t('verification.specialtyCertificateHint')}
          />
        </div>
        <div>
          <label>{t('dashboard.fee')}</label>
          <input
            className="input"
            type="number"
            min={0}
            value={fee}
            onChange={(e) => setFee(Number(e.target.value))}
          />
        </div>
        <div>
          <label>{t('dashboard.bio')}</label>
          <input className="input" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <div>
          <label>{t('dashboard.bioAr')}</label>
          <input className="input" value={bioAr} onChange={(e) => setBioAr(e.target.value)} />
        </div>
        <div>
          <label>{t('dashboard.doctorNameAr')}</label>
          <input className="input" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </div>
        <div>
          <label>{t('dashboard.photoUrl')}</label>
          <input
            className="input"
            type="url"
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
          />
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <h3>{t('verification.documentsTitle')}</h3>
          <p className="muted">{t('verification.documentsHint')}</p>
          {ALL_DOCS.map((type) => {
            const existing = existingDocs.find((d) => d.type === type);
            const mandatory = MANDATORY_DOCS.includes(type);
            return (
              <div key={type} style={{ marginBottom: '0.75rem' }}>
                <label>
                  {t('verification.docType.' + type)}
                  {mandatory ? ' *' : ''}
                </label>
                <input
                  className="input"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  required={mandatory && !existing}
                  onChange={(e) =>
                    setFiles((prev) => ({
                      ...prev,
                      [type]: e.target.files?.[0] ?? undefined,
                    }))
                  }
                />
                {existing && !files[type] && (
                  <span className="muted">
                    {' '}
                    ✓ {t('verification.uploaded')}:{' '}
                    <a href={`${API_URL}${existing.fileUrl}`} target="_blank" rel="noreferrer">
                      {existing.fileName}
                    </a>
                  </span>
                )}
                {files[type] && <span className="muted"> ✓ {files[type]!.name}</span>}
              </div>
            );
          })}
        </div>

        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t('verification.submitting') : t('verification.submit')}
        </button>
      </form>
    </div>
  );
}
