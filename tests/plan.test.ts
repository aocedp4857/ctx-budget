import test from "node:test";
import assert from "node:assert/strict";
import { allocate, availableTokens, parsePlan, PlanError } from "../src/plan.ts";

const SAMPLE = `# context plan
window = 8192
reserve = 512

[section system]
weight = 1
min = 200

[section docs]
weight = 3

[section history]
weight = 4
min = 1024
`;

test("parses window, reserve and sections", () => {
  const plan = parsePlan(SAMPLE);
  assert.equal(plan.window, 8192);
  assert.equal(plan.reserve, 512);
  assert.deepEqual(plan.sections.map((section) => section.name), ["system", "docs", "history"]);
  assert.equal(plan.sections[2].min, 1024);
  assert.equal(plan.sections[1].weight, 3);
});

test("comments and blank lines are ignored", () => {
  const plan = parsePlan("\n; note\nwindow = 100\n[section a]\nweight = 2\n");
  assert.equal(plan.sections.length, 1);
  assert.equal(plan.sections[0].weight, 2);
});

test("unknown keys fail with a line number", () => {
  assert.throws(
    () => parsePlan("window = 10\n[section a]\nbudget = 5\n"),
    (error: unknown) => {
      assert.ok(error instanceof PlanError);
      assert.match(error.message, /line 3/);
      return true;
    },
  );
});

test("allocation fills the available window exactly", () => {
  const plan = parsePlan(SAMPLE);
  const rows = allocate(plan);
  const total = rows.reduce((sum, row) => sum + row.tokens, 0);
  assert.equal(total, availableTokens(plan));
  assert.equal(rows.length, 3);
});

test("minimums are honoured", () => {
  const rows = allocate(parsePlan(SAMPLE));
  assert.ok(rows[0].tokens >= 200);
  assert.ok(rows[2].tokens >= 1024);
});

test("heavier weights take more of the flex budget", () => {
  const rows = allocate(parsePlan(SAMPLE));
  assert.ok(rows[2].tokens > rows[1].tokens);
  assert.ok(rows[1].tokens > rows[0].tokens);
});

test("impossible minimums are rejected", () => {
  const plan = parsePlan("window = 100\n[section a]\nmin = 60\n[section b]\nmin = 60\n");
  assert.throws(() => allocate(plan), /minimums ask for 120 tokens/);
});

test("duplicate section names are rejected", () => {
  const plan = parsePlan("window = 100\n[section a]\n[section a]\n");
  assert.throws(() => allocate(plan), /duplicate section "a"/);
});

test("a plan without reserve still fills the window", () => {
  const plan = parsePlan("window = 1000\n[section a]\nweight = 1\n[section b]\nweight = 1\n");
  const rows = allocate(plan);
  assert.equal(availableTokens(plan), 1000);
  assert.equal(rows.reduce((sum, row) => sum + row.tokens, 0), 1000);
});

test("a window override shrinks the available budget", () => {
  const plan = parsePlan(SAMPLE);
  plan.window = 2048;
  assert.equal(availableTokens(plan), 1536);
  const total = allocate(plan).reduce((sum, row) => sum + row.tokens, 0);
  assert.equal(total, 1536);
});
