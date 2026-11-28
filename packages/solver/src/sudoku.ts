export interface Puzzle {
  id: string;
  name: string;
  size: number;
  box: number;
  givens: Record<number, number>;
}

export const puzzles: Puzzle[] = [
  {
    id: "mini",
    name: "4 × 4 · explore",
    size: 4,
    box: 2,
    givens: { 0: 1, 15: 1 },
  },
  {
    id: "classic",
    name: "9 × 9 · classic",
    size: 9,
    box: 3,
    givens: Object.fromEntries(
      [
        "530070000",
        "600195000",
        "098000060",
        "800060003",
        "400803001",
        "700020006",
        "060000280",
        "000419005",
        "000080079",
      ]
        .join("")
        .split("")
        .flatMap((n, i) => (n === "0" ? [] : [[i, Number(n)]])),
    ),
  },
];

/** Stable token identities let Dragology track a number from tray to cell. */
export interface SudokuState {
  placed: Record<string, number>;
}
export const digitOf = (token: string) => Number(token.split("-")[1]);

export function sudokuProgram(rules: string, puzzle: Puzzle): string {
  const givens = Object.entries(puzzle.givens)
    .map(([c, v]) => `given(${c},${v}).`)
    .join("\n");
  return `#const n=${puzzle.size}.\n#const b=${puzzle.box}.\n${givens}\n${rules}`;
}

export function parseSudoku(atoms: string[], size: number): number[] {
  const board = new Array<number>(size * size).fill(0);
  for (const atom of atoms) {
    const match = /^value\((\d+),(\d+)\)$/.exec(atom);
    if (match) board[Number(match[1])] = Number(match[2]);
  }
  if (board.includes(0))
    throw new Error("Solver returned an incomplete Sudoku world.");
  return board;
}

export function compatibleWorlds(
  worlds: number[][],
  state: SudokuState,
): number[][] {
  return worlds.filter((world) =>
    Object.entries(state.placed).every(
      ([id, cell]) => world[cell] === digitOf(id),
    ),
  );
}

export function sudokuOutcomes(
  worlds: number[][],
  puzzle: Puzzle,
  state: SudokuState,
  token: string,
): SudokuState[] {
  const remaining = { ...state.placed };
  delete remaining[token];
  const compatible = compatibleWorlds(worlds, { placed: remaining });
  const occupied = new Set(Object.values(remaining));
  const outcomes: SudokuState[] = [{ placed: remaining }]; // Return to the tray.
  for (let cell = 0; cell < puzzle.size ** 2; cell++) {
    if (puzzle.givens[cell] || occupied.has(cell)) continue;
    if (compatible.some((world) => world[cell] === digitOf(token))) {
      outcomes.push({ placed: { ...remaining, [token]: cell } });
    }
  }
  return outcomes;
}

export function visibleTokens(puzzle: Puzzle, state: SudokuState): string[] {
  const result = Object.keys(state.placed);
  for (let digit = 1; digit <= puzzle.size; digit++) {
    const available =
      puzzle.size -
      Object.values(puzzle.givens).filter((n) => n === digit).length;
    const next = Array.from(
      { length: available },
      (_, i) => `digit-${digit}-${i}`,
    ).find((id) => state.placed[id] === undefined);
    if (next) result.push(next);
  }
  return result;
}
