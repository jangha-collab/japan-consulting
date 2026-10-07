import { getDB, type EventRec, type MinuteRec } from './db';

export async function addEvent(ev: EventRec): Promise<void> {
  await (await getDB()).add('events', ev);
}

export async function eventsBetween(from: number, to: number): Promise<EventRec[]> {
  return (await getDB()).getAllFromIndex('events', 't', IDBKeyRange.bound(from, to));
}

export async function eventsForSession(sessionId: string): Promise<EventRec[]> {
  const list = await (await getDB()).getAllFromIndex('events', 'sessionId', sessionId);
  return list.sort((a, b) => a.t - b.t);
}

export async function putMinute(m: MinuteRec): Promise<void> {
  await (await getDB()).put('minutes', m);
}

export async function minutesBetween(from: number, to: number): Promise<MinuteRec[]> {
  return (await getDB()).getAll('minutes', IDBKeyRange.bound(from, to));
}
