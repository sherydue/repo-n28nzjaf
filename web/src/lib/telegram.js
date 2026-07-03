export function getTelegramWebApp() {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp || null;
}

export function initializeTelegram() {
  const webApp = getTelegramWebApp();
  if (!webApp) return null;
  try {
    webApp.ready?.();
    webApp.expand?.();
    if (webApp.setHeaderColor) {
      webApp.setHeaderColor('#090915');
    }
    if (webApp.setBackgroundColor) {
      webApp.setBackgroundColor('#090915');
    }
  } catch {
    // no-op
  }
  return webApp;
}

export function triggerHaptic(type = 'light') {
  const webApp = getTelegramWebApp();
  try {
    webApp?.HapticFeedback?.impactOccurred?.(type);
  } catch {
    // no-op
  }
}
