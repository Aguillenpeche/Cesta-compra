import { readLabel, fold } from './domain.js';

let engine,
  checking = false,
  currentProgress = () => {},
  idleTimer;
function reset() {
  const previous = engine;
  engine = null;
  previous?.then((w) => w.terminate()).catch(() => {});
}
function start(onProgress) {
  currentProgress = onProgress;
  clearTimeout(idleTimer);
  if (!engine) {
    const base = new URL('./lector/', import.meta.url).href;
    engine = import('./lector/tesseract.esm.min.js').then(({ default: Tesseract }) =>
      Tesseract.createWorker('spa', 1, {
        workerPath: base + 'worker.min.js',
        workerBlobURL: false,
        corePath: base + 'tesseract-core-lstm.wasm.js',
        langPath: base.replace(/\/$/, ''),
        cacheMethod: 'none',
        gzip: false,
        logger: (m) => {
          if (m.status === 'recognizing text')
            currentProgress(
              checking ? 'Comprobando el nombre…' : 'Leyendo la etiqueta…',
              Math.round(checking ? 67 + 33 * m.progress : 25 + 42 * m.progress),
            );
          else if (m.status === 'loading language traineddata')
            currentProgress('Cargando el lector en español…', 20);
        },
        errorHandler: () => {},
      }),
    );
  }
  return engine;
}
export async function picture(file) {
  if (!file || file.size > 35 * 1024 * 1024) throw Error('Usa una foto de menos de 35 MB.');
  const url = URL.createObjectURL(file);
  const photo = new Image();
  try {
    await new Promise((ok, fail) => {
      photo.onload = ok;
      photo.onerror = () => fail(Error('No se pudo abrir la imagen. Prueba con una foto JPG o PNG.'));
      photo.src = url;
    });
    const ratio = Math.min(2, 1750 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(photo.naturalWidth * ratio);
    canvas.height = Math.round(photo.naturalHeight * ratio);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function contrast(photo) {
  const copy = document.createElement('canvas');
  copy.width = photo.width;
  copy.height = photo.height;
  const ctx = copy.getContext('2d', { alpha: false });
  ctx.drawImage(photo, 0, 0);
  const raster = ctx.getImageData(0, 0, copy.width, copy.height);
  const pixels = raster.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const l = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    pixels[i] = pixels[i + 1] = pixels[i + 2] = (l - 120) * 1.32 + 125;
  }
  ctx.putImageData(raster, 0, 0);
  return copy;
}
export function stopReading() {
  currentProgress = () => {};
  clearTimeout(idleTimer);
  reset();
}
// Solo se combinan lecturas del mismo encuadre. Una segunda lectura no
// debe borrar un nombre fiable ni resolver dos precios distintos al azar.
export function mergeReadings(first, second) {
  const unique = new Map();
  for (const opt of [...first.choices, ...second.choices]) {
    const key = fold(opt.name);
    const prev = unique.get(key);
    const best = prev && prev.score >= opt.score ? prev : opt;
    unique.set(key, { ...best, score: best.score + (prev ? 5 : 0) });
  }
  const choices = [...unique.values()].sort((a, b) => b.score - a.score).slice(0, 5);
  const promo = first.promo || second.promo;
  const brand = first.brand || second.brand;
  const mismatch = first.mismatch || second.mismatch;
  // Si en una pasada solo se detectó €/kg, se da prioridad al precio del envase de la otra.
  const readings = [first, second];
  const packaged = readings.filter((r) => !r.perUnit);
  const pack = packaged.find((r) => r.pack)?.pack;
  const usePackage = !!pack || packaged.some((r) => r.prices.length);
  const prices = [...new Set((usePackage ? packaged : readings).flatMap((r) => r.prices))];
  const perUnit = !usePackage && readings.some((r) => r.perUnit);
  return {
    name: choices[0]?.name || '',
    choices,
    brand,
    mismatch,
    perUnit,
    prices,
    promo,
    pack: pack || (perUnit ? first.pack || second.pack : ''),
    price: prices.length === 1 && !promo && !mismatch ? prices[0] : null,
    text: first.text.trim() === second.text.trim() ? first.text : first.text + '\n' + second.text,
  };
}

export function needsReview(result) {
  const [best, next] = result.choices;
  return !best || best.confidence < 78 || best.score < 38 || (next && best.score - next.score <= 6);
}

export async function recognizeLabel(worker, photo, nameOnly = false, active = () => true) {
  const read = async (image, mode) => {
    await worker.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: '300' });
    const { data } = await worker.recognize(image, {}, { text: true, tsv: true });
    return { ...readLabel(data.text, data.tsv), text: data.text };
  };
  const first = await read(contrast(photo), nameOnly ? '6' : '11');
  if (
    !active() ||
    !(needsReview(first) || (!nameOnly && (!first.prices.length || !first.pack || first.mismatch)))
  )
    return first;
  // El contraste fuerte puede perder letras finas. El segundo intento usa la imagen sin filtro.
  currentProgress('Comprobando el nombre…', 67);
  checking = true;
  const second = await read(photo, nameOnly ? '11' : '6');
  return mergeReadings(first, second);
}

export async function scan(photo, progress, nameOnly = false) {
  progress('Preparando el lector…', 5);
  checking = false;
  const active = start(progress);
  let timeout;
  try {
    const read = active.then((worker) => recognizeLabel(worker, photo, nameOnly, () => engine === active));
    return await Promise.race([
      read,
      new Promise((_, fail) => (timeout = setTimeout(() => fail(Error('Tiempo agotado')), 47000))),
    ]);
  } catch (err) {
    if (engine === active) reset();
    throw err;
  } finally {
    clearTimeout(timeout);
    if (engine === active) idleTimer = setTimeout(reset, 1000 * 90);
  }
}
// La etiqueta de muestra recorre el mismo proceso de lectura que una foto.
export function exampleLabel() {
  const c = document.createElement('canvas');
  c.width = 1050;
  c.height = 460;
  const p = c.getContext('2d');
  p.fillStyle = 'white';
  p.fillRect(0, 0, 1050, 460);
  p.fillStyle = '#121714';
  p.font = 'bold 54px Arial, sans-serif';
  p.fillText('ARROZ REDONDO 500 G', 48, 85);
  p.fillRect(48, 120, 950, 5);
  p.font = 'bold 158px Arial, sans-serif';
  p.fillText('1,29 €', 47, 300);
  p.font = '40px Arial, sans-serif';
  p.fillText('2,58 €/kg', 55, 400);
  return c;
}
