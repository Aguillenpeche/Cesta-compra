import { cpSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const out = process.argv[2] === '--pages' ? 'docs' : 'dist';
rmSync(out, { recursive: true, force: true });
cpSync('web', out, { recursive: true });
mkdirSync(out + '/lector', { recursive: true });
const copy = (from, to) => cpSync('node_modules/' + from, out + '/' + to);
for (const name of [
  'tesseract.esm.min.js',
  'worker.min.js',
  'worker.min.js.LICENSE.txt',
  'tesseract.min.js.LICENSE.txt',
])
  copy('tesseract.js/dist/' + name, 'lector/' + name);
copy('tesseract.js-core/tesseract-core-lstm.wasm.js', 'lector/tesseract-core-lstm.wasm.js');
writeFileSync(
  out + '/lector/spa.traineddata',
  gunzipSync(readFileSync('node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz')),
);
copy('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', 'manrope.woff2');
const icons =
  'list-checks tags store circle-help smartphone wifi-off settings settings-2 camera pencil plus scan-line shopping-basket image share-2 check list-plus chevron-down chevron-right chevron-left check-check circle-check search tag clock calendar-days triangle-alert x trash-2 minus arrow-up-down circle-plus wallet badge-euro shopping-cart clipboard-list notebook-pen boxes package milk cup-soda egg croissant apple wheat beef carrot fish banana coffee bean drumstick salad cooking-pot popcorn pizza cookie candy leaf cherry ice-cream-cone package-open milk-off package-plus lock-keyhole shield-check download upload file-json book-open lightbulb list-restart flask-conical eye-off eye scan-text receipt-text copy archive-restore rotate-ccw ellipsis-vertical history trending-down map-pin info file-down archive utensils circle-x square-pen'.split(
    ' ',
  );
const symbols = icons
  .map((name) => {
    const file = 'node_modules/lucide-static/icons/' + name + '.svg';
    if (!existsSync(file)) {
      console.log('Icono ausente', name);
      return '';
    }
    return (
      '<symbol id="' +
      name +
      '" viewBox="0 0 24 24">' +
      readFileSync(file, 'utf8')
        .split(/<svg[^>]*>/)[1]
        .split('</svg>')[0] +
      '</symbol>'
    );
  })
  .join('');
writeFileSync(out + '/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + symbols + '</svg>');
let licenses =
  'Cesta Clara · Componentes de terceros\n\nTesseract.js incluye el modelo para español de Tesseract (tessdata, Apache-2.0), distribuido con @tesseract.js-data/spa, paquete MIT de Balearica y colaboradores.\n';
for (const path of [
  'tesseract.js/LICENSE.md',
  'tesseract.js-core/LICENSE',
  'lucide-static/LICENSE',
  '@fontsource-variable/manrope/LICENSE',
  'idb-keyval/LICENCE',
  'zlibjs/LICENSE',
]) {
  const file = 'node_modules/' + path;
  if (existsSync(file)) licenses += '\n\n' + path + '\n' + readFileSync(file, 'utf8');
}
writeFileSync(out + '/licencias.txt', licenses);
writeFileSync(out + '/.nojekyll', '');

import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
function signature(dir, files) {
  const hash = createHash('sha256');
  for (const f of files.sort()) hash.update(f).update(readFileSync(dir + '/' + f));
  return hash.digest('hex').slice(0, 16);
}
const shellHash = signature(
  out,
  readdirSync(out).filter((f) => f !== 'lector'),
);
const ocrHash = signature(out + '/lector', readdirSync(out + '/lector'));
writeFileSync(
  out + '/sw.js',
  readFileSync(out + '/sw.js', 'utf8')
    .replace('__SHELL_HASH__', shellHash)
    .replace('__READER_HASH__', ocrHash),
);
