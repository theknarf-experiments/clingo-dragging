import { useEffect, useRef, useState } from "react";

/** Polyphonic playback, with an optional single voice for hearing its line. */
export function useChordPlayer() {
  const context = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [activeChord, setActiveChord] = useState<number | null>(null);
  const [error, setError] = useState("");
  function stop() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const instance = context.current;
    context.current = null;
    if (instance && instance.state !== "closed")
      void instance.close().catch(() => {});
    setPlaying(false);
    setActiveChord(null);
  }
  async function play(chords: number[][]) {
    stop();
    setError("");
    try {
      const instance = new AudioContext();
      context.current = instance;
      await instance.resume();
      if (context.current !== instance) return;
      const duration = (4 * 60) / 90,
        starts = instance.currentTime + 0.06;
      chords.forEach((pitches, chord) =>
        pitches.forEach((pitch) => {
          const voice = instance.createOscillator(),
            gain = instance.createGain();
          const at = starts + chord * duration;
          voice.type = "triangle";
          voice.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(0.065, at + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, at + duration - 0.04);
          voice.connect(gain);
          gain.connect(instance.destination);
          voice.start(at);
          voice.stop(at + duration);
        }),
      );
      setPlaying(true);
      function tick() {
        if (context.current !== instance) return;
        const chord = Math.floor((instance.currentTime - starts) / duration);
        if (chord >= chords.length) {
          stop();
          return;
        }
        setActiveChord(chord < 0 ? null : chord);
        timer.current = setTimeout(tick, 30);
      }
      tick();
    } catch (cause) {
      stop();
      setError(
        cause instanceof Error
          ? cause.message
          : "Audio playback is unavailable.",
      );
    }
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (context.current && context.current.state !== "closed")
        void context.current.close().catch(() => {});
    },
    [],
  );
  return { playing, activeChord, error, play, stop };
}
