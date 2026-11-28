import {
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

// React and Dragology can log caught render errors as well as throw page errors.
const test = base.extend<{ browserErrors: string[] }>({
  browserErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (
          msg.type() === "error" &&
          /Error:|An error occurred|Assertion failed|key prop/.test(msg.text())
        )
          errors.push(msg.text());
      });
      await use(errors);
      expect(
        errors,
        "no uncaught errors or React/Dragology rendering failures",
      ).toEqual([]);
    },
    { auto: true },
  ],
});

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Expected a visible drag target");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(
  page: Page,
  token: Locator,
  target: Locator,
  vertical = false,
) {
  if (await page.getByTestId("schedule-stage").count())
    await waitForSchedule(page);
  await token.scrollIntoViewIfNeeded();
  const from = await center(token),
    to = await center(target);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(vertical ? from.x : to.x, to.y, { steps: 16 });
  // Dragology computes its preview on animation frames; let the last move land.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.mouse.up();
}

async function expectSameCenter(a: Locator, b: Locator) {
  await expect
    .poll(async () => {
      const p = await center(a),
        q = await center(b);
      return Math.hypot(p.x - q.x, p.y - q.y);
    })
    .toBeLessThan(2);
}

async function waitForWorlds(page: Page, count: number) {
  await expect(page.getByTestId("world-count")).toHaveText(String(count), {
    timeout: 15_000,
  });
  await expect(
    page.locator(".stage svg, [data-testid=harmony-stage] svg").first(),
  ).toBeVisible();
}

async function waitForSchedule(page: Page) {
  await expect(page.getByTestId("schedule-stage")).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 25_000 },
  );
  await expect(page.getByTestId("world-count")).not.toHaveText("—");
}

test("all examples enumerate real WASM worlds and mount without errors", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Clingo × Dragology/);
  await waitForWorlds(page, 18);
  await expect(page.locator('[id^="cell-"]')).toHaveCount(16);
  await page.getByRole("link", { name: /Five queens/ }).click();
  await waitForWorlds(page, 10);
  await expect(page.locator('[id^="queen-"]')).toHaveCount(5);
  await page.getByRole("link", { name: /Studio schedule/ }).click();
  await waitForSchedule(page);
  await expect(page.locator('[id^="task-"][id$="-move"]')).toHaveCount(4);
  await expect(page.locator('[id^="task-"][id$="-start"]')).toHaveCount(0);
  await expect(page.locator('[id^="task-"][id$="-duration"]')).toHaveCount(4);
  await page.getByRole("link", { name: /Sudoku Incremental/ }).click();
  await waitForWorlds(page, 18);
});

test("Sudoku accepts valid drops, rejects duplicates and clues, and returns tokens to the tray", async ({
  page,
}) => {
  await page.goto("/#sudoku");
  await waitForWorlds(page, 18);
  const two = page.locator('[id="digit-2-0"]');
  await drag(page, two, page.locator('[id="cell-1"]'));
  await expectSameCenter(two, page.locator('[id="cell-1"]'));
  await expect(page.getByText("3 / 16 cells filled")).toBeVisible();
  const narrowedCount = Number(
    await page.getByTestId("world-count").innerText(),
  );
  expect(narrowedCount).toBeGreaterThan(0);
  expect(narrowedCount).toBeLessThan(18);

  const duplicate = page.locator('[id="digit-2-1"]');
  const trayPosition = await center(duplicate);
  await drag(page, duplicate, page.locator('[id="cell-2"]'));
  await expect
    .poll(async () =>
      Math.hypot(
        (await center(duplicate)).x - trayPosition.x,
        (await center(duplicate)).y - trayPosition.y,
      ),
    )
    .toBeLessThan(2);
  await expect(page.getByTestId("world-count")).toHaveText(
    String(narrowedCount),
  );
  await drag(page, duplicate, page.locator('[id="cell-0"]'));
  await expect(page.getByText("3 / 16 cells filled")).toBeVisible();
  await expect
    .poll(async () => (await center(duplicate)).y)
    .toBeCloseTo(trayPosition.y, 0);

  // The next token is sitting at the original token's tray location.
  await drag(page, two, duplicate);
  await waitForWorlds(page, 18);
  await expect(page.getByText("2 / 16 cells filled")).toBeVisible();
  await expect(page.locator('[id="digit-2-1"]')).toHaveCount(0);
});

