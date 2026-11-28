import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  compatibleWorlds,
  digitOf,
  enumerate,
  parseSudoku,
  parseWorld,
  initialSchedule,
  slotsPerDay,
  taskDay,
  taskEnd,
  weekDays,
  removeScheduleTask,
  prepareSchedule,
  scheduleProgram,
  scheduleStateKey,
  type ScheduleState,
  scheduleTime,
  puzzles,
  sudokuOutcomes,
  sudokuProgram,
  worldOutcomes,
  type SudokuState,
} from "./index.ts";

const rules = (name: string) =>
  readFileSync(new URL(`./programs/${name}.lp`, import.meta.url), "utf8");

test("all mini Sudoku worlds obey every Sudoku constraint and both clues", async () => {
  const puzzle = puzzles[0]!;
  const { models } = await enumerate(sudokuProgram(rules("sudoku"), puzzle));
  assert.equal(models.length, 18);
  for (const model of models) {
    const board = parseSudoku(model, 4);
    assert.equal(board[0], 1);
    assert.equal(board[15], 1);
    for (let i = 0; i < 4; i++) {
      assert.equal(new Set(board.slice(i * 4, i * 4 + 4)).size, 4);
      assert.equal(new Set([0, 1, 2, 3].map((j) => board[j * 4 + i])).size, 4);
      const box = Math.floor(i / 2) * 8 + (i % 2) * 2;
      assert.equal(
        new Set([board[box], board[box + 1], board[box + 4], board[box + 5]])
          .size,
        4,
      );
    }
  }
});

test("the classic Sudoku exhaustively enumerates its one complete solution", async () => {
  const puzzle = puzzles[1]!;
  const { models } = await enumerate(sudokuProgram(rules("sudoku"), puzzle));
  assert.equal(models.length, 1);
  const board = parseSudoku(models[0]!, 9);
  assert.equal(board[2], 4);
  assert.equal(board.length, 81);
  for (const [cell, value] of Object.entries(puzzle.givens))
    assert.equal(board[Number(cell)], value);
});

test("every Sudoku gesture keeps a full solution, preserves other tokens, and can be undone", async () => {
  const puzzle = puzzles[0]!;
  const worlds = (
    await enumerate(sudokuProgram(rules("sudoku"), puzzle))
  ).models.map((a) => parseSudoku(a, 4));
  let state: SudokuState = { placed: {} };
  for (const token of ["digit-2-0", "digit-3-0", "digit-4-0", "digit-2-1"]) {
    const outcomes = sudokuOutcomes(worlds, puzzle, state, token);
    for (const next of outcomes) {
      assert.ok(compatibleWorlds(worlds, next).length > 0);
      assert.equal(
        new Set(Object.values(next.placed)).size,
        Object.values(next.placed).length,
      );
      for (const [id, cell] of Object.entries(state.placed))
        if (id !== token) assert.equal(next.placed[id], cell);
      for (const cell of Object.values(next.placed))
        assert.equal(puzzle.givens[cell], undefined);
    }
    state = outcomes.find((s) => s.placed[token] !== undefined) ?? state;
  }
  for (const [id, cell] of Object.entries(state.placed)) {
    assert.ok(
      compatibleWorlds(worlds, state).every((w) => w[cell] === digitOf(id)),
    );
    const remove = sudokuOutcomes(worlds, puzzle, state, id).find(
      (s) => s.placed[id] === undefined,
    );
    assert.ok(remove);
    assert.ok(
      compatibleWorlds(worlds, remove).length >=
        compatibleWorlds(worlds, state).length,
    );
  }
});

test("five queens has ten complete nonattacking worlds; all drag outcomes are among them", async () => {
  const worlds = (await enumerate(rules("queens"))).models.map((a) =>
    parseWorld(a, "queen"),
  );
  assert.equal(worlds.length, 10);
  for (const world of worlds) {
    const queens = Object.entries(world.positions);
    assert.equal(queens.length, 5);
    assert.equal(new Set(Object.values(world.positions)).size, 5);
    for (const [c, r] of queens)
      for (const [d, s] of queens) {
        if (c !== d)
          assert.notEqual(Math.abs(r - s), Math.abs(Number(c) - Number(d)));
      }
    for (let col = 0; col < 5; col++) {
      const outcomes = worldOutcomes(worlds, world, String(col));
      assert.equal(outcomes.length, 5);
      for (const next of outcomes) assert.ok(worlds.includes(next));
    }
  }
});

function assertSchedule(state: ScheduleState) {
  for (const task of state.tasks) {
    assert.ok(task.start >= 0 && taskEnd(task) <= 80 && task.duration >= 1);
    assert.equal(
      taskDay(task),
      Math.floor((taskEnd(task) - 1) / slotsPerDay),
      "no task spans overnight",
    );
    for (const other of state.tasks)
      if (other.id !== task.id)
        assert.ok(
          taskEnd(task) <= other.start || taskEnd(other) <= task.start,
          "no overlapping tasks",
        );
  }
  for (const edge of state.dependencies)
    assert.ok(
      taskEnd(state.tasks.find((task) => task.id === edge.from)!) <=
        state.tasks.find((task) => task.id === edge.to)!.start,
    );
  return state.tasks.map((task) => task.duration);
}

const preparedInitial = prepareSchedule(rules("schedule"), initialSchedule);
const initialDurations = initialSchedule.tasks.map((task) => task.duration);

