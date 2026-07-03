import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import { useApp } from '../context/AppContext';
import { formatCoins, formatDateTime } from '../lib/format';

export default function WalletScreen() {
  const { wallet, openPromoModal } = useApp();

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero">
        <div className="eyebrow">Кошелёк</div>
        <h1>{formatCoins(wallet?.balance || 0)} монет</h1>
        <p className="muted">Один баланс для всех игр. Активация промокодов, история операций и прозрачное движение средств.</p>
        <Button onClick={openPromoModal}>Активировать промокод</Button>
      </GlassCard>

      <GlassCard className="section-card">
        <div className="section__head"><h2>История транзакций</h2></div>
        <div className="transaction-list">
          {(wallet?.transactions || []).length ? wallet.transactions.map((row) => (
            <div key={row.id} className={`tx-row tx-${row.amount >= 0 ? 'plus' : 'minus'}`}>
              <div className="tx-row__icon">{transactionIcon(row.type)}</div>
              <div className="tx-row__meta">
                <div className="tx-row__title">{transactionTitle(row.type)}</div>
                <div className="muted">{formatDateTime(row.created_at)}</div>
              </div>
              <div className={`tx-row__amount ${row.amount >= 0 ? 'amount-positive' : 'amount-negative'}`}>
                {row.amount >= 0 ? '+' : ''}{formatCoins(row.amount)}
              </div>
            </div>
          )) : <div className="muted">Операций пока нет.</div>}
        </div>
      </GlassCard>
    </div>
  );
}

function transactionIcon(type) {
  const map = { promo: '⟡', dice_bet: '⚂', dice_win: '★', roulette_bet: '◎', roulette_win: '✦', honeycomb_bet: '⬢', honeycomb_win: '⟢', admin_adjust: '⚙' };
  return map[type] || '•';
}

function transactionTitle(type) {
  const map = {
    promo: 'Промокод',
    dice_bet: 'Ставка в Кости',
    dice_win: 'Выигрыш в Кости',
    roulette_bet: 'Ставка в Рулетку',
    roulette_win: 'Выигрыш в Рулетку',
    honeycomb_bet: 'Ставка в Соты',
    honeycomb_win: 'Выигрыш в Соты',
    admin_adjust: 'Коррекция',
  };
  return map[type] || type;
}
