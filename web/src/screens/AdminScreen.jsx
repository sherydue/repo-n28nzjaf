import { useEffect, useMemo, useState } from 'react';
import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import Modal from '../components/Modal';
import { useApp } from '../context/AppContext';
import { request } from '../lib/api';
import { formatCoins, formatDateTime } from '../lib/format';

const tabs = [
  { id: 'stats', label: 'Статистика' },
  { id: 'promos', label: 'Промокоды' },
  { id: 'users', label: 'Игроки' },
  { id: 'transactions', label: 'Транзакции' },
];

export default function AdminScreen() {
  const { token, pushToast } = useApp();
  const [tab, setTab] = useState('stats');

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero">
        <div className="eyebrow">Админ-панель</div>
        <h1>Управление платформой</h1>
        <p className="muted">Промокоды, игроки, статистика и транзакции — всё в одном месте.</p>
      </GlassCard>

      <div className="tab-strip shell-panel">
        {tabs.map((item) => (
          <Button key={item.id} variant={tab === item.id ? 'primary' : 'ghost'} onClick={() => setTab(item.id)}>
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'stats' ? <StatsTab token={token} /> : null}
      {tab === 'promos' ? <PromosTab token={token} pushToast={pushToast} /> : null}
      {tab === 'users' ? <UsersTab token={token} pushToast={pushToast} /> : null}
      {tab === 'transactions' ? <TransactionsTab token={token} /> : null}
    </div>
  );
}

function StatsTab({ token }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    request('/api/admin/stats', { token }).then(setStats).catch(() => null);
  }, [token]);

  if (!stats) return <GlassCard>Загрузка…</GlassCard>;

  return (
    <div className="admin-grid">
      <Metric title="Пользователи" value={stats.totalUsers} />
      <Metric title="Монеты в обороте" value={formatCoins(stats.totalBalance)} />
      <Metric title="Ставок всего" value={formatCoins(stats.totalWagered)} />
      <Metric title="Промокодов" value={stats.promoCount} />
      <Metric title="Активных игр" value={stats.activeGames} />
      <GlassCard className="admin-table-card">
        <div className="section__head"><h2>Недавние регистрации</h2></div>
        <div className="mini-list">
          {stats.recentSignups.map((user) => (
            <div key={user.id} className="history-row">
              <span>#{user.id} {user.first_name || user.username || 'Игрок'}</span>
              <span>{formatCoins(user.balance)}</span>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

function PromosTab({ token, pushToast }) {
  const [promos, setPromos] = useState([]);
  const [form, setForm] = useState({ code: '', amount: '', max_uses: 0 });

  const load = () => request('/api/admin/promos', { token }).then(setPromos).catch(() => null);
  useEffect(() => { load(); }, [token]);

  const create = async () => {
    try {
      await request('/api/admin/promos', { method: 'POST', token, body: { ...form, amount: Number(form.amount), max_uses: Number(form.max_uses) } });
      pushToast('Промокод создан', 'success');
      setForm({ code: '', amount: '', max_uses: 0 });
      load();
    } catch (error) {
      pushToast(error.message, 'error');
    }
  };

  const toggle = async (id) => {
    await request(`/api/admin/promos/${id}`, { method: 'PATCH', token });
    load();
  };

  const remove = async (id) => {
    await request(`/api/admin/promos/${id}`, { method: 'DELETE', token });
    load();
  };

  return (
    <div className="stack-lg">
      <GlassCard className="admin-form">
        <div className="grid-form">
          <label className="input-group"><span>Код</span><input value={form.code} onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))} placeholder="AUTO-CODE" /></label>
          <label className="input-group"><span>Сумма</span><input value={form.amount} onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))} placeholder="1000" /></label>
          <label className="input-group"><span>Макс. использований</span><input value={form.max_uses} onChange={(e) => setForm((prev) => ({ ...prev, max_uses: e.target.value }))} placeholder="0" /></label>
        </div>
        <Button onClick={create}>Создать промокод</Button>
      </GlassCard>
      <div className="mini-list">
        {promos.map((promo) => (
          <GlassCard key={promo.id} className="history-row admin-row">
            <div>
              <div className="row-title">
                <strong>{promo.code}</strong>
                <button className="chip-button" onClick={() => navigator.clipboard.writeText(promo.code)}>Копировать</button>
              </div>
              <div className="muted">{formatCoins(promo.amount)} · использовано {promo.uses}/{promo.max_uses || '∞'} · {promo.is_active ? 'активен' : 'выключен'}</div>
            </div>
            <div className="row-actions">
              <Button variant="ghost" onClick={() => toggle(promo.id)}>{promo.is_active ? 'Выключить' : 'Включить'}</Button>
              <Button variant="ghost" onClick={() => remove(promo.id)}>Удалить</Button>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

function UsersTab({ token, pushToast }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [adjusting, setAdjusting] = useState(null);

  const load = () => request(`/api/admin/users?q=${encodeURIComponent(query)}`, { token }).then(setUsers).catch(() => null);
  useEffect(() => { load(); }, [token, query]);

  return (
    <div className="stack-lg">
      <GlassCard className="admin-form">
        <label className="input-group"><span>Поиск</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ID, username, имя" /></label>
      </GlassCard>
      <div className="mini-list">
        {users.map((user) => (
          <GlassCard key={user.id} className="history-row admin-row">
            <div>
              <strong>#{user.id} {user.first_name || user.username || 'Игрок'}</strong>
              <div className="muted">Баланс {formatCoins(user.balance)} · игр {user.games_count} · последнее действие {formatDateTime(user.last_seen)}</div>
            </div>
            <BalanceAdjuster
              open={adjusting === user.id}
              onOpen={() => setAdjusting(user.id)}
              onClose={() => setAdjusting(null)}
              token={token}
              userId={user.id}
              pushToast={pushToast}
              onSaved={load}
            />
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

function BalanceAdjuster({ open, onOpen, onClose, token, userId, pushToast, onSaved }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const submit = async () => {
    try {
      await request(`/api/admin/users/${userId}/adjust`, { method: 'POST', token, body: { amount: Number(amount), reason } });
      pushToast('Баланс обновлён', 'success');
      onClose();
      onSaved?.();
    } catch (error) {
      pushToast(error.message, 'error');
    }
  };

  return (
    <>
      <Button variant="ghost" onClick={onOpen}>Начислить/списать</Button>
      <Modal open={open} onClose={onClose} title={`Коррекция пользователя #${userId}`} footer={<Button onClick={submit}>Применить</Button>}>
        <div className="stack">
          <label className="input-group"><span>Сумма</span><input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100 / -100" /></label>
          <label className="input-group"><span>Причина</span><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Бонус" /></label>
        </div>
      </Modal>
    </>
  );
}

function TransactionsTab({ token }) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ rows: [], limit: 20, offset: 0 });

  useEffect(() => {
    request(`/api/admin/transactions?limit=20&offset=${page * 20}`, { token }).then(setData).catch(() => null);
  }, [token, page]);

  return (
    <div className="stack-lg">
      <div className="mini-list">
        {data.rows.map((row) => (
          <GlassCard key={row.id} className="history-row">
            <div>
              <strong>#{row.id} {row.username || row.first_name || 'Игрок'}</strong>
              <div className="muted">{row.type} · {formatDateTime(row.created_at)}</div>
            </div>
            <div className={row.amount >= 0 ? 'amount-positive' : 'amount-negative'}>{row.amount >= 0 ? '+' : ''}{formatCoins(row.amount)}</div>
          </GlassCard>
        ))}
      </div>
      <div className="pager">
        <Button variant="ghost" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Назад</Button>
        <Button variant="ghost" disabled={data.rows.length < 20} onClick={() => setPage((value) => value + 1)}>Вперёд</Button>
      </div>
    </div>
  );
}

function Metric({ title, value }) {
  return (
    <GlassCard className="metric-card">
      <div className="muted metric-card__label">{title}</div>
      <div className="metric-card__value">{value}</div>
    </GlassCard>
  );
}
