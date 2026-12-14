import { configurarGestos } from './gestos.js';

configurarGestos(document);
let installation = null;
const sw = 'serviceWorker' in navigator && window.isSecureContext;
const canRun = sw
  ? navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null)
  : Promise.resolve(null);
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installation = event;
  document.getElementById('install-app')?.removeAttribute('hidden');
});
window.addEventListener('appinstalled', () => {
  installation = null;
  document.getElementById('install-app')?.setAttribute('hidden', '');
});
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
export const hasPrompt = () => !!installation;
export async function promptInstall() {
  if (!installation) return false;
  const event = installation;
  installation = null;
  await event.prompt();
  return (await event.userChoice).outcome === 'accepted';
}
export async function offline(prepare = false) {
  let timeout, port;
  const ask = async () => {
    const registration = await canRun;
    if (!registration?.active) return { error: true };
    const channel = new MessageChannel();
    port = channel.port1;
    return new Promise((resolve) => {
      port.onmessage = (e) => resolve(e.data);
      registration.active.postMessage(prepare ? 'prepare' : 'status', [channel.port2]);
    });
  };
  try {
    return await Promise.race([
      ask(),
      new Promise(
        (resolve) => (timeout = setTimeout(() => resolve({ error: true }), prepare ? 90000 : 10000)),
      ),
    ]);
  } catch {
    return { error: true };
  } finally {
    clearTimeout(timeout);
    port?.close();
  }
}
