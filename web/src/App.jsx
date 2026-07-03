import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import ToastViewport from './components/ToastViewport';
import Modal from './components/Modal';
import Button from './components/Button';
import LobbyScreen from './screens/LobbyScreen';
import RouletteScreen from './screens/RouletteScreen';
import DiceScreen from './screens/DiceScreen';
import HoneycombScreen from './screens/HoneycombScreen';
import WalletScreen from './screens/WalletScreen';
import AdminScreen from './screens/AdminScreen';
import DevLoginScreen from './screens/DevLoginScreen';

function PromoModal() {
  const { promoModalOpen, closePromoModal, redeemPromo } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!promoModalOpen) {
      setCode('');
      setBusy(false);
    }
  }, [promoModalOpen]);

  const submit = async (event) => {
    event.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    try {
      await redeemPromo(code.trim());
      closePromoModal();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={promoModalOpen}
      onClose={closePromoModal}
      title="Активировать промокод / Пополнить"
      footer={<Button type="submit" form="promo-form" disabled={busy}>{busy ? 'Активируем…' : 'Активировать'}</Button>}
    >
      <form id="promo-form" onSubmit={submit} className="stack">
        <div className="promo-note">
          <div>
            <div className="eyebrow">Быстрое пополнение</div>
            <div className="muted">Введите промокод и моментально получите монеты на баланс.</div>
          </div>
        </div>
        <label className="input-group">
          <span>Промокод</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Введите код" autoComplete="off" />
        </label>
      </form>
    </Modal>
  );
}

function Shell() {
  const { loading, authMode, screen, user } = useApp();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-orb" />
        <div className="eyebrow">TG Arena</div>
        <h1>Загрузка…</h1>
      </div>
    );
  }

  if (authMode === 'dev') {
    return <DevLoginScreen />;
  }

  if (authMode === 'unsupported' && !user) {
    return (
      <div className="loading-screen">
        <div className="loading-orb" />
        <h1>Откройте приложение в Telegram</h1>
        <p className="muted">Для браузера доступен DEV_MODE.</p>
      </div>
    );
  }

  const screens = {
    lobby: <LobbyScreen />,
    roulette: <RouletteScreen />,
    dice: <DiceScreen />,
    honeycomb: <HoneycombScreen />,
    wallet: <WalletScreen />,
    admin: <AdminScreen />,
  };

  return (
    <div className="app-shell">
      <div className="app-background" />
      <TopBar />
      <main className="app-main">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            className="screen-frame"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            {screens[screen] || screens.lobby}
          </motion.div>
        </AnimatePresence>
      </main>
      <BottomNav />
      <PromoModal />
      <ToastViewport />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
