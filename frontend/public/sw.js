const NOTIFICATION_ICON = '/icons/icon-192.png';
const REST_TAG = 'rest-timer';
/** Com o app em foco, a notificação silenciosa some depois disso. */
const FOREGROUND_CLOSE_MS = 4000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * I10: todo push vira uma notificação visível. No iOS, push sem notificação
 * conta como violação e, depois de algumas, o Safari revoga a subscription
 * sem erro nenhum. Com o app em foco (o som do app já avisou), ela sai
 * silenciosa e é fechada em seguida.
 */
async function handlePush(data) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const focused = clients.some((c) => c.focused);

  await self.registration.showNotification(data.title, {
    body: data.body,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_ICON,
    tag: REST_TAG,
    renotify: !focused,
    silent: focused,
  });

  if (focused) {
    await wait(FOREGROUND_CLOSE_MS);
    const shown = await self.registration.getNotifications({ tag: REST_TAG });
    shown.forEach((n) => n.close());
  }
}

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data?.json() ?? null;
  } catch {
    data = null;
  }
  event.waitUntil(
    handlePush(
      data && data.title
        ? data
        : { title: 'Descanso encerrado!', body: 'Hora de voltar ao treino 💪' },
    ),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const oldSubscription = event.oldSubscription;
  if (!oldSubscription) return;

  event.waitUntil(
    self.registration.pushManager
      .subscribe(oldSubscription.options)
      .catch(() => {}),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find((c) => 'focus' in c);
        if (existing) return existing.focus();
        return self.clients.openWindow('/');
      }),
  );
});
