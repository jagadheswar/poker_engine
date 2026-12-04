"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type SoundName = "click" | "deal" | "chip" | "card" | "win" | "lose";

interface SoundApi {
  play: (name: SoundName) => void;
  muted: boolean;
  toggle: () => void;
}

const SoundContext = createContext<SoundApi>({ play: () => {}, muted: true, toggle: () => {} });
const STORAGE_KEY = "shufflex:sound";

const tones: Record<SoundName, { frequency: number; duration: number; type: OscillatorType; volume: number }> = {
  click: { frequency: 420, duration: 0.05, type: "sine", volume: 0.05 },
  deal: { frequency: 260, duration: 0.09, type: "triangle", volume: 0.06 },
  chip: { frequency: 680, duration: 0.07, type: "square", volume: 0.04 },
  card: { frequency: 340, duration: 0.08, type: "triangle", volume: 0.05 },
  win: { frequency: 720, duration: 0.28, type: "sine", volume: 0.09 },
  lose: { frequency: 180, duration: 0.22, type: "sawtooth", volume: 0.05 },
};

export function SoundProvider({ children }: { children: React.ReactNode }) {
  const [muted, setMuted] = useState(true);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored !== null) setMuted(stored === "muted");
    } catch {
      // Storage may be disabled; keep the safe default.
    }
  }, []);

  const play = useCallback(
    (name: SoundName) => {
      if (muted || typeof window === "undefined") return;
      try {
        const Audio = window.AudioContext;
        if (!Audio) return;
        const context = (audioRef.current ??= new Audio());
        if (context.state === "suspended") void context.resume();
        const { frequency, duration, type, volume } = tones[name];
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, context.currentTime);
        if (name === "win") oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, context.currentTime + duration);
        if (name === "lose") oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.6, context.currentTime + duration);
        gain.gain.setValueAtTime(volume, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + duration);
      } catch {
        // Audio is a nice-to-have; never break gameplay because of it.
      }
    },
    [muted],
  );

  const toggle = useCallback(() => {
    setMuted((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "muted" : "on");
      } catch {
        // Ignore storage failures.
      }
      if (!next) play("click");
      return next;
    });
  }, [play]);

  const value = useMemo(() => ({ play, muted, toggle }), [play, muted, toggle]);
  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound() {
  return useContext(SoundContext);
}