test("Sudoku supports keyboard placement, candidates toggle, and reset", async ({
  page,
}) => {
  await page.goto("/");
  await waitForWorlds(page, 18);
  const three = page.getByRole("button", { name: "Select 3", exact: true });
  await three.focus();
  await page.keyboard.press("Enter");
  const cell = page.getByRole("button", {
    name: "Row 1, column 3",
    exact: true,
  });
  await cell.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("3 / 16 cells filled")).toBeVisible();
  await expectSameCenter(
    page.locator('[id="digit-3-0"]'),
    page.locator('[id="cell-2"]'),
  );
  const hints = page.locator('[id="cell-3"] text');
  await expect(hints).toHaveCount(1);
  await page.getByLabel("Show possible numbers").uncheck();
  await expect(hints).toHaveCount(0);
  await page.getByRole("button", { name: "Reset board" }).click();
  await waitForWorlds(page, 18);
  await expect(page.getByText("2 / 16 cells filled")).toBeVisible();
});

test("classic Sudoku loads all 81 cells and only allows the solved value", async ({
  page,
}) => {
  await page.goto("/");
  await waitForWorlds(page, 18);
  await page.getByRole("button", { name: "9 × 9 · classic" }).click();
  await waitForWorlds(page, 1);
  await expect(page.locator('[id^="cell-"]')).toHaveCount(81);
  await expect(page.getByText("30 / 81 cells filled")).toBeVisible();
  await drag(
    page,
    page.locator('[id="digit-4-0"]'),
    page.locator('[id="cell-2"]'),
  );
  await expectSameCenter(
    page.locator('[id="digit-4-0"]'),
    page.locator('[id="cell-2"]'),
  );
  await expect(page.getByText("31 / 81 cells filled")).toBeVisible();
  const wrongNumber = page.locator('[id="digit-1-0"]');
  const trayPosition = await center(wrongNumber);
  await drag(page, wrongNumber, page.locator('[id="cell-3"]')); // The solved value here is 6.
  await expect
    .poll(async () =>
      Math.hypot(
        (await center(wrongNumber)).x - trayPosition.x,
        (await center(wrongNumber)).y - trayPosition.y,
      ),
    )
    .toBeLessThan(2);
  await expect(page.getByText("31 / 81 cells filled")).toBeVisible();
  await page.getByRole("button", { name: "4 × 4 · explore" }).click();
  await waitForWorlds(page, 18);
  await expect(page.getByText("2 / 16 cells filled")).toBeVisible();
});

test("a whole Sudoku can be completed and reset without breaking token identities", async ({
  page,
}) => {
  await page.goto("/");
  await waitForWorlds(page, 18);
  const solution = [1, 2, 3, 4, 3, 4, 1, 2, 4, 1, 2, 3, 2, 3, 4, 1];
  const used: Record<number, number> = {};
  for (let cell = 1; cell < 15; cell++) {
    const digit = solution[cell]!;
    const copy = used[digit] ?? 0;
    used[digit] = copy + 1;
    await page.locator(`[id="digit-${digit}-${copy}"]`).focus();
    await page.keyboard.press("Enter");
    await page.locator(`[id="cell-${cell}"]`).focus();
    await page.keyboard.press("Enter");
    await expectSameCenter(
      page.locator(`[id="digit-${digit}-${copy}"]`),
      page.locator(`[id="cell-${cell}"]`),
    );
  }
  await waitForWorlds(page, 1);
  await expect(page.getByRole("status")).toHaveText(
    "✓ Solved. Every constraint is satisfied.",
  );
  await page.getByRole("button", { name: "Reset board" }).click();
  await waitForWorlds(page, 18);
  await expect(page.getByText("2 / 16 cells filled")).toBeVisible();
  await expect(page.locator('[id^="digit-"]')).toHaveCount(4);
});

async function queenRows(page: Page) {
  const origin = await center(page.locator('[id="square-0-0"]'));
  const step = (await center(page.locator('[id="square-0-1"]'))).y - origin.y;
  return Promise.all(
    [0, 1, 2, 3, 4].map(async (col) => {
      const at = await center(page.locator(`[id="queen-${col}"]`));
      expect(Math.abs(at.x - (origin.x + col * step))).toBeLessThan(2);
      return Math.round((at.y - origin.y) / step);
    }),
  );
}

test("queen dragging rearranges a whole world without row or diagonal conflicts", async ({
  page,
}) => {
  await page.goto("/#queens");
  await waitForWorlds(page, 10);
  const before = await queenRows(page);
  const targetRow = (before[0]! + 1) % 5;
  await drag(
    page,
    page.locator('[id="queen-0"]'),
    page.locator(`[id="square-0-${targetRow}"]`),
  );
  await expectSameCenter(
    page.locator('[id="queen-0"]'),
    page.locator(`[id="square-0-${targetRow}"]`),
  );
  const after = await queenRows(page);
  expect(after[0]).toBe(targetRow);
  expect(after.slice(1)).not.toEqual(before.slice(1));
  expect(new Set(after).size).toBe(5);
  for (let c = 0; c < 5; c++)
    for (let d = c + 1; d < 5; d++)
      expect(Math.abs(after[c]! - after[d]!)).not.toBe(d - c);
  await page.getByRole("button", { name: "Reset queens" }).click();
  await expect.poll(() => queenRows(page)).toEqual(before);
});

