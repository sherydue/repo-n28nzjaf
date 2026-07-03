export const formatCoins = (value) => new Intl.NumberFormat('ru-RU').format(Number(value || 0));

export const formatTime = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value));
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
};

export const initials = (user) => {
  const source = String(user?.first_name || user?.username || '?').trim();
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
};

export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const transactionLabel = (type) => {
  const map = {
    promo: 'Промокод',
    dice_bet: 'Ставка в Кости',
    dice_win: 'Выигрыш в Кости',
    roulette_bet: 'Ставка в Рулетку',
    roulette_win: 'Выигрыш в Рулетку',
    roulette_refund: 'Возврат Рулетки',
    honeycomb_bet: 'Ставка в Соты',
    honeycomb_win: 'Выигрыш в Соты',
    admin_adjust: 'Коррекция',
  };
  return map[type] || 'Операция';
};
