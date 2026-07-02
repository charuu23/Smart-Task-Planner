# Smart Task Planner

A full-stack assignment implementation for planning sprint tasks with dependencies. The app uses a React browser UI, a Node.js API, and in-memory storage only.

## Features

- View, create, edit, and delete tasks.
- Search, filter, and sort tasks by text, priority, status, category, title, effort, and ID.
- View task details and dependency lists.
- Generate a deterministic execution plan.
- Validate missing dependencies, self dependencies, and circular dependencies.
- Use a lightweight mock sign-in/sign-out control for write actions.
- Unit test the core dependency planning logic and API routes.

## Technology Choices

- Frontend: React 18 loaded from local vendored browser builds in `frontend/vendor`.
- Backend: Node.js built-in HTTP server using ES modules.
- Storage: In-memory `Map`; data resets when the server restarts.
- Tests: Node's built-in `node:test` runner.

This project avoids external package-manager setup so it can run with only Node installed.

## Setup

Use Node.js 20 or newer.

```bash
node -v
```

Start the app:

```bash
npm start
```

If `npm` is not installed but `node` is available, run the server directly:

```bash
node backend/src/server.js
```

Open:

```text
http://localhost:3000
```

Run tests:

```bash
npm test
```

Without `npm`:

```bash
node --test backend/test/*.test.js
```

Use a custom port:

```bash
PORT=4000 node backend/src/server.js
```

## Project Structure

```text
.
├── backend
│   ├── src
│   │   ├── errors.js
│   │   ├── planner.js
│   │   ├── seedTasks.js
│   │   ├── server.js
│   │   └── taskStore.js
│   └── test
│       ├── api.test.js
│       └── planner.test.js
├── frontend
│   ├── app.js
│   ├── index.html
│   ├── styles.css
│   └── vendor
│       ├── react-dom.development.js
│       └── react.development.js
├── package.json
└── README.md
```

## API Endpoints

```text
GET    /tasks
GET    /tasks/:id
POST   /tasks
PUT    /tasks/:id
DELETE /tasks/:id
GET    /tasks/plan
GET    /health
```

Endpoint behavior:

| Endpoint | Purpose |
|---|---|
| `GET /health` | Check that the server is running. |
| `GET /tasks` | Return every in-memory task sorted by task ID. |
| `GET /tasks/:id` | Return one task or `404 TASK_NOT_FOUND`. |
| `POST /tasks` | Create a task after field and dependency validation. |
| `PUT /tasks/:id` | Update a task and reject invalid/circular dependency changes. |
| `DELETE /tasks/:id` | Delete a task unless another task depends on it. |
| `GET /tasks/plan` | Generate the deterministic dependency execution plan. |

Task shape:

```json
{
  "id": "T1",
  "title": "Setup project",
  "description": "Create the repository structure.",
  "priority": "High",
  "estimatedEffort": 2,
  "category": "Foundation",
  "dependencies": [],
  "status": "Done"
}
```

Create example:

```bash
curl -X POST http://localhost:3000/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "id": "T7",
    "title": "Review release notes",
    "description": "Check final notes before demo",
    "priority": "Medium",
    "estimatedEffort": 1,
    "category": "Release",
    "dependencies": ["T6"],
    "status": "To Do"
  }'
```

Plan example:

```bash
curl http://localhost:3000/tasks/plan
```

Error responses use this shape:

```json
{
  "error": {
    "code": "UNKNOWN_DEPENDENCY",
    "message": "Dependency \"T404\" does not match an existing task.",
    "details": {
      "id": "T7",
      "dependencyId": "T404"
    }
  }
}
```

## Execution Planning Logic

Tasks are modeled as a directed graph:

- Each task is a node.
- Each dependency is an edge from prerequisite task to dependent task.
- A task is available when all of its dependencies have already been planned.

The planner uses Kahn's topological sort:

1. Validate duplicate IDs, unknown dependencies, and self dependencies.
2. Count each task's unresolved dependencies.
3. Add all tasks with zero unresolved dependencies to a ready queue.
4. Sort the ready queue by business rules:
   - Higher priority first.
   - Lower estimated effort first.
   - Task ID as the deterministic tie-breaker.
5. Remove the next ready task, append it to the plan, and unlock its dependents.
6. If not all tasks are planned, a circular dependency exists and the API returns an error.

## Seed Data

The app starts with sample sprint tasks:

- `T1` Setup project
- `T2` Create login API, depends on `T1`
- `T3` Create dashboard UI, depends on `T1`
- `T4` Write unit tests, depends on `T1`
- `T5` Integrate UI with API, depends on `T2` and `T3`
- `T6` Prepare demo checklist, depends on `T4` and `T5`

The expected plan begins with:

```text
T1 -> T4 -> T2 -> T3 -> T5 -> T6
```

`T4` comes before `T2` after `T1` because both are High priority, but `T4` has lower effort.

## Validation and Business Rules

- Title, category, priority, status, and positive estimated effort are required.
- Priority must be `High`, `Medium`, or `Low`.
- Status must be `To Do`, `In Progress`, or `Done`.
- A task cannot depend on itself.
- Dependencies must reference existing tasks.
- Updates that create circular dependencies are rejected.
- A task cannot be deleted while other tasks depend on it.
- Mock authentication defaults to a signed-in demo user; signing out makes write actions read-only until signing in again.

## Design Decisions and Trade-offs

- The planner is isolated in `backend/src/planner.js` so it can be tested independently from HTTP and UI code.
- The backend uses explicit validation and structured error responses instead of relying on a framework.
- The frontend is served by the Node backend to keep local setup to one process.
- React is vendored as browser scripts because the current environment does not expose a package manager.
- The mock authentication is intentionally client-side only. It demonstrates a simple auth-aware UI without adding real identity infrastructure.
- Data is intentionally in memory to match the assignment; restarting the server resets to seed data.

## Limitations and Future Improvements

- Add frontend component tests.
- Add drag-and-drop ordering for tasks within the same business-rule rank.
- Add real authentication and server-side authorization.
- Add OpenAPI/Swagger generation from the route definitions.
- Add Docker packaging for environments that prefer containerized setup.
