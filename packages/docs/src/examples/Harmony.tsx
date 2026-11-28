import { useMemo, useState } from "react";
import { translate, type Draggable } from "dragology";
import {
  blockHarmony,
  chordNames,
  chordNotes,
  chordRole,
  chordToneLabel,
  harmonyKey,
  commonTones,
  defaultHarmonySettings,
  harmonyMidi,
  harmonyOutcomes,
  harmonyProgram,
  inversion,
  noteId,
  parseHarmony,
  pitchLabel,
  smoothestHarmony,
  totalMotion,
  transitionMotion,
  transposeHarmony,
  voiceColors,
  voices,
  type HarmonySettings,
  type World,
} from "@clingo-dragging/solver";
import rules from "@clingo-dragging/solver/programs/harmony.lp?raw";
import { KeyWheel } from "./KeyWheel";
import { useWorlds } from "../useWorlds";
import { useChordPlayer } from "../useChordPlayer";
import { DragCanvas, SolverStatus, Stats, type DemoProps } from "../shared";

const chordX = (chord: number) => 200 + chord * 240;
const pitchY = (pitch: number) => 94 + (76 - pitch) * 17;
const pitches = Array.from({ length: 29 }, (_, i) => 76 - i);
const motionLabel = (n: number) =>
  n === 0 ? "hold" : `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
const distance = (a: World, b: World) =>
  Object.entries(a.positions).reduce(
    (sum, [id, p]) => sum + Math.abs(p - b.positions[id]!),
    0,
  );

export function Harmony({ onStats }: DemoProps) {
  const [settings, setSettings] = useState<HarmonySettings>(
    defaultHarmonySettings,
  );
  const [chosen, setChosen] = useState<World>(() => blockHarmony());
  const [pins, setPins] = useState<number[]>([]);
  const [selected, setSelected] = useState("0-3");
  const [solo, setSolo] = useState(-1);
  const [listening, setListening] = useState("your voicings");
  const player = useChordPlayer();
  const names = chordNames(settings.key);
  const program = harmonyProgram(rules, settings, pins, chosen);
  const result = useWorlds(program);
  const worlds = useMemo(
    () => (result.status === "ready" ? result.models.map(parseHarmony) : []),
    [result],
  );
  // A stricter spacing/leap setting may require a different valid voicing.
  const current = useMemo(
    () =>
      worlds.reduce(
        (best, world) =>
          distance(world, chosen) < distance(best, chosen) ? world : best,
        worlds[0] ?? chosen,
      ),
    [worlds, chosen],
  );
  const baseline = blockHarmony(settings.key);
  const ready = result.status === "ready" && worlds.length > 0;
  const commit = (world: World) => {
    player.stop();
    setChosen(world);
  };
  const play = (world: World, label: string) => {
    setListening(label);
    void player.play(
      [0, 1, 2].map((c) =>
        solo < 0 ? chordNotes(world, c) : [world.positions[noteId(c, solo)]!],
      ),
    );
  };
  const changeSetting = (next: Partial<HarmonySettings>) => {
    player.stop();
    if (next.key !== undefined) {
      setPins([]);
      setChosen(transposeHarmony(current, settings.key, next.key));
    } else setChosen(current);
    setSettings((previous) => ({ ...previous, ...next }));
  };
  const draggable = useMemo<Draggable<World>>(
    () =>
      ({ state, d, draggedId, setState }) => {
        const active = draggedId?.replace("harmony-note-", "") ?? selected;
        const activeChord = Number(active.split("-")[0]);
        const targets = harmonyOutcomes(worlds, state, active);
        const supported = new Set(targets.map((w) => w.positions[active]));
        const choose = (pitch: number) => {
          const target = targets.find((w) => w.positions[active] === pitch);
          if (target) {
            player.stop();
            setState(target);
          }
        };
        return (
          <g>
            {[0, 1, 2].map((c) => (
              <g id={`harmony-heading-${c}`}>
                <rect
                  dragologyKey="active"
                  transform={translate(chordX(c) - 108, 16)}
                  width={216}
                  height={570}
                  rx={5}
                  fill={player.activeChord === c ? "#f6ecd9" : "#f7f9f3"}
                />
                <text
                  dragologyKey="chord"
                  transform={translate(chordX(c), 42)}
                  textAnchor="middle"
                  fill="#344a31"
                  fontSize={22}
                  fontWeight={500}
                >
                  {names[c]}
                </text>
                <text
                  dragologyKey="inversion"
                  transform={translate(chordX(c), 65)}
                  textAnchor="middle"
                  fill="#819173"
                  fontSize={11}
                >
                  {["ii", "V", "I"][c]} · {inversion(state, c, settings.key)}
                  {pins.includes(c) ? " · pinned" : ""}
                </text>
              </g>
            ))}
            {pitches.map((p) => (
              <g id={`harmony-row-${p}`} transform={translate(0, pitchY(p))}>
                <rect
                  dragologyKey="row"
                  transform={translate(80, -8)}
                  width={720}
                  height={17}
                  fill={
                    [1, 3, 6, 8, 10].includes(p % 12) ? "#e7ecdf" : "#ffffff"
                  }
                  fillOpacity={0.65}
                />
                <text
                  dragologyKey="pitch"
                  transform={translate(64, 4)}
                  textAnchor="end"
                  fontSize={10}
                  fill="#859277"
                >
                  {pitchLabel(p, settings.key)}
                </text>
                <path
                  dragologyKey="line"
                  d="M80 9H800"
                  stroke="#dce3d3"
                  strokeWidth={0.5}
                />
              </g>
            ))}
            {[0, 1].map((c) =>
              voices.map((_, v) => {
                const p = state.positions[noteId(c, v)]!,
                  q = state.positions[noteId(c + 1, v)]!;
                return (
                  <g id={`harmony-line-${c}-${v}`} pointerEvents="none">
                    <path
                      dragologyKey="line"
                      d={`M${chordX(c) + 49} ${pitchY(p)} C${chordX(c) + 120} ${pitchY(p)},${chordX(c) + 120} ${pitchY(q)},${chordX(c + 1) - 49} ${pitchY(q)}`}
                      fill="none"
                      stroke={voiceColors[v]}
                      strokeWidth={active.endsWith(`-${v}`) ? 2.4 : 1.3}
                      opacity={0.7}
                    />
                    <rect
                      dragologyKey="label-bg"
                      transform={translate(
                        chordX(c) + 105,
                        (pitchY(p) + pitchY(q)) / 2 - 7,
                      )}
                      width={30}
                      height={14}
                      rx={3}
                      fill="#f8faf3"
                    />
                    <text
                      dragologyKey="label"
                      transform={translate(
                        chordX(c) + 120,
                        (pitchY(p) + pitchY(q)) / 2 + 3,
                      )}
                      textAnchor="middle"
                      fontSize={9}
                      fill={voiceColors[v]}
                    >
                      {motionLabel(q - p)}
                    </text>
                  </g>
                );
              }),
            )}
            {[0, 1, 2].map((c) =>
              pitches.map((p) => (
                <g
                  id={`harmony-cell-${c}-${p}`}
                  transform={translate(chordX(c), pitchY(p))}
                  role="button"
                  aria-label={`${names[c]}, ${pitchLabel(p, settings.key)}`}
                  tabIndex={-1}
                  onClick={() => {
                    if (c === activeChord) choose(p);
                  }}
                >
                  <rect
                    dragologyKey="target"
                    transform={translate(-49, -7)}
                    width={98}
                    height={14}
                    rx={3}
                    fill="#cee0b5"
                    fillOpacity={
                      activeChord === c && supported.has(p) ? 0.8 : 0
                    }
                  />
                </g>
              )),
            )}
            {[0, 1, 2].map((c) =>
              voices.map((voice, v) => {
                const id = noteId(c, v),
                  p = state.positions[id]!;
                return (
                  <g
                    id={`harmony-note-${id}`}
                    transform={translate(chordX(c), pitchY(p))}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${names[c]} ${voice.toLowerCase()}`}
                    aria-describedby={`harmony-description-${id}`}
                    style={{
                      cursor: pins.includes(c) ? "default" : "ns-resize",
                    }}
                    onClick={() => setSelected(id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(id);
                      }
                      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                        e.preventDefault();
                        setSelected(id);
                        const outcomes = harmonyOutcomes(
                          worlds,
                          state,
                          id,
                        ).sort((a, b) => a.positions[id]! - b.positions[id]!);
                        const target =
                          e.key === "ArrowUp"
                            ? outcomes.find((w) => w.positions[id]! > p)
                            : outcomes.findLast((w) => w.positions[id]! < p);
                        if (target) {
                          player.stop();
                          setState(target);
                        }
                      }
                    }}
                    dragologyOnDrag={() =>
                      d
                        .closest(harmonyOutcomes(worlds, state, id), {
                          stickiness: 0,
                        })
                        .withDropTransition(140)
                    }
                  >
                    <rect
                      dragologyKey="body"
                      transform={translate(-46, -7)}
                      width={92}
                      height={14}
                      rx={4}
                      fill={voiceColors[v]}
                      stroke={active === id ? "#263e25" : "#ffffff"}
                      strokeWidth={active === id ? 2 : 0.6}
                    />
                    <text
                      dragologyKey="label"
                      transform={translate(0, 3)}
                      textAnchor="middle"
                      fontSize={9}
                      fill="#fffefa"
                      pointerEvents="none"
                    >
                      {pitchLabel(p, settings.key)} ·{" "}
                      {chordToneLabel(c, p, settings.key)}
                    </text>
                  </g>
                );
              }),
            )}
            <text
              id="harmony-axis"
              transform={translate(440, 602)}
              textAnchor="middle"
              fontSize={10}
              fill="#849275"
            >
              One bar per chord · 4/4 · 90 bpm · movement labels in semitones
            </text>
          </g>
        );
      },
    [worlds, selected, settings.key, pins.join(","), player.activeChord],
  );

  return (
    <div className="harmony-workbench">
      <div className="harmony-intro">
        <div>
          <div className="eyebrow">
            THE SAME CHANGES. DIFFERENT CONNECTIONS.
          </div>
          <h3>Where should each voice go?</h3>
          <p>
            Start with block chords. Find a smoother path, then drag any note to
            shape the sound.
          </p>
        </div>
        <button
          className="harmony-smooth"
          disabled={!ready}
          onClick={() => commit(smoothestHarmony(worlds, current))}
        >
          ↝ Find smoothest connection
        </button>
      </div>
      <div className="harmony-controls">
        <KeyWheel
          tonic={settings.key}
          onChange={(key) => changeSetting({ key })}
        />
        <div className="harmony-settings">
          <div className="harmony-key-context">
            <div className="eyebrow">TRANSPOSE THE WHOLE PROGRESSION</div>
            <strong>{harmonyKey(settings.key).name} major</strong>
            <p>
              Drag the green tonic around the circle of fifths. Your voicing
              shapes transpose with it; Clingo finds the closest arrangement
              within the chosen range and limits. Changing key clears chord
              pins.
            </p>
          </div>
          <label>
            Voicing span{" "}
            <select
              value={settings.span}
              onChange={(e) => changeSetting({ span: Number(e.target.value) })}
            >
              <option value={12}>Close · up to an octave</option>
              <option value={19}>Spread · up to a twelfth</option>
            </select>
          </label>
          <label>
            Largest voice leap{" "}
            <select
              value={settings.leap}
              onChange={(e) => changeSetting({ leap: Number(e.target.value) })}
            >
              <option value={5}>Perfect fourth · 5 semitones</option>
              <option value={7}>Perfect fifth · 7 semitones</option>
              <option value={12}>Octave · 12 semitones</option>
            </select>
          </label>
        </div>
      </div>
      <div className="harmony-legend">
        {voices.map((voice, v) => (
          <span key={voice}>
            <i style={{ background: voiceColors[v] }} />
            {voice}
          </span>
        ))}
        <small>
          Drag vertically · arrow keys also work · scroll sideways on small
          screens
        </small>
      </div>
      <div className="harmony-scroll" data-testid="harmony-stage">
        <div className="harmony-canvas">
          {ready ? (
            <DragCanvas
              canvasWidth={840}
              canvasHeight={614}
              draggable={draggable}
              state={current}
              onDropState={commit}
              onDragStatus={(status) => {
                if (
                  status.type === "dragging" &&
                  status.behaviorCtx.draggedId
                ) {
                  player.stop();
                  setSelected(
                    status.behaviorCtx.draggedId.replace("harmony-note-", ""),
                  );
                }
              }}
            />
          ) : (
            <SolverStatus result={result} />
          )}
        </div>
      </div>
      {result.status === "ready" && !ready && pins.length > 0 && (
        <p className="harmony-conflict">
          These pinned voicings cannot satisfy this setting.{" "}
          <button onClick={() => setPins([])}>Clear pins</button> or relax the
          span or leap limit.
        </p>
      )}
      <div className="harmony-chords" data-testid="harmony-data">
        {names.map((name, c) => (
          <div
            key={c}
            className="harmony-chord"
            data-chord={c}
            data-pitches={chordNotes(current, c).join(",")}
          >
            <div>
              <strong>
                {name}
                {chordRole(c, chordNotes(current, c)[0]!, settings.key) !== "1"
                  ? `/${pitchLabel(chordNotes(current, c)[0]!, settings.key).slice(0, -1)}`
                  : ""}
              </strong>
              <button
                aria-label={`${pins.includes(c) ? "Unpin" : "Pin"} ${name} voicing`}
                aria-pressed={pins.includes(c)}
                disabled={!ready}
                onClick={() => {
                  player.stop();
                  setChosen(current);
                  setPins((previous) =>
                    previous.includes(c)
                      ? previous.filter((x) => x !== c)
                      : [...previous, c],
                  );
                }}
              >
                {pins.includes(c) ? "● Pinned" : "○ Pin chord"}
              </button>
            </div>
            <small>{inversion(current, c, settings.key)}</small>
            <p>
              {chordNotes(current, c).map((p, v) => (
                <span key={v} style={{ color: voiceColors[v] }}>
                  {pitchLabel(p, settings.key)}
                </span>
              ))}
            </p>
          </div>
        ))}
      </div>
      <div className="harmony-analysis">
        <div>
          <strong data-testid="total-motion">{totalMotion(current)}</strong>
          <span>semitones of total movement</span>
          <small>
            Block chords: {totalMotion(baseline)} ·{" "}
            {Math.abs(totalMotion(baseline) - totalMotion(current))}{" "}
            {totalMotion(current) <= totalMotion(baseline) ? "fewer" : "more"}
          </small>
        </div>
        <div>
          <strong>{commonTones(current)}</strong>
          <span>notes held in the same voice</span>
          <small>Across the two chord changes</small>
        </div>
        {[0, 1].map((c) => (
          <div key={c} className="harmony-motion">
            <span>
              {names[c]} → {names[c + 1]}
            </span>
            <p>
              {transitionMotion(current, c).map((n, v) => (
                <b key={v} style={{ color: voiceColors[v] }} title={voices[v]}>
                  {motionLabel(n)}
                </b>
              ))}
            </p>
            <small>Bass · tenor · alto · soprano</small>
          </div>
        ))}
      </div>
      <div className="harmony-listen">
        <button
          disabled={!ready}
          onClick={() => play(current, "your voicings")}
        >
          ▶ Play your voicings
        </button>
        <button onClick={() => play(baseline, "block chords")}>
          ▶ Compare block chords
        </button>
        {player.playing && <button onClick={player.stop}>■ Stop</button>}
        <label>
          Listen to{" "}
          <select
            aria-label="Listen to"
            value={solo}
            onChange={(e) => {
              player.stop();
              setSolo(Number(e.target.value));
            }}
          >
            <option value={-1}>All four voices</option>
            {voices.map((voice, v) => (
              <option key={voice} value={v}>
                {voice} alone
              </option>
            ))}
          </select>
        </label>
        <button
          className="text-button"
          disabled={!ready}
          onClick={() => {
            const bytes = harmonyMidi(current);
            const url = URL.createObjectURL(
              new Blob([bytes as Uint8Array<ArrayBuffer>], {
                type: "audio/midi",
              }),
            );
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `ii-V-I-${harmonyKey(settings.key).name.replace("♭", "b").replace("♯", "sharp")}.mid`;
            anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          ↓ Export MIDI
        </button>
        <span role="status">
          {player.playing
            ? `Playing ${listening}${player.activeChord === null ? "" : ` · chord ${player.activeChord + 1} of 3`}`
            : "Ready to listen · 90 bpm"}
        </span>
        {player.error && <p role="alert">{player.error}</p>}
      </div>
      <div className="harmony-explainer">
        <div>
          <h4>Read the connections</h4>
          <p>
            Each color follows one voice. A number shows how many semitones it
            moves; “hold” means a common tone stays in place. The note labels
            show chord roles: root, third, fifth, seventh. Pin a chord to keep
            your favorite voicing while exploring the others.
          </p>
          <p>
            Every chord contains all four chord tones, with no voice crossing.
            Span and leap limits are your arrangement choices. “Smoothest”
            minimizes total movement; it does not decide which sound you should
            prefer.{" "}
            <a
              href="https://viva.pressbooks.pub/openmusictheory/chapter/jazz-voicings/"
              target="_blank"
              rel="noreferrer"
            >
              About jazz voice leading ↗
            </a>
          </p>
        </div>
        <Stats
          result={result}
          compatible={worlds.length}
          label="valid voicing combinations"
          onStats={onStats}
        />
      </div>
      <div className="sr-only">
        {[0, 1, 2].flatMap((c) =>
          voices.map((voice, v) => (
            <span key={noteId(c, v)} id={`harmony-description-${noteId(c, v)}`}>
              {pitchLabel(current.positions[noteId(c, v)]!, settings.key)},{" "}
              {voice}, chord tone{" "}
              {chordRole(c, current.positions[noteId(c, v)]!, settings.key)}
              {pins.includes(c) ? ", pinned" : ""}
            </span>
          )),
        )}
      </div>
    </div>
  );
}