type WeekData = {
  tasks: Array<{
    id: string;
    label: string;
    start: number;
    duration: number;
    locked?: boolean;
  }>;
  dependencies: Array<{ id: string; from: string; to: string }>;
};
async function readWeek(page: Page): Promise<WeekData> {
  return JSON.parse((await page.getByTestId("schedule-data").textContent())!);
}
function expectValidWeek(data: WeekData) {
  for (const task of data.tasks) {
    expect(task.duration).toBeGreaterThanOrEqual(1);
    expect(task.start).toBeGreaterThanOrEqual(0);
    expect(task.start + task.duration).toBeLessThanOrEqual(80);
    expect(Math.floor(task.start / 16)).toBe(
      Math.floor((task.start + task.duration - 1) / 16),
    );
    for (const other of data.tasks)
      if (task.id !== other.id)
        expect(
          task.start + task.duration <= other.start ||
            other.start + other.duration <= task.start,
        ).toBeTruthy();
  }
  for (const edge of data.dependencies) {
    const from = data.tasks.find((t) => t.id === edge.from)!,
      to = data.tasks.find((t) => t.id === edge.to)!;
    expect(from.start + from.duration).toBeLessThanOrEqual(to.start);
  }
}
const durations = (data: WeekData) =>
  Object.fromEntries(data.tasks.map((t) => [t.id, t.duration]));

async function expectTaskAt(
  page: Page,
  id: string,
  start: number,
  duration: number,
) {
  const day = Math.floor(start / 16),
    end = (start % 16) + duration;
  await expectSameCenter(
    page.locator(`[id="task-${id}-duration"]`),
    page.locator(`[id="slot-${day}-${end}"]`),
  );
}

test("week shows five days, an independent task, and a bottom-edge resize without start handles", async ({
  page,
}, testInfo) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  await expect(page.locator('[id^="day-"]')).toHaveCount(5);
  await expect(page.locator('[id^="task-"][id$="-start"]')).toHaveCount(0);
  const before = await readWeek(page);
  expect(before.dependencies).toHaveLength(2);
  expect(
    before.dependencies.some(
      (edge) => edge.from === "review" || edge.to === "review",
    ),
  ).toBeFalsy();
  const cue = page
    .getByRole("button", { name: "Resize Research duration" })
    .locator(".resize-cue")
    .first();
  await expect(cue).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Resize Research duration" }).hover();
  await expect(cue).toHaveCSS("opacity", "1");
  await drag(
    page,
    page.getByRole("button", { name: "Resize Research duration" }),
    page.locator('[id="slot-0-6"]'),
  );
  await expect
    .poll(
      async () =>
        (await readWeek(page)).tasks.find((t) => t.id === "research")!.duration,
    )
    .toBe(6);
  await expectTaskAt(page, "research", 0, 6);
  const resized = await readWeek(page);
  expectValidWeek(resized);
  expect(durations(resized)).toEqual({
    research: 6,
    sketch: 2,
    build: 6,
    review: 2,
  });
  await waitForSchedule(page);
  await page
    .locator(".week-scroll")
    .screenshot({ path: testInfo.outputPath("workweek-desktop.png") });
});

test("resizing always picks the nearest valid endpoint through gaps and beyond bounds", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const edge = page.getByRole("button", { name: "Resize Research duration" });
  await edge.scrollIntoViewIfNeeded();
  const origin = await center(page.locator('[id="slot-0-0"]'));
  const step = (await center(page.locator('[id="slot-0-1"]'))).y - origin.y;
  const start = await center(edge);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const [position, expected] of [
    [4.4, 4],
    [4.6, 5],
    [5.4, 5],
    [5.6, 6],
    [6.4, 6],
    [6.6, 7],
    [-1, 1],
    [17, 16],
    [6.6, 7],
  ]) {
    await page.mouse.move(start.x, origin.y + position! * step, { steps: 4 });
    await expectSameCenter(edge, page.locator(`[id="slot-0-${expected}"]`));
  }
  await page.mouse.up();
  await expect
    .poll(
      async () =>
        (await readWeek(page)).tasks.find((task) => task.id === "research")!
          .duration,
    )
    .toBe(7);
  expect(durations(await readWeek(page))).toEqual({
    research: 7,
    sketch: 2,
    build: 6,
    review: 2,
  });
  expectValidWeek(await readWeek(page));
});

