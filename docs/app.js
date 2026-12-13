import { isInstalled, hasPrompt, promptInstall, offline } from './pwa.js';
import {
  fold,
  clean,
  money,
  cents,
  displayDate,
  today,
  stale,
  productKey,
  byUnit,
  recent,
  record,
  listPlan,
  shoppingText,
  id,
  empty,
  demoState,
} from './domain.js';
import { esc, icon, button, circle, info, blank, options, market, food } from './ui.js';
import { initialRegion, selectName } from './recorte.js';
import { picture, scan, stopReading, exampleLabel, needsReview } from './scanner.js';

const $ = (sel) => document.querySelector(sel);
const main = $('#app'),
  modal = $('#modal');
document.querySelectorAll('[data-icon]').forEach((n) => (n.outerHTML = icon(n.dataset.icon)));
const KEY = 'cesta-clara-1:' + new URL('./', location.href).pathname;
const demo = demoState();
let state = empty(),
  stored = true,
  tab = 'lista',
  query = '',
  filter = '',
  shopToOpen = '',
  toastTimer;
let job = 0,
  reading = false,
  nextId = '',
  photo = null,
  editor = null;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = validate(JSON.parse(raw));
} catch {
  stored = false;
}
const lookup = (key, db = state) => db.items.find((x) => x.id === key);
const asCount = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const productTitle = (item) => item.name + (item.pack ? ' · ' + item.pack : '');
const unitText = (it, price) => {
  const u = byUnit(it, price);
  return u ? money(Math.round(u.cost)) + '/' + u.base : '';
};
const tag = (label, cls = '') => `<span class="pill ${cls}">${esc(label)}</span>`;
const listBtn = (text = 'Añadir a mano') => button('manual', text, 'plus', 'button light');
const scanBtn = () => button('scan', 'Escanear etiqueta', 'camera', 'button primary');
const tools = () => `<div class="actions">${scanBtn()}${listBtn()}</div>`;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    stored = true;
  } catch {
    stored = false;
  }
  render();
}
function notify(text) {
  const t = $('#toast');
  clearTimeout(toastTimer);
  t.textContent = text;
  t.classList.add('visible');
  toastTimer = setTimeout(() => t.classList.remove('visible'), 3100);
}
function cancelRead() {
  ++job;
  if (reading) stopReading();
  reading = false;
}
function close() {
  cancelRead();
  photo = null;
  editor = null;
  nextId = '';
  modal.close();
  modal.replaceChildren();
}
function sheet(heading, body) {
  modal.innerHTML = `<header class="sheethead"><h2 id="modal-title">${esc(heading)}</h2>${circle('close', 'Cerrar', 'x')}</header><div class="sheetbody">${body}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector('.sheethead button').focus({ preventScroll: true });
}
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  close();
});
modal.addEventListener('click', (event) => {
  if (event.target === modal) {
    const r = modal.getBoundingClientRect();
    if (
      event.clientY < r.top ||
      event.clientY > r.bottom ||
      event.clientX < r.left ||
      event.clientX > r.right
    )
      close();
  }
});
function page() {
  if (modal.open) close();
  tab = ['precios', 'tiendas'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'lista';
  query = '';
  filter = shopToOpen;
  shopToOpen = '';
  document
    .querySelectorAll('[data-tab]')
    .forEach((a) =>
      a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'),
    );
  document.title = { lista: 'Mi lista', precios: 'Precios', tiendas: 'Tiendas' }[tab] + ' · Cesta Clara';
  render();
  window.scrollTo(0, 0);
}
function render() {
  main.innerHTML =
    (!stored
      ? info(
          'El navegador no ha podido guardar los cambios. Descarga una copia en Ajustes antes de cerrar.',
          'warn',
        )
      : '') + (tab === 'lista' ? home() : tab === 'precios' ? prices() : shops());
}
function home() {
  const showDemo = !state.items.length && !state.hideDemo;
  const db = showDemo ? demo : state;
  const plan = listPlan(db);
  const title = showDemo ? 'Lista de ejemplo' : 'Por supermercado';
  const banner = `<section class="banner">
    <div><h1>Mi lista de la compra</h1>
    <p>Escanea etiquetas y compara los precios que guardes de cada supermercado.</p></div>
    <img alt="" class="basket" src="./basket.svg" width="430" height="280">
    ${tools()}
  </section>`;
  if (!plan.count)
    return (
      banner +
      blank(
        'Tu lista está vacía',
        state.items.length
          ? 'Recupera productos guardados en Precios o añade uno nuevo.'
          : 'Puedes empezar con una etiqueta o apuntar un producto a mano.',
        state.items.length
          ? button('catalog', 'Ver mis precios', 'tags', 'button light')
          : button('demo', 'Ver lista de ejemplo', 'eye', 'button light'),
      )
    );
  const saving = plan.cheapestSingle?.cost - plan.total;
  const recap = `<div class="summary">
    <div class="sleft"><span class="total-label">${plan.missing ? 'Subtotal' : 'Total estimado'}</span><b class="total">${money(plan.total)}</b></div>
    ${saving > 0 ? `<span class="saving">${icon('trending-down', 19)}<span><b>${showDemo ? 'Ahorrarías' : 'Ahorras'} ${money(saving)}</b> frente a comprarlo todo en ${esc(plan.cheapestSingle.shop)}</span></span>` : `<span class="muted">${plan.missing ? asCount(plan.missing, 'producto sin precio', 'productos sin precio') : plan.cheapestSingle && db.shops.length > 1 ? 'Mejor precio registrado por producto' : 'Según los precios que has guardado'}</span>`}
    ${showDemo ? '' : circle('share', 'Compartir lista', 'share-2', '', 'round outline')}
  </div>`;
  return (
    banner +
    `<div class="section-title">
    <div class="title-group"><h2>${title}</h2>${showDemo ? tag('Precios ficticios', 'example') : tag(asCount(plan.count, 'producto', 'productos'))}</div>
    ${showDemo ? button('hide-demo', 'Ocultar', 'eye-off', 'link') : circle('list-menu', 'Opciones de la lista', 'ellipsis-vertical')}
  </div>
  ${showDemo ? '' : recap}
  <section class="stores grid-${Math.min(3, plan.groups.length)}">${plan.groups.map((g) => groupCard(g, db)).join('')}</section>
  ${showDemo ? recap : `<div class="footnote"><span>${icon('check-check', 19)} ${plan.bought} de ${plan.count} en la cesta</span>${plan.bought ? button('remove-bought', 'Quitar comprados', '', 'link') : button('catalog', 'Ver todos los precios', '', 'link')}</div>`}
  ${showDemo ? `<p class="demo-hint">Toca un producto para comparar. El ejemplo se oculta al añadir el primero de tu lista.</p>` : ''}
  <div class="installrow">${button('installation', isInstalled() ? 'Uso sin conexión' : 'Instalar en el móvil', 'smartphone', 'link')}</div>`
  );
}
function groupCard(g, db) {
  return `<article class="card storecard"><div class="storehead">${market(g.shop, db.shops.indexOf(g.shop))}<h3>${esc(g.shop || 'Sin precio')}</h3><b>${g.shop ? money(g.total) : '—'}</b></div>
  ${g.lines
    .map(({ it, price, alternatives }) => {
      const foot = [
        it.qty > 1 ? it.qty + ' × ' + moneyOrUnit(price) : '',
        it.pack,
        price && stale(price.date) ? displayDate(price.date) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="item ${it.bought ? 'bought' : ''}">
    <button class="tick" role="checkbox" aria-label="En la cesta, ${esc(it.name)}" aria-checked="${it.bought}" data-do="tick" data-id="${esc(it.id)}"><span>${icon('check', 15)}</span></button>
    <button class="line" data-do="detail" data-id="${esc(it.id)}">${food(it.name)}<span class="text"><strong>${esc(it.name)}</strong><small>${esc(foot || (!price ? 'Anotar precio' : asCount(alternatives, 'tienda', 'tiendas')))}</small></span><b>${price ? money(price.cents * it.qty) : icon('plus', 18)}</b></button></div>`;
    })
    .join('')}</article>`;
}
const moneyOrUnit = (price) => (price ? money(price.cents) : 'ud');
function prices() {
  return `<section class="section-title page-heading"><div><h1>Mis precios</h1><p>El último precio guardado de cada producto por tienda.</p></div>${tools()}</section>
  <div class="filters"><label class="search">${icon('search')}<input id="query" type="search" value="${esc(query)}" aria-label="Buscar producto" placeholder="Buscar producto"></label>
  <select id="shop-filter" aria-label="Filtrar por supermercado"><option value="">Todas las tiendas</option>${state.shops.map((s) => `<option ${filter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
  <section id="results">${results()}</section>`;
}
function results() {
  const rows = state.items
    .filter(
      (it) =>
        fold(productTitle(it)).includes(fold(query)) && (!filter || it.prices.some((p) => p.shop === filter)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (!rows.length)
    return blank(
      state.items.length ? 'Sin resultados' : 'Aún no has anotado precios',
      state.items.length
        ? 'Busca otro nombre o cambia la tienda.'
        : 'Escanea una etiqueta o añade a mano el primer precio.',
      state.items.length ? button('reset', 'Quitar filtros', '', 'button light') : '',
      'tags',
    );
  return `<div class="card catalog">${rows
    .map((it) => {
      const all = recent(it),
        best = all[0],
        p = filter ? all.find((v) => v.shop === filter) : best;
      return `<div class="item"><button class="line" data-do="detail" data-id="${esc(it.id)}">${food(it.name)}<span class="text">
    <strong>${esc(productTitle(it))}</strong><small>${p ? esc(p.shop + ' · ' + displayDate(p.date)) : 'Pendiente de precio'}${p && stale(p.date) ? ' · Revisar' : ''}</small></span>
    <span class="right"><b>${p ? money(p.cents) : '—'}</b><small>${unitText(it, p)}</small></span></button>
    ${circle('on-list', it.onList ? 'Quitar de la lista' : 'Añadir a la lista', it.onList ? 'check' : 'plus', it.id, it.onList ? 'round active' : 'round outline')}</div>`;
    })
    .join('')}</div>`;
}
function shops() {
  return `<section class="section-title page-heading"><div><h1>Mis tiendas</h1><p>Elige tu tienda actual para las próximas etiquetas.</p></div>${button('add-shop', 'Nueva tienda', 'plus', 'button primary')}</section>
  ${
    !state.shops.length
      ? blank(
          'Añade tu primer supermercado',
          'Puedes distinguir dos tiendas de la misma cadena indicando el barrio o el municipio.',
          '',
          'store',
        )
      : `<div class="stores grid-3">${state.shops
          .map((s, i) => {
            const items = state.items.filter((it) => it.prices.some((p) => p.shop === s));
            const cheapest = items.filter((it) => {
              const a = recent(it);
              return a.length > 1 && a.some((v) => v.shop === s && v.cents === a[0].cents);
            }).length;
            return `<article class="card shop-card"><div class="storehead">${market(s, i)}<h3>${esc(s)}</h3>${circle('edit-shop', 'Editar tienda', 'pencil', i)}</div>
      <p>${asCount(items.length, 'producto', 'productos')} · ${cheapest} con el mejor precio entre varias tiendas</p>
      <div class="shop-actions">${state.preferred === s ? tag('Tienda actual') : button('prefer', 'Elegir tienda', '', 'link', i)}${items.length ? button('see-shop', 'Ver precios', '', 'link', i) : button('erase-shop', 'Eliminar', '', 'link danger', i)}</div></article>`;
          })
          .join('')}</div>`
  }`;
}
function detail(key) {
  const item = lookup(key) || lookup(key, demo);
  if (!item) return;
  const example = !!lookup(key, demo);
  const all = recent(item),
    first = all[0];
  const unit = byUnit(item, first);
  const more = unit
    ? (example ? demo : state).items.filter(
        (other) =>
          other.id !== key &&
          fold(other.name) === fold(item.name) &&
          byUnit(other, recent(other)[0])?.base === unit.base,
      )
    : [];
  const previous = item.prices.filter((p) => !all.includes(p)).sort((a, b) => b.date.localeCompare(a.date));
  const priceLine = (p, old = false) => `<div class="price-row"><div class="grow">
    <strong>${esc(p.shop)}</strong><small>${displayDate(p.date)}${stale(p.date) ? ' · Hace más de 30 días' : ''}</small></div>
    ${!old && all.length > 1 && p.cents === first.cents ? tag('Mejor precio') : ''}<div class="right"><b>${money(p.cents)}</b><small>${unitText(item, p)}</small></div>
    ${example ? '' : circle('edit-price', 'Editar precio de ' + p.shop, 'pencil', key, 'round').replace('data-do=', `data-price="${esc(p.id)}" data-do=`)}</div>`;
  sheet(
    example ? 'Comparación de ejemplo' : 'Comparar precios',
    `<div class="product-intro">${food(item.name)}<div class="grow"><h3>${esc(item.name)}</h3><small>${esc(item.pack || 'Sin formato')}</small></div>
    ${item.onList ? `<div class="stepper">${circle('less', 'Una unidad menos', 'minus', key)}<b>${item.qty}</b>${circle('more', 'Una unidad más', 'plus', key)}</div>` : ''}</div>
    ${example ? info('Precios ficticios. El primer producto que guardes iniciará tu propia lista.') : ''}
    ${all.length ? all.map((p) => priceLine(p)).join('') : '<p>Aún no hay precios guardados.</p>'}
    ${all.length === 1 ? info('Añade el precio de otra tienda para comparar.') : ''}
    ${
      more.length
        ? `<h3 class="subtitle">Otros formatos</h3>${more
            .map((it) => {
              const p = recent(it)[0];
              return `<button type="button" class="price-row full" data-do="detail" data-id="${esc(it.id)}"><span class="text"><strong>${esc(it.pack)}</strong><small>${esc(p.shop)} · ${money(p.cents)}</small></span><b>${unitText(it, p)}</b></button>`;
            })
            .join('')}`
        : ''
    }
    ${previous.length ? `<details><summary>Precios anteriores (${previous.length})</summary>${previous.map((p) => priceLine(p, true)).join('')}</details>` : ''}
    ${example ? button('close', 'Volver al ejemplo', '', 'button primary full') : `<div class="actions block">${button('scan', 'Escanear precio', 'camera', 'button primary', key)}${button('manual', 'Anotar precio', 'plus', 'button light', key)}</div><div class="actionstrip">${button('on-list', item.onList ? 'Quitar de la lista' : 'Añadir a la lista', item.onList ? 'minus' : 'plus', 'link', key)}${button('rename', 'Editar producto', 'pencil', 'link', key)}</div>`}`,
  );
}

function scanDialog(key) {
  nextId = key;
  const item = lookup(key);
  sheet(
    'Escanear etiqueta',
    `<p class="lead">${item ? 'Añade otro precio para ' + esc(productTitle(item)) + '. ' : ''}Encuadra una sola etiqueta de frente. Acércate hasta que se vean bien el nombre, el formato y el precio.</p>
  <div class="labelbox"><div><strong>ARROZ REDONDO 500 G</strong><div><b>1,29 €</b><span>2,58 €/kg</span></div></div></div>
  <div class="stack">${button('camera', 'Hacer una foto', 'camera', 'button primary')}${button('gallery', 'Elegir foto de la galería', 'image', 'button light')}
  ${!item ? button('sample', 'Probar con la etiqueta de ejemplo', 'scan-text', 'link centered') : ''}
  ${button('manual', 'Anotar a mano', 'pencil', 'link centered', key)}</div>
  <p class="privacy">${icon('lock-keyhole', 17)} La foto se lee en este dispositivo y la app no la guarda.</p>`,
  );
}
async function readPhoto(file, sample = false) {
  const token = ++job;
  reading = true;
  const key = nextId;
  sheet(
    'Leyendo etiqueta',
    `<div id="preview"></div><p id="progress-text" role="status">Abriendo la imagen…</p><progress max="100" value="0"></progress>
    <p class="muted">La primera vez se descarga el lector en español. Puede tardar unos segundos.</p>
    ${button('abort', 'Introducir precio a mano', 'pencil', 'button light full', key)}`,
  );
  function progress(msg, value) {
    if (token !== job) return;
    $('#progress-text').textContent = msg;
    $('progress').value = value;
  }
  let source;
  try {
    source = sample ? exampleLabel() : await picture(file);
    if (token !== job) return;
    photo = source;
    $('#preview').append(photo);
    const data = await scan(photo, progress);
    if (token !== job) return;
    reading = false;
    editForm(key, '', data, sample);
  } catch (error) {
    if (token !== job) return;
    reading = false;
    editForm(
      key,
      '',
      {
        error: source
          ? 'No se ha podido leer la etiqueta. Comprueba la conexión o anota los datos a mano.'
          : error.message,
      },
      sample,
    );
  }
}
// Ajustar el nombre nunca modifica el precio, el formato ni la tienda.
function nameEditor(field, read) {
  const panel = $('#name-tools'),
    toggle = $('#toggle-brand'),
    mark = $('#mark-name');
  const area = initialRegion(photo, read.choices?.[0]?.box);
  const alternatives = $('#name-choices');
  let brand = read.brand;
  let choices = (read.choices || []).map((c) => c.name);
  const includesBrand = () => brand && fold(field.value).split(' ').includes(fold(brand));
  function refresh() {
    toggle.hidden = !brand || !fold(field.value);
    toggle.textContent = includesBrand() ? 'Quitar ' + brand : 'Añadir ' + brand;
    const other = choices.filter((n) => fold(n) !== fold(field.value)).slice(0, 3);
    alternatives.hidden = !other.length;
    alternatives.querySelector('.choices').innerHTML = other
      .map((n) => button('select-name', n, '', 'button choice', n))
      .join('');
  }
  function change(name) {
    if (!name || field.readOnly) return;
    const old = clean(field.value);
    if (old && !choices.includes(old)) choices.unshift(old);
    field.value = name;
    refresh();
    alternatives.open = false;
    $('#name-feedback').textContent = 'Nombre elegido · ' + name;
  }
  toggle.onclick = () => {
    if (!brand) return;
    const next = includesBrand()
      ? clean(field.value.replace(new RegExp('\\b' + brand + '\\b', 'i'), ''))
      : clean(field.value + ' ' + brand);
    if (next.length <= field.maxLength && next) change(next);
  };
  alternatives.onclick = (e) => {
    const pick = e.target.closest('button[data-do="select-name"]');
    if (pick) change(pick.dataset.id);
  };
  field.oninput = () => {
    $('#name-feedback').textContent = '';
    refresh();
  };
  const reread = async (image) => {
    const token = ++job;
    reading = true;
    try {
      const data = await scan(image, () => {}, true);
      if (token === job) return data;
    } finally {
      if (token === job) reading = false;
    }
  };
  mark.onclick = () =>
    selectName(modal, photo, area, reread, cancelRead, (data) => {
      brand ||= data.brand;
      choices = [...new Set([...data.choices.map((c) => c.name), ...choices])];
      change(data.name);
      panel.scrollIntoView({ block: 'center' });
    });
  refresh();
}

function editForm(key = '', priceId = '', read = null, sample = false) {
  const item = lookup(key),
    price = item?.prices.find((p) => p.id === priceId);
  editor = { key, priceId, sample };
  const known = item ? [] : state.items;
  const inputPrice =
    price?.cents ??
    (item && read?.perUnit && productKey(item.name, item.pack) !== productKey(item.name, read.pack)
      ? null
      : read?.price);
  const valPrice = inputPrice ? (inputPrice / 100).toFixed(2).replace('.', ',') : '';
  let review = '';
  if (read?.error) review = info(read.error, 'warn');
  else if (read) {
    if (read.mismatch)
      review = info(
        'El importe no cuadra con el formato y el precio por unidad de medida. Comprueba el precio del envase.',
        'warn',
      );
    else if (read.perUnit)
      review = info(
        'Solo se ha leído un precio por unidad de medida. Revisa la cantidad y el importe antes de guardarlos.',
        'warn',
      );
    else if (read.promo || read.prices.length > 1)
      review = info(
        'Se han detectado varios importes o una promoción. Elige el precio del envase que te corresponde.',
        'warn',
      );
    else if (!read.price || !read.name)
      review = info('Lectura parcial. Completa o corrige los datos antes de guardar.');
    else review = info('Revisa el nombre, el formato y el precio antes de guardar.');
    if (item)
      review += `<p class="muted">Comprueba que corresponde a ${esc(productTitle(item))}. La etiqueta indica «${esc([read.name, read.brand, read.pack].filter(Boolean).join(' ') || 'Sin identificar')}».</p>`;
  }
  const helpName =
    !read?.error && read && needsReview(read)
      ? !read.name && read.brand
        ? 'Solo se reconoce la marca ' + read.brand + '. Señala el nombre en la foto o escríbelo.'
        : 'Comprueba el nombre. Puedes señalarlo en la foto o escribirlo.'
      : '';
  const allowPending = !read && !item;
  const selectedShop = price?.shop || state.preferred;
  sheet(
    sample
      ? 'Revisar etiqueta de ejemplo'
      : price
        ? 'Editar precio'
        : read
          ? 'Revisar etiqueta'
          : item
            ? 'Anotar otro precio'
            : 'Añadir producto',
    `
    ${photo ? '<div id="preview"></div>' : ''}${review}
    <form id="offer">
    ${known.length ? `<label>Producto guardado<select id="choose"><option value="">Nuevo o detectado en la etiqueta</option>${known.map((it) => `<option value="${esc(it.id)}">${esc(productTitle(it))}</option>`).join('')}</select></label>` : ''}
    <label>Producto<input autocomplete="off" type="text" name="name" maxlength="90" value="${esc(item?.name || read?.name || '')}" placeholder="Ej. Leche entera" required ${item ? 'readonly' : ''}></label>
    ${
      photo && !item
        ? `<div id="name-tools">
      <small id="name-feedback" role="status">${esc(helpName)}</small>
      <div class="name-actions">
        <button id="mark-name" type="button" class="link">${icon('scan-text')}Señalar el nombre</button>
        <button id="toggle-brand" type="button" class="link" hidden></button>
      </div>
      <details id="name-choices" hidden><summary>Otras lecturas</summary><div class="choices"></div></details>
    </div>`
        : ''
    }
    <div class="pair"><label>Formato<input name="pack" autocomplete="off" value="${esc(item?.pack ?? read?.pack ?? '')}" maxlength="30" placeholder="Ej. 1 l o 500 g" ${item ? 'readonly' : ''}></label>
    <label>Precio del envase (€)<input name="price" type="text" inputmode="decimal" maxlength="10" value="${esc(valPrice)}" placeholder="0,00" ${allowPending ? '' : 'required'}></label></div>
    ${read?.prices?.length > 1 || read?.promo ? `<div class="choices">${read.prices.map((p) => button('select-price', money(p), '', 'button choice', p)).join('')}</div>` : ''}
    <p class="fieldhint" id="cost-unit"></p>
    <label>Supermercado<input name="shop" type="text" autocomplete="off" maxlength="55" list="stores" value="${esc(selectedShop)}" placeholder="Ej. Supermercado Centro" ${allowPending ? '' : 'required'}></label>
    <datalist id="stores">${options(state.shops)}</datalist>
    ${
      state.shops.length
        ? `<div class="choices">${state.shops
            .slice(0, 6)
            .map((s, i) => button('set-shop', s, '', 'button choice', i))
            .join('')}</div>`
        : ''
    }
    <label>Fecha del precio<input name="date" type="date" required value="${price?.date || today()}" max="${today()}" min="1990-01-01"></label>
    ${allowPending ? '<p class="fieldhint">Si aún no sabes el precio, deja ese campo en blanco.</p>' : ''}
    ${read?.text ? `<details><summary>Texto leído</summary><pre>${esc(read.text)}</pre></details>` : ''}
    ${!price ? `<label class="inline"><input name="add" type="checkbox" ${!item || item.onList ? 'checked' : ''}> Incluir en mi lista de la compra</label>` : ''}
    <p role="alert" class="error"></p>
    <button class="button primary full" type="submit">${icon('check')}${price ? 'Guardar cambios' : item ? 'Guardar precio' : 'Guardar producto'}</button>
    ${price ? button('delete-price', 'Eliminar este precio', 'trash-2', 'link centered danger', price.id) : read ? button('scan', 'Repetir foto', 'camera', 'link centered', key) : ''}</form>`,
  );
  if (photo) $('#preview').append(photo);
  const form = $('#offer'),
    fields = form.elements;
  function showUnit() {
    const val = cents(fields.price.value),
      u = unitText({ pack: fields.pack.value }, val ? { cents: val } : null);
    $('#cost-unit').textContent = u ? 'Precio por unidad de medida · ' + u : '';
  }
  if ($('#name-tools')) nameEditor(fields.name, read);
  let draft;
  if ($('#choose'))
    $('#choose').onchange = () => {
      const pick = lookup($('#choose').value);
      if (!fields.name.readOnly) draft = { name: fields.name.value, pack: fields.pack.value };
      fields.name.value = pick?.name ?? draft.name;
      fields.pack.value = pick?.pack ?? draft.pack;
      if ($('#name-tools')) $('#name-tools').hidden = !!pick;
      fields.name.readOnly = fields.pack.readOnly = !!pick;
      showUnit();
    };
  form.addEventListener('input', showUnit);
  showUnit();
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = clean(fields.name.value),
      pack = clean(fields.pack.value),
      value = fields.price.value.trim();
    const store = clean(fields.shop.value),
      date = fields.date.value;
    const fail = (msg) => (form.querySelector('.error').textContent = msg);
    if (!fold(name)) return fail('Escribe el nombre del producto.');
    if ((!value && !allowPending) || (value && !cents(value)))
      return fail('Introduce un precio válido, por ejemplo 1,29.');
    if (value && !fold(store)) return fail('Indica en qué supermercado has visto ese precio.');
    if (!date || date > today()) return fail('Revisa la fecha del precio.');
    if (!price && !fields.add.checked && !value)
      return fail('Incluye el producto en la lista o anota un precio.');
    let target = item || state.items.find((i) => productKey(i.name, i.pack) === productKey(name, pack));
    if (!target) {
      target = { name, pack, id: id(), onList: false, qty: 1, bought: false, prices: [] };
      state.items.unshift(target);
    }
    if (!price) {
      if (fields.add.checked) target.onList = true;
    }
    const previousBest = recent(target)[0];
    if (value) {
      const shop = state.shops.find((s) => fold(s) === fold(store)) || store;
      if (!state.shops.includes(shop)) state.shops.push(shop);
      if (!price) state.preferred = shop;
      record(target, { id: price?.id || id(), shop, date, cents: cents(value) });
    }
    const best = recent(target)[0];
    if (!price && !target.onList && tab === 'lista') location.hash = 'precios';
    close();
    save();
    if (price) {
      detail(target.id);
      return;
    }
    notify(
      best && previousBest
        ? 'Mejor precio en ' + best.shop + ' · ' + money(best.cents)
        : target.onList
          ? 'Producto guardado en tu lista'
          : 'Precio guardado',
    );
  };
}
function shopForm(index) {
  const prior = state.shops[index];
  sheet(
    prior ? 'Editar tienda' : 'Nueva tienda',
    `<form id="update">
    <label>Nombre del supermercado<input name="shop" required maxlength="55" placeholder="Cadena y localidad" value="${esc(prior)}"></label>
    <p class="fieldhint">Para distinguir dos sucursales, incluye el municipio o la calle.</p>
    <p class="error" role="alert"></p><button class="button primary full">Guardar tienda</button></form>`,
  );
  $('#update').onsubmit = (e) => {
    e.preventDefault();
    const s = clean(e.target.elements.shop.value);
    if (!fold(s) || state.shops.some((t) => t !== prior && fold(t) === fold(s))) {
      $('.error').textContent = 'Escribe un nombre nuevo para esta tienda.';
      return;
    }
    if (prior) {
      for (const it of state.items) for (const p of it.prices) if (p.shop === prior) p.shop = s;
      state.shops[index] = s;
      if (state.preferred === prior) state.preferred = s;
    } else {
      state.shops.push(s);
      state.preferred = s;
    }
    close();
    save();
  };
}
function rename(item) {
  sheet(
    'Editar producto',
    `<form id="edit"><label>Nombre del producto<input name="name" required maxlength="90" value="${esc(item.name)}"></label>
    <label>Formato<input name="pack" maxlength="30" value="${esc(item.pack)}"></label>
    <p class="fieldhint">El cambio se aplica a todos los precios guardados de este producto.</p><p class="error" role="alert"></p>
    <button class="button primary full">Guardar cambios</button>${button('delete', 'Eliminar producto y precios', 'trash-2', 'link danger centered', item.id)}</form>`,
  );
  $('#edit').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const name = clean(f.name.value),
      pack = clean(f.pack.value);
    if (
      !fold(name) ||
      state.items.some((p) => p !== item && productKey(p.name, p.pack) === productKey(name, pack))
    ) {
      $('.error').textContent = 'Comprueba que el nombre sea válido y que el producto no esté repetido.';
      return;
    }
    item.name = name;
    item.pack = pack;
    save();
    detail(item.id);
  };
}

function help() {
  sheet(
    'Cómo funciona',
    `<div class="guide">
    <article>${icon('camera')}<div><h3>Fotografía una etiqueta</h3><p>Elige Escanear etiqueta, toma una foto o abre una de la galería. Revisa el nombre, el formato, la tienda y el precio del envase antes de guardar.</p></div></article>
    <article>${icon('tags')}<div><h3>Compara el mismo producto</h3><p>Toca el producto y registra otro precio en una tienda distinta. Conserva la marca y el formato. Si cambian las cantidades, usa el mismo nombre con otro formato para comparar por kilo, litro o unidad.</p></div></article>
    <article>${icon('shopping-basket')}<div><h3>Compra por tienda</h3><p>La lista usa el precio más reciente que hayas anotado en cada tienda. Separamos los envases distintos. El ahorro compara el total repartido con la tienda más barata que tenga precios para toda la lista.</p></div></article>
    <article>${icon('clock')}<div><h3>Actualiza los precios</h3><p>Los supermercados no envían sus precios a la app. Indicamos cuándo se anotó cada importe. Revisa las promociones, los productos al peso y los precios de hace más de 30 días.</p></div></article>
    </div>${button('sample', 'Probar el lector con un ejemplo', 'scan-text', 'button primary full')}`,
  );
}
function settings() {
  sheet(
    'Ajustes y datos',
    `<p class="lead">Tus datos se guardan en este navegador. Exporta una copia para conservarlos si cambias de móvil o borras los datos de navegación.</p>
    <div class="stack">${button('installation', 'Instalación y uso sin conexión', 'smartphone', 'button primary')}${button('download', 'Descargar una copia', 'download', 'button light')}${button('upload', 'Restaurar una copia', 'upload', 'button light')}
    ${button('help', 'Cómo funciona', 'circle-help', 'button light')}</div>
    <p class="privacy">${icon('shield-check', 19)} La lectura es local. Las fotos no se envían a ningún servicio de reconocimiento.</p>
    <p class="muted">Cesta Clara · Versión 0.1 · <a target="_blank" rel="noopener" href="./licencias.txt">Licencias</a></p>`,
  );
}
function validate(raw) {
  const check = (cond) => {
    if (!cond) throw Error('Copia no válida');
  };
  const text = (s, n) => typeof s === 'string' && s.length <= n;
  const ids = new Set();
  function validKey(k) {
    check(typeof k === 'string' && /^[a-f\d-]{36}$/i.test(k) && !ids.has(k));
    ids.add(k);
    return k;
  }
  check(
    raw.version === 1 &&
      Array.isArray(raw.shops) &&
      raw.shops.length <= 5000 &&
      Array.isArray(raw.items) &&
      raw.items.length <= 10000,
  );
  const shops = raw.shops.map((s) => {
    check(text(s, 55) && fold(s));
    return s;
  });
  check(shops.length === new Set(shops.map(fold)).size);
  const items = raw.items.map((it) => {
    check(
      text(it.name, 90) &&
        fold(it.name) &&
        text(it.pack, 30) &&
        Number.isSafeInteger(it.qty) &&
        it.qty > 0 &&
        it.qty <= 999 &&
        Array.isArray(it.prices),
    );
    const prices = it.prices.map((p) => {
      check(
        shops.includes(p.shop) &&
          Number.isSafeInteger(p.cents) &&
          p.cents > 0 &&
          p.cents < 10000000 &&
          typeof p.date === 'string' &&
          /^\d{4}-\d\d-\d\d$/.test(p.date) &&
          p.date <= today() &&
          today(new Date(p.date + 'T12:00:00')) === p.date,
      );
      return { id: validKey(p.id), shop: p.shop, cents: p.cents, date: p.date };
    });
    return {
      name: it.name,
      pack: it.pack,
      qty: it.qty,
      onList: !!it.onList,
      bought: !!it.bought,
      id: validKey(it.id),
      prices,
    };
  });
  return {
    version: 1,
    items,
    shops,
    preferred: shops.includes(raw.preferred) ? raw.preferred : '',
    hideDemo: !!raw.hideDemo,
  };
}
function backup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cesta-clara-' + today() + '.json';
  modal.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function confirmAction(title, text, label, run) {
  sheet(
    title,
    `<p class="lead">${esc(text)}</p><div class="actions">${button('close', 'Cancelar', '', 'button light')}<button class="button caution" id="do-confirm">${esc(label)}</button></div>`,
  );
  $('#do-confirm').onclick = () => {
    close();
    run();
    save();
  };
}
async function share() {
  if (modal.open) close();
  const text = shoppingText(state);
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  sheet(
    'Compartir lista',
    `<textarea id="sharetext" readonly rows="10">${esc(text)}</textarea>${button('copy', 'Copiar lista', 'copy', 'button primary full')}<p role="status" id="shareinfo"></p>`,
  );
}
function takeOff(it) {
  it.onList = false;
  it.bought = false;
  it.qty = 1;
}
function clearList(onlyBought) {
  const msg = onlyBought ? 'Quitar comprados' : 'Vaciar lista';
  confirmAction(msg, 'Se conservarán todos los productos y sus precios en la sección Precios.', msg, () =>
    state.items.filter((it) => it.onList && (!onlyBought || it.bought)).forEach(takeOff),
  );
}
function listMenu() {
  sheet(
    'Opciones de la lista',
    `<div class="stack">${button('share', 'Compartir lista', 'share-2', 'button light')}
    ${state.items.some((it) => it.bought && it.onList) ? button('untick', 'Desmarcar todo', 'rotate-ccw', 'button light') + button('remove-bought', 'Quitar comprados', 'check-check', 'button light') : ''}
    ${button('clear-list', 'Vaciar lista', 'trash-2', 'button light danger')}</div>`,
  );
}
$('#camera').onchange = $('#gallery').onchange = (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) readPhoto(file);
};
$('#backup').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 7000000) throw Error();
    const db = validate(JSON.parse(await file.text()));
    confirmAction(
      'Restaurar copia',
      'Se reemplazarán los datos de este navegador por los de la copia (' +
        asCount(db.items.length, 'producto', 'productos') +
        ').',
      'Restaurar',
      () => {
        state = db;
        filter = '';
        query = '';
        notify('Copia restaurada');
      },
    );
  } catch {
    sheet(
      'No se puede restaurar',
      info('Selecciona una copia JSON de Cesta Clara de menos de 7 MB. Tus datos no han cambiado.', 'warn'),
    );
  }
};
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') {
    query = e.target.value;
    $('#results').innerHTML = results();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'shop-filter') {
    filter = e.target.value;
    $('#results').innerHTML = results();
  }
});
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-do]');
  if (!btn) return;
  const act = btn.dataset.do,
    key = btn.dataset.id || '',
    item = lookup(key) || lookup(key, demo);
  switch (act) {
    case 'close':
      close();
      break;
    case 'demo':
    case 'hide-demo':
      state.hideDemo = act === 'hide-demo';
      save();
      break;
    case 'help':
      help();
      break;
    case 'settings':
      settings();
      break;
    case 'installation':
      installationSheet();
      break;
    case 'prepare':
      checkOffline(true);
      break;
    case 'install':
      install();
      break;
    case 'download':
      backup();
      break;
    case 'upload':
      $('#backup').click();
      break;
    case 'scan':
      cancelRead();
      photo = null;
      scanDialog(key);
      break;
    case 'camera':
    case 'gallery':
      $('#' + act).click();
      break;
    case 'sample':
      nextId = '';
      readPhoto(null, true);
      break;
    case 'abort':
    case 'manual':
      cancelRead();
      photo = null;
      editForm(key);
      break;
    case 'select-price':
      $('#offer').elements.price.value = (+key / 100).toFixed(2).replace('.', ',');
      $('#offer').elements.price.dispatchEvent(new Event('input', { bubbles: true }));
      break;
    case 'set-shop':
      $('#offer').elements.shop.value = state.shops[+key];
      break;
    case 'tick':
      item.bought = !item.bought;
      lookup(key) ? save() : render();
      break;
    case 'detail':
      detail(key);
      break;
    case 'less':
    case 'more':
      item.qty = Math.max(1, Math.min(999, item.qty + (act === 'less' ? -1 : 1)));
      lookup(key) ? save() : render();
      detail(key);
      break;
    case 'on-list':
      if (item.onList) takeOff(item);
      else item.onList = true;
      close();
      save();
      notify(item.onList ? 'Producto añadido a tu lista' : 'Fuera de la lista. Precio conservado.');
      break;
    case 'edit-price':
      photo = null;
      editForm(key, btn.dataset.price);
      break;
    case 'rename':
      rename(item);
      break;
    case 'delete-price': {
      const target = lookup(editor.key);
      confirmAction(
        'Eliminar precio',
        'El precio anterior de esa tienda, si existe, volverá a usarse en la comparación.',
        'Eliminar',
        () => (target.prices = target.prices.filter((p) => p.id !== key)),
      );
      break;
    }
    case 'delete':
      confirmAction(
        'Eliminar producto',
        'Se eliminarán ' + item.name + ' y todos sus precios guardados.',
        'Eliminar',
        () => {
          state.items = state.items.filter((it) => it !== item);
          if (!state.items.length) state.hideDemo = true;
        },
      );
      break;
    case 'list-menu':
      listMenu();
      break;
    case 'remove-bought':
      clearList(true);
      break;
    case 'clear-list':
      clearList(false);
      break;
    case 'untick':
      state.items.forEach((it) => (it.bought = false));
      close();
      save();
      break;
    case 'add-shop':
      shopForm(-1);
      break;
    case 'edit-shop':
      shopForm(+key);
      break;
    case 'erase-shop':
      if (!state.items.some((it) => it.prices.some((p) => p.shop === state.shops[+key]))) {
        if (state.preferred === state.shops[+key]) state.preferred = '';
        state.shops.splice(+key, 1);
        save();
      }
      break;
    case 'prefer':
      state.preferred = state.shops[+key];
      save();
      notify('Tienda actual actualizada');
      break;
    case 'see-shop':
      shopToOpen = state.shops[+key];
      location.hash = 'precios';
      break;
    case 'catalog':
      location.hash = 'precios';
      break;
    case 'reset':
      filter = query = '';
      render();
      break;
    case 'share':
      share();
      break;
    case 'copy':
      $('#sharetext').select();
      navigator.clipboard
        ?.writeText($('#sharetext').value)
        .then(() => {
          close();
          notify('Lista copiada');
        })
        .catch(() => {
          $('#shareinfo').textContent = 'Selecciona el texto y pulsa Copiar.';
        });
      break;
  }
});
window.addEventListener('storage', (e) => {
  if (e.key === KEY && e.newValue && !modal.open) {
    try {
      state = validate(JSON.parse(e.newValue));
      render();
    } catch {}
  }
});
window.addEventListener('hashchange', page);
page();

function installationSheet() {
  sheet(
    'Instalar en el móvil',
    `
    ${
      isInstalled()
        ? info('Ya has abierto Cesta Clara como aplicación.')
        : `
    <div class="guide">
    <article>${icon('smartphone')}<div><h3>iPhone</h3><p>Abre el enlace en Safari y toca Compartir. Selecciona «Añadir a pantalla de inicio», activa «Abrir como app web» si aparece y toca «Añadir».</p></div></article>
    <article>${icon('smartphone')}<div><h3>Android</h3><p>Abre el enlace en Chrome. En el menú de los tres puntos, elige «Instalar y crear acceso directo» y después «Instalar». En algunas versiones aparece «Añadir a pantalla de inicio».</p></div></article></div>
    <button class="button primary full" type="button" id="install-app" data-do="install" ${hasPrompt() ? '' : 'hidden'}>${icon('download')}Instalar Cesta Clara</button>
    <p class="fieldhint installtip">Después, abre la app desde su icono. Guarda los precios siempre en la misma app o navegador.</p>`
    }
    <h3 class="subtitle">Compra sin cobertura</h3>
    <p class="lead">Descarga el lector con conexión desde el dispositivo en el que vayas a usarlo. Ocupa unos 7,5 MB.</p>
    <p class="notice" role="status" id="offline-state">Comprobando los archivos…</p>
    <button class="button primary full" data-do="prepare" id="prepare" type="button" hidden>${icon('download')}Preparar sin conexión</button>
    <p class="privacy">Si el navegador borra los archivos por falta de espacio, vuelve a descargarlos.</p>`,
  );
  checkOffline(false);
}
async function checkOffline(download) {
  const area = $('#offline-state'),
    btn = $('#prepare');
  if (!area) return;
  btn.hidden = true;
  if (download) area.textContent = 'Descargando el lector. Mantén abierta la app…';
  const data = await offline(download);
  if (!area.isConnected) return;
  if (data.error) {
    area.classList.add('warn');
    area.textContent =
      'No se ha podido preparar el modo sin conexión. Comprueba el espacio disponible, la conexión y abre el enlace en Safari o Chrome.';
  } else if (data.app && data.ocr) {
    area.classList.remove('warn');
    area.textContent = 'La lista y el lector están listos para usarse sin conexión.';
  } else area.textContent = 'La lista está disponible sin conexión. Falta descargar el lector de etiquetas.';
  btn.hidden = !!(data.app && data.ocr);
}
async function install() {
  const btn = $('#install-app');
  try {
    if (await promptInstall()) btn.textContent = 'Instalación solicitada';
    else btn.hidden = true;
  } catch {
    btn.hidden = true;
  }
}
