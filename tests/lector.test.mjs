import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { access } from 'node:fs/promises';
import { createWorker } from 'tesseract.js';
import { readLabel } from '../web/domain.js';

test('El modelo español local distingue el producto de la marca y del peso en tres etiquetas PNG', async () => {
  await access('dist/lector/spa.traineddata');
  const worker = await createWorker('spa', 1, {
    langPath: resolve('dist/lector'),
    cacheMethod: 'none',
    gzip: false,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '300' });
    const recognize = async (file) => {
      const { data } = await worker.recognize('tests/' + file + '.png', {}, { text: true, tsv: true });
      return readLabel(data.text, data.tsv);
    };
    const milk = await recognize('leche-desnatada');
    assert.deepEqual(
      [milk.name, milk.brand, milk.pack, milk.price],
      ['Leche desnatada', 'Hacendado', '1 l', 97],
    );
    assert.ok(milk.choices[0].box);
    assert.equal((await recognize('atun')).name, 'Atún claro en aceite de oliva');
    const label = await recognize('etiqueta');
    assert.deepEqual([label.name, label.pack, label.price], ['Pan integral', '750 g', 225]);
  } finally {
    await worker.terminate();
  }
});
