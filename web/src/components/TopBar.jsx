import Avatar from './Avatar';
import CoinAmount from './CoinAmount';
import { useApp } from '../context/AppContext';

export default function TopBar() {
  const { user, wallet } = useApp();
  return (
    <header className="topbar shell-panel">
      <div className="topbar__user">
        <Avatar user={user} size={38} />
        <div>
          <div className="topbar__name">{user?.first_name || 'Игрок'}</div>
          <div className="topbar__sub muted">Добро пожаловать в TG Arena</div>
        </div>
      </div>
      <CoinAmount value={wallet?.balance || 0} className="topbar__balance" />
    </header>
  );
}
