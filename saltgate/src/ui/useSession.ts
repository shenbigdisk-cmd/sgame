import { useSyncExternalStore } from "react";
import type { GameSession, SessionSnapshot } from "../game/session";

export function useSessionSnapshot(session: GameSession): SessionSnapshot {
  return useSyncExternalStore(
    (cb) => session.subscribe(cb),
    () => session.snapshot(),
    () => session.snapshot(),
  );
}
