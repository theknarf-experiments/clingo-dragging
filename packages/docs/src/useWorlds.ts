import { useEffect, useState } from "react";
import type { Enumeration } from "@clingo-dragging/solver";

type Result =
  | { status: "loading" }
  | { status: "error"; error: string }
  | ({ status: "ready" } & Enumeration);

/** Termination cancels stale solves when switching examples or puzzles. */
export function useWorlds(program: string): Result {
  const [result, setResult] = useState<{ program: string; result: Result }>({
    program,
    result: { status: "loading" },
  });
  useEffect(() => {
    const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) =>
      setResult({
        program,
        result: data.ok
          ? { status: "ready", models: data.models, elapsedMs: data.elapsedMs }
          : { status: "error", error: data.error },
      });
    worker.onerror = (event) =>
      setResult({
        program,
        result: {
          status: "error",
          error: event.message || "Could not load the WebAssembly solver.",
        },
      });
    worker.postMessage(program);
    return () => worker.terminate();
  }, [program]);
  return result.program === program ? result.result : { status: "loading" };
}
