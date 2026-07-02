import { AppError } from "./errors.js";
import { generateExecutionPlan, validateDependencyGraph } from "./planner.js";
import { seedTasks } from "./seedTasks.js";

export const PRIORITIES = ["High", "Medium", "Low"];
export const STATUSES = ["To Do", "In Progress", "Done"];

const taskMap = new Map();
resetTasks();

export function resetTasks(tasks = seedTasks) {
  taskMap.clear();
  for (const task of tasks) {
    taskMap.set(task.id, cloneTask(task));
  }
}

export function listTasks() {
  return [...taskMap.values()].map(cloneTask).sort((left, right) => left.id.localeCompare(right.id, "en", {
    numeric: true,
    sensitivity: "base"
  }));
}

export function getTask(id) {
  const task = taskMap.get(id);
  if (!task) {
    throw new AppError(`Task "${id}" was not found.`, 404, "TASK_NOT_FOUND", { id });
  }
  return cloneTask(task);
}

export function createTask(payload) {
  const tasks = listTasks();
  const task = normalizeTaskPayload(payload, undefined, tasks);

  if (taskMap.has(task.id)) {
    throw new AppError(`Task ID "${task.id}" is already in use.`, 409, "DUPLICATE_TASK_ID", {
      id: task.id
    });
  }

  const nextTasks = [...tasks, task];
  validateDependencyGraph(nextTasks);
  taskMap.set(task.id, cloneTask(task));
  return cloneTask(task);
}

export function updateTask(id, payload) {
  const existing = taskMap.get(id);
  if (!existing) {
    throw new AppError(`Task "${id}" was not found.`, 404, "TASK_NOT_FOUND", { id });
  }

  if (payload && payload.id && payload.id !== id) {
    throw new AppError("Task IDs cannot be changed after creation.", 400, "IMMUTABLE_TASK_ID", {
      id,
      requestedId: payload.id
    });
  }

  const tasksWithoutCurrent = listTasks().filter((task) => task.id !== id);
  const task = normalizeTaskPayload({ ...payload, id }, existing, tasksWithoutCurrent);
  const nextTasks = [...tasksWithoutCurrent, task];
  validateDependencyGraph(nextTasks);
  generateExecutionPlan(nextTasks);

  taskMap.set(id, cloneTask(task));
  return cloneTask(task);
}

export function deleteTask(id) {
  const existing = taskMap.get(id);
  if (!existing) {
    throw new AppError(`Task "${id}" was not found.`, 404, "TASK_NOT_FOUND", { id });
  }

  const blockedBy = listTasks()
    .filter((task) => task.dependencies.includes(id))
    .map((task) => task.id);

  if (blockedBy.length > 0) {
    throw new AppError(
      `Task "${id}" cannot be deleted because it is required by: ${blockedBy.join(", ")}.`,
      409,
      "TASK_HAS_DEPENDENTS",
      { id, blockedBy }
    );
  }

  taskMap.delete(id);
  return cloneTask(existing);
}

export function getExecutionPlan() {
  return generateExecutionPlan(listTasks()).map(cloneTask);
}

function normalizeTaskPayload(payload = {}, existingTask = undefined, otherTasks = []) {
  const isCreate = !existingTask;
  const base = existingTask ? cloneTask(existingTask) : {};
  const task = {
    id: String(payload.id ?? base.id ?? nextTaskId(otherTasks)).trim(),
    title: cleanString(payload.title ?? base.title),
    description: cleanString(payload.description ?? base.description ?? ""),
    priority: payload.priority ?? base.priority ?? "Medium",
    estimatedEffort: Number(payload.estimatedEffort ?? base.estimatedEffort ?? 1),
    category: cleanString(payload.category ?? base.category ?? "General"),
    dependencies: normalizeDependencies(payload.dependencies ?? base.dependencies ?? []),
    status: payload.status ?? base.status ?? "To Do"
  };

  const errors = [];

  if (!task.id) errors.push("Task ID is required.");
  if (!/^[A-Za-z0-9_-]+$/.test(task.id)) {
    errors.push("Task ID may only contain letters, numbers, underscores, and hyphens.");
  }
  if (!task.title) errors.push("Title is required.");
  if (!task.category) errors.push("Category is required.");
  if (!PRIORITIES.includes(task.priority)) {
    errors.push(`Priority must be one of: ${PRIORITIES.join(", ")}.`);
  }
  if (!STATUSES.includes(task.status)) {
    errors.push(`Status must be one of: ${STATUSES.join(", ")}.`);
  }
  if (!Number.isFinite(task.estimatedEffort) || task.estimatedEffort <= 0) {
    errors.push("Estimated effort must be a positive number.");
  }
  if (task.dependencies.includes(task.id)) {
    errors.push("A task cannot depend on itself.");
  }

  const existingIds = new Set(otherTasks.map((otherTask) => otherTask.id));
  for (const dependencyId of task.dependencies) {
    if (!existingIds.has(dependencyId)) {
      errors.push(`Dependency "${dependencyId}" does not exist.`);
    }
  }

  if (errors.length > 0) {
    throw new AppError(
      isCreate ? "Task could not be created." : "Task could not be updated.",
      400,
      "VALIDATION_ERROR",
      { errors }
    );
  }

  return task;
}

function normalizeDependencies(value) {
  const values = Array.isArray(value)
    ? value
    : String(value)
        .split(",")
        .map((item) => item.trim());

  return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))];
}

function nextTaskId(tasks) {
  const maxId = tasks.reduce((max, task) => {
    const match = /^T(\d+)$/i.exec(task.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `T${maxId + 1}`;
}

function cleanString(value) {
  return String(value ?? "").trim();
}

function cloneTask(task) {
  return {
    ...task,
    dependencies: [...task.dependencies]
  };
}
