import { AppError } from "./errors.js";

export const PRIORITY_WEIGHT = {
  High: 3,
  Medium: 2,
  Low: 1
};

const idCollator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base"
});

export function compareTasksForPlanning(left, right) {
  const priorityDelta = PRIORITY_WEIGHT[right.priority] - PRIORITY_WEIGHT[left.priority];
  if (priorityDelta !== 0) return priorityDelta;

  const effortDelta = Number(left.estimatedEffort) - Number(right.estimatedEffort);
  if (effortDelta !== 0) return effortDelta;

  return idCollator.compare(left.id, right.id);
}

export function validateDependencyGraph(tasks) {
  const byId = new Map();

  for (const task of tasks) {
    if (byId.has(task.id)) {
      throw new AppError(`Task ID "${task.id}" is already in use.`, 409, "DUPLICATE_TASK_ID", {
        id: task.id
      });
    }
    byId.set(task.id, task);
  }

  for (const task of tasks) {
    for (const dependencyId of task.dependencies) {
      if (dependencyId === task.id) {
        throw new AppError("A task cannot depend on itself.", 400, "SELF_DEPENDENCY", {
          id: task.id
        });
      }

      if (!byId.has(dependencyId)) {
        throw new AppError(
          `Dependency "${dependencyId}" does not match an existing task.`,
          400,
          "UNKNOWN_DEPENDENCY",
          { id: task.id, dependencyId }
        );
      }
    }
  }
}

export function generateExecutionPlan(tasks) {
  validateDependencyGraph(tasks);

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const indegree = new Map(tasks.map((task) => [task.id, task.dependencies.length]));
  const dependentsByDependency = new Map(tasks.map((task) => [task.id, []]));

  for (const task of tasks) {
    for (const dependencyId of task.dependencies) {
      dependentsByDependency.get(dependencyId).push(task.id);
    }
  }

  const ready = tasks.filter((task) => indegree.get(task.id) === 0).sort(compareTasksForPlanning);
  const plan = [];

  while (ready.length > 0) {
    const current = ready.shift();
    plan.push(current);

    const dependents = dependentsByDependency.get(current.id).sort((leftId, rightId) => {
      return idCollator.compare(leftId, rightId);
    });

    for (const dependentId of dependents) {
      const nextIndegree = indegree.get(dependentId) - 1;
      indegree.set(dependentId, nextIndegree);

      if (nextIndegree === 0) {
        ready.push(byId.get(dependentId));
        ready.sort(compareTasksForPlanning);
      }
    }
  }

  if (plan.length !== tasks.length) {
    const plannedIds = new Set(plan.map((task) => task.id));
    const cycleCandidates = tasks
      .filter((task) => !plannedIds.has(task.id))
      .map((task) => task.id)
      .sort(idCollator.compare);

    throw new AppError(
      `Circular dependency detected among: ${cycleCandidates.join(", ")}.`,
      409,
      "CIRCULAR_DEPENDENCY",
      { taskIds: cycleCandidates }
    );
  }

  return plan;
}