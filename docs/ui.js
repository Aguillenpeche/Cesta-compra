import { fold } from './domain.js';
export const esc = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (k) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[k],
  );
export const icon = (name, size = 21) =>
  `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"><use href="./icons.svg#${name}"/></svg>`;
export const button = (action, label, image = '', style = 'button', item = '', extra = '') =>
  `<button type="button" class="${style}" data-do="${action}" data-id="${esc(item)}" ${extra}>${image ? icon(image) : ''}${esc(label)}</button>`;
export const circle = (action, label, image, item = '', cls = 'round') =>
  button(action, '', image, cls, item, `aria-label="${esc(label)}" title="${esc(label)}"`);
export const info = (text, kind = 'info') =>
  `<p class="notice ${kind}">${icon(kind === 'warn' ? 'triangle-alert' : 'info', 18)}<span>${esc(text)}</span></p>`;
export const blank = (heading, label, cta = '', image = 'shopping-basket') =>
  `<div class="blank"><span>${icon(image, 30)}</span><h2>${esc(heading)}</h2><p>${esc(label)}</p>${cta}</div>`;
export const options = (list) => list.map((x) => `<option value="${esc(x)}"></option>`).join('');
export function market(shop, index) {
  const n = fold(shop);
  const tone = !n
    ? 'gray'
    : n.includes('mercadona')
      ? 'green'
      : n.includes('lidl')
        ? 'yellow'
        : n.includes('carrefour')
          ? 'blue'
          : ['green', 'blue', 'yellow', 'purple', 'pink'][Math.max(0, index) % 5];
  return `<span class="market ${tone}">${icon(n ? 'store' : 'tag', 23)}</span>`;
}
const produce = [
  [
    /platan|banana/,
    `<path fill="#f3a927" d="M5 30C23 31 33 16 32 7L37 8C40 34 19 43 5 34Z"/><path fill="#ffdc51" d="M4 23C19 28 31 17 31 7L29 3L35 2L36 8C36 27 16 37 4 27Z"/><path d="M12 28Q24 29 31 17" stroke="#f8a82e"/><path d="M4 23 3 27M30 4 35 3" stroke-width="3"/>`,
  ],
  [
    /huevo/,
    `<path d="M3 25 7 15H36L40 25 37 35H6Z" fill="#c69e7a"/><path fill="#f8c580" d="M5 20C5 6 16 4 17 20S4 31 5 20Z"/><path fill="#fef4d4" d="M15 20C15 2 28 2 28 20S15 34 15 20Z"/><path fill="#eb9f5d" d="M26 21C26 6 37 6 38 21S26 33 26 21Z"/><path d="M3 22 9 23 12 27H16L19 23H25L28 27H32L35 23H40L37 35H6Z" fill="#f3d9b8"/>`,
  ],
  [
    /\bpan\b|barra|baguet/,
    `<g transform="rotate(42 21 21)"><rect x="13" y="0" width="17" height="43" rx="8.5" fill="#f9b250"/><path d="M13 10Q18 6 22 8L13 14M13 20Q18 15 23 17L13 24M13 30Q18 25 23 27L13 34" fill="#ffedac" stroke-width="1.5"/></g>`,
  ],
  [
    /arroz/,
    `<path fill="#fef8de" d="M9 4H33L30 10Q39 23 32 34L34 38H8L10 34Q4 24 11 10Z"/><path fill="#df7554" d="M9 4H33L31 9H11ZM10 34H32L34 38H8Z"/><path fill="#f8b290" d="M12 18H30V24Q21 39 12 24Z"/><path d="M16 20Q16 10 21 14Q27 11 27 20Z" fill="white"/>`,
  ],
  [
    /leche|nata|batido/,
    `<path fill="#fefef4" d="M7 12 14 6H28L35 13V38H7Z"/><path fill="#6eb3e5" d="M7 12 14 6H28L23 12Z M23 12 28 6 35 12V38H23Z"/><path d="M14 3H28V6H14Z" fill="#c0e0fc"/><path fill="#75b9e8" d="M15 18Q5 29 15 29Q24 29 15 18Z"/><path d="M7 34H23"/>`,
  ],
  [
    /aceite|vinagre/,
    `<path fill="#789745" d="M16 6H26V14L32 20V37Q30 41 10 38V20L16 14Z"/><path fill="#ffd46a" d="M15 2H27V8H15Z"/><path fill="#ffefbc" d="M10 21H32V34H10Z"/><path d="M18 30Q15 23 24 24Q28 30 18 30Z" fill="#69974c"/><path d="M13 19L19 14" stroke="#bce491"/>`,
  ],
];
const categories = [
  [/queso|yogur/, 'milk'],
  [/pera|manzana|naranja|limon|fruta/i, 'apple'],
  [/uva|cereza/, 'cherry'],
  [/cafe|te |infusion/, 'coffee'],
  [/tomate|lechuga|verdura/, 'salad'],
  [/carne|ternera/, 'beef'],
  [/pollo/, 'drumstick'],
  [/pescado|salmon|merluza/, 'fish'],
  [/pasta|trigo|harina/, 'wheat'],
  [/patata|cebolla|zanahoria/, 'carrot'],
  [/agua|cola|zumo/, 'cup-soda'],
  [/galleta|chocolate/, 'cookie'],
  [/lenteja|garbanzo/, 'bean'],
];
export function food(name) {
  const n = fold(name),
    illustration = produce.find(([re]) => re.test(n));
  if (!illustration)
    return `<span class="food generic">${icon(categories.find(([re]) => re.test(n))?.[1] || 'package', 22)}</span>`;
  return `<svg class="food" aria-hidden="true" width="36" height="36" viewBox="0 0 42 42" stroke="#384435" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">${illustration[1]}</svg>`;
}
