const assert = require("node:assert/strict");
const test = require("node:test");
const { loadTypeScript } = require("./helpers/load-typescript.cjs");

test("sanitizes duplicated and unknown task areas", () => {
  const { sanitizeTaskAreas } = loadTypeScript("lib/task-areas.ts");

  assert.deepEqual(
    sanitizeTaskAreas(["backend", "frontend", "backend", "mobile"]),
    ["frontend", "backend"],
  );
  assert.deepEqual(sanitizeTaskAreas(null), []);
});

test("does not compare tasks that belong to only one area", () => {
  const { compareTaskAreas } = loadTypeScript("lib/task-areas.ts");

  assert.deepEqual(compareTaskAreas(["frontend"], "available"), {
    status: "not_applicable",
    label: "Comparação não aplicável",
  });
});

test("distinguishes unclassified tasks from single-area tasks", () => {
  const { compareTaskAreas } = loadTypeScript("lib/task-areas.ts");

  assert.deepEqual(compareTaskAreas([]), {
    status: "unclassified",
    label: "Áreas não definidas",
  });
});

test("distinguishes incomplete, aligned, blocked and leading areas", () => {
  const { compareTaskAreas } = loadTypeScript("lib/task-areas.ts");
  const areas = ["frontend", "backend"];

  assert.equal(compareTaskAreas(areas, "available").status, "incomplete");
  assert.equal(
    compareTaskAreas(areas, "in_progress", "in_progress").status,
    "aligned",
  );
  assert.equal(
    compareTaskAreas(areas, "blocked", "in_progress").status,
    "blocked",
  );
  assert.equal(
    compareTaskAreas(areas, "available", "in_progress").status,
    "frontend_ahead",
  );
  assert.equal(
    compareTaskAreas(areas, "not_started", "available").status,
    "backend_ahead",
  );
});

test("compares persisted task area statuses inside one environment", () => {
  const { getTaskAreaComparison } = loadTypeScript("lib/task-areas.ts");
  const task = { id: "task-1", areas: ["frontend", "backend"] };
  const rows = [
    {
      task_id: "task-1",
      environment_tag_id: "environment-1",
      area: "frontend",
      status: "available",
    },
    {
      task_id: "task-1",
      environment_tag_id: "environment-1",
      area: "backend",
      status: "in_progress",
    },
  ];

  assert.equal(
    getTaskAreaComparison(task, rows, "environment-1").status,
    "frontend_ahead",
  );
});

test("summarizes only tasks that compare both areas", () => {
  const { summarizeTaskAreaComparisons } = loadTypeScript("lib/task-areas.ts");
  const tasks = [
    { id: "aligned", areas: ["frontend", "backend"] },
    { id: "incomplete", areas: ["frontend", "backend"] },
    { id: "frontend-only", areas: ["frontend"] },
  ];
  const rows = [
    ...["frontend", "backend"].map((area) => ({
      task_id: "aligned",
      environment_tag_id: "environment-1",
      area,
      status: "available",
    })),
    {
      task_id: "incomplete",
      environment_tag_id: "environment-1",
      area: "frontend",
      status: "in_progress",
    },
  ];

  assert.deepEqual(
    summarizeTaskAreaComparisons(tasks, rows, "environment-1"),
    {
      aligned: 1,
      frontend_ahead: 0,
      backend_ahead: 0,
      blocked: 0,
      incomplete: 1,
    },
  );
});

test("does not compare areas in environments that do not apply", () => {
  const { getTaskAreaComparison, summarizeTaskAreaComparisons } =
    loadTypeScript("lib/task-areas.ts");
  const trackedTask = {
    id: "task-1",
    areas: ["frontend", "backend"],
    environment_scope: "pipeline",
  };
  const documentationTask = {
    id: "task-2",
    areas: ["frontend", "backend"],
    environment_scope: "none",
  };
  const availability = { "task-1": { hom: "not_applicable" } };

  assert.deepEqual(getTaskAreaComparison(trackedTask, [], "hom", availability), {
    status: "out_of_scope",
    label: "Não se aplica",
  });
  assert.equal(
    getTaskAreaComparison(trackedTask, [], "prod", availability).status,
    "incomplete",
  );
  assert.equal(
    getTaskAreaComparison(documentationTask, [], "dev", availability).status,
    "out_of_scope",
  );
  assert.deepEqual(
    summarizeTaskAreaComparisons(
      [trackedTask, documentationTask],
      [],
      "hom",
      availability,
    ),
    {
      aligned: 0,
      frontend_ahead: 0,
      backend_ahead: 0,
      blocked: 0,
      incomplete: 0,
    },
  );
});
