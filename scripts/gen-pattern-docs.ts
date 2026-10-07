/**
 * src/patterns/** 의 패턴 정의로부터 docs/patterns/** 문서를 생성한다.
 * 사용: npm run docs:patterns
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPatternDoc, renderPatternIndex, patternDocPath } from '../src/patterns/docs';
import { PATTERNS } from '../src/patterns';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const p of PATTERNS) {
  const file = join(root, patternDocPath(p));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderPatternDoc(p));
}
writeFileSync(join(root, 'docs/patterns/README.md'), renderPatternIndex(PATTERNS));
console.log(`${PATTERNS.length}개 패턴 문서를 생성했습니다.`);
