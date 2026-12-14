/**
 * Service worker de la app: solo muestra los avisos al celular y abre lo que avisan. No guarda páginas ni datos.
 * Lo que recibe es PushPayload (src/lib/push.ts).
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // * Sin datos legibles igual se muestra algo: el navegador exige un aviso por cada envío.
  }
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Tienes un aviso nuevo", {
      body: data.body,
      icon: "/icon",
      badge: data.badge,
      tag: data.id,
      data: { url: data.url ?? "/notificaciones" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // ! Solo direcciones de la propia app.
  const url = new URL(event.notification.data?.url ?? "/notificaciones", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (open) {
        try {
          await open.focus();
          if (await open.navigate(url.href)) return;
        } catch {
          // * Algunos navegadores no dejan navegar una ventana abierta: se abre otra.
        }
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
