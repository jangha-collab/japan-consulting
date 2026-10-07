import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../../src/patterns';
import { patternDocPath, renderPatternDoc, renderPatternIndex } from '../../src/patterns/docs';

describe('pattern docs', () => {
  it('every pattern has an up-to-date doc file (run npm run docs:patterns)', () => {
    for (const p of PATTERNS) {
      const path = patternDocPath(p);
      expect(existsSync(path), path).toBe(true);
      expect(readFileSync(path, 'utf8')).toBe(renderPatternDoc(p));
    }
    expect(readFileSync('docs/patterns/README.md', 'utf8')).toBe(renderPatternIndex(PATTERNS));
  });
});
