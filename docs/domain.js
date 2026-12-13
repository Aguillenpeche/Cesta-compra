import { clean, fold, labelRows, separateBrand, identify } from './nombres.js';
export { clean, fold };

// Todos los importes del modelo se guardan en céntimos.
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
const OFFER =
  /\b(tarjeta|club|socio|antes|ahora|oferta|descuento|promocion|ahorro|segunda|llevate|2a|dto|[23]\s*x\s*[12])\b/;
const amount = /(?<![\d.,])(?:(\d{1,4})\s*[,\.·]\s*(\d{2})|(\d{1,4})\s+(\d{2})\s*€|(\d{1,4})\s*€)(?!\d)/g;
const rateBefore =
  /(?:\/\s*(?:kg|g|l|ml|uds?)|(?:kilo(?:gramo)?|kg|litro|precio por unidad|(?:por|cada|\/)\s*100\s*(?:g|ml))\s*(?:sale\s+)?a?)\s*[:=]?\s*$/i;

function joinAmounts(rows) {
  const result = [];
  for (const row of rows) {
    const prev = result.at(-1);
    // Algunos carteles imprimen los céntimos en alto y el OCR los lee aparte.
    if (
      prev &&
      /^\d{1,3}\s*[,€.]?$/.test(prev.raw) &&
      /^\d{2}\s*€?(?:\s*\/.*)?$/.test(row.raw) &&
      (prev.raw.endsWith('€') || /[,.]$/.test(prev.raw) || row.raw.includes('€'))
    ) {
      prev.raw =
        prev.raw.match(/\d+/)[0] + ',' + row.raw.slice(0, 2) + ' €' + row.raw.slice(2).replace('€', '');
    } else if (prev && /^(?:€\s*)?\/\s*(?:kg|l|ud|litro|100)/i.test(row.raw) && /\d\s*€?$/.test(prev.raw)) {
      prev.raw += ' ' + row.raw.replace(/^€/, '');
    } else result.push({ ...row });
  }
  return result;
}
export function readLabel(text, tsv) {
  const rows = joinAmounts(labelRows(text, tsv));
  const prices = [],
    rates = [];
  let pack = '',
    promo = false,
    perUnit = false;
  rows.forEach((row, index) => {
    const str = row.raw
      .replace(/€\s*\/\s*\|/g, '€/l')
      .replace(/[|]/g, ' ')
      .replace(/(\d)[’'](?=\d)/g, '$1,')
      .replace(/€\s*[lIi1]\s*(?=kg\b|litro\b|l\b|uds?\b)/gi, '€/')
      .replace(/(\d)\s*€\s*(\d{2})(?![\d.,])/g, '$1,$2 €')
      .replace(/\b[Oo](?=[,.]\d\d\b)/g, '0')
      .replace(/(\d)([⁰¹²³⁴⁵⁶⁷⁸⁹]{2})/g, (_, n, d) => n + ',' + d.normalize('NFKC'))
      .replace(/\b[Oo](?=\s+y\s*\d)/g, '0')
      .replace(/\b[lI](?=\s+y\s*\d)/g, '1')
      .replace(/(\d)\s+y\s*(\d)\s*(\d)(?=\s*€)/gi, '$1,$2$3')
      .replace(/(\d)\s*mi\b/gi, '$1 ml')
      .replace(/\b(BRIC?K|BRIC)\s*(?:I|1)\s*L\b/gi, '$1 1 L')
      .replace(/(\d)g9\b/gi, '$1g');
    if (OFFER.test(fold(str)) || /(?:[1-9]\d*|-\s*\d+)\s*%/.test(str.replace(/\b\d+[.,]\d+\s*%/g, '')))
      promo = true;
    const matched = str.match(RXPACK);
    const packed =
      !!matched &&
      !/(?:€\s*\/|\/|\bpor\b|cada|kilo a|litro a|^\s*€|peso escurrido)/i.test(str.slice(0, matched.index));
    if (!pack && packed)
      pack = clean(
        matched[0]
          .toLowerCase()
          .replace(/\s*[x×]\s*/i, ' x ')
          .replace(/(\d)([a-wyz])/i, '$1 $2')
          .replace('.', ','),
      );
    row.afterPrice = prices.length > 0;
    row.packed = packed;
    row.title = str
      .replace(RXPACK, ' ')
      .replace(amount, ' ')
      .replace(/(?:€|\/\s*(?:kg|l|ud)\b).*$/i, '');
    for (const m of str.matchAll(amount)) {
      const after = str.slice(m.index + m[0].length);
      const before = str.slice(0, m.index);
      const val = cents((m[1] || m[3] || m[5]) + '.' + (m[2] || m[4] || '00'));
      if (!val || /\d\s+y\s*[oOe. ]*$/i.test(before)) continue;
      const measured = after.match(/^\s*(?:€|eur(?:os?)?)?\s*\/\s*(kg|l|litro|ud)\b/i);
      if (measured) rates.push({ cents: val, base: measured[1].toLowerCase().replace('litro', 'l') });
      if (
        /^\s*(?:(?:€|eur(?:os?)?)\s*)?(?:\/|por\b|al\s+(?:kilo|litro)|el\s+(?:kilo|litro)|kg\b|g\b|l\b|ml\b|cl\b|uds?\b|%)/i.test(
          after,
        )
      )
        continue;
      if (rateBefore.test(before) && !/\d\s*(?:kg|l)\s*$/i.test(before)) continue;
      if (
        index &&
        !before.trim() &&
        rateBefore.test(rows[index - 1].raw) &&
        !/\d\s*(?:kg|l)\s*$/i.test(rows[index - 1].raw)
      )
        continue;
      if (!prices.includes(val)) prices.push(val);
    }
  });
  const brand = separateBrand(rows);
  const choices = identify(rows);
  const name = choices[0]?.name || '';
  if (name && !pack && !prices.length && rates.length === 1) {
    perUnit = true;
    pack = '1 ' + rates[0].base;
    prices.push(rates[0].cents);
  }
  const unit = packInfo(pack);
  const mismatch =
    !!unit &&
    prices.length === 1 &&
    rates.some(
      (rate) =>
        rate.base === unit.base && Math.abs(rate.cents * unit.amount - prices[0]) > Math.max(1, unit.amount),
    );
  return {
    perUnit,
    name,
    brand,
    choices,
    mismatch,
    pack: pack.slice(0, 30),
    prices,
    promo,
    price: prices.length === 1 && !promo && !mismatch ? prices[0] : null,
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
