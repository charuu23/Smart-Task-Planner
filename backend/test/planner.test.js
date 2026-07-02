import assert from "node:assert/strict";
import test from "node:test";
import { generateExecutionPlan } from "../src/planner.js";

const baseTask = {
  description: "",
  priority: "Medium",
  estimatedEffort: 1,
  category: "General",
  dependencies: [],
  status: "To Do"
};

function task(overrides) {
  return {
    ...baseTask,
    title: overrides.id,
    ...overrides
  };
}

test("generates a simple dependency chain in prerequisite order", () => {
  const plan = generateExecutionPlan([
    task({ id: "T3", dependencies: ["T2"] }),
    task({ id: "T1" }),
    task({ id: "T2", dependencies: ["T1"] })
  ]);

  assert.deepEqual(
    plan.map((item) => item.id),
    ["T1", "T2", "T3"]
  );
});

test("orders simultaneously available tasks by priority, effort, then id", () => {
  const plan = generateExecutionPlan([
    task({ id: "T1", title: "Setup", priority: "High", estimatedEffort: 2 }),
    task({ id: "T2", priority: "High", estimatedEffort: 5, dependencies: ["T1"] }),
    task({ id: "T3", priority: "Medium", estimatedEffort: 3, dependencies: ["T1"] }),
    task({ id: "T4", priority: "High", estimatedEffort: 2, dependencies: ["T1"] })
  ]);

  assert.deepEqual(
    plan.map((item) => item.id),
    ["T1", "T4", "T2", "T3"]
  );
});

test("detects circular dependencies instead of returning a partial plan", () => {
  assert.throws(
    () =>
      generateExecutionPlan([
        task({ id: "T1", dependencies: ["T3"] }),
        task({ id: "T2", dependencies: ["T1"] }),
        task({ id: "T3", dependencies: ["T2"] })
      ]),
    /Circular dependency detected/
  );
});

test("rejects dependencies that reference unknown tasks", () => {
  assert.throws(
    () => generateExecutionPlan([task({ id: "T1", dependencies: ["T404"] })]),
    /does not match an existing task/
  );
});

test("rejects self dependencies", () => {
  assert.throws(
    () => generateExecutionPlan([task({ id: "T1", dependencies: ["T1"] })]),
    /cannot depend on itself/
  );
});
