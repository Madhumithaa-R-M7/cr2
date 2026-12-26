export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestWicketNotifications() {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showWicketNotification(ball, matchTitle = 'Krikbuzz Live') {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    new Notification(`WICKET! ${matchTitle}`, {
      body: `${ball.dismissedPlayer || ball.batter} out (${ball.wicketType || 'wicket'}) b ${ball.bowler} • Over ${ball.displayOver}`,
      icon: '/icon.svg',
      tag: `wicket-${ball.matchId}-${ball.seq}`,
    });
  } catch {
    // Ignore notification errors in restricted contexts
  }
}
