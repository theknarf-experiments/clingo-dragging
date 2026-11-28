import { useMemo } from "react";
import { translate, type Draggable } from "dragology";
import { chordNames, harmonyKey, harmonyKeys } from "@clingo-dragging/solver";
import { DragCanvas } from "../shared";

type KeyState = { tonic: number };
const states = harmonyKeys.map((key) => ({ tonic: key.key }));
function keyPosition(tonic: number) {
  const index = harmonyKeys.findIndex((key) => key.key === tonic);
  const angle = (index * Math.PI) / 6 - Math.PI / 2;
  return translate(130 + 92 * Math.cos(angle), 120 + 92 * Math.sin(angle));
}

export function KeyWheel({
  tonic,
  onChange,
}: {
  tonic: number;
  onChange: (tonic: number) => void;
}) {
  const draggable = useMemo<Draggable<KeyState>>(
    () =>
      ({ state, d, setState }) => (
        <g>
          <circle
            id="key-orbit"
            transform={translate(130, 120)}
            r={92}
            fill="none"
            stroke="#d4ddc8"
            strokeWidth={1}
          />
          <text
            id="key-caption"
            transform={translate(130, 97)}
            textAnchor="middle"
            fontSize={8}
            letterSpacing={2}
            fill="#9ba68e"
          >
            DRAG THE TONIC
          </text>
          <text
            id="key-name"
            transform={translate(130, 123)}
            textAnchor="middle"
            fontSize={21}
            fill="#496139"
          >
            {harmonyKey(state.tonic).name} major
          </text>
          <text
            id="key-changes"
            transform={translate(130, 145)}
            textAnchor="middle"
            fontSize={10}
            fill="#7f916f"
          >
            {chordNames(state.tonic).join(" · ")}
          </text>
          {harmonyKeys.map((key) => (
            <g
              id={`harmony-key-target-${key.key}`}
              transform={keyPosition(key.key)}
              role="button"
              tabIndex={0}
              aria-label={`Set key to ${key.name} major`}
              onClick={() => setState({ tonic: key.key })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setState({ tonic: key.key });
                }
              }}
            >
              <circle
                dragologyKey="target"
                r={17}
                fill="#f9fbf4"
                stroke="#d4ddc8"
              />
              <text
                dragologyKey="label"
                transform={translate(0, 4)}
                textAnchor="middle"
                fontSize={12}
                fill="#80916f"
              >
                {key.name}
              </text>
            </g>
          ))}
          <g
            id="harmony-key-tonic"
            transform={keyPosition(state.tonic)}
            role="button"
            tabIndex={0}
            aria-label="Drag tonic around the circle of fifths"
            style={{ cursor: "grab" }}
            dragologyOnDrag={() =>
              d.closest(states, { stickiness: 0 }).withDropTransition(140)
            }
            onKeyDown={(event) => {
              if (
                ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(
                  event.key,
                )
              ) {
                event.preventDefault();
                const index = harmonyKeys.findIndex(
                  (key) => key.key === state.tonic,
                );
                const direction =
                  event.key === "ArrowRight" || event.key === "ArrowUp"
                    ? 1
                    : -1;
                setState(states[(index + direction + 12) % 12]!);
              }
            }}
          >
            <circle
              dragologyKey="puck"
              r={19}
              fill="#587542"
              stroke="#405d2d"
              strokeWidth={1.5}
            />
            <text
              dragologyKey="tonic"
              transform={translate(0, 5)}
              textAnchor="middle"
              fontSize={14}
              fill="#fffefa"
              pointerEvents="none"
            >
              {harmonyKey(state.tonic).name}
            </text>
          </g>
        </g>
      ),
    [],
  );
  return (
    <div
      className="harmony-key-wheel"
      aria-label="Key, circle of fifths"
      data-testid="key-wheel"
    >
      <DragCanvas
        draggable={draggable}
        state={{ tonic }}
        onDropState={(state) => {
          if (state.tonic !== tonic) onChange(state.tonic);
        }}
        canvasWidth={260}
        canvasHeight={240}
      />
      <small>Follow the fifths, or jump to any key.</small>
    </div>
  );
}
