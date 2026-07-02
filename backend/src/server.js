import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTask, deleteTask, getExecutionPlan, getTask, listTasks, updateTask } from "./taskStore.js";
import { isAppError } from "./errors.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = resolve(__dirname, "../..");
const frontendRoot = join(projectRoot, "frontend");
const port = Number(process.env.PORT || 3000);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

export const server = createServer(async (request, response) => {
  try {
    setCorsHeaders(response);

    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }

    const url = new URL(request.url, `http://${request.headers.host}`);

    if (isTaskRoute(url.pathname)) {
      await handleTaskRoute(request, response, url.pathname);
      return;
    }

    if (url.pathname === "/health") {
      sendJson(response, 200, { ok: true });
      return;
    }

    await serveStatic(response, url.pathname);
  } catch (error) {
    sendError(response, error);
  }
});

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] || "")) {
  server.listen(port, () => {
    console.log(`Smart Task Planner running at http://localhost:${port}`);
  });
}

async function handleTaskRoute(request, response, pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const id = parts[1];

  if (request.method === "GET" && pathname === "/tasks") {
    sendJson(response, 200, { data: listTasks() });
    return;
  }

  if (request.method === "GET" && pathname === "/tasks/plan") {
    const plan = getExecutionPlan();
    sendJson(response, 200, {
      data: plan,
      order: plan.map((task) => task.id)
    });
    return;
  }

  if (request.method === "GET" && parts.length === 2) {
    sendJson(response, 200, { data: getTask(id) });
    return;
  }

  if (request.method === "POST" && pathname === "/tasks") {
    const task = createTask(await readJsonBody(request));
    sendJson(response, 201, { data: task });
    return;
  }

  if (request.method === "PUT" && parts.length === 2) {
    const task = updateTask(id, await readJsonBody(request));
    sendJson(response, 200, { data: task });
    return;
  }

  if (request.method === "DELETE" && parts.length === 2) {
    const task = deleteTask(id);
    sendJson(response, 200, { data: task });
    return;
  }

  sendJson(response, 404, {
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested task endpoint does not exist."
    }
  });
}

function isTaskRoute(pathname) {
  return pathname === "/tasks" || pathname.startsWith("/tasks/");
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_000_000) {
      throw new Error("Request body is too large.");
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) return {};

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    error.code = "INVALID_JSON";
    throw error;
  }
}

async function serveStatic(response, pathname) {
  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(frontendRoot, requestedPath));

  if (!filePath.startsWith(frontendRoot)) {
    sendJson(response, 403, {
      error: {
        code: "FORBIDDEN",
        message: "Requested file is outside the frontend directory."
      }
    });
    return;
  }

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream"
    });
    response.end(content);
  } catch {
    const fallback = await readFile(join(frontendRoot, "index.html"));
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8"
    });
    response.end(fallback);
  }
}

function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(body, null, 2));
}

function sendError(response, error) {
  const statusCode = isAppError(error) ? error.statusCode : error.statusCode || 500;
  const code = isAppError(error) ? error.code : error.code || "INTERNAL_ERROR";
  const message = statusCode === 500 ? "Something went wrong." : error.message;

  sendJson(response, statusCode, {
    error: {
      code,
      message,
      details: error.details
    }
  });
}





