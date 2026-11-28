import { useEffect, useMemo, useState } from "react";
import {
  commitSchedule,
  scheduleStateKey,
  type ScheduleOptions,
  type ScheduleState,
} from "@clingo-dragging/solver";

type Result =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; options: ScheduleOptions };

export function useSchedule(rules: string, state: ScheduleState): Result {
  const key = scheduleStateKey(state);
  const [answer, setAnswer] = useState<{ key: string; result: Result } | null>(
    null,
  );
  useEffect(() => {
    const worker = new Worker(
      new URL("./schedule.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }) =>
      setAnswer({
        key,
        result: data.ok
          ? { status: "ready", options: data.options }
          : { status: "error", error: data.error },
      });
    worker.onerror = (event) =>
      setAnswer({
        key,
        result: {
          status: "error",
          error: event.message || "Could not load the schedule solver.",
        },
      });
    worker.postMessage({ rules, state: commitSchedule(state) });
    return () => worker.terminate();
    // Labels are presentation data; renaming should not restart the solver.
  }, [rules, key]);
  const metadata = JSON.stringify(
    state.tasks.map(({ id, label, color }) => ({ id, label, color })),
  );
  return useMemo(() => {
    if (answer?.key !== key) return { status: "loading" };
    if (answer.result.status !== "ready") return answer.result;
    const names = new Map(state.tasks.map((task) => [task.id, task]));
    const refresh = (world: ScheduleState): ScheduleState => ({
      ...world,
      tasks: world.tasks.map((task) => {
        const current = names.get(task.id);
        return current
          ? { ...task, label: current.label, color: current.color }
          : task;
      }),
    });
    const bank = (entries: Record<string, ScheduleState[]>) =>
      Object.fromEntries(
        Object.entries(entries).map(([gesture, worlds]) => [
          gesture,
          worlds.map(refresh),
        ]),
      );
    return {
      status: "ready",
      options: {
        ...answer.result.options,
        timing: bank(answer.result.options.timing),
        connections: bank(answer.result.options.connections),
        creation: bank(answer.result.options.creation),
      },
    };
  }, [answer, key, metadata]);
}
