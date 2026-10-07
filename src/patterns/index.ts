import type { AggregatePattern, PatternDefinition, RealtimePattern } from './types';
import { workActivity } from './caregiver/workActivity';
import { heavyLifting } from './caregiver/heavyLifting';
import { physicalImpact } from './caregiver/physicalImpact';
import { caregiverFall } from './caregiver/caregiverFall';
import { verbalAbuseReceived } from './caregiver/verbalAbuseReceived';
import { overtimeFatigue } from './caregiver/overtimeFatigue';
import { aggression } from './resident/aggression';
import { fallRisk } from './resident/fallRisk';
import { agitation } from './resident/agitation';
import { screaming } from './resident/screaming';
import { careRefusal } from './resident/careRefusal';
import { sundowning } from './resident/sundowning';

/** 모든 패턴 정의 레지스트리. 새 패턴은 파일을 추가하고 여기에 등록한다. */
export const PATTERNS: PatternDefinition[] = [
  workActivity,
  heavyLifting,
  physicalImpact,
  caregiverFall,
  verbalAbuseReceived,
  overtimeFatigue,
  aggression,
  fallRisk,
  agitation,
  screaming,
  careRefusal,
  sundowning,
];

export const REALTIME_PATTERNS = PATTERNS.filter((p): p is RealtimePattern => p.kind === 'realtime');
export const AGGREGATE_PATTERNS = PATTERNS.filter((p): p is AggregatePattern => p.kind === 'aggregate');

const byId = new Map(PATTERNS.map((p) => [p.id, p]));
export function getPattern(id: string): PatternDefinition | undefined {
  return byId.get(id);
}

export type { PatternDefinition } from './types';
