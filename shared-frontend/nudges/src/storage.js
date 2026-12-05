const STORAGE_KEY = 'bldrdojo_nudges_v1';

const DEFAULT_STORE = {
  tipsEnabled: true,
  states: {}, // { [tipId]: 'dismissed' | 'completed' }
  lastShownAt: 0,
};

const listeners = new Set();

export function loadNudgeStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORE, states: {} };
    const parsed = JSON.parse(raw);
    return {
      tipsEnabled: parsed.tipsEnabled !== false,
      states: parsed.states && typeof parsed.states === 'object' ? { ...parsed.states } : {},
      lastShownAt: Number(parsed.lastShownAt) || 0,
    };
  } catch {
    return { ...DEFAULT_STORE, states: {} };
  }
}

export function saveNudgeStore(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota / private mode errors
  }
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function updateNudgeStore(updater) {
  const current = loadNudgeStore();
  const next = updater(current);
  saveNudgeStore(next);
  return next;
}

export function subscribeNudgeStore(fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) fn(loadNudgeStore());
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(fn);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
