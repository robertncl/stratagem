// Redraws a part of the interface from HTML, changing only what differs.
//
// The panels are redrawn after every click and key press. Setting `innerHTML` each
// time would replace all their elements: a scrolled list is back at its top, the
// keyboard focus is lost, animations start over and screen readers read it all again.

const shown = new WeakMap<Element, string>();

/**
 * Make `el` show `html`. Its elements stay as long as the same kind of element is
 * wanted in their place; give them a `data-key` when they stand for something in
 * particular, and they stay only for that. Use nothing else to change what is in `el`.
 */
export function fill(el: Element, html: string) {
  if (shown.get(el) === html) return;
  shown.set(el, html);
  const wanted = document.createElement('template');
  wanted.innerHTML = html;
  patch(el, wanted.content);
}

const keyOf = (n: Node) => (n instanceof Element ? n.getAttribute('data-key') : null);

function patch(el: Node, wanted: Node) {
  const next = [...wanted.childNodes];
  // what is gone goes first, so that what follows it is found in its place
  const keys = new Set(next.map(keyOf));
  for (const n of [...el.childNodes]) if (!keys.has(keyOf(n)) && keyOf(n) !== null) n.remove();
  let old = el.firstChild;
  for (const n of next) {
    if (!old || old.nodeName !== n.nodeName || keyOf(old) !== keyOf(n)) {
      el.insertBefore(n, old);
      continue;
    }
    if (old instanceof Element) {
      patchAttributes(old, n as Element);
      patch(old, n);
    } else if (old.nodeValue !== n.nodeValue) old.nodeValue = n.nodeValue;
    old = old.nextSibling;
  }
  while (old) {
    const gone = old;
    old = old.nextSibling;
    gone.remove();
  }
}

function patchAttributes(el: Element, wanted: Element) {
  for (const { name, value } of wanted.attributes) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  for (const { name } of [...el.attributes]) if (!wanted.hasAttribute(name)) el.removeAttribute(name);
}
