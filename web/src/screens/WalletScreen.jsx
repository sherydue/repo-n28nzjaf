import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import { useApp } from '../context/AppContext';
import { formatCoins, formatDateTime, transactionLabel } from '../lib/format';

export default function WalletScreen() {
  const { wallet, openPromoModal } = useApp();

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero">
        <h1>{formatCoins(wallet?.balance || 0)} монет</h1>
        <Button onClick={openPromoModal}>Активировать промокод</Button>
      </GlassCard>

      <GlassCard className="section-card">
        <div className="section__head"><h2>История транзакций</h2></div>
        <div className="transaction-list">
          {(wallet?.transactions || []).length ? wallet.transactions.map((row) => (
            <div key={row.id} className={`tx-row tx-${row.amount >= 0 ? 'plus' : 'minus'}`}>
              <div className="tx-row__icon">{transactionIcon(row.type)}</div>
              <div className="tx-row__meta">
                <div className="tx-row__title">{transactionLabel(row.type)}</div>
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