test("five-day queries preserve durations on start moves and resize just the selected duration", async () => {
  const options = await preparedInitial;
  for (const task of initialSchedule.tasks)
    for (const edge of ["start", "duration", "move"] as const) {
      const outcomes = options.timing[`${task.id}-${edge}`]!;
      assert.ok(outcomes.length > 0);
      for (const world of outcomes) {
        assertSchedule(world);
        for (const other of world.tasks)
          if (other.id !== task.id || edge !== "duration")
            assert.equal(
              other.duration,
              initialSchedule.tasks.find((t) => t.id === other.id)!.duration,
            );
        if (edge === "duration")
          assert.equal(
            world.tasks.find((t) => t.id === task.id)!.start,
            task.start,
          );
      }
    }
  const long = options.timing["research-duration"]!.find(
    (world) => world.tasks.find((t) => t.id === "research")!.duration === 16,
  )!;
  assert.ok(
    long,
    "an eight-hour task fits in a workday without an artificial two-hour cap",
  );
  assert.deepEqual(assertSchedule(long), [16, 2, 6, 2]);
  assert.ok(
    options.timing["review-start"]!.some(
      (world) => taskDay(world.tasks.find((t) => t.id === "review")!) === 4,
    ),
  );
  assert.ok(
    options.timing["review-start"]!.some(
      (world) => world.tasks.find((t) => t.id === "review")!.start === 0,
    ),
  );
  assert.equal(scheduleTime(0), "09:00");
  assert.equal(scheduleTime(16), "17:00");
  assert.equal(weekDays.length, 5);
});

test("dependency edits are data-driven, reject cycles, and keep all durations fixed", async () => {
  const options = await preparedInitial;
  assert.ok(
    !options.connections["add:build"]!.some(
      (world) => world.draft?.to === "research",
    ),
    "reverse edge closes a cycle",
  );
  assert.ok(
    options.connections["add:review"]!.some(
      (world) => world.draft?.to === "research",
    ),
    "Review is initially independent",
  );
  const rewire = options.connections["rewire:research-sketch"]!.find(
    (world) =>
      world.dependencies.find((edge) => edge.id === "research-sketch")?.to ===
      "review",
  );
  assert.ok(rewire);
  for (const worlds of Object.values(options.connections))
    for (const world of worlds)
      assert.deepEqual(assertSchedule(world), initialDurations);
  assert.ok(
    !scheduleProgram(rules("schedule"), {
      ...initialSchedule,
      dependencies: [],
    }).includes("before(research,sketch)."),
  );
  assert.equal(
    scheduleStateKey(initialSchedule),
    scheduleStateKey({
      ...initialSchedule,
      tasks: initialSchedule.tasks.map((task) => ({
        ...task,
        label: "Renamed",
      })),
    }),
  );
  assert.equal(
    scheduleStateKey(initialSchedule),
    scheduleStateKey({
      ...initialSchedule,
      draft: { from: "research", to: "review" },
    }),
  );
});

test("locked meetings are fixed in every gesture and conflicting dependencies are rejected", async () => {
  const locked = {
    ...initialSchedule,
    tasks: initialSchedule.tasks.map((task) =>
      task.id === "sketch" ? { ...task, locked: true } : task,
    ),
  };
  const options = await prepareSchedule(rules("schedule"), locked);
  for (const worlds of [
    ...Object.values(options.timing),
    ...Object.values(options.connections),
    ...Object.values(options.creation),
  ]) {
    for (const world of worlds)
      assert.deepEqual(
        world.tasks.find((task) => task.id === "sketch"),
        locked.tasks.find((task) => task.id === "sketch"),
      );
  }
  assert.equal(options.timing["sketch-move"]!.length, 1);
  assert.equal(options.timing["sketch-duration"]!.length, 1);
  assert.ok(
    !options.timing["research-move"]!.some(
      (world) =>
        world.tasks.find((task) => task.id === "research")!.start === 2,
    ),
  );
  assert.ok(
    !options.connections["add:review"]!.some(
      (world) => world.draft?.to === "sketch",
    ),
  );
  assert.ok(
    (await preparedInitial).connections["add:review"]!.some(
      (world) => world.draft?.to === "sketch",
    ),
  );
  assert.notEqual(scheduleStateKey(initialSchedule), scheduleStateKey(locked));
  assert.ok(
    scheduleProgram(rules("schedule"), locked).includes("locked(sketch)."),
  );
});

test("creating and deleting tasks preserves valid data, including an empty week", async () => {
  const options = await preparedInitial;
  const added = options.creation[64]!.find(
    (world) => world.tasks.at(-1)!.duration === 6,
  )!;
  assert.ok(added);
  assert.equal(added.tasks.length, 5);
  assert.deepEqual(added.tasks.slice(0, 4), initialSchedule.tasks);
  assertSchedule(added);
  const deleted = removeScheduleTask(added, "sketch");
  assert.equal(deleted.tasks.length, 4);
  assert.ok(
    !deleted.dependencies.some(
      (edge) => edge.from === "sketch" || edge.to === "sketch",
    ),
  );
  assertSchedule(deleted);
  for (const worlds of Object.values(options.creation))
    for (const world of worlds) {
      assertSchedule(world);
      assert.deepEqual(world.tasks.slice(0, 4), initialSchedule.tasks);
    }
  const empty = initialSchedule.tasks.reduce(
    (state, task) => removeScheduleTask(state, task.id),
    initialSchedule,
  );
  assert.equal(empty.tasks.length, 0);
  assert.equal(empty.dependencies.length, 0);
  const available = await prepareSchedule(rules("schedule"), empty);
  assert.equal(Object.keys(available.timing).length, 0);
  assert.equal(Object.values(available.creation).flat().length, 680);
});

test("enumeration reports unsatisfiability and rejects truncated or malformed programs", async () => {
  assert.deepEqual((await enumerate("a. :- a.")).models, []);
  await assert.rejects(
    () => enumerate("1 { x(1..10) } 1. #show x/1.", 1),
    /Enumeration did not finish/,
  );
  await assert.rejects(() => enumerate("this is not ASP ###"));
});
