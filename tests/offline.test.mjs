import { configurarGestos } from '../web/gestos.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const base = new URL('../dist/', import.meta.url);
const built = existsSync(new URL('sw.js', base));
test('En iPhone la cabecera es opaca y respeta el espacio de la barra de estado', { skip: !built }, () => {
  const html = readFileSync(new URL('index.html', base), 'utf8');
  const css = readFileSync(new URL('style.css', base), 'utf8');
  const meta = html.match(/<meta\b[^>]*name="apple-mobile-web-app-status-bar-style"[^>]*>/gi) || [];
  assert.equal(meta.length, 1);
  assert.match(meta[0], /content="default"/);
  assert.match(html, /viewport-fit=cover/);
  const header = [...css.matchAll(/(?:^|\n)\s*\.site\s*\{([^}]*)\}/g)].map((m) => m[1]).join(' ');
  assert.match(header, /background-color:\s*var\(--paper\)/);
  assert.match(header, /position:\s*fixed/);
  assert.match(header, /padding-top:\s*var\(--header-inset\)/);
  assert.doesNotMatch(header, /(?:filter|mask-image|opacity)\s*:/);
  assert.match(css, /padding-top:\s*var\(--header-height\)/);
});

test(
  'Los iconos de instalación y la ruta de inicio son válidos en un subdirectorio',
  { skip: !built },
  () => {
    const manifest = JSON.parse(readFileSync(new URL('app.webmanifest', base), 'utf8'));
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, './');
    for (const size of [192, 512]) {
      const item = manifest.icons.find((icon) => icon.sizes === size + 'x' + size);
      const bytes = readFileSync(new URL(item.src, base));
      assert.equal(bytes.readUInt32BE(16), size);
      assert.equal(bytes.readUInt32BE(20), size);
    }
  },
);
test(
  'Simula el primer arranque, la descarga y una recarga sin red en una subcarpeta',
  { skip: !built },
  async () => {
    const root = 'https://tienda.example/Cesta-compra/';
    const events = {},
      storage = new Map();
    let online = true,
      requests = 0;
    const env = {
      URL,
      self: {
        registration: { scope: root },
        clients: { claim: async () => {} },
        addEventListener: (name, f) => (events[name] = f),
      },
      caches: {
        keys: async () => Array.from(storage.keys()),
        delete: async (k) => storage.delete(k),
        open: async (name) => {
          if (!storage.has(name)) storage.set(name, new Map());
          const entries = storage.get(name);
          return {
            match: async (url) => entries.get(url)?.clone(),
            put: async (url, r) => entries.set(url, r),
          };
        },
      },
      fetch: async (input) => {
        requests++;
        if (!online) throw Error('Sin red');
        const url = typeof input === 'string' ? input : input.url;
        if (!url.startsWith(root)) throw Error('Solicitud externa');
        if (url === root + 'index.html') return Response.redirect(root, 308);
        const file = new URL(url.slice(root.length) || 'index.html', base);
        return new Response(readFileSync(file));
      },
    };
    vm.runInNewContext(readFileSync(new URL('sw.js', base), 'utf8'), env);
    function send(type, extra = {}) {
      let pending;
      events[type]({ waitUntil: (p) => (pending = p), respondWith: (p) => (pending = p), ...extra });
      return pending;
    }
    async function message(data) {
      let response;
      await send('message', { data, ports: [{ postMessage: (r) => (response = r) }] });
      return response;
    }
    await send('install');
    await send('activate');
    assert.equal((await message('status')).app, true);
    assert.equal((await message('status')).ocr, false);
    assert.equal((await message('prepare')).ocr, true);
    const initial = requests;
    online = false;
    for (const resource of [
      '',
      'app.js',
      'nombres.js',
      'recorte.js',
      'gestos.js',
      'scanner.js',
      'style.css',
      'lector/tesseract-core-lstm.wasm.js',
      'lector/spa.traineddata',
    ]) {
      const resp = await send('fetch', { request: new Request(root + resource) });
      const bytes = Buffer.from(await resp.arrayBuffer());
      assert.equal(bytes.length, readFileSync(new URL(resource || 'index.html', base)).length);
    }
    assert.equal(requests, initial);
    assert.equal(send('fetch', { request: new Request(root + 'privado') }), undefined);
    assert.equal(send('fetch', { request: new Request('https://otro.example/app.js') }), undefined);
  },
);

test('El gesto de pinza no amplía la página y el desplazamiento con un dedo sigue libre', () => {
  const eventos = new EventTarget();
  configurarGestos(eventos);
  function permitido(tipo, dedos, cancelable = true) {
    const evento = new Event(tipo, { cancelable });
    if (dedos !== undefined) evento.touches = Array(dedos).fill({});
    return eventos.dispatchEvent(evento);
  }
  for (const tipo of ['touchstart', 'touchmove']) {
    assert.equal(permitido(tipo, 1), true);
    assert.equal(permitido(tipo, 2), false);
    assert.equal(permitido(tipo, 3), false);
    assert.equal(permitido(tipo, 1), true);
    assert.equal(permitido(tipo, 2, false), true);
  }
  for (const tipo of ['gesturestart', 'gesturechange'])
    assert.equal(permitido(tipo), false);
  for (const tipo of [
    'touchend', 'touchcancel', 'click', 'pointermove', 'wheel', 'keydown',
  ]) assert.equal(permitido(tipo), true);
});

test('El texto de lectura no se selecciona y los campos de escritura se pueden editar', () => {
  function sePuedeSeleccionar(tagName, nodoTexto = false) {
    const elemento = new EventTarget();
    elemento.tagName = tagName;
    if (nodoTexto) {
      elemento.nodeType = 3;
      elemento.parentElement = { tagName };
    }
    configurarGestos(elemento);
    return elemento.dispatchEvent(new Event('selectstart', { cancelable: true }));
  }
  for (const etiqueta of ['P', 'SPAN', 'A', 'BUTTON', 'H1', 'LABEL']) {
    assert.equal(sePuedeSeleccionar(etiqueta), false);
    assert.equal(sePuedeSeleccionar(etiqueta, true), false);
  }
  assert.equal(sePuedeSeleccionar('INPUT'), true);
  assert.equal(sePuedeSeleccionar('TEXTAREA', true), true);
});
