import { useState } from 'react';

// DoctorPhoto — shows the doctor's portrait photo, and falls back to
// the initial-letter avatar when there is no photo or it fails to load.
export default function DoctorPhoto({
  photoUrl,
  name,
  size = 56,
}: {
  photoUrl?: string | null;
  name: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const initial = name.replace('Dr. ', '').charAt(0);

  if (!photoUrl || failed) {
    return (
      <div
        className="doctor-avatar"
        style={{ width: size, height: size, fontSize: size * 0.36 }}
      >
        {initial}
      </div>
    );
  }
  return (
    <img
      src={photoUrl}
      alt={name}
      className="doctor-photo"
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}
