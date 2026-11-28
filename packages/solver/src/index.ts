import { answerSets, solve } from "@clingo-dragging/clingo-wasm";

export * from "./sudoku.ts";
export * from "./worlds.ts";
export * from "./schedule.ts";
export * from "./schedule-solver.ts";
export * from "./harmony.ts";

export interface Enumeration {
  models: string[][];
  elapsedMs: number;
}

/** Never pass a truncated sample off as the space of legal outcomes. */
export async function enumerate(
  program: string,
  maxModels = 10_000,
): Promise<Enumeration> {
  const start = performance.now();
  const result = await solve(program, {
    models: maxModels,
    args: ["--time-limit=10"],
  });
  if (result.Result === "UNKNOWN" || result.Models.More !== "no") {
    throw new Error(
      "Enumeration did not finish. Use a smaller world space or add constraints.",
    );
  }
  if (result.Result !== "SATISFIABLE" && result.Result !== "UNSATISFIABLE") {
    throw new Error(`Unexpected solver result: ${result.Result}`);
  }
  return { models: answerSets(result), elapsedMs: performance.now() - start };
}