test("movement snaps through half-hour gaps without resetting dependent previews", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const before = await readWeek(page);
  const grip = page
    .getByRole("button", { name: "Move Research", exact: true })
    .locator("text")
    .first();
  await grip.scrollIntoViewIfNeeded();
  const origin = await center(page.locator('[id="slot-0-0"]'));
  const step = (await center(page.locator('[id="slot-0-1"]'))).y - origin.y;
  const from = await center(grip);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const [position, expected] of [
    [2.4, 2],
    [2.6, 3],
    [3.4, 3],
    [3.6, 4],
    [4.4, 4],
    [4.6, 5],
    [5.4, 5],
    [5.6, 6],
  ]) {
    await page.mouse.move(from.x, from.y + position! * step, { steps: 4 });
    await expect
      .poll(async () =>
        Math.abs(
          (await page
            .locator('[id="task-research-move"] > rect')
            .boundingBox())!.y -
            (origin.y + expected! * step + 2),
        ),
      )
      .toBeLessThan(1);
    await expect
      .poll(async () =>
        Math.abs(
          (await page.locator('[id="task-sketch-move"] > rect').boundingBox())!
            .y -
            (origin.y + (expected! + 2) * step + 2),
        ),
      )
      .toBeLessThan(1);
  }
  await page.mouse.up();
  await expect
    .poll(
      async () =>
        (await readWeek(page)).tasks.find((task) => task.id === "research")!
          .start,
    )
    .toBe(6);
  expect(durations(await readWeek(page))).toEqual(durations(before));
  expectValidWeek(await readWeek(page));
});

test("moving tasks between days preserves every duration and the resize edge travels with the card", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const before = await readWeek(page);
  const body = page.getByRole("button", { name: "Move Review", exact: true });
  await body.scrollIntoViewIfNeeded();
  const from = await center(body.locator("text").first()),
    to = await center(page.locator('[id="slot-4-3"]'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 16 });
  // Resize hit area is a descendant of the card, never a separate trailing layer.
  await expect
    .poll(() =>
      body.evaluate((element) => {
        // Read both moving boxes in the same frame, rather than sampling two frames.
        const card = element.querySelector("rect")!.getBoundingClientRect();
        const edge = element.ownerDocument
          .getElementById("task-review-duration")!
          .getBoundingClientRect();
        return Math.max(
          Math.abs(edge.x + edge.width / 2 - card.x - card.width / 2) / 2,
          Math.abs(edge.y + edge.height / 2 - card.y - card.height / 2 - 28) /
            5,
        );
      }),
    )
    .toBeLessThan(1);
  await page.mouse.up();
  await expect
    .poll(async () =>
      Math.floor(
        (await readWeek(page)).tasks.find((t) => t.id === "review")!.start / 16,
      ),
    )
    .toBe(4);
  const after = await readWeek(page);
  expectValidWeek(after);
  expect(durations(after)).toEqual(durations(before));
});

test("dragging empty space creates a named task and dragging it to trash deletes it", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const before = await readWeek(page);
  await drag(
    page,
    page.locator('[id="slot-3-2"]'),
    page.locator('[id="slot-3-8"]'),
  );
  await expect.poll(async () => (await readWeek(page)).tasks.length).toBe(5);
  let data = await readWeek(page);
  const created = data.tasks.find(
    (t) => !before.tasks.some((old) => old.id === t.id),
  )!;
  expect(created.start).toBe(50);
  expect(created.duration).toBe(6);
  expect(data.tasks.slice(0, 4)).toEqual(before.tasks);
  await expectTaskAt(page, created.id, 50, 6);
  await page
    .getByRole("textbox", { name: "Task name: New task", exact: true })
    .fill("Prototype");
  await page
    .getByRole("textbox", { name: "Task name: New task", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("button", { name: "Move Prototype", exact: true }),
  ).toBeVisible();
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Prototype", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="trash-bin"]'),
  );
  await expect.poll(async () => (await readWeek(page)).tasks.length).toBe(4);
  data = await readWeek(page);
  expect(data.tasks).toEqual(before.tasks);
  expectValidWeek(data);
});

test("inline task inputs retain edits and focus without starting a drag", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const before = await readWeek(page);
  const input = page.getByRole("textbox", {
    name: "Task name: Research",
    exact: true,
  });
  const retainedEditor = await input.elementHandle();
  await input.click();
  await input.fill("Field research");
  await expect(input).toBeFocused();
  expect((await readWeek(page)).tasks).toEqual(before.tasks);
  await input.press("Enter");
  await expect(
    page.getByRole("textbox", {
      name: "Task name: Field research",
      exact: true,
    }),
  ).toHaveValue("Field research");
  await expect(page.getByTestId("schedule-stage")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await page
    .getByRole("textbox", { name: "Task name: Field research", exact: true })
    .fill("Cancelled name");
  await page
    .getByRole("textbox", { name: "Task name: Field research", exact: true })
    .press("Escape");
  await expect(
    page.getByRole("textbox", {
      name: "Task name: Field research",
      exact: true,
    }),
  ).toHaveValue("Field research");
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Field research", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="slot-0-3"]'),
  );
  await expect(
    page.getByRole("textbox", {
      name: "Task name: Field research",
      exact: true,
    }),
  ).toHaveValue("Field research");
  expect(durations(await readWeek(page))).toEqual(durations(before));
  expect(
    await retainedEditor!.evaluate((element) => element.isConnected),
  ).toBeTruthy();
  expectValidWeek(await readWeek(page));
});

