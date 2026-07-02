export const seedTasks = [
  {
    id: "T1",
    title: "Setup project",
    description: "Create the repository structure, scripts, and baseline conventions.",
    priority: "High",
    estimatedEffort: 2,
    category: "Foundation",
    dependencies: [],
    status: "Done"
  },
  {
    id: "T2",
    title: "Create login API",
    description: "Build an authentication-facing API contract for future integration.",
    priority: "High",
    estimatedEffort: 5,
    category: "Backend",
    dependencies: ["T1"],
    status: "In Progress"
  },
  {
    id: "T3",
    title: "Create dashboard UI",
    description: "Build the first dashboard screen and connect local component state.",
    priority: "Medium",
    estimatedEffort: 3,
    category: "Frontend",
    dependencies: ["T1"],
    status: "To Do"
  },
  {
    id: "T4",
    title: "Write unit tests",
    description: "Cover the dependency planner and important validation paths.",
    priority: "High",
    estimatedEffort: 2,
    category: "Quality",
    dependencies: ["T1"],
    status: "To Do"
  },
  {
    id: "T5",
    title: "Integrate UI with API",
    description: "Wire the frontend task flows to the Node API.",
    priority: "Medium",
    estimatedEffort: 4,
    category: "Integration",
    dependencies: ["T2", "T3"],
    status: "To Do"
  },
  {
    id: "T6",
    title: "Prepare demo checklist",
    description: "Verify edge cases and prepare the walkthrough notes.",
    priority: "Low",
    estimatedEffort: 1,
    category: "Release",
    dependencies: ["T4", "T5"],
    status: "To Do"
  }
];
