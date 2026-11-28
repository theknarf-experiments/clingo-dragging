import { worldOutcomes, type World } from "./worlds.ts";

export type HarmonySettings = { key: number; span: number; leap: number };
export const defaultHarmonySettings: HarmonySettings = {
  key: 0,
  span: 12,
  leap: 7,
};
export const voices = ["Bass", "Tenor", "Alto", "Soprano"] as const;
export const voiceColors = ["#9b653a", "#567e91", "#9a668a", "#587740"];
const intervals = [
  [2, 5, 9, 0],
  [7, 11, 2, 5],
  [0, 4, 7, 11],
];
const roles = ["1", "3", "5", "7"];
/** Clockwise around the circle of fifths; spellings follow each major key. */
export const harmonyKeys = [
  { key: 0, name: "C", scale: ["C", "D", "E", "F", "G", "A", "B"] },
  { key: 7, name: "G", scale: ["G", "A", "B", "C", "D", "E", "F♯"] },
  { key: 2, name: "D", scale: ["D", "E", "F♯", "G", "A", "B", "C♯"] },
  { key: 9, name: "A", scale: ["A", "B", "C♯", "D", "E", "F♯", "G♯"] },
  { key: 4, name: "E", scale: ["E", "F♯", "G♯", "A", "B", "C♯", "D♯"] },
  { key: 11, name: "B", scale: ["B", "C♯", "D♯", "E", "F♯", "G♯", "A♯"] },
  { key: 6, name: "F♯", scale: ["F♯", "G♯", "A♯", "B", "C♯", "D♯", "E♯"] },
  { key: 1, name: "D♭", scale: ["D♭", "E♭", "F", "G♭", "A♭", "B♭", "C"] },
  { key: 8, name: "A♭", scale: ["A♭", "B♭", "C", "D♭", "E♭", "F", "G"] },
  { key: 3, name: "E♭", scale: ["E♭", "F", "G", "A♭", "B♭", "C", "D"] },
  { key: 10, name: "B♭", scale: ["B♭", "C", "D", "E♭", "F", "G", "A"] },
  { key: 5, name: "F", scale: ["F", "G", "A", "B♭", "C", "D", "E"] },
];
export const harmonyKey = (key: number) =>
  harmonyKeys.find((k) => k.key === key)!;
export const noteId = (chord: number, voice: number) => `${chord}-${voice}`;
export function pitchLabel(pitch: number, key = 0): string {
  const names = [1, 3, 5, 8, 10].includes(key)
    ? ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"]
    : ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const name = key === 6 && pitch % 12 === 5 ? "E♯" : names[pitch % 12];
  return `${name}${Math.floor(pitch / 12) - 1}`;
}
export const chordNames = (key: number) => {
  const scale = harmonyKey(key).scale;
  return [`${scale[1]}m7`, `${scale[4]}7`, `${scale[0]}maj7`];
};
export const chordNotes = (world: World, chord: number) =>
  voices.map((_, v) => world.positions[noteId(chord, v)]!);
export const chordRole = (chord: number, pitch: number, key: number) =>
  roles[intervals[chord]!.findIndex((pc) => (pc + key) % 12 === pitch % 12)]!;
export const chordToneLabel = (chord: number, pitch: number, key: number) => {
  const role = chordRole(chord, pitch, key);
  return (chord === 0 && role === "3") || (chord !== 2 && role === "7")
    ? `♭${role}`
    : role;
};
export function inversion(world: World, chord: number, key: number) {
  return {
    "1": "Root position",
    "3": "1st inversion",
    "5": "2nd inversion",
    "7": "3rd inversion",
  }[chordRole(chord, chordNotes(world, chord)[0]!, key)];
}

