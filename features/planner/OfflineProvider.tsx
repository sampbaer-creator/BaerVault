"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { changePlanner, readPlanner } from "./actions";
import { getDemoItems, storeDemoItems } from "./demoSession";
import {
  applyPending,
  matchesCommitted,
  type PendingEdit,
} from "./offline-model";

type Offline = {
  queue: PendingEdit[];
  online: boolean;
  enqueue: (op: PendingEdit[]) => boolean;
  syncing: boolean;
};
const Context = createContext<Offline>({
  queue: [],
  online: true,
  enqueue: () => false,
  syncing: false,
});
export const useOfflinePlanner = () => useContext(Context);
export function OfflineProvider({
  workspace,
  demo,
  children,
}: {
  workspace: string;
  demo: boolean;
  children: React.ReactNode;
}) {
  const [queue, setQueue] = useState<PendingEdit[]>([]),
    [online, setOnline] = useState(true),
    [syncing, setSyncing] = useState(false),
    [failed, setFailed] = useState(false),
    [discard, setDiscard] = useState(false);
  const ref = useRef<PendingEdit[]>([]),
    processing = useRef(false),
    alive = useRef(true);
  const update = useCallback((next: PendingEdit[]) => {
    ref.current = next;
    if (alive.current) setQueue(next);
  }, []);
  const enqueue = useCallback(
    (ops: PendingEdit[]) => {
      if (ref.current.length + ops.length > 100) return false;
      update([...ref.current, ...ops]);
      return true;
    },
    [update],
  );
  const flush = useCallback(async () => {
    if (processing.current || !navigator.onLine || !ref.current.length) return;
    processing.current = true;
    setSyncing(true);
    setFailed(false);
    try {
      while (alive.current && navigator.onLine && ref.current.length) {
        const op = ref.current[0];
        if (demo) {
          storeDemoItems(applyPending(getDemoItems(), [op]));
        } else {
          const saved = await changePlanner(
            op.entry,
            op.remove,
            workspace,
          ).catch(() => false);
          if (!saved) {
            const remote = await readPlanner(workspace);
            if (
              !matchesCommitted(
                op,
                remote.find((i) => i.id === op.entry.id),
              )
            )
              throw Error("Conflict");
          }
        }
        if (!alive.current) return;
        // Tell the mounted planner which version landed before removing its optimistic overlay.
        window.dispatchEvent(
          new CustomEvent("baervault:planner-synced", { detail: op }),
        );
        update(ref.current.slice(1));
      }
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      processing.current = false;
      if (alive.current) setSyncing(false);
    }
  }, [workspace, demo, update]);
  useEffect(() => {
    alive.current = true;
    const change = () => setOnline(navigator.onLine);
    const timer = setTimeout(change, 0);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    const unload = (e: BeforeUnloadEvent) => {
      if (ref.current.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      alive.current = false;
      clearTimeout(timer);
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  useEffect(() => {
    if (online && queue.length && !failed && !syncing) {
      const timer = setTimeout(() => void flush(), 100);
      return () => clearTimeout(timer);
    }
  }, [online, queue.length, failed, syncing, flush]);
  return (
    <Context.Provider value={{ queue, online, enqueue, syncing }}>
      {(!online || queue.length > 0) && (
        <div className="bv-sync-status" role="status">
          <span>
            {!online
              ? "Offline · Planner edits wait in this tab"
              : syncing
                ? "Syncing planner edits…"
                : failed
                  ? "Sync paused · An edit may have changed on another device"
                  : "Planner edits waiting to sync"}
            {queue.length > 0 ? " (" + queue.length + ")" : ""}.{" "}
            {queue.length > 0
              ? "Keep this tab open."
              : "Finance requires internet."}
          </span>
          {failed && online && (
            <button onClick={() => void flush()}>Retry</button>
          )}
          {queue.length > 0 && !syncing && (
            <button onClick={() => setDiscard(!discard)}>Discard edits…</button>
          )}
          {discard && !syncing && (
            <>
              <span>Discard all unsynced changes?</span>
              <button
                onClick={() => {
                  update([]);
                  setFailed(false);
                  setDiscard(false);
                  window.dispatchEvent(
                    new Event("baervault:planner-discarded"),
                  );
                }}
              >
                Discard
              </button>
              <button onClick={() => setDiscard(false)}>Cancel</button>
            </>
          )}
        </div>
      )}
      {children}
    </Context.Provider>
  );
}
