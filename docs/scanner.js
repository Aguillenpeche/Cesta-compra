import { readLabel } from './domain.js';

let engine,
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
            currentProgress('Leyendo la etiqueta…', Math.round(30 + 70 * m.progress));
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
export async function scan(photo, progress) {
  progress('Preparando el lector…', 5);
  const active = start(progress);
  let timeout;
  try {
    const read = async () => {
      const worker = await active;
      await worker.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '300' });
      const image = contrast(photo);
      const { data } = await worker.recognize(image);
      let result = { ...readLabel(data.text), text: data.text };
      if ((!result.prices.length || !result.name) && engine === active) {
        progress('Comprobando los datos…', 70);
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const other = (await worker.recognize(image)).data;
        const alt = readLabel(other.text);
        if (!result.name) result.name = alt.name;
        if (!result.pack) result.pack = alt.pack;
        if (!result.prices.length) {
          result.prices = alt.prices;
          result.price = alt.price;
        }
        result.promo ||= alt.promo;
        if (result.promo) result.price = null;
        if (other.text.trim() !== data.text.trim()) result.text += '\n' + other.text;
      }
      return result;
    };
    return await Promise.race([
      read(),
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
