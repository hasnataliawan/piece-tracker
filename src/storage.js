// Saves the tracker state on the device.
// Uses window.storage when the app runs somewhere that provides it, and the
// browser's localStorage everywhere else, so existing data keeps working.
const KEY = "piecework-tracker-v1";

function backend() {
  if (typeof window !== "undefined" && window.storage?.get) {
    return {
      get: async () => (await window.storage.get(KEY))?.value ?? null,
      set: (v) => window.storage.set(KEY, v),
    };
  }
  return {
    get: async () => globalThis.localStorage?.getItem(KEY) ?? null,
    set: async (v) => globalThis.localStorage?.setItem(KEY, v),
  };
}

export async function load() {
  try {
    const raw = await backend().get();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function save(state) {
  try {
    await backend().set(JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Download the data as a JSON file, as a backup. */
export function exportJson(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `piecework-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
