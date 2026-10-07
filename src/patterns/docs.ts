import type { PatternDefinition } from './types';

const SEVERITY = { info: '정보', low: '낮음', medium: '주의', high: '경고' } as const;
const SUBJECT = { caregiver: '요양보호사', resident: '입소자' } as const;

/** 패턴 id(예: resident.fallRisk) → 문서 경로 */
export function patternDocPath(p: PatternDefinition): string {
  const [, name] = p.id.split('.');
  return `docs/patterns/${p.subject}/${name}.md`;
}

function sourcePath(p: PatternDefinition): string {
  const [, name] = p.id.split('.');
  return `src/patterns/${p.subject}/${name}.ts`;
}

export function renderPatternDoc(p: PatternDefinition): string {
  const timing =
    p.kind === 'realtime'
      ? `실시간 판정 — 최근 ${p.windowSec}초 창, 같은 패턴 재기록 간격 ${p.cooldownSec}초`
      : '장기(월간) 판정 — 기간 전체의 이벤트·녹화 기록으로 판정';
  return `<!-- 이 파일은 \`npm run docs:patterns\` 로 ${sourcePath(p)} 에서 생성됩니다. 직접 수정하지 마세요. -->
# ${p.name}

| 항목 | 내용 |
| --- | --- |
| ID | \`${p.id}\` |
| 대상 | ${SUBJECT[p.subject]} |
| 심각도 | ${SEVERITY[p.severity]} |
| 판정 방식 | ${timing} |
| 정의 파일 | [\`${sourcePath(p)}\`](../../../${sourcePath(p)}) |

## 정의
${p.description}

## 사용 신호
${p.signals.map((s) => `- ${s}`).join('\n')}

## 판정 임계값
| 이름 | 값 |
| --- | --- |
${Object.entries(p.thresholds)
  .map(([k, v]) => `| \`${k}\` | ${v} |`)
  .join('\n')}

## 근거
${p.rationale}

## 한계 · 오탐 가능성
${p.limitations}

## 권장 대응
${p.guidance}

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
`;
}

export function renderPatternIndex(patterns: PatternDefinition[]): string {
  const section = (subject: 'caregiver' | 'resident') =>
    patterns
      .filter((p) => p.subject === subject)
      .map((p) => `| [${p.name}](${patternDocPath(p).replace('docs/patterns/', './')}) | \`${p.id}\` | ${SEVERITY[p.severity]} | ${p.kind === 'realtime' ? '실시간' : '월간'} |`)
      .join('\n');
  const header = '| 패턴 | ID | 심각도 | 판정 |\n| --- | --- | --- | --- |';
  return `<!-- 이 파일은 \`npm run docs:patterns\` 로 생성됩니다. 직접 수정하지 마세요. -->
# 행동 패턴 정의서

케어캠은 녹화 중 1초마다 휴대폰 센서(가속도)·마이크(음량, AI 소리 분류)·카메라(화면 움직임, AI 자세 추정)에서
**특징값만** 뽑아 아래 패턴 정의에 따라 상황을 자동 기록합니다. 얼굴 인식 등 신원 식별은 하지 않으며,
모든 계산은 휴대폰 안에서 이루어집니다.

패턴 하나당 정의 코드 파일 1개(\`src/patterns/<대상>/<이름>.ts\`)와 문서 파일 1개(이 폴더)가 짝을 이룹니다.

## 요양보호사 행동 패턴
${header}
${section('caregiver')}

## 입소자 행동 패턴(이상행동)
${header}
${section('resident')}

## 심각도
- **경고**: 즉시 영상 확인·보호 표시가 필요한 상황(충격, 넘어짐, 공격, 낙상)
- **주의**: 반복되면 근무 환경·케어 계획 조정이 필요한 상황
- **낮음 / 정보**: 업무 강도·휴식 등 추세 파악용 기록

## 새 패턴 추가 방법
1. \`src/patterns/<caregiver|resident>/<이름>.ts\` 에 \`PatternDefinition\` 을 작성
2. \`src/patterns/index.ts\` 의 \`PATTERNS\` 에 등록
3. \`npm run docs:patterns\` 로 문서 생성, \`tests/unit/patterns.test.ts\` 에 테스트 추가
`;
}
