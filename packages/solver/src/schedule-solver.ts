import { Session } from "@clingo-dragging/clingo-wasm";
import {
  creationSeed,
  dependencyCandidates,
  dependencyGestureKey,
  parseSchedule,
  scheduleGestureKey,
  scheduleProgram,
  slotsPerDay,
  weekDays,
  type DependencyGesture,
  type ScheduleState,
} from "./schedule.ts";

export interface ScheduleOptions {
  timing: Record<string, ScheduleState[]>;
  connections: Record<string, ScheduleState[]>;
  creation: Record<number, ScheduleState[]>;
  elapsedMs: number;
}

async function nearest(
  session: Session,
  state: ScheduleState,
  atom?: string,
): Promise<ScheduleState | null> {
  const outcome = await session.solve({
    mode: "optN",
    models: 1,
    assumptions: atom ? [{ atom }] : [],
  });
  if (outcome.result === "UNSATISFIABLE") return null;
  if (!outcome.optimal || !outcome.models[0])
    throw new Error("Clingo could not prove a valid nearest schedule.");
  return parseSchedule(outcome.models[0], state);
}

/** Enumerate every gesture target, choosing a proven nearest world per target. */
export async function prepareSchedule(
  rules: string,
  state: ScheduleState,
): Promise<ScheduleOptions> {
  const started = performance.now();
  const timing: ScheduleOptions["timing"] = {},
    connections: ScheduleOptions["connections"] = {};
  for (const task of state.tasks)
    for (const edge of ["start", "duration"] as const) {
      const gesture = { task: task.id, edge };
      const session = await Session.open(
        scheduleProgram(rules, state, gesture),
      );
      try {
        const outcomes: ScheduleState[] = [];
        const boundaries =
          edge === "duration"
            ? Array.from(
                { length: slotsPerDay - (task.start % slotsPerDay) },
                (_, i) => task.start + i + 1,
              )
            : weekDays.flatMap((_, day) =>
                Array.from(
                  { length: slotsPerDay - task.duration + 1 },
                  (_, i) => day * slotsPerDay + i,
                ),
              );
        for (const boundary of boundaries) {
          const world = await nearest(
            session,
            state,
            `${edge === "duration" ? "finishes" : "begins"}(${task.id},${boundary})`,
          );
          if (world) outcomes.push(world);
        }
        timing[scheduleGestureKey(gesture)] = outcomes;
        if (edge === "start") timing[`${task.id}-move`] = outcomes;
      } finally {
        await session.close();
      }
    }
  const gestures: DependencyGesture[] = [
    ...state.tasks.map((task) => ({ kind: "add" as const, from: task.id })),
    ...state.dependencies.map((edge) => ({
      kind: "rewire" as const,
      id: edge.id,
    })),
  ];
  for (const gesture of gestures) {
    const outcomes: ScheduleState[] = [];
    for (const candidate of dependencyCandidates(state, gesture)) {
      const session = await Session.open(scheduleProgram(rules, candidate));
      try {
        const world = await nearest(session, candidate);
        if (world) outcomes.push(world);
      } finally {
        await session.close();
      }
    }
    connections[dependencyGestureKey(gesture)] = outcomes;
  }
  const creation: ScheduleOptions["creation"] = {};
  const seed = creationSeed(state),
    newId = seed.tasks.at(-1)!.id;
  const session = await Session.open(
    scheduleProgram(rules, seed, undefined, newId),
  );
  try {
    // Existing tasks are pinned, leaving at most 5 × 136 legal new intervals.
    const outcome = await session.solve({ models: 0 });
    if (!outcome.exhausted)
      throw new Error("Clingo did not finish enumerating new-task intervals.");
    for (const atoms of outcome.models) {
      const world = parseSchedule(atoms, seed);
      const start = world.tasks.at(-1)!.start;
      (creation[start] ??= []).push(world);
    }
  } finally {
    await session.close();
  }
  return {
    timing,
    connections,
    creation,
    elapsedMs: performance.now() - started,
  };
}