/** Block chords provide an audible comparison, not fixed solver anchors. */
export function blockHarmony(key = 0): World {
  const shift = key;
  const notes = [
    [50, 53, 57, 60],
    [55, 59, 62, 65],
    [48, 52, 55, 59],
  ];
  return {
    positions: Object.fromEntries(
      notes.flatMap((chord, c) =>
        chord.map((p, v) => [noteId(c, v), p + shift]),
      ),
    ),
  };
}
/** Transpose by the nearest interval, keeping the voicing shape and register. */
export function transposeHarmony(
  world: World,
  from: number,
  to: number,
): World {
  const delta = ((to - from + 18) % 12) - 6;
  const pitches = Object.values(world.positions);
  const shift =
    [delta, delta - 12, delta + 12].find(
      (d) => Math.min(...pitches) + d >= 48 && Math.max(...pitches) + d <= 76,
    ) ?? delta;
  return {
    positions: Object.fromEntries(
      Object.entries(world.positions).map(([id, p]) => [id, p + shift]),
    ),
  };
}
export function harmonyProgram(
  rules: string,
  settings: HarmonySettings,
  pins: number[],
  current: World,
): string {
  const tones = intervals.flatMap((pcs, c) =>
    pcs.map((pc, i) => `tone(${c},${(pc + settings.key) % 12},${i}).`),
  );
  const fixed = pins.flatMap((c) =>
    chordNotes(current, c).map((p, v) => `fixed(${c},${v},${p}).`),
  );
  return `${rules}\nspan(${settings.span}). leap(${settings.leap}).\n${tones.join("\n")}\n${fixed.join("\n")}`;
}
export function parseHarmony(atoms: string[]): World {
  const positions: Record<string, number> = {};
  for (const atom of atoms) {
    const match = /^note\(([0-2]),([0-3]),(\d+)\)$/.exec(atom);
    if (match) positions[`${match[1]}-${match[2]}`] = Number(match[3]);
  }
  if (Object.keys(positions).length !== 12)
    throw new Error("Solver returned an incomplete voicing.");
  return { positions };
}
export function transitionMotion(world: World, chord: number): number[] {
  return voices.map(
    (_, v) =>
      world.positions[noteId(chord + 1, v)]! -
      world.positions[noteId(chord, v)]!,
  );
}
export const totalMotion = (world: World) =>
  [0, 1]
    .flatMap((c) => transitionMotion(world, c))
    .reduce((sum, n) => sum + Math.abs(n), 0);
export const commonTones = (world: World) =>
  [0, 1].flatMap((c) => transitionMotion(world, c)).filter((n) => n === 0)
    .length;
export function smoothestHarmony(worlds: World[], current: World): World {
  const distance = (world: World) =>
    Object.entries(current.positions).reduce(
      (sum, [id, p]) => sum + Math.abs(world.positions[id]! - p),
      0,
    );
  return worlds.reduce(
    (best, world) =>
      totalMotion(world) < totalMotion(best) ||
      (totalMotion(world) === totalMotion(best) &&
        distance(world) < distance(best))
        ? world
        : best,
    worlds[0] ?? current,
  );
}
export const harmonyOutcomes = (
  worlds: World[],
  current: World,
  item: string,
) => worldOutcomes(worlds, current, item);

/** Standard MIDI file: three whole-note chords, 90 bpm, piano, four voices. */
export function harmonyMidi(world: World): Uint8Array {
  const track: number[] = [0, 0xff, 0x51, 3, 0x0a, 0x2c, 0x2b, 0, 0xc0, 0];
  for (let c = 0; c < 3; c++) {
    const notes = chordNotes(world, c);
    notes.forEach((p) => track.push(0, 0x90, p, 76));
    notes.forEach((p, i) =>
      track.push(...(i === 0 ? [0x8f, 0] : [0]), 0x80, p, 0),
    ); // 1920 ticks
  }
  track.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    1,
    0xe0,
    77,
    84,
    114,
    107,
    ...[24, 16, 8, 0].map((shift) => (track.length >>> shift) & 255),
    ...track,
  ]);
}
