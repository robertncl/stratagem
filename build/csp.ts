// A Vite plugin that gives every built page a Content Security Policy: it may
// run and load only what the site itself serves. Text from a save game goes into
// the interface's HTML, so if any were ever missed by esc(), it still couldn't
// run as script or send anything elsewhere.
//
// Only the build gets it: the dev server relies on inline scripts and a websocket.

import type { Plugin } from 'vite';

export const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  // the interface sets colours and bar widths with style attributes
  "style-src 'self' 'unsafe-inline'",
  // icons and unit portraits are data: URLs
  "img-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const CHARSET = '<meta charset="UTF-8" />';

/** The page with the policy in its head: right after the charset, before anything loads. */
export function withPolicy(html: string): string {
  if (!html.includes(CHARSET)) throw new Error(`csp: no ${CHARSET} to put the policy after`);
  return html.replace(CHARSET, `${CHARSET}\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`);
}

export function csp(): Plugin {
  return {
    name: 'stratagem-csp',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: withPolicy },
  };
}