test("task trash removes incident links and the empty week can create tasks again", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Sketch", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="trash-bin"]'),
  );
  await expect.poll(async () => (await readWeek(page)).tasks.length).toBe(3);
  expect((await readWeek(page)).dependencies).toHaveLength(0);
  for (const label of ["Research", "Build", "Review"]) {
    await page
      .getByRole("button", { name: `Move ${label}`, exact: true })
      .focus();
    await page.keyboard.press("Delete");
  }
  await expect.poll(async () => (await readWeek(page)).tasks.length).toBe(0);
  await waitForSchedule(page);
  await drag(
    page,
    page.locator('[id="slot-0-0"]'),
    page.locator('[id="slot-0-1"]'),
  );
  await expect.poll(async () => (await readWeek(page)).tasks.length).toBe(1);
  expect((await readWeek(page)).tasks[0]!.duration).toBe(1);
});

test("card locks pin meetings directly and indirectly until toggled off", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  await page.getByRole("button", { name: "Lock Sketch", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Unlock Sketch", exact: true }),
  ).toBeVisible();
  await waitForSchedule(page);
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Sketch", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="slot-4-3"]'),
  );
  expect(
    (await readWeek(page)).tasks.find((task) => task.id === "sketch"),
  ).toMatchObject({ start: 3, duration: 2, locked: true });
  await drag(
    page,
    page.getByRole("button", { name: "Resize Sketch duration", exact: true }),
    page.locator('[id="slot-0-9"]'),
  );
  expect(
    (await readWeek(page)).tasks.find((task) => task.id === "sketch"),
  ).toMatchObject({ start: 3, duration: 2 });
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Research", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="slot-0-7"]'),
  );
  expect(
    (await readWeek(page)).tasks.find((task) => task.id === "sketch"),
  ).toMatchObject({ start: 3, duration: 2, locked: true });
  expectValidWeek(await readWeek(page));
  await page
    .getByRole("button", { name: "Unlock Sketch", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Lock Sketch", exact: true }),
  ).toBeVisible();
  await drag(
    page,
    page
      .getByRole("button", { name: "Move Sketch", exact: true })
      .locator("text")
      .first(),
    page.locator('[id="slot-4-3"]'),
  );
  await expect
    .poll(async () =>
      Math.floor(
        (await readWeek(page)).tasks.find((task) => task.id === "sketch")!
          .start / 16,
      ),
    )
    .toBe(4);
  expectValidWeek(await readWeek(page));
});

