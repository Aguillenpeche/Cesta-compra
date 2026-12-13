// Todos los importes del modelo se guardan en céntimos.
export const fold = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const clean = (s) =>
  String(s || '')
    .trim()
    .replace(/\s+/g, ' ');
export const money = (n) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n / 100);
export const id = () => globalThis.crypto.randomUUID();
export function today(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function displayDate(s) {
  if (s === today()) return 'Hoy';
  return new Date(s + 'T12:00:00').toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: s.slice(0, 4) !== today().slice(0, 4) ? 'numeric' : undefined,
  });
}
export const stale = (s) => Date.parse(today()) - Date.parse(s) > 30 * 86400000;
export function cents(raw) {
  const txt = String(raw).replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(txt)) return null;
  const [whole, dec = ''] = txt.split('.');
  const val = Number(whole) * 100 + Number(dec.padEnd(2, '0'));
  return val > 0 ? val : null;
}
export function packInfo(raw) {
  const x = clean(raw)
    .toLowerCase()
    .replace(/,/g, '.')
    .match(
      /^(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|kilos?|gr?|grs|gramos?|ml|cl|l|lt|litros?|ud|u|uds|unidades?)\.?$/i,
    );
  if (!x || !Number(x[2]) || x[1] === '0') return null;
  const unit = x[3];
  const base = /^(k|g)/.test(unit) ? 'kg' : /^u/.test(unit) ? 'ud' : 'l';
  const scale = /^(g|ml)/.test(unit) ? 1000 : unit === 'cl' ? 100 : 1;
  const howMany = +(x[1] || 1);
  const each = Number((+x[2] / scale).toFixed(6));
  if (!each || !Number.isFinite(each * howMany)) return null;
  return { base, amount: each * howMany, key: howMany + 'x' + each + base };
}
export function productKey(name, pack) {
  return (
    fold(name) + '|' + (packInfo(pack)?.key ?? clean(pack).toLowerCase().replace(',', '.').replace(/\s/g, ''))
  );
}
export function byUnit(item, price) {
  const p = packInfo(item.pack);
  if (!p || !price) return null;
  return { base: p.base, cost: price.cents / p.amount };
}
export function recent(item) {
  const last = new Map();
  for (const entry of item.prices) {
    const key = fold(entry.shop);
    if (!last.has(key) || last.get(key).date <= entry.date) last.set(key, entry);
  }
  return [...last.values()].sort(
    (a, b) => a.cents - b.cents || b.date.localeCompare(a.date) || a.shop.localeCompare(b.shop, 'es'),
  );
}
export function record(item, price) {
  // Conservar días anteriores, corregir la última observación del mismo día.
  item.prices = item.prices.filter(
    (p) => p.id !== price.id && !(fold(p.shop) === fold(price.shop) && p.date === price.date),
  );
  item.prices.push(price);
}
export function listPlan(state) {
  const items = state.items.filter((it) => it.onList);
  const groups = new Map();
  let total = 0,
    missing = 0,
    bought = 0;
  let cheapestSingle = null;
  const options = items.map((it) => recent(it));
  items.forEach((it, i) => {
    const price = options[i][0];
    const key = price ? fold(price.shop) : '';
    const value = (price?.cents ?? 0) * it.qty;
    if (!groups.has(key)) groups.set(key, { shop: price?.shop || '', lines: [], total: 0 });
    const group = groups.get(key);
    group.lines.push({ it, price, alternatives: options[i].length });
    group.total += value;
    total += value;
    if (!price) missing++;
    if (it.bought) bought++;
  });
  // Solo tiendas que permiten valorar la cesta entera sirven de referencia.
  for (const p of options[0] || []) {
    const match = options.map((prices) => prices.find((v) => fold(v.shop) === fold(p.shop)));
    if (match.some((v) => !v)) continue;
    const cost = match.reduce((t, v, i) => t + v.cents * items[i].qty, 0);
    if (!cheapestSingle || cost < cheapestSingle.cost) cheapestSingle = { shop: p.shop, cost };
  }
  return {
    groups: [...groups.values()].sort(
      (a, b) => Number(!a.shop) - Number(!b.shop) || a.shop.localeCompare(b.shop, 'es'),
    ),
    total,
    missing,
    bought,
    count: items.length,
    cheapestSingle,
  };
}
const RXPACK =
  /(?<![\d.,])(?:\d+\s*[x×]\s*)?\d+(?:[,.]\d+)?\s*(?:kg|kilos?|grs?|g|gramos?|ml|cl|lt|litros?|l|uds?|u|unidades?)\b/i;
const STOP =
  /\b(pvp|tarjeta|club|socio|antes|ahora|mercadona|carrefour|lidl|oferta|descuento|precio|promocion|ahorras?|euros?|total|con iva|sin iva|supermercado|codigo de barras|valido|importe)\b/;
const OFFER =
  /\b(tarjeta|club|socio|antes|ahora|oferta|descuento|promocion|ahorro|segunda|llevate|2a|dto|[23]\s*x\s*[12])\b|%/;
