import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { server } from "../src/server.js";
import { resetTasks } from "../src/taskStore.js";

const apiSeedTasks = [
  {
    id: "T1",
    title: "Setup",
    description: "",
    priority: "High",
    estimatedEffort: 2,
    category: "Foundation",
    dependencies: [],
    status: "To Do"
  },
  {
    id: "T2",
    title: "Build API",
    description: "",
    priority: "High",
    estimatedEffort: 5,
    category: "Backend",
    dependencies: ["T1"],
    status: "To Do"
  },
  {
    id: "T3",
    title: "Build UI",
    description: "",
    priority: "Medium",
    estimatedEffort: 3,
    category: "Frontend",
    dependencies: ["T1"],
    status: "To Do"
  }
];

let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  baseUrl = `http://${address.address}:${address.port}`;
});

beforeEach(() => {
  resetTasks(apiSeedTasks);
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("GET /health returns service status", async () => {
  const response = await fetch(`${baseUrl}/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, { ok: true });
});

test("GET /tasks returns all in-memory tasks", async () => {
  const response = await fetch(`${baseUrl}/tasks`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.length, 3);
  assert.deepEqual(
    body.data.map((task) => task.id),
    ["T1", "T2", "T3"]
  );
});

test("POST /tasks creates a task and GET /tasks/:id reads it back", async () => {
  const createResponse = await fetch(`${baseUrl}/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      id: "T4",
      title: "Write tests",
      description: "Cover API behavior",
      priority: "High",
      estimatedEffort: 1,
      category: "Quality",
      dependencies: ["T1"],
      status: "To Do"
    })
  });
  const created = await createResponse.json();

  assert.equal(createResponse.status, 201);
  assert.equal(created.data.id, "T4");

  const readResponse = await fetch(`${baseUrl}/tasks/T4`);
  const read = await readResponse.json();

  assert.equal(readResponse.status, 200);
  assert.equal(read.data.title, "Write tests");
});

test("PUT /tasks/:id updates an existing task", async () => {
  const response = await fetch(`${baseUrl}/tasks/T3`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      title: "Build dashboard UI",
      description: "",
      priority: "Medium",
      estimatedEffort: 4,
      category: "Frontend",
      dependencies: ["T1"],
      status: "In Progress"
    })
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.title, "Build dashboard UI");
  assert.equal(body.data.status, "In Progress");
});

test("GET /tasks/plan returns deterministic dependency order", async () => {
  const response = await fetch(`${baseUrl}/tasks/plan`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.order, ["T1", "T2", "T3"]);
});

test("POST /tasks rejects an unknown dependency", async () => {
  const response = await fetch(`${baseUrl}/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      id: "T4",
      title: "Broken task",
      priority: "Low",
      estimatedEffort: 1,
      category: "General",
      dependencies: ["T404"],
      status: "To Do"
    })
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error.code, "VALIDATION_ERROR");
  assert.match(body.error.details.errors.join(" "), /does not exist/);
});

test("DELETE /tasks/:id protects tasks that still have dependents", async () => {
  const response = await fetch(`${baseUrl}/tasks/T1`, {
    method: "DELETE"
  });
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.error.code, "TASK_HAS_DEPENDENTS");
});

test("DELETE /tasks/:id removes an independent task", async () => {
  const response = await fetch(`${baseUrl}/tasks/T3`, {
    method: "DELETE"
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.id, "T3");

  const readResponse = await fetch(`${baseUrl}/tasks/T3`);
  assert.equal(readResponse.status, 404);
});
