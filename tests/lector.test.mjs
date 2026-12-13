import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { access } from 'node:fs/promises';
import { createWorker } from 'tesseract.js';
import { readLabel } from '../web/domain.js';

test('Reconocimiento real de una etiqueta simulada en PNG con el modelo español local', async () => {
  await access('dist/lector/spa.traineddata');
  const worker = await createWorker('spa', 1, {
    langPath: resolve('dist/lector'),
    cacheMethod: 'none',
    gzip: false,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '300' });
    const { data } = await worker.recognize('tests/etiqueta.png');
    const label = readLabel(data.text);
    assert.deepEqual([label.name, label.pack, label.price], ['Pan integral', '750 g', 225]);
  } finally {
    await worker.terminate();
  }
});
