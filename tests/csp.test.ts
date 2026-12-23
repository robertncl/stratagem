import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { POLICY, withPolicy } from '../build/csp';

describe('content security policy', () => {
  it('allows scripts from the site only', () => {
    expect(POLICY).toContain("default-src 'none'");
    expect(POLICY).toMatch(/script-src 'self'(;|$)/);
  });

  for (const page of ['index.html', 'guide.html']) {
    it(`covers ${page} before anything loads, and blocks nothing the page needs`, () => {
      const html = readFileSync(page, 'utf8');
      const out = withPolicy(html);
      const at = out.indexOf('http-equiv="Content-Security-Policy"');
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(out.search(/<(script|link|style)\b/));
      // inline scripts and handlers would be refused in the build, though they work in dev
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
      expect(html).not.toMatch(/<[^>]+\son\w+=/);
    });
  }

  it('refuses a page it cannot protect', () => {
    expect(() => withPolicy('<html></html>')).toThrow(/charset/);
  });
});
