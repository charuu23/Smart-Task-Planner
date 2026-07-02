const { useEffect, useMemo, useState } = React;
const h = React.createElement;

const emptyForm = {
  id: "",
  title: "",
  description: "",
  priority: "Medium",
  estimatedEffort: 1,
  category: "General",
  dependencies: [],
  status: "To Do"
};

const priorities = ["High", "Medium", "Low"];
const statuses = ["To Do", "In Progress", "Done"];
const priorityRank = {
  High: 3,
  Medium: 2,
  Low: 1
};
const taskIdCollator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base"
});

function App() {
  const [tasks, setTasks] = useState([]);
  const [plan, setPlan] = useState([]);
  const [filters, setFilters] = useState({
    search: "",
    priority: "",
    status: "",
    category: "",
    sortBy: "id"
  });
  const [selectedId, setSelectedId] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [notice, setNotice] = useState(null);
  const [planError, setPlanError] = useState("");
  const [planGenerated, setPlanGenerated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [authUser, setAuthUser] = useState({
    name: "Demo User",
    role: "Mock product owner"
  });

  useEffect(() => {
    loadEverything();
  }, []);

  const categories = useMemo(() => {
    return [...new Set(tasks.map((task) => task.category).filter(Boolean))].sort((left, right) => {
      return left.localeCompare(right);
    });
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    const visibleTasks = tasks.filter((task) => {
      const searchable = [task.id, task.title, task.description, task.category]
        .join(" ")
        .toLowerCase();

      return (
        (!search || searchable.includes(search)) &&
        (!filters.priority || task.priority === filters.priority) &&
        (!filters.status || task.status === filters.status) &&
        (!filters.category || task.category === filters.category)
      );
    });

    return sortTasks(visibleTasks, filters.sortBy);
  }, [tasks, filters]);

  const selectedTask = tasks.find((task) => task.id === selectedId) || tasks[0] || null;
  const isAuthenticated = Boolean(authUser);

  async function loadEverything() {
    setLoading(true);
    setNotice(null);

    try {
      await loadTasks();
    } finally {
      setLoading(false);
    }
  }

  async function loadTasks() {
    const body = await requestJson("/tasks");
    setTasks(body.data);
    setSelectedId((currentId) => currentId || body.data[0]?.id || "");
  }

  async function loadPlan() {
    try {
      const body = await requestJson("/tasks/plan");
      setPlan(body.data);
      setPlanError("");
      setPlanGenerated(true);
    } catch (error) {
      setPlan([]);
      setPlanError(error.message);
      setPlanGenerated(true);
    }
  }

  function clearPlan() {
    setPlan([]);
    setPlanError("");
    setPlanGenerated(false);
  }

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function setFormValue(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function toggleDependency(taskId) {
    setForm((current) => {
      const nextDependencies = current.dependencies.includes(taskId)
        ? current.dependencies.filter((dependencyId) => dependencyId !== taskId)
        : [...current.dependencies, taskId].sort((left, right) => left.localeCompare(right, "en", {
            numeric: true,
            sensitivity: "base"
          }));

      return {
        ...current,
        dependencies: nextDependencies
      };
    });
  }

  function startCreate() {
    if (!requireAuth("Sign in to create tasks.")) return;
    setEditingId(null);
    setForm(emptyForm);
    setNotice({
      tone: "success",
      message: "Ready to create a new task."
    });
    focusTaskForm();
  }

  function startEdit(task) {
    if (!requireAuth("Sign in to edit tasks.")) return;
    setEditingId(task.id);
    setSelectedId(task.id);
    setForm({
      id: task.id,
      title: task.title,
      description: task.description,
      priority: task.priority,
      estimatedEffort: task.estimatedEffort,
      category: task.category,
      dependencies: task.dependencies,
      status: task.status
    });
    setNotice({
      tone: "success",
      message: `Editing ${task.id}. Change the fields and press Save task.`
    });

    focusTaskForm();
  }

  function focusTaskForm() {
    window.setTimeout(() => {
      document.querySelector(".form-panel")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
      document.getElementById("task-title")?.focus();
    }, 0);
  }

  async function submitTask(event) {
    event.preventDefault();
    if (!requireAuth("Sign in to save tasks.")) return;

    setSaving(true);
    setNotice(null);

    const payload = {
      title: form.title,
      description: form.description,
      priority: form.priority,
      estimatedEffort: Number(form.estimatedEffort),
      category: form.category,
      dependencies: form.dependencies,
      status: form.status
    };

    if (!editingId && form.id.trim()) {
      payload.id = form.id.trim();
    }

    try {
      const body = await requestJson(editingId ? `/tasks/${editingId}` : "/tasks", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      setNotice({
        tone: "success",
        message: editingId ? "Task updated." : "Task created."
      });
      setEditingId(null);
      setForm(emptyForm);
      await loadTasks();
      clearPlan();
      setSelectedId(body.data.id);
    } catch (error) {
      setNotice({
        tone: "error",
        message: error.message
      });
    } finally {
      setSaving(false);
    }
  }

  async function removeTask(task, event) {
    event.stopPropagation();
    if (!requireAuth("Sign in to delete tasks.")) return;

    if (!window.confirm(`Delete ${task.id} - ${task.title}?`)) return;

    setNotice(null);

    try {
      await requestJson(`/tasks/${task.id}`, { method: "DELETE" });
      setNotice({
        tone: "success",
        message: "Task deleted."
      });
      if (editingId === task.id) startCreate();
      setSelectedId("");
      await loadTasks();
      clearPlan();
    } catch (error) {
      setNotice({
        tone: "error",
        message: error.message
      });
    }
  }

  function showTaskDetails(task, event) {
    event.stopPropagation();
    setSelectedId(task.id);

    window.setTimeout(() => {
      document.querySelector(".details-panel")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }, 0);
  }

  function requireAuth(message) {
    if (authUser) return true;

    setNotice({
      tone: "error",
      message
    });
    return false;
  }

  function signIn() {
    setAuthUser({
      name: "Demo User",
      role: "Mock product owner"
    });
    setNotice({
      tone: "success",
      message: "Signed in with mock authentication."
    });
  }

  function signOut() {
    setAuthUser(null);
    setEditingId(null);
    setForm(emptyForm);
    setNotice({
      tone: "success",
      message: "Signed out. Task changes are disabled until you sign in again."
    });
  }

  return h("div", { className: "app-shell" }, [
    h("header", { className: "topbar", key: "header" }, [
      h("div", { className: "brand", key: "brand" }, [
        h("span", { className: "brand-mark", key: "mark" }, "STP"),
        h("div", { key: "copy" }, [
          h("h1", { key: "title" }, "Smart Task Planner"),
          h("p", { key: "subtitle" }, "Sprint tasks ordered by dependencies, priority, effort, and ID")
        ])
      ]),
      h("div", { className: "top-actions", key: "actions" }, [
        h("div", { className: "stats", key: "stats" }, [
          h(Stat, { key: "total", label: "Tasks", value: tasks.length }),
          h(Stat, { key: "blocked", label: "Dependencies", value: countDependencies(tasks) }),
          h(Stat, { key: "ready", label: "Ready", value: countReady(tasks) })
        ]),
        h(AuthPanel, {
          key: "auth",
          authUser,
          onSignIn: signIn,
          onSignOut: signOut
        })
      ])
    ]),
    h("main", { className: "layout", key: "main" }, [
      h("section", { className: "workspace", key: "workspace" }, [
        h("div", { className: "workspace-head", key: "workspace-head" }, [
          h("div", { key: "title" }, [
            h("h2", { key: "heading" }, "Tasks"),
            h("p", { key: "meta" }, `${filteredTasks.length} shown from ${tasks.length}`)
          ]),
          h("button", {
            className: "primary-button",
            disabled: !isAuthenticated,
            onClick: startCreate,
            type: "button",
            key: "new"
          }, [
            h("span", { "aria-hidden": true, key: "icon" }, "+"),
            h("span", { key: "text" }, "New task")
          ])
        ]),
        h(Filters, {
          key: "filters",
          filters,
          categories,
          setFilter,
          onRefresh: loadEverything
        }),
        notice
          ? h(Notice, {
              key: "notice",
              notice,
              onDismiss: () => setNotice(null)
            })
          : null,
        h(TaskTable, {
          key: "table",
          tasks: filteredTasks,
          selectedId: selectedTask?.id,
          loading,
          onSelect: (task) => setSelectedId(task.id),
          onEdit: startEdit,
          onDelete: removeTask,
          onDetails: showTaskDetails,
          canMutate: isAuthenticated
        })
      ]),
      h("aside", { className: "side-stack", key: "side" }, [
        h(PlanPanel, {
          key: "plan",
          plan,
          planError,
          planGenerated,
          onGenerate: loadPlan
        }),
        h(DetailsPanel, {
          key: "details",
          task: selectedTask,
          onEdit: startEdit,
          canMutate: isAuthenticated
        }),
        h(TaskForm, {
          key: "form",
          form,
          editingId,
          tasks,
          priorities,
          statuses,
          saving,
          canMutate: isAuthenticated,
          onSubmit: submitTask,
          onCancel: startCreate,
          setFormValue,
          toggleDependency
        })
      ])
    ])
  ]);
}

function AuthPanel({ authUser, onSignIn, onSignOut }) {
  return h("div", { className: "auth-panel" }, [
    h("div", { key: "identity", className: "auth-copy" }, [
      h("span", { key: "label" }, authUser ? "Signed in" : "Signed out"),
      h("strong", { key: "name" }, authUser ? authUser.name : "Guest mode")
    ]),
    h("button", {
      key: "button",
      type: "button",
      className: authUser ? "ghost-button" : "primary-button",
      onClick: authUser ? onSignOut : onSignIn
    }, authUser ? "Sign out" : "Sign in")
  ]);
}

function Stat({ label, value }) {
  return h("div", { className: "stat" }, [
    h("span", { key: "value" }, value),
    h("small", { key: "label" }, label)
  ]);
}

function Filters({ filters, categories, setFilter, onRefresh }) {
  return h("div", { className: "filters" }, [
    h("input", {
      key: "search",
      className: "search-input",
      placeholder: "Search tasks",
      value: filters.search,
      onChange: (event) => setFilter("search", event.target.value)
    }),
    h("select", {
      key: "priority",
      value: filters.priority,
      onChange: (event) => setFilter("priority", event.target.value)
    }, [
      h("option", { key: "all", value: "" }, "All priorities"),
      ...priorities.map((priority) => h("option", { key: priority, value: priority }, priority))
    ]),
    h("select", {
      key: "status",
      value: filters.status,
      onChange: (event) => setFilter("status", event.target.value)
    }, [
      h("option", { key: "all", value: "" }, "All statuses"),
      ...statuses.map((status) => h("option", { key: status, value: status }, status))
    ]),
    h("select", {
      key: "category",
      value: filters.category,
      onChange: (event) => setFilter("category", event.target.value)
    }, [
      h("option", { key: "all", value: "" }, "All categories"),
      ...categories.map((category) => h("option", { key: category, value: category }, category))
    ]),
    h("select", {
      key: "sort",
      value: filters.sortBy,
      onChange: (event) => setFilter("sortBy", event.target.value)
    }, [
      h("option", { key: "id", value: "id" }, "Sort: Task ID"),
      h("option", { key: "title", value: "title" }, "Sort: Title"),
      h("option", { key: "priority", value: "priority" }, "Sort: Priority"),
      h("option", { key: "effort", value: "effort" }, "Sort: Effort"),
      h("option", { key: "status", value: "status" }, "Sort: Status")
    ]),
    h("button", { key: "refresh", type: "button", className: "icon-button", onClick: onRefresh, title: "Refresh" }, "Refresh")
  ]);
}

function Notice({ notice, onDismiss }) {
  return h("div", { className: `notice ${notice.tone}` }, [
    h("span", { key: "message" }, notice.message),
    h("button", { key: "dismiss", type: "button", onClick: onDismiss, title: "Dismiss" }, "x")
  ]);
}

function TaskTable({ tasks, selectedId, loading, onSelect, onEdit, onDelete, onDetails, canMutate }) {
  if (loading) {
    return h("div", { className: "empty-state" }, "Loading tasks...");
  }

  if (tasks.length === 0) {
    return h("div", { className: "empty-state" }, "No tasks match the current filters.");
  }

  return h("div", { className: "table-wrap" }, [
    h("table", { key: "table" }, [
      h("thead", { key: "head" }, h("tr", {}, [
        h("th", { key: "id" }, "ID"),
        h("th", { key: "title" }, "Title"),
        h("th", { key: "priority" }, "Priority"),
        h("th", { key: "effort" }, "Effort"),
        h("th", { key: "status" }, "Status"),
        h("th", { key: "deps" }, "Depends on"),
        h("th", { key: "actions" }, "")
      ])),
      h("tbody", { key: "body" }, tasks.map((task) =>
        h("tr", {
          key: task.id,
          className: task.id === selectedId ? "selected-row" : "",
          onClick: () => onSelect(task)
        }, [
          h("td", { key: "id", className: "task-id" }, task.id),
          h("td", { key: "title" }, [
            h("strong", { key: "name" }, task.title),
            h("span", { key: "category", className: "muted" }, task.category)
          ]),
          h("td", { key: "priority" }, h("span", { className: `badge priority-${task.priority.toLowerCase()}` }, task.priority)),
          h("td", { key: "effort" }, task.estimatedEffort),
          h("td", { key: "status" }, h("span", { className: `badge status-${slug(task.status)}` }, task.status)),
          h("td", { key: "deps" }, task.dependencies.length ? task.dependencies.join(", ") : "-"),
          h("td", { key: "actions" }, h("div", { className: "row-actions" }, [
            h("button", {
              key: "edit",
              type: "button",
              className: "ghost-button",
              disabled: !canMutate,
              onClick: (event) => {
                event.stopPropagation();
                onEdit(task);
              }
            }, "Edit"),
            h("button", {
              key: "delete",
              type: "button",
              className: "danger-button",
              disabled: !canMutate,
              onClick: (event) => onDelete(task, event)
            }, "Delete"),
            h("button", {
              key: "details",
              type: "button",
              className: "ghost-button details-row-button",
              onClick: (event) => onDetails(task, event)
            }, "Details")
          ]))
        ])
      ))
    ])
  ]);
}

function TaskForm({
  form,
  editingId,
  tasks,
  priorities,
  statuses,
  saving,
  canMutate,
  onSubmit,
  onCancel,
  setFormValue,
  toggleDependency
}) {
  const dependencyOptions = tasks.filter((task) => task.id !== editingId);

  return h("section", { className: "panel form-panel" }, [
    h("div", { className: "panel-head", key: "head" }, [
      h("h2", { key: "title" }, editingId ? `Edit ${editingId}` : "Create task"),
      editingId
        ? h("button", { key: "cancel", type: "button", className: "ghost-button", onClick: onCancel }, "Cancel")
        : null
    ]),
    !canMutate
      ? h("div", { key: "auth", className: "notice error compact-notice" }, [
          h("span", { key: "message" }, "Sign in to create or update tasks.")
        ])
      : null,
    h("form", { key: "form", onSubmit }, [
      h("div", { className: "form-grid", key: "grid" }, [
        h(Field, {
          key: "id",
          label: "Task ID",
          htmlFor: "task-id"
        }, h("input", {
          id: "task-id",
          value: form.id,
          disabled: Boolean(editingId) || !canMutate,
          placeholder: "Auto",
          onChange: (event) => setFormValue("id", event.target.value)
        })),
        h(Field, {
          key: "title",
          label: "Title",
          htmlFor: "task-title",
          required: true
        }, h("input", {
          id: "task-title",
          value: form.title,
          disabled: !canMutate,
          required: true,
          onChange: (event) => setFormValue("title", event.target.value)
        })),
        h(Field, {
          key: "priority",
          label: "Priority",
          htmlFor: "task-priority",
          required: true
        }, h("select", {
          id: "task-priority",
          value: form.priority,
          disabled: !canMutate,
          onChange: (event) => setFormValue("priority", event.target.value)
        }, priorities.map((priority) => h("option", { key: priority, value: priority }, priority)))),
        h(Field, {
          key: "effort",
          label: "Estimated effort",
          htmlFor: "task-effort",
          required: true
        }, h("input", {
          id: "task-effort",
          type: "number",
          min: "0.5",
          step: "0.5",
          value: form.estimatedEffort,
          disabled: !canMutate,
          required: true,
          onChange: (event) => setFormValue("estimatedEffort", event.target.value)
        })),
        h(Field, {
          key: "category",
          label: "Category",
          htmlFor: "task-category",
          required: true
        }, h("input", {
          id: "task-category",
          value: form.category,
          disabled: !canMutate,
          required: true,
          onChange: (event) => setFormValue("category", event.target.value)
        })),
        h(Field, {
          key: "status",
          label: "Status",
          htmlFor: "task-status",
          required: true
        }, h("select", {
          id: "task-status",
          value: form.status,
          disabled: !canMutate,
          onChange: (event) => setFormValue("status", event.target.value)
        }, statuses.map((status) => h("option", { key: status, value: status }, status))))
      ]),
      h(Field, {
        key: "description",
        label: "Description",
        htmlFor: "task-description"
      }, h("textarea", {
        id: "task-description",
        value: form.description,
        disabled: !canMutate,
        rows: 3,
        onChange: (event) => setFormValue("description", event.target.value)
      })),
      h("div", { className: "dependency-group", key: "dependencies" }, [
        h("div", { className: "dependency-title", key: "title" }, "Dependencies"),
        dependencyOptions.length
          ? h("div", { className: "dependency-list", key: "list" }, dependencyOptions.map((task) =>
              h("label", { key: task.id, className: "check-row" }, [
                h("input", {
                  key: "input",
                  type: "checkbox",
                  checked: form.dependencies.includes(task.id),
                  disabled: !canMutate,
                  onChange: () => toggleDependency(task.id)
                }),
                h("span", { key: "text" }, `${task.id} - ${task.title}`)
              ])
            ))
          : h("p", { className: "muted", key: "empty" }, "No dependency options yet.")
      ]),
      h("div", { className: "form-actions", key: "actions" }, [
        h("button", { key: "submit", type: "submit", className: "primary-button", disabled: saving || !canMutate }, saving ? "Saving..." : editingId ? "Save task" : "Create task"),
        h("button", { key: "reset", type: "button", className: "ghost-button", onClick: onCancel }, "Reset")
      ])
    ])
  ]);
}

function Field({ label, htmlFor, required = false, children }) {
  return h("label", { className: "field", htmlFor }, [
    h("span", { key: "label" }, [
      label,
      required ? h("small", { key: "required", className: "required-mark", "aria-label": "required" }, "*") : null
    ]),
    children
  ]);
}

function PlanPanel({ plan, planError, planGenerated, onGenerate }) {
  return h("section", { className: "panel plan-panel" }, [
    h("div", { className: "panel-head", key: "head" }, [
      h("h2", { key: "title" }, "Execution plan"),
      h("button", {
        key: "generate",
        type: "button",
        className: "primary-button",
        onClick: onGenerate
      }, planGenerated ? "Regenerate plan" : "Generate plan")
    ]),
    planError
      ? h("div", { className: "notice error", key: "error" }, h("span", {}, planError))
      : !planGenerated
        ? h("div", { className: "empty-plan", key: "empty" }, [
            h("strong", { key: "title" }, "No plan generated yet."),
            h("span", { key: "body" }, "Click Generate plan to calculate the recommended task order.")
          ])
        : h("ol", { className: "plan-list", key: "list" }, plan.map((task, index) =>
          h("li", { key: task.id }, [
            h("span", { key: "step", className: "step-number" }, index + 1),
            h("div", { key: "body" }, [
              h("strong", { key: "title" }, `${task.id} - ${task.title}`),
              h("span", { key: "meta" }, `${task.priority} priority, ${task.estimatedEffort} effort`)
            ])
          ])
        ))
  ]);
}

function DetailsPanel({ task, onEdit, canMutate }) {
  if (!task) {
    return h("section", { className: "panel details-panel" }, [
      h("h2", { key: "title" }, "Task details"),
      h("p", { key: "empty", className: "muted" }, "Select a task to view details.")
    ]);
  }

  return h("section", { className: "panel details-panel" }, [
    h("div", { className: "panel-head", key: "head" }, [
      h("h2", { key: "title" }, "Task details"),
      h("span", { key: "id", className: "task-id" }, task.id)
    ]),
    h("h3", { key: "task-title" }, task.title),
    h("p", { key: "description" }, task.description || "No description provided."),
    h("dl", { key: "meta", className: "detail-list" }, [
      h("dt", { key: "priority-label" }, "Priority"),
      h("dd", { key: "priority-value" }, task.priority),
      h("dt", { key: "effort-label" }, "Effort"),
      h("dd", { key: "effort-value" }, task.estimatedEffort),
      h("dt", { key: "category-label" }, "Category"),
      h("dd", { key: "category-value" }, task.category),
      h("dt", { key: "status-label" }, "Status"),
      h("dd", { key: "status-value" }, task.status),
      h("dt", { key: "dependency-label" }, "Dependencies"),
      h("dd", { key: "dependency-value" }, task.dependencies.length ? task.dependencies.join(", ") : "-")
    ]),
    h("button", {
      key: "edit",
      type: "button",
      className: "primary-button details-edit-button",
      disabled: !canMutate,
      onClick: () => onEdit(task)
    }, "Edit task")
  ]);
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    const details = body.error?.details?.errors?.join(" ");
    throw new Error(details || body.error?.message || "Request failed.");
  }

  return body;
}

function countDependencies(tasks) {
  return tasks.reduce((total, task) => total + task.dependencies.length, 0);
}

function countReady(tasks) {
  return tasks.filter((task) => task.dependencies.length === 0).length;
}

function sortTasks(tasks, sortBy) {
  const sorted = [...tasks];

  return sorted.sort((left, right) => {
    if (sortBy === "title") {
      return left.title.localeCompare(right.title, "en", { sensitivity: "base" });
    }

    if (sortBy === "priority") {
      const priorityDelta = priorityRank[right.priority] - priorityRank[left.priority];
      if (priorityDelta !== 0) return priorityDelta;
      return taskIdCollator.compare(left.id, right.id);
    }

    if (sortBy === "effort") {
      const effortDelta = Number(left.estimatedEffort) - Number(right.estimatedEffort);
      if (effortDelta !== 0) return effortDelta;
      return taskIdCollator.compare(left.id, right.id);
    }

    if (sortBy === "status") {
      const statusDelta = left.status.localeCompare(right.status, "en", { sensitivity: "base" });
      if (statusDelta !== 0) return statusDelta;
      return taskIdCollator.compare(left.id, right.id);
    }

    return taskIdCollator.compare(left.id, right.id);
  });
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

ReactDOM.createRoot(document.getElementById("root")).render(h(App));

