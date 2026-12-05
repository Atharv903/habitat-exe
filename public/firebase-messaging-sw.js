// Background push worker for Firebase Cloud Messaging (no hardcoded API keys)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'HABITAT.EXE', body: event.data.text() } };
  }
  const title = payload.notification?.title || 'HABITAT.EXE Reminder';
  const body = payload.notification?.body || 'A scheduled habit is waiting.';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow('/');
    })
  );
});