test("dependency ports add, rewire, reject cycles, and trash links as data", async ({
  page,
}) => {
  await page.goto("/#schedule");
  await waitForSchedule(page);
  const before = await readWeek(page);
  await drag(
    page,
    page.getByRole("button", { name: "Add dependency from Build" }),
    page.getByRole("button", { name: "Connect to Research" }),
  );
  expect((await readWeek(page)).dependencies).toHaveLength(2);
  await drag(
    page,
    page.getByRole("button", { name: "Add dependency from Research" }),
    page.getByRole("button", { name: "Connect to Review" }),
  );
  await expect(
    page.getByRole("button", {
      name: "Remove Research to Review",
      exact: true,
    }),
  ).toBeVisible();
  await drag(
    page,
    page.locator('[id="dependency-target-research-sketch"]'),
    page.getByRole("button", { name: "Connect to Build" }),
  );
  await expect(
    page.getByRole("button", { name: "Remove Research to Build", exact: true }),
  ).toBeVisible();
  expect(durations(await readWeek(page))).toEqual(durations(before));
  await drag(
    page,
    page.locator('[id="dependency-target-research-sketch"]'),
    page.locator('[id="trash-bin"]'),
  );
  await expect(
    page.locator('[id="dependency-target-research-sketch"]'),
  ).toHaveCount(0);
  expectValidWeek(await readWeek(page));
  await page.getByRole("tab", { name: "Task + link data" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("duration");
  await page.getByRole("link", { name: /Five queens/ }).click();
  await waitForWorlds(page, 10);
});

test("keyboard week moves and mobile resize/dependency creation remain usable", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#schedule");
  await waitForSchedule(page);
  await page.getByRole("button", { name: "Move Review", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("button", { name: "Set time to Friday 10:00", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(
      async () =>
        (await readWeek(page)).tasks.find((t) => t.id === "review")!.start,
    )
    .toBe(66);
  await drag(
    page,
    page.getByRole("button", { name: "Resize Review duration" }),
    page.locator('[id="slot-4-6"]'),
    true,
  );
  await expect
    .poll(
      async () =>
        (await readWeek(page)).tasks.find((t) => t.id === "review")!.duration,
    )
    .toBe(4);
  await waitForSchedule(page);
  await page
    .getByRole("button", { name: "Add dependency from Research" })
    .focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Connect to Review" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", {
      name: "Remove Research to Review",
      exact: true,
    }),
  ).toBeVisible();
  expectValidWeek(await readWeek(page));
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .locator(".week-scroll")
    .screenshot({ path: testInfo.outputPath("week-dependencies-mobile.png") });
});

async function readHarmony(page: Page) {
  return page
    .locator(".harmony-chord")
    .evaluateAll((elements) =>
      elements.map((element) =>
        element.getAttribute("data-pitches")!.split(",").map(Number),
      ),
    );
}
function expectValidHarmony(chords: number[][], key = 0, span = 12, leap = 7) {
  expect(chords).toHaveLength(3);
  const pcs = [
    [0, 2, 5, 9],
    [2, 5, 7, 11],
    [0, 4, 7, 11],
  ];
  chords.forEach((notes, c) => {
    expect(notes.map((p) => (p - key + 12) % 12).sort((a, b) => a - b)).toEqual(
      pcs[c],
    );
    expect(notes[3]! - notes[0]!).toBeLessThanOrEqual(span);
    notes.forEach((p, v) => {
      expect(p).toBeGreaterThanOrEqual(48);
      expect(p).toBeLessThanOrEqual(76);
      if (v) expect(p).toBeGreaterThan(notes[v - 1]!);
      if (c) expect(Math.abs(p - chords[c - 1]![v]!)).toBeLessThanOrEqual(leap);
    });
  });
}

test("voice-leading workbench compares block chords, finds the smoothest path, and lets the first note move", async ({
  page,
}, testInfo) => {
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  await expect(page.locator('[id^="harmony-note-"]')).toHaveCount(12);
  await expect(page.getByTestId("total-motion")).toHaveText("48");
  await page.getByRole("button", { name: "Find smoothest connection" }).click();
  await expect(page.getByTestId("total-motion")).toHaveText("6");
  expectValidHarmony(await readHarmony(page));
  await expect(page.locator(".harmony-chord").nth(1)).toContainText("G7/D");
  await drag(
    page,
    page.getByRole("button", { name: "Select Dm7 bass", exact: true }),
    page.locator('[id="harmony-cell-0-53"]'),
  );
  await expectSameCenter(
    page.locator('[id="harmony-note-0-0"]'),
    page.locator('[id="harmony-cell-0-53"]'),
  );
  expect((await readHarmony(page))[0]![0]).toBe(53);
  expectValidHarmony(await readHarmony(page));
  await page
    .locator(".playground")
    .screenshot({ path: testInfo.outputPath("harmony-desktop.png") });
});

test("pinned chord voicings survive dragging and smoothing, then unlock", async ({
  page,
}) => {
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  await page.getByRole("button", { name: "Find smoothest connection" }).click();
  const before = await readHarmony(page);
  await page
    .getByRole("button", { name: "Pin G7 voicing", exact: true })
    .click();
  await expect(page.getByTestId("world-count")).not.toHaveText("—");
  await expect(
    page.getByRole("button", { name: "Unpin G7 voicing", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await drag(
    page,
    page.getByRole("button", { name: "Select G7 bass", exact: true }),
    page.locator('[id="harmony-cell-1-55"]'),
  );
  expect((await readHarmony(page))[1]).toEqual(before[1]);
  await drag(
    page,
    page.getByRole("button", { name: "Select Dm7 bass", exact: true }),
    page.locator('[id="harmony-cell-0-53"]'),
  );
  await expect.poll(async () => (await readHarmony(page))[0]![0]).toBe(53);
  expect((await readHarmony(page))[1]).toEqual(before[1]);
  await page.getByRole("button", { name: "Find smoothest connection" }).click();
  expect((await readHarmony(page))[1]).toEqual(before[1]);
  await page
    .getByRole("button", { name: "Unpin G7 voicing", exact: true })
    .click();
  await waitForWorlds(page, 114);
  await page
    .getByRole("button", { name: "Select G7 bass", exact: true })
    .focus();
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(async () => (await readHarmony(page))[1]![0])
    .toBeGreaterThan(before[1]![0]!);
  expectValidHarmony(await readHarmony(page));
});

test("musical settings enumerate spread voicings, bound leaps, and transpose the progression", async ({
  page,
}) => {
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  await page.getByLabel("Voicing span").selectOption("19");
  await waitForWorlds(page, 1974);
  await page.getByLabel("Largest voice leap").selectOption("12");
  await waitForWorlds(page, 4916);
  expectValidHarmony(await readHarmony(page), 0, 19, 12);
  await page.getByLabel("Voicing span").selectOption("12");
  await waitForWorlds(page, 220);
  await page.getByLabel("Largest voice leap").selectOption("5");
  await waitForWorlds(page, 48);
  expectValidHarmony(await readHarmony(page), 0, 12, 5);
  await page.getByLabel("Largest voice leap").selectOption("7");
  await waitForWorlds(page, 114);
  await page
    .getByRole("button", { name: "Pin G7 voicing", exact: true })
    .click();
  await expect(page.getByTestId("world-count")).not.toHaveText("—");
  await drag(
    page,
    page.getByRole("button", {
      name: "Drag tonic around the circle of fifths",
      exact: true,
    }),
    page.locator('[id="harmony-key-target-5"]'),
  );
  await waitForWorlds(page, 113);
  await expect(page.locator(".harmony-chord").nth(0)).toContainText("Gm7");
  expectValidHarmony(await readHarmony(page), 5);
  await expect(
    page.getByRole("button", { name: "Pin C7 voicing", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("the tonic drags between keys, transposes the voicings, and supports keyboard fifths", async ({
  page,
}, testInfo) => {
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  await page.getByRole("button", { name: "Find smoothest connection" }).click();
  const before = await readHarmony(page);
  const tonic = page.getByRole("button", {
    name: "Drag tonic around the circle of fifths",
    exact: true,
  });
  await drag(page, tonic, page.locator('[id="harmony-key-target-7"]'));
  await waitForWorlds(page, 113);
  await expectSameCenter(tonic, page.locator('[id="harmony-key-target-7"]'));
  expect(await readHarmony(page)).toEqual(
    before.map((chord) => chord.map((p) => p + 7)),
  );
  expectValidHarmony(await readHarmony(page), 7);
  await expect(page.locator(".harmony-key-context")).toContainText("G major");
  await tonic.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".harmony-key-context")).toContainText("D major");
  await expect(page.getByTestId("world-count")).not.toHaveText("—");
  await expect(page.getByTestId("harmony-stage").locator("svg")).toBeVisible();
  expectValidHarmony(await readHarmony(page), 2);
  await page
    .getByRole("button", { name: "Set key to B♭ major", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".harmony-key-context")).toContainText("B♭ major");
  await expect(page.getByTestId("world-count")).not.toHaveText("—");
  await expect(page.getByTestId("harmony-stage").locator("svg")).toBeVisible();
  expectValidHarmony(await readHarmony(page), 10);
  await expect(page.locator(".harmony-chord").nth(2)).toContainText("B♭maj7");
  await page.getByRole("tab", { name: "Key dragging" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("harmony-key-tonic");
  await page
    .locator(".playground")
    .screenshot({ path: testInfo.outputPath("key-wheel-desktop.png") });
});

test("conflicting chord pins explain an empty world space and can be cleared", async ({
  page,
}) => {
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  for (const name of ["Dm7", "G7", "Cmaj7"]) {
    await page
      .getByRole("button", { name: `Pin ${name} voicing`, exact: true })
      .click();
    await expect(page.getByTestId("world-count")).not.toHaveText("—");
    await expect(
      page.getByTestId("harmony-stage").locator("svg"),
    ).toBeVisible();
  }
  await page.getByLabel("Largest voice leap").selectOption("5");
  await expect(page.getByTestId("world-count")).toHaveText("0");
  await expect(page.locator(".harmony-conflict")).toContainText(
    "These pinned voicings cannot satisfy this setting",
  );
  await page.getByRole("button", { name: "Clear pins", exact: true }).click();
  await waitForWorlds(page, 48);
  expectValidHarmony(await readHarmony(page), 0, 12, 5);
});

test("audio plays voiced chords and solo lines, and MIDI exports the current arrangement", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const played: number[] = [];
    (window as unknown as { playedFrequencies: number[] }).playedFrequencies =
      played;
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = create.call(this),
        start = oscillator.start.bind(oscillator);
      oscillator.start = (at?: number) => {
        played.push(oscillator.frequency.value);
        start(at);
      };
      return oscillator;
    };
  });
  await page.goto("/#harmony");
  await waitForWorlds(page, 114);
  await page.getByRole("button", { name: "Find smoothest connection" }).click();
  const notes = await readHarmony(page);
  const played = () =>
    page.evaluate(() =>
      (
        window as unknown as { playedFrequencies: number[] }
      ).playedFrequencies.map((hz) =>
        Math.round(69 + 12 * Math.log2(hz / 440)),
      ),
    );
  await page.getByRole("button", { name: "Play your voicings" }).click();
  await expect.poll(played).toEqual(notes.flat());
  await expect(
    page.getByRole("status").filter({ hasText: "Playing your voicings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stop", exact: false }).click();
  await page.getByLabel("Listen to", { exact: true }).selectOption("0");
  await page.getByRole("button", { name: "Play your voicings" }).click();
  await expect
    .poll(played)
    .toEqual([...notes.flat(), ...notes.map((chord) => chord[0]!)]);
  await page.getByRole("button", { name: "Stop", exact: false }).click();
  await page.getByLabel("Listen to", { exact: true }).selectOption("-1");
  await page.getByRole("button", { name: "Compare block chords" }).click();
  await expect
    .poll(played)
    .toEqual([
      ...notes.flat(),
      ...notes.map((chord) => chord[0]!),
      50,
      53,
      57,
      60,
      55,
      59,
      62,
      65,
      48,
      52,
      55,
      59,
    ]);
  await page.getByRole("button", { name: "Stop", exact: false }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export MIDI" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("ii-V-I-C.mid");
  const { readFile } = await import("node:fs/promises");
  const midi = await readFile((await download.path())!);
  expect(midi.toString("ascii", 0, 4)).toBe("MThd");
  expect(midi.readUInt16BE(12)).toBe(480);
  const exported = [];
  for (let at = 32; at < midi.length - 4; ) {
    while (midi[at++]! & 128) {}
    const status = midi[at++]!,
      pitch = midi[at++]!;
    at++;
    if (status === 0x90) exported.push(pitch);
  }
  expect(exported).toEqual(notes.flat());
  await page.getByRole("tab", { name: "Clingo program" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("tone(C,T,_)");
  await page.getByRole("tab", { name: "Playback" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("createOscillator");
  await page.getByRole("link", { name: /Studio schedule/ }).click();
  await waitForSchedule(page);
});

test("voicing workbench stays within a mobile viewport and supports dragging", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#music"); // old links open the replacement
  await waitForWorlds(page, 114);
  await drag(
    page,
    page.getByRole("button", {
      name: "Drag tonic around the circle of fifths",
      exact: true,
    }),
    page.locator('[id="harmony-key-target-5"]'),
  );
  await waitForWorlds(page, 113);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await drag(
    page,
    page.getByRole("button", { name: "Select Gm7 bass", exact: true }),
    page.locator('[id="harmony-cell-0-58"]'),
  );
  await expectSameCenter(
    page.locator('[id="harmony-note-0-0"]'),
    page.locator('[id="harmony-cell-0-58"]'),
  );
  expectValidHarmony(await readHarmony(page), 5);
  await page
    .locator(".playground")
    .screenshot({ path: testInfo.outputPath("harmony-mobile.png") });
});

test("source tabs show the actual model, renderer, adapter, and worker", async ({
  page,
}) => {
  await page.goto("/#sudoku");
  await waitForWorlds(page, 18);
  const panel = page.getByRole("tabpanel");
  await expect(panel).toContainText("1 { value(C,V) : number(V) } 1");
  await page.getByRole("tab", { name: "React + Dragology" }).click();
  await expect(panel).toContainText("dragologyOnDrag");
  await page.getByRole("tab", { name: "Worlds → outcomes" }).click();
  await expect(panel).toContainText("compatibleWorlds");
  await page.getByRole("tab", { name: "Solver worker" }).click();
  await expect(panel).toContainText("await enumerate(event.data)");
  await page.getByRole("link", { name: /Five queens/ }).click();
  await waitForWorlds(page, 10);
  await expect(
    page.getByRole("tab", { name: "Clingo program" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(panel).toContainText("queen(C,R)");
});

test("mobile layout fits the viewport and still supports a valid drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForWorlds(page, 18);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const stage = (await page.getByTestId("sudoku-stage").boundingBox())!;
  const lastCell = (await page.locator('[id="cell-15"]').boundingBox())!;
  expect(lastCell.x + lastCell.width).toBeLessThan(stage.x + stage.width);
  await drag(
    page,
    page.locator('[id="digit-2-0"]'),
    page.locator('[id="cell-1"]'),
  );
  await expectSameCenter(
    page.locator('[id="digit-2-0"]'),
    page.locator('[id="cell-1"]'),
  );
  await expect(page.getByText("3 / 16 cells filled")).toBeVisible();
  await drag(
    page,
    page.locator('[id="digit-4-0"]'),
    page.locator('[id="cell-3"]'),
  );
  await expectSameCenter(
    page.locator('[id="digit-4-0"]'),
    page.locator('[id="cell-3"]'),
  );
});

test("an unavailable WASM asset produces a visible solver error", async ({
  page,
}) => {
  await page.route("**/*.wasm", (route) => route.abort());
  await page.goto("/");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Could not solve this program" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("world-count")).toHaveText("—");
});
