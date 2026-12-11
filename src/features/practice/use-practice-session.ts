// State and rules of a practice session: queue, timer, player reports and saving.
// Queue and timer rules are in core/practice-queue.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useLibrary } from "../../services/store";
import {
  beginPractice,
  practiceDefaults,
  practiceQueue,
  practiceRandom,
  savePractice,
  tickPractice,
  playbackContext,
  matchesPlayback,
  movePractice,
  recordPlayback,
  type PlaybackContext,
  type ActivePractice,
  type PracticePreferences,
} from "../../core/practice-queue";
import { type YouTubeObservation } from "../../components/youtube-bridge";

export function usePracticeSession() {
  const { library, update } = useLibrary();
  const [queueSeed, setQueueSeed] = useState(() =>
    Math.floor(Math.random() * 4294967296),
  );
  const [preferences, setPreferences] = useState(() =>
    practiceDefaults(library),
  );
  const [active, setActive] = useState<ActivePractice | undefined>(() =>
    library.activePractice
      ? { ...library.activePractice, running: false }
      : undefined,
  );
  const [editing, setEditing] = useState(false),
    [exhausted, setExhausted] = useState(false),
    [error, setError] = useState("");
  const [phase, setPhase] = useState<YouTubeObservation["phase"]>("ready"),
    [rate, setRateState] = useState(1),
    [mirror, setMirror] = useState(false),
    [dragging, setDragging] = useState(false);
  const live = useRef(active),
    playing = useRef(false),
    lastTick = useRef(0),
    lastPersist = useRef(0),
    focused = useRef(true);
  // The event handlers own live.current. Copying render snapshots back here can
  // resurrect pre-pause or pre-navigation state while native events are queued.
  const preview = useMemo(
    () => practiceQueue(library, preferences, practiceRandom(queueSeed)),
    [library, preferences, queueSeed],
  );
  const persist = useCallback(
    (state: ActivePractice | undefined) =>
      update((l) => ({
        ...l,
        activePractice: state ? { ...state, running: false } : undefined,
      })),
    [update],
  );
  const write = useCallback(
    (state: ActivePractice | undefined, save = false) => {
      live.current = state;
      setActive(state);
      if (save) persist(state);
    },
    [persist],
  );
  // Adds the time passed since the last check to the session timer.
  const accrue = useCallback(() => {
    const now = performance.now(),
      delta = now - lastTick.current;
    lastTick.current = now;
    const state = live.current;
    if (!state) return;
    const next = tickPractice(state, delta, playing.current && focused.current);
    if (next !== state) write(next);
    return next;
  }, [write]);
  const pause = useCallback(() => {
    const state = accrue() ?? live.current;
    playing.current = false;
    if (state) write({ ...state, running: false }, true);
  }, [accrue, write]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      lastTick.current = performance.now();
      return () => {
        pause();
        focused.current = false;
      };
    }, [pause]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause();
      lastTick.current = performance.now();
    });
    return () => subscription.remove();
  }, [pause]);
  useEffect(() => {
    const timer = setInterval(() => {
      const state = accrue();
      if (state && performance.now() - lastPersist.current > 5000) {
        lastPersist.current = performance.now();
        persist(state);
        const id = state.queue[state.index];
        update((l) => ({
          ...l,
          videos: l.videos.map((v) =>
            v.id === id ? { ...v, resume: state.position } : v,
          ),
        }));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [accrue, persist, update]);
  function requestPlaying(run: boolean, source?: PlaybackContext) {
    if (source && !matchesPlayback(live.current, source)) return;
    const state = accrue() ?? live.current;
    if (!state) return;
    lastTick.current = performance.now();
    if (!run) playing.current = false;
    write({ ...state, running: run }, true);
  }
  // Receives reports from the player. Reports from a video we already left are ignored.
  function observation(source: PlaybackContext, state: YouTubeObservation) {
    if (!matchesPlayback(live.current, source)) return;
    const wasPlaying = playing.current;
    accrue();
    const current = live.current;
    if (!matchesPlayback(current, source)) return;
    playing.current = current.running && state.phase === "playing";
    lastTick.current = performance.now();
    setPhase(state.phase);
    const id = current.queue[current.index];
    const next = recordPlayback(
      current,
      source,
      state.position,
      state.phase === "playing",
    );
    if (playing.current && !wasPlaying)
      update((l) => ({
        ...l,
        videos: l.videos.map((v) =>
          v.id === id ? { ...v, lastPractisedAt: new Date().toISOString() } : v,
        ),
      }));
    write(next);
    if (state.phase === "error") {
      setError(
        state.error ?? "Playback is unavailable. Try Next or retry this video.",
      );
      write({ ...next, running: false }, true);
      if (state.code && [100, 101, 150].includes(state.code))
        update((l) => ({
          ...l,
          videos: l.videos.map((v) =>
            v.id === id && v.youtube
              ? {
                  ...v,
                  available: false,
                  youtube: {
                    ...v.youtube,
                    embedAllowed: false,
                    unavailableReason: state.error,
                  },
                }
              : v,
          ),
        }));
    }
  }
  function advance(delta: number, source?: PlaybackContext) {
    if (source && !matchesPlayback(live.current, source)) return;
    const state = accrue() ?? live.current;
    if (!state) return;
    const result = movePractice(state, delta);
    playing.current = false;
    setError("");
    setPhase("buffering");
    setExhausted(result.exhausted);
    write(result.state, true);
  }
  function repeat() {
    const state = live.current;
    if (!state) return;
    let next = practiceQueue(library, state.preferences);
    if (next.length > 1 && next[0] === state.queue[state.index])
      next = [...next.slice(1), next[0]];
    if (!next.length) {
      setError("No eligible videos are available now.");
      return;
    }
    write(
      {
        ...state,
        queue: [...state.queue, ...next],
        index: state.queue.length,
        position: 0,
        cycle: state.cycle + 1,
        playbackEpoch: (state.playbackEpoch ?? 0) + 1,
        running: true,
      },
      true,
    );
    setExhausted(false);
    setError("");
  }
  function finish() {
    const state = accrue() ?? live.current;
    playing.current = false;
    if (state) update((l) => savePractice(l, state));
    live.current = undefined;
    setActive(undefined);
    setExhausted(false);
    setError("");
    setEditing(false);
    setQueueSeed(Math.floor(Math.random() * 4294967296));
  }
  function change(changes: Partial<PracticePreferences>) {
    setPreferences((p) => ({ ...p, ...changes }));
  }
  function startPractice() {
    try {
      const next = {
        ...beginPractice(library, preferences),
        queue: preview,
        running: true,
      };
      playing.current = false;
      lastTick.current = performance.now();
      write(next, true);
      update((l) => ({ ...l, practicePreferences: preferences }));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const source = active ? playbackContext(active) : undefined;
  const current =
    active && library.videos.find((v) => v.id === active.queue[active.index]);
  return {
    library,
    update,
    preferences,
    active,
    editing,
    setEditing,
    exhausted,
    setExhausted,
    error,
    setError,
    phase,
    rate,
    setRateState,
    mirror,
    setMirror,
    dragging,
    setDragging,
    live,
    preview,
    write,
    pause,
    requestPlaying,
    observation,
    advance,
    repeat,
    finish,
    change,
    startPractice,
    source,
    current,
  };
}

export type PracticeState = ReturnType<typeof usePracticeSession>;
