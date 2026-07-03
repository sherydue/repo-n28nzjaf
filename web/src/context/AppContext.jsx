import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { request } from '../lib/api';
import { initializeTelegram, getTelegramWebApp, triggerHaptic } from '../lib/telegram';

const AppContext = createContext(null);

const defaultState = {
  config: null,
  user: null,
  token: localStorage.getItem('tg_arena_token') || '',
  wallet: { balance: 0, transactions: [] },
  loading: true,
  authMode: 'telegram',
  devMode: false,
  screen: 'lobby',
  promoModalOpen: false,
  toasts: [],
};

export function AppProvider({ children }) {
  const [state, setState] = useState(defaultState);

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      try {
        const config = await request('/api/config');
        if (!mounted) return;
        setState((prev) => ({ ...prev, config, devMode: config.devMode }));

        const webApp = initializeTelegram();
        const initData = webApp?.initData || '';
        const storedToken = localStorage.getItem('tg_arena_token') || '';

        if (storedToken) {
          await resumeSession(storedToken);
          if (!mounted) return;
          setState((prev) => ({ ...prev, loading: false, authMode: 'app' }));
          return;
        }

        if (initData) {
          await authenticateTelegram(initData);
        } else if (config.devMode) {
          setState((prev) => ({ ...prev, loading: false, authMode: 'dev' }));
        } else {
          setState((prev) => ({ ...prev, loading: false, authMode: 'unsupported' }));
        }
      } catch (error) {
        setState((prev) => ({ ...prev, loading: false, authMode: 'unsupported', toasts: [...prev.toasts, toastMessage(error.message || 'Ошибка запуска')] }));
      }
    };

    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const setPatch = (patch) => setState((prev) => ({ ...prev, ...patch }));

  const toastMessage = (message, kind = 'info') => ({ id: crypto.randomUUID(), message, kind });

  const pushToast = (message, kind = 'info') => {
    const item = toastMessage(message, kind);
    setState((prev) => ({ ...prev, toasts: [...prev.toasts, item] }));
    window.setTimeout(() => {
      setState((prev) => ({ ...prev, toasts: prev.toasts.filter((toast) => toast.id !== item.id) }));
    }, 3200);
    return item.id;
  };

  const authenticateTelegram = async (initData) => {
    const result = await request('/api/auth/telegram', { method: 'POST', body: { initData } });
    localStorage.setItem('tg_arena_token', result.token);
    setState((prev) => ({ ...prev, user: result.user, token: result.token, authMode: 'app', loading: false }));
    await refreshWallet(result.token);
    return result.user;
  };

  const authenticateDev = async (payload) => {
    const result = await request('/api/auth/dev', { method: 'POST', body: payload });
    localStorage.setItem('tg_arena_token', result.token);
    setState((prev) => ({ ...prev, user: result.user, token: result.token, authMode: 'app', loading: false }));
    await refreshWallet(result.token);
    return result.user;
  };

  const resumeSession = async (token) => {
    try {
      const wallet = await request('/api/wallet', { token });
      const tokenPayload = parseJwt(token);
      const user = tokenPayload
        ? {
            id: Number(tokenPayload.sub),
            first_name: tokenPayload.first_name || tokenPayload.name || 'Игрок',
            username: tokenPayload.username || '',
            is_admin: Boolean(tokenPayload.is_admin),
          }
        : null;
      setState((prev) => ({ ...prev, token, wallet, user: user || prev.user }));
      return wallet;
    } catch {
      localStorage.removeItem('tg_arena_token');
      setState((prev) => ({ ...prev, token: '', user: null }));
      throw new Error('Сессия устарела');
    }
  };

  const parseJwt = (token) => {
    try {
      const [, payload] = token.split('.');
      const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
      const json = decodeURIComponent(
        binary
          .split('')
          .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
          .join(''),
      );
      return JSON.parse(json);
    } catch {
      return null;
    }
  };

  const refreshWallet = async (tokenOverride) => {
    const token = tokenOverride || state.token;
    if (!token) return null;
    const wallet = await request('/api/wallet', { token });
    setState((prev) => ({ ...prev, wallet }));
    return wallet;
  };

  const redeemPromo = async (code) => {
    const result = await request('/api/wallet/redeem', { method: 'POST', token: state.token, body: { code } });
    triggerHaptic('success');
    await refreshWallet();
    pushToast(`Баланс пополнен на ${result.amount} монет`, 'success');
    return result;
  };

  const setUser = (user) => setState((prev) => ({ ...prev, user }));
  const setWallet = (wallet) => setState((prev) => ({ ...prev, wallet }));
  const setScreen = (screen) => setState((prev) => ({ ...prev, screen }));
  const openPromoModal = () => setState((prev) => ({ ...prev, promoModalOpen: true }));
  const closePromoModal = () => setState((prev) => ({ ...prev, promoModalOpen: false }));

  const value = useMemo(
    () => ({
      ...state,
      setPatch,
      setUser,
      setWallet,
      setScreen,
      openPromoModal,
      closePromoModal,
      pushToast,
      redeemPromo,
      authenticateDev,
      authenticateTelegram,
      refreshWallet,
      resumeSession,
      telegram: getTelegramWebApp(),
      replaceUserAndWallet: (nextUser, nextWallet) => {
        if (nextUser) setUser(nextUser);
        if (nextWallet) setWallet(nextWallet);
      },
    }),
    [state],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
};
