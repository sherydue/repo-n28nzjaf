import { initials } from '../lib/format';

export default function Avatar({ user, size = 44, className = '' }) {
  const photo = user?.photo_url;
  return (
    <div className={`avatar ${className}`.trim()} style={{ width: size, height: size }}>
      {photo ? <img src={photo} alt={user?.first_name || 'avatar'} /> : <span>{initials(user)}</span>}
    </div>
  );
}
