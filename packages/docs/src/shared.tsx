import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DraggableRenderer, type DraggableRendererProps } from "dragology";

export interface DemoProps {
  onStats: (count: number | null) => void;
}
type Result = {
  status: string;
  error?: string;
  elapsedMs?: number;
  models?: string[][];
  summary?: string;
};

/** Keep Dragology's SVG outermost: its pointer math measures the SVG viewport. */
export function DragCanvas<T extends object>({
  canvasHeight = 564,
  canvasWidth = 540,
  ...props
}: DraggableRendererProps<T> & {
  canvasHeight?: number;
  canvasWidth?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(canvasWidth);
  useLayoutEffect(() => {
    const element = container.current!;
    setWidth(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry!.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={container}
      className="canvas-frame"
      style={{
        aspectRatio: `${canvasWidth} / ${canvasHeight}`,
        maxWidth: canvasWidth,
      }}
    >
      <div
        className="canvas-scale"
        style={{
          transform: `scale(${width / canvasWidth})`,
          height: canvasHeight,
          width: canvasWidth,
        }}
      >
        <DraggableRenderer
          {...props}
          width={canvasWidth}
          height={canvasHeight}
        />
      </div>
    </div>
  );
}

export function SolverStatus({ result }: { result: Result }) {
  return (
    <div className="solver-placeholder" role="status">
      <span className={result.status === "loading" ? "loader" : "error-symbol"}>
        {result.status === "loading" ? "◌" : "!"}
      </span>
      <strong>
        {result.status === "loading"
          ? "Finding possible worlds…"
          : result.status === "error"
            ? "Could not solve this program"
            : "No valid worlds"}
      </strong>
      <span>
        {result.error ??
          (result.status === "loading"
            ? "Clingo is running locally in a Web Worker."
            : "The constraints have no solution.")}
      </span>
    </div>
  );
}

export function Stats({
  result,
  compatible,
  onStats,
  label,
}: DemoProps & { result: Result; compatible: number; label: string }) {
  useEffect(() => {
    onStats(result.status === "ready" ? compatible : null);
  }, [result.status, compatible, onStats]);
  return (
    <div className="solver-stats" aria-live="polite">
      <div>
        <strong data-testid="world-count">
          {result.status === "ready" ? compatible : "—"}
        </strong>
        <span>{label}</span>
      </div>
      <div className="solve-meta">
        <span className={`dot ${result.status === "ready" ? "ready" : ""}`} />
        {result.status === "ready"
          ? `${result.summary ?? `Enumerated ${result.models?.length}`} · ${Math.max(1, Math.round(result.elapsedMs ?? 0))} ms`
          : result.status === "error"
            ? "Solver error"
            : "Starting Clingo…"}
      </div>
      <span className="local-label">WebAssembly · on your device</span>
    </div>
  );
}
