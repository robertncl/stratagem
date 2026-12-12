// Yield and stat icons for the HUD, drawn as small SVGs and installed as CSS
// backgrounds, so any `<span class="ico gold">` shows a coin, and so on.

const S = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;

export const ICONS: Record<string, string> = {
  // a gold coin
  gold: S(
    `<circle cx="12" cy="12" r="9.5" fill="#f2c44f" stroke="#6e4a0e" stroke-width="1.5"/>` +
      `<circle cx="12" cy="12" r="6.3" fill="none" stroke="#a8761c" stroke-width="1.4"/>` +
      `<path d="M8.6 9.2a3.6 3.6 0 0 1 3.4-2.6" fill="none" stroke="#fff4c0" stroke-width="1.4" stroke-linecap="round"/>`,
  ),
  // a flask
  sci: S(
    `<path d="M9 2.5h6v1.8h-1.2v5.2l5.4 8.9a2 2 0 0 1-1.7 3.1H6.5a2 2 0 0 1-1.7-3.1l5.4-8.9V4.3H9z" fill="#7cc8f5" stroke="#173b55" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="M7 16.5h10l1.4 2.4a.9.9 0 0 1-.8 1.3H6.4a.9.9 0 0 1-.8-1.3z" fill="#2f86c4"/>` +
      `<circle cx="11" cy="13.6" r="1" fill="#e6f6ff"/>`,
  ),
  // an ear of wheat
  food: S(
    `<path d="M12 22V7" stroke="#5a7d22" stroke-width="1.6" stroke-linecap="round"/>` +
      [8, 11.5, 15]
        .map(
          (y) =>
            `<ellipse cx="9.4" cy="${y}" rx="2" ry="3.3" transform="rotate(-32 9.4 ${y})" fill="#b8e05c" stroke="#3f5f14" stroke-width="0.9"/>` +
            `<ellipse cx="14.6" cy="${y}" rx="2" ry="3.3" transform="rotate(32 14.6 ${y})" fill="#b8e05c" stroke="#3f5f14" stroke-width="0.9"/>`,
        )
        .join('') +
      `<ellipse cx="12" cy="4.6" rx="1.8" ry="3" fill="#b8e05c" stroke="#3f5f14" stroke-width="0.9"/>`,
  ),
  // a hammer
  prod: S(
    `<path d="M10.6 10.4 19.4 20" stroke="#6b3f17" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M3.6 8.8 9.4 2.9l2.3 2.3-1 1 3.3 3.3-2.2 2.2-3.3-3.3-1 1-1.5-.2z" fill="#f0a253" stroke="#5a2e0c" stroke-width="1.2" stroke-linejoin="round"/>`,
  ),
  // a musical note
  cult: S(
    `<path d="M9.4 17.2a3 3 0 1 1-1.9-2.8V4.6l11-2.1v12.1a3 3 0 1 1-1.9-2.8V6.3l-7.2 1.4z" fill="#d49af0" stroke="#4a1f63" stroke-width="1.1" stroke-linejoin="round"/>`,
  ),
  // a sword, for attack
  atk: S(
    `<path d="M18.8 3.2 20.8 5.2 10.6 15.4 8.6 13.4z" fill="#e8e4da" stroke="#3a3a3a" stroke-width="1"/>` +
      `<path d="M6.2 13.2 10.8 17.8M8 18.2l-2.6 2.6M5.8 16l-2.6 2.6" stroke="#c9a24a" stroke-width="2" stroke-linecap="round"/>`,
  ),
  // a shield, for defence
  def: S(`<path d="M12 2.5 19.5 5v6.2c0 4.6-3.2 8.3-7.5 10.3-4.3-2-7.5-5.7-7.5-10.3V5z" fill="#6f8fb0" stroke="#1d2c3c" stroke-width="1.3"/><path d="M12 5v14" stroke="#d9e4ef" stroke-width="1.3"/>`),
  // a bow, for ranged strength
  rng: S(`<path d="M6 3c8 2 13 7 15 15" fill="none" stroke="#b67b3b" stroke-width="2.2" stroke-linecap="round"/><path d="M6 3 21 18" stroke="#eee" stroke-width="0.9"/><path d="M3 21 15 9M15 9l-3.4.6M15 9l-.6 3.4" stroke="#e8e4da" stroke-width="1.4" stroke-linecap="round"/>`),
  // a boot print arrow, for movement
  mov: S(`<path d="M3 12h13.5M12 6.5 17.5 12 12 17.5" fill="none" stroke="#9fd28a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20.5" cy="12" r="1.3" fill="#9fd28a"/>`),
  // a heart, for health
  hp: S(`<path d="M12 20.5S3.5 15.2 3.5 9.2A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8.5 1.8c0 6-8.5 11.3-8.5 11.3z" fill="#e2564a" stroke="#5c1610" stroke-width="1.2"/>`),
  // an hourglass, for turns
  turn: S(`<path d="M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9" fill="none" stroke="#e6c36b" stroke-width="1.6" stroke-linecap="round"/><path d="M9.4 18.6 12 15.8l2.6 2.8z" fill="#e6c36b"/>`),
  // a folded map, for the minimap
  map: S(`<path d="M3 5.5 8.5 3.5 15.5 6 21 4v14.5L15.5 20.5 8.5 18 3 20z" fill="#d8c79a" stroke="#4a3418" stroke-width="1.3" stroke-linejoin="round"/><path d="M8.5 3.5V18M15.5 6v14.5" stroke="#4a3418" stroke-width="1.1"/><path d="M5 10.5c2 .4 3-1.2 5-.4s2.6 2.4 5 1.6 2.8-1.8 4.6-1.2" fill="none" stroke="#3f7fae" stroke-width="1.3"/>`),
  // a population figure
  pop: S(`<circle cx="12" cy="7" r="3.6" fill="#ebe3cf" stroke="#3a3324" stroke-width="1.1"/><path d="M4.8 21c.6-5 3.4-7.6 7.2-7.6s6.6 2.6 7.2 7.6z" fill="#ebe3cf" stroke="#3a3324" stroke-width="1.1"/>`),
};

export const iconUrl = (name: string) => `url("data:image/svg+xml,${encodeURIComponent(ICONS[name])}")`;

/** Add the icon classes to the page. */
export function installIcons(doc: Document = document) {
  const style = doc.createElement('style');
  style.dataset.icons = '';
  style.textContent = Object.keys(ICONS)
    .map((k) => `.ico.${k}{background-image:${iconUrl(k)}}`)
    .join('\n');
  doc.head.append(style);
}

/** An inline icon. */
export const ico = (name: string) => `<span class="ico ${name}" aria-hidden="true"></span>`;
