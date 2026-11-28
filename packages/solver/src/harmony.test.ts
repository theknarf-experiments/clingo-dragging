import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  blockHarmony,
  chordNotes,
  defaultHarmonySettings,
  enumerate,
  harmonyMidi,
  harmonyKeys,
  chordNames,
  pitchLabel,
  harmonyOutcomes,
  harmonyProgram,
  inversion,
  parseHarmony,
  smoothestHarmony,
  totalMotion,
  transitionMotion,
  transposeHarmony,
  type World,
} from "./index.ts";

const rules = readFileSync(
  new URL("./programs/harmony.lp", import.meta.url),
  "utf8",
);
const solve = async (
  options = {},
  pins: number[] = [],
  current = blockHarmony(),
) =>
  (
    await enumerate(
      harmonyProgram(
        rules,
        { ...defaultHarmonySettings, ...options },
        pins,
        current,
      ),
    )
  ).models.map(parseHarmony);
const defaultWorlds = solve();

function valid(world: World, key = 0, span = 12, leap = 7) {
  const pitchClasses = [
    [0, 2, 5, 9],
    [2, 5, 7, 11],
    [0, 4, 7, 11],
  ];
  for (let c = 0; c < 3; c++) {
    const notes = chordNotes(world, c);
    assert.deepEqual(
      notes.map((p) => (p - key + 12) % 12).sort((a, b) => a - b),
      pitchClasses[c],
    );
    assert.ok(notes.every((p) => p >= 48 && p <= 76));
    assert.ok(notes.every((p, i) => i === 0 || p > notes[i - 1]!));
    assert.ok(notes[3]! - notes[0]! <= span);
    if (c < 2)
      assert.ok(transitionMotion(world, c).every((n) => Math.abs(n) <= leap));
  }
}

test("Clingo enumerates complete ii–V–I voicings with chord identity, range, spacing and voice-leading constraints", async () => {
  const worlds = await defaultWorlds;
  assert.equal(worlds.length, 114);
  worlds.forEach((w) => valid(w));
  const smooth = smoothestHarmony(worlds, blockHarmony());
  assert.equal(totalMotion(blockHarmony()), 48);
  assert.equal(totalMotion(smooth), 6);
  assert.deepEqual(chordNotes(smooth, 0), chordNotes(blockHarmony(), 0));
  assert.equal(inversion(smooth, 1, 0), "2nd inversion");
  assert.equal(inversion(smooth, 2, 0), "Root position");
  assert.equal(Math.min(...worlds.map(totalMotion)), totalMotion(smooth));
});

test("dragging includes the first bass note and minimizes collateral movement for every supported target", async () => {
  const worlds = await defaultWorlds,
    initial = blockHarmony();
  for (const id of Object.keys(initial.positions)) {
    const outcomes = harmonyOutcomes(worlds, initial, id);
    assert.ok(outcomes.length > 1);
    const cost = (world: World) =>
      Object.entries(initial.positions).reduce(
        (n, [key, p]) =>
          n + (key === id ? 0 : Math.abs(world.positions[key]! - p)),
        0,
      );
    for (const target of outcomes) {
      const compatible = worlds.filter(
        (w) => w.positions[id] === target.positions[id],
      );
      assert.equal(cost(target), Math.min(...compatible.map(cost)));
      valid(target);
    }
  }
});

test("pins constrain all voices of a chord, including when smoothing or dragging its neighbors", async () => {
  const initial = smoothestHarmony(await defaultWorlds, blockHarmony());
  const worlds = await solve({}, [1], initial);
  assert.ok(worlds.length > 1 && worlds.length < 114);
  worlds.forEach((w) =>
    assert.deepEqual(chordNotes(w, 1), chordNotes(initial, 1)),
  );
  assert.equal(harmonyOutcomes(worlds, initial, "1-0").length, 1);
  assert.ok(harmonyOutcomes(worlds, initial, "0-0").length > 1);
});

test("spacing, leap limits and transposition change the world space without truncating enumeration", async () => {
  const spread = await solve({ span: 19, leap: 12 });
  assert.equal(spread.length, 4916);
  assert.ok(
    spread.some((w) => chordNotes(w, 0)[3]! - chordNotes(w, 0)[0]! > 12),
  );
  spread.forEach((w) => valid(w, 0, 19, 12));
  const limited = await solve({ leap: 5 });
  assert.equal(limited.length, 48);
  limited.forEach((w) => valid(w, 0, 12, 5));
  for (const { key } of harmonyKeys) {
    const worlds = await solve({ key }, [], blockHarmony(key));
    assert.ok(worlds.length > 0);
    worlds.forEach((w) => valid(w, key));
    assert.equal(totalMotion(smoothestHarmony(worlds, blockHarmony(key))), 6);
  }
});

test("the circle of fifths transposes voicing shapes and spells every key's chords", () => {
  const initial = blockHarmony();
  for (const { key, scale } of harmonyKeys) {
    const transposed = transposeHarmony(initial, 0, key);
    valid(transposed, key);
    assert.equal(totalMotion(transposed), totalMotion(initial));
    assert.deepEqual(chordNames(key), [
      `${scale[1]}m7`,
      `${scale[4]}7`,
      `${scale[0]}maj7`,
    ]);
    for (const [id, p] of Object.entries(initial.positions))
      assert.equal((transposed.positions[id]! - p + 12) % 12, key);
  }
  assert.deepEqual(chordNames(10), ["Cm7", "F7", "B♭maj7"]);
  assert.deepEqual(chordNames(6), ["G♯m7", "C♯7", "F♯maj7"]);
  assert.equal(pitchLabel(65, 6), "E♯4");
  assert.equal(pitchLabel(70, 10), "B♭4");
});

test("MIDI exports the exact voiced pitches as three four-beat chords at 90 bpm", async () => {
  const world = smoothestHarmony(await defaultWorlds, blockHarmony());
  const bytes = harmonyMidi(world),
    view = new DataView(bytes.buffer);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), "MThd");
  assert.equal(view.getUint16(8), 0); // single-track format
  assert.equal(view.getUint16(12), 480); // ticks per quarter
  assert.equal(view.getUint32(18), bytes.length - 22);
  assert.deepEqual([...bytes.slice(22, 29)], [0, 255, 81, 3, 10, 44, 43]); // tempo
  const notes: number[] = [],
    ends: number[] = [];
  let at = 32,
    ticks = 0;
  while (at < bytes.length - 4) {
    let delta = 0,
      next: number;
    do {
      next = bytes[at++]!;
      delta = (delta << 7) | (next & 127);
    } while (next & 128);
    ticks += delta;
    const status = bytes[at++]!,
      pitch = bytes[at++]!;
    at++; // velocity
    if (status === 0x90) notes.push(pitch);
    else {
      assert.equal(status, 0x80);
      ends.push(ticks);
    }
  }
  assert.deepEqual(
    notes,
    [0, 1, 2].flatMap((c) => chordNotes(world, c)),
  );
  assert.deepEqual(ends, [
    ...Array(4).fill(1920),
    ...Array(4).fill(3840),
    ...Array(4).fill(5760),
  ]);
});
