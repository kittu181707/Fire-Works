import { useRef, useState } from "react";
import { Archive, BookmarkPlus, FolderOpen, X } from "lucide-react";
import type { Analysis } from "./analysis";
import { rate, type Branch } from "./audio";
import type { Decision } from "./review";
import type { Result } from "./Assist";

export type Log = {
  id: string;
  action: string;
  at: number;
  when: string;
  reply?: string;
};
export type State = {
  branch: Branch;
  analysis?: Analysis;
  decisions: Decision[];
  roster: string;
  now: number;
  follow: boolean;
  interval: number;
  notes: string;
  history: Log[];
  ai: Result[];
};
type Packed = Omit<State, "analysis"> & {
  analysis?: Omit<Analysis, "tracks"> & {
    tracks: { A: Float32Array; B: Float32Array };
  };
};
type Meta = { id: string; title: string; date: string };
function store<T>(
  mode: IDBTransactionMode,
  action: (tx: IDBTransaction) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const req = indexedDB.open("overhear-local-v1", 1);
    req.onupgradeneeded = () => {
      for (const n of ["index", "sessions"]) req.result.createObjectStore(n);
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction(["index", "sessions"], mode);
      const r = action(tx);
      tx.oncomplete = () => {
        db.close();
        resolve(r.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
function restore(p: Packed): State {
  const { analysis: a, ...rest } = p;
  if (!a) return rest;
  function track(samples: Float32Array) {
    const t = new AudioBuffer({ sampleRate: rate, length: samples.length });
    t.getChannelData(0).set(samples);
    return t;
  }
  return {
    ...rest,
    analysis: { ...a, tracks: { A: track(a.tracks.A), B: track(a.tracks.B) } },
  };
}
export function Sessions({
  snapshot,
  onLoad,
  title,
  stop,
}: {
  snapshot: State;
  onLoad: (s: State) => void;
  title: string;
  stop: () => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null),
    [list, set] = useState<Meta[]>([]),
    [message, msg] = useState(""),
    [busy, work] = useState(false);
  async function refresh() {
    set(
      (
        await store<Meta[]>("readonly", (tx) =>
          tx.objectStore("index").getAll(),
        )
      ).reverse(),
    );
  }
  async function run(fn: () => Promise<void>) {
    work(true);
    msg("");
    try {
      await fn();
    } catch {
      msg(
        "Could not access browser storage. Check available space and local storage permissions.",
      );
    } finally {
      work(false);
    }
  }
  async function save() {
    const { analysis: a, ...rest } = snapshot;
    const packed: Packed = {
      ...rest,
      analysis: a
        ? {
            ...a,
            tracks: {
              A: a.tracks.A.getChannelData(0),
              B: a.tracks.B.getChannelData(0),
            },
          }
        : undefined,
    };
    const date = new Date().toISOString(),
      id = date + Math.random();
    await store("readwrite", (tx) => {
      tx.objectStore("sessions").put(packed, id);
      return tx.objectStore("index").put({ id, title, date }, id);
    });
    await refresh();
    msg("Review saved on this device.");
  }
  return (
    <>
      <button
        className="sessionLink"
        onClick={() => {
          stop();
          dlg.current?.showModal();
          void run(refresh);
        }}
      >
        <Archive />
        Sessions
      </button>
      <dialog ref={dlg} className="import vault" aria-label="Saved sessions">
        <button
          className="close"
          aria-label="Close sessions"
          onClick={() => dlg.current?.close()}
        >
          <X />
        </button>
        <h2>Saved sessions</h2>
        <p>
          Save the current review, including recordings and transcripts, in this
          browser on this device. Anyone with this browser profile can open it.
          Clearing site data removes it.
        </p>
        <button
          disabled={busy}
          className="export"
          onClick={() => void run(save)}
        >
          <BookmarkPlus />
          Save snapshot
        </button>
        <p role="status">{message}</p>
        {list.map((m) => (
          <div key={m.id}>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const p = await store<Packed>("readonly", (tx) =>
                    tx.objectStore("sessions").get(m.id),
                  );
                  onLoad(restore(p));
                  dlg.current?.close();
                })
              }
            >
              <FolderOpen />
              <span>
                {m.title}
                <small>{new Date(m.date).toLocaleString()}</small>
              </span>
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("Delete this local snapshot and its saved audio?"))
                  void run(async () => {
                    await store("readwrite", (tx) => {
                      tx.objectStore("sessions").delete(m.id);
                      return tx.objectStore("index").delete(m.id);
                    });
                    await refresh();
                  });
              }}
            >
              Delete
            </button>
          </div>
        ))}
        <p>
          Opening a snapshot replaces unsaved changes. Save first to keep them.
        </p>
      </dialog>
    </>
  );
}
