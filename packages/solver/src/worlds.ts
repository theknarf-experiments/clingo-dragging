/** Complete world states for coordinated dragging. */
export interface World {
  positions: Record<string, number>;
}

export function parseWorld(atoms: string[], predicate: "queen" | "at"): World {
  const positions: Record<string, number> = {};
  const pattern = new RegExp(`^${predicate}\\(([^,]+),(\\d+)\\)$`);
  for (const atom of atoms) {
    const match = pattern.exec(atom);
    if (match) positions[match[1]!] = Number(match[2]);
  }
  return { positions };
}

/** One representative per dragged-item position, minimizing collateral movement. */
export function worldOutcomes(
  worlds: World[],
  current: World,
  item: string,
): World[] {
  const grouped = new Map<number, { world: World; cost: number }>();
  for (const world of worlds) {
    const position = world.positions[item];
    if (position === undefined) continue;
    const cost = Object.entries(current.positions).reduce(
      (sum, [key, value]) =>
        sum + (key === item ? 0 : Math.abs(value - world.positions[key]!)),
      0,
    );
    const best = grouped.get(position);
    if (!best || cost < best.cost) grouped.set(position, { world, cost });
  }
  return [...grouped.values()].map(({ world }) => world);
}
