import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Button from '../components/Button';
import GlassCard from '../components/GlassCard';

export default function DevLoginScreen() {
  const { authenticateDev, config, pushToast } = useApp();
  const [id, setId] = useState('1');
  const [firstName, setFirstName] = useState('Алекс');
  const [username, setUsername] = useState('alex');
  const [isAdmin, setIsAdmin] = useState(true);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await authenticateDev({ id: Number(id) || undefined, first_name: firstName, username, is_admin: isAdmin });
      pushToast('Вход выполнен', 'success');
    } catch (error) {
      pushToast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <GlassCard className="auth-card">
        <div className="eyebrow">DEV MODE</div>
        <h1>Тестовый вход</h1>
        <p className="muted">Telegram не найден. Создайте пользователя и войдите в приложение прямо из браузера.</p>
        <form onSubmit={submit} className="stack">
          <label className="input-group">
            <span>ID</span>
            <input value={id} onChange={(e) => setId(e.target.value)} placeholder="1" />
          </label>
          <label className="input-group">
            <span>Имя</span>
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Алекс" />
          </label>
          <label className="input-group">
            <span>Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="alex" />
          </label>
          <label className="toggle-row">
            <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
            <span>Админ</span>
          </label>
          <Button type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</Button>
        </form>
        {config?.devMode ? <div className="muted auth-note">DEV_MODE включён, поэтому доступен этот экран.</div> : null}
      </GlassCard>
    </div>
  );
}
