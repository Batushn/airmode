import type { GameEvents } from './types';

type Handler<T> = (payload: T) => void;
const handlers = new Map<keyof GameEvents, Set<Handler<never>>>();

/** Global event bus. Audio, UI, OSD and achievements listen here so the game loop does not need to know them. */
export const bus = {
  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void {
    let set = handlers.get(type);
    if (!set) handlers.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  },
  emit<K extends keyof GameEvents>(type: K, ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]): void {
    for (const fn of handlers.get(type) ?? []) {
      try { (fn as Handler<unknown>)(payload[0]); } catch (e) { console.error(`handler for ${type} failed`, e); }
    }
  },
};
