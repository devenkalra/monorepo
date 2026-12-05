import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadNudgeStore, subscribeNudgeStore, updateNudgeStore } from './storage';

const NudgeContext = createContext(null);

/**
 * Lightweight, declarative nudge & contextual help engine.
 *
 * Guardrails built in:
 * - Max 1 proactive banner nudge per screen load (highest priority wins)
 * - Permanent dismissal & implicit completion persisted to localStorage
 * - Optional cooldown between proactive nudges across rapid screen switches
 * - Idle hesitation timer that resets on any user interaction
 */
export function NudgeProvider({
  app = 'app',
  tips = [],
  screen = 'default',
  context = {},
  cooldownMs = 30_000,
  children,
}) {
  const [store, setStore] = useState(() => loadNudgeStore());
  const [helpOpen, setHelpOpen] = useState(false);
  const [idleSeconds, setIdleSeconds] = useState(0);

  // Lock the chosen proactive nudge per screen visit so it doesn't churn mid-view
  const [screenPick, setScreenPick] = useState({ screen, tipId: null });
  const lastRecordedTipRef = useRef(null);

  useEffect(() => subscribeNudgeStore(setStore), []);

  // Reset per-screen pick when navigating to a different screen
  useEffect(() => {
    setScreenPick({ screen, tipId: null });
    setIdleSeconds(0);
  }, [screen]);

  // Lightweight idle hesitation tracker — resets on any active interaction
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const resetIdle = () => setIdleSeconds(0);
    const events = ['pointerdown', 'keydown', 'scroll', 'dragstart', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true, capture: true }));
    const timer = window.setInterval(() => {
      setIdleSeconds((s) => (s < 300 ? s + 1 : s));
    }, 1000);
    return () => {
      window.clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdle, { capture: true }));
    };
  }, []);

  const dismiss = useCallback((tipId) => {
    if (!tipId) return;
    updateNudgeStore((prev) => ({
      ...prev,
      states: { ...prev.states, [tipId]: 'dismissed' },
      lastShownAt: Date.now(),
    }));
  }, []);

  const complete = useCallback((tipId) => {
    if (!tipId) return;
    updateNudgeStore((prev) => {
      if (prev.states[tipId] === 'completed') return prev;
      return {
        ...prev,
        states: { ...prev.states, [tipId]: 'completed' },
      };
    });
  }, []);

  const setTipsEnabled = useCallback((enabled) => {
    updateNudgeStore((prev) => ({ ...prev, tipsEnabled: Boolean(enabled) }));
  }, []);

  const resetAppTips = useCallback(
    (prefix = `${app}.`) => {
      updateNudgeStore((prev) => {
        const nextStates = {};
        for (const [k, v] of Object.entries(prev.states || {})) {
          if (!k.startsWith(prefix)) nextStates[k] = v;
        }
        return { ...prev, states: nextStates, lastShownAt: 0 };
      });
      setScreenPick({ screen, tipId: null });
    },
    [app, screen],
  );

  const isTipDone = useCallback(
    (tipId) => {
      const st = store.states?.[tipId];
      return st === 'dismissed' || st === 'completed';
    },
    [store.states],
  );

  // Tips registered for the current screen (used by both the engine and the ? Help Drawer)
  const screenTips = useMemo(() => {
    return tips
      .filter((t) => t.screen === screen || t.screen === '*')
      .sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50));
  }, [tips, screen]);

  const evalContext = useMemo(
    () => ({ ...context, idleSeconds, screen }),
    [context, idleSeconds, screen],
  );

  // Pick at most ONE eligible proactive banner/toast nudge for this screen
  const activeNudge = useMemo(() => {
    if (!store.tipsEnabled) return null;

    const now = Date.now();
    const inCooldown = cooldownMs > 0 && store.lastShownAt > 0 && now - store.lastShownAt < cooldownMs;

    // If we already picked a tip for this screen visit and it's still active, keep showing it
    if (screenPick.screen === screen && screenPick.tipId) {
      const existing = screenTips.find((t) => t.id === screenPick.tipId);
      if (existing && !isTipDone(existing.id)) {
        const ok = !existing.when || existing.when(evalContext);
        if (ok) return existing;
      }
    }

    const candidates = screenTips.filter((t) => {
      if ((t.variant || 'banner') === 'beacon') return false;
      if (isTipDone(t.id)) return false;
      if (inCooldown && !t.bypassCooldown) return false;
      if (t.idleAfterSec && idleSeconds < t.idleAfterSec) return false;
      if (t.when && !t.when(evalContext)) return false;
      return true;
    });

    return candidates[0] || null;
  }, [store.tipsEnabled, store.lastShownAt, cooldownMs, screenPick, screen, screenTips, isTipDone, idleSeconds, evalContext]);

  // Lock the chosen tip for this screen visit
  useEffect(() => {
    if (activeNudge && (screenPick.screen !== screen || screenPick.tipId !== activeNudge.id)) {
      setScreenPick({ screen, tipId: activeNudge.id });
      lastRecordedTipRef.current = activeNudge.id;
    }
  }, [activeNudge, screen, screenPick]);

  const value = useMemo(
    () => ({
      app,
      screen,
      tips,
      screenTips,
      activeNudge,
      store,
      tipsEnabled: store.tipsEnabled,
      helpOpen,
      setHelpOpen,
      dismiss,
      complete,
      setTipsEnabled,
      resetAppTips,
      isTipDone,
      context: evalContext,
    }),
    [
      app,
      screen,
      tips,
      screenTips,
      activeNudge,
      store,
      helpOpen,
      dismiss,
      complete,
      setTipsEnabled,
      resetAppTips,
      isTipDone,
      evalContext,
    ],
  );

  return <NudgeContext.Provider value={value}>{children}</NudgeContext.Provider>;
}

export function useNudges() {
  const ctx = useContext(NudgeContext);
  if (!ctx) {
    throw new Error('useNudges must be used within a <NudgeProvider>');
  }
  return ctx;
}