export function readLabel(text) {
  const rows = String(text)
    .split(/\r?\n/)
    .map((s) => clean(s.replace(/[|]/g, ' ').replace(/[\u2019']/g, ',')))
    .filter(Boolean);
  const prices = [],
    names = [],
    rates = [];
  let pack = '',
    promo = false,
    perUnit = false;
  rows.forEach((str, index) => {
    // En etiquetas pequeñas el OCR puede leer la barra de €/kg como una ele.
    str = str
      .replace(/€\s*[lIi1]\s*(?=kg\b|litro\b|l\b|uds?\b)/gi, '€/')
      .replace(/([0-9])\s*€\s*([0-9]{2})(?!\d)/g, '$1,$2 €');
    const line = fold(str);
    if (OFFER.test(line) || str.includes('%')) promo = true;
    const matched = str.match(RXPACK);
    if (
      !pack &&
      matched &&
      !/(?:€\s*\/|\bpor\b|cada|kilo a|litro a|^\s*€)/i.test(str.slice(0, matched.index))
    )
      pack = clean(
        matched[0]
          .toLowerCase()
          .replace(/(\d)([a-z])/i, '$1 $2')
          .replace('.', ','),
      );
    // Buscar el PVP sin confundirlo con las tarifas por kg, l o unidad.
    const re =
      /(?<![\d.,])(?:(\d{1,4})\s*[,\.·]\s*(\d{2})|(\d{1,4})\s*€\s*(\d\d)?|(\d{1,3})\s+(\d{2})\s*€)(?!\d)/g;
    let m;
    while ((m = re.exec(str))) {
      const after = str.slice(m.index + m[0].length);
      const before = str.slice(0, m.index);
      const val = cents((m[1] || m[3] || m[5]) + '.' + (m[2] || m[4] || m[6] || '00'));
      const measured = after.match(/^\s*(?:€|eur(?:os?)?)?\s*\/\s*(kg|l|ud)\b/i);
      if (measured && val) rates.push({ cents: val, base: measured[1].toLowerCase() });
      if (
        /^\s*(?:(?:€|eur(?:os?)?)\s*)?(?:\/|por\b|al\s+(?:kilo|litro)|el\s+(?:kilo|litro)|kg\b|g\b|l\b|ml\b|cl\b|uds?\b|%)/i.test(
          after,
        )
      )
        continue;
      if (
        /(?:\/\s*(?:kg|g|l|ml|uds?)|(?:kilo|kg|litro|precio por unidad|100\s*(?:g|ml))\s*(?:sale\s+)?a?)\s*[:=]?\s*$/i.test(
          before,
        ) &&
        !/\d\s*(?:kg|g|l|ml)\s*$/i.test(before)
      )
        continue;
      if (val && !prices.includes(val)) prices.push(val);
    }
    const name = clean(
      str
        .replace(RXPACK, '')
        .replace(re, ' ')
        .replace(/(?:€|\/|\b(?:PVP|PRECIO|EUROS?|EUR|OFERTA|ANTES|AHORA|CON TARJETA)\b).*$/i, '')
        .replace(/\b\d{5,}\b/g, '')
        .replace(/^[\d\s*.,:;_-]+|[\s*.€,:;_-]+$/g, ''),
    );
    if (
      (name.match(/\p{L}/gu) || []).length < 3 ||
      STOP.test(fold(name)) ||
      /\b(kg|kilo|gramos|litro|unidad|iva|peso neto)\b/.test(fold(name))
    )
      return;
    names.push({ name, score: Math.min(name.length, 24) + (matched ? 14 : 0) - index * 2 });
  });
  let name = names.sort((a, b) => b.score - a.score)[0]?.name || '';
  if (name === name.toUpperCase()) name = name.slice(0, 1) + name.slice(1).toLowerCase();
  if (name && !pack && !prices.length && rates.length === 1) {
    const rate = rates[0];
    perUnit = true;
    pack = '1 ' + rate.base;
    prices.push(rate.cents);
  }
  return {
    perUnit,
    name: name.slice(0, 90),
    pack: pack.slice(0, 30),
    prices,
    promo,
    price: prices.length === 1 && !promo ? prices[0] : null,
  };
}
export const empty = () => ({ version: 1, items: [], shops: [], preferred: '', hideDemo: false });
export function demoState() {
  const shops = ['Mercadona', 'Carrefour', 'Lidl'];
  const specs = [
    ['Leche entera', '1 l', 2, 96, 109, 102],
    ['Aceite de oliva virgen extra', '1 l', 1, 539, 575, 565],
    ['Plátano de Canarias', '1 kg', 1, 199, 179, 192],
    ['Huevos camperos', '12 ud', 1, 325, 299, 309],
    ['Pan integral', '500 g', 1, 165, 155, 135],
    ['Arroz redondo', '1 kg', 1, 145, 152, 139],
  ];
  const items = specs.map(([name, pack, qty, ...prices], n) => ({
    id: 'm' + n,
    name,
    pack,
    qty,
    onList: true,
    bought: false,
    prices: prices.map((cents, j) => ({ cents, shop: shops[j], date: today(), id: 'p' + n + '-' + j })),
  }));
  return { ...empty(), items, shops };
}
export function shoppingText(state) {
  const plan = listPlan(state);
  return [
    'Mi lista de la compra',
    ...plan.groups.flatMap((g) => [
      '',
      g.shop ? g.shop + ' · ' + money(g.total) : 'Sin precio',
      ...g.lines.map(
        ({ it, price }) =>
          (it.bought ? '✓ ' : '☐ ') +
          it.qty +
          ' × ' +
          it.name +
          (it.pack ? ' (' + it.pack + ')' : '') +
          (price ? ' · ' + money(price.cents * it.qty) : ''),
      ),
    ]),
    '',
    (plan.missing ? 'Subtotal' : 'Total estimado') + ' · ' + money(plan.total),
    plan.missing ? plan.missing + ' sin precio' : '',
  ]
    .join('\n')
    .trim();
}
