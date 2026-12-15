const assert = require("node:assert/strict");
const test = require("node:test");

const { loadTypeScript } = require("./helpers/load-typescript.cjs");

function createTask(overrides = {}) {
  return {
    id: "task-1",
    ambiente: "Desenvolvimento",
    ...overrides,
  };
}

function createTag(id, nome) {
  return { id, nome, tipo: "ambiente" };
}

test("resolves tracked columns using aliases with and without accents", () => {
  const { resolveTrackedEnvironmentColumns } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const columns = resolveTrackedEnvironmentColumns([
    createTag("local", "Sem Ambiente"),
    createTag("dev", "Dev"),
    createTag("hom", "Homologação"),
    createTag("prod", "Producao"),
  ]);

  assert.deepEqual(
    columns.map((column) => column.tag?.id),
    ["local", "dev", "hom", "prod"],
  );
});

test("lists only missing tracked environment definitions", () => {
  const { getMissingTrackedEnvironmentDefinitions } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const missing = getMissingTrackedEnvironmentDefinitions([
    createTag("dev", "Desenvolvimento"),
    createTag("prod", "Produção"),
  ]);

  assert.deepEqual(
    missing.map((definition) => definition.key),
    ["local", "homologation"],
  );
});

test("marks a task compatible when progression and current environment agree", () => {
  const {
    analyzeTaskEnvironmentConsistency,
    resolveTrackedEnvironmentColumns,
  } = loadTypeScript("lib/environment-tracking.ts");
  const columns = resolveTrackedEnvironmentColumns([
    createTag("local", "Sem Ambiente"),
    createTag("dev", "Desenvolvimento"),
    createTag("hom", "Homologacao"),
    createTag("prod", "Producao"),
  ]);
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Homologacao" }),
    columns,
    { "task-1": { dev: "available", hom: "available", prod: "unavailable" } },
  );

  assert.equal(report.status, "compatible");
  assert.equal(report.availableEnvironmentCount, 2);
});

test("reports progression gaps and current environment divergence", () => {
  const {
    analyzeTaskEnvironmentConsistency,
    resolveTrackedEnvironmentColumns,
  } = loadTypeScript("lib/environment-tracking.ts");
  const columns = resolveTrackedEnvironmentColumns([
    createTag("local", "Sem Ambiente"),
    createTag("dev", "Desenvolvimento"),
    createTag("hom", "Homologacao"),
    createTag("prod", "Producao"),
  ]);
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Homologacao" }),
    columns,
    { "task-1": { dev: "unavailable", hom: "unavailable", prod: "available" } },
  );

  assert.equal(report.status, "incompatible");
  assert.match(report.reasons.join(" "), /Produção está disponível/);
  assert.match(report.reasons.join(" "), /ambiente atual/);
});

test("marks tasks without availability as untracked", () => {
  const {
    analyzeTaskEnvironmentConsistency,
    resolveTrackedEnvironmentColumns,
  } = loadTypeScript("lib/environment-tracking.ts");
  const columns = resolveTrackedEnvironmentColumns([
    createTag("dev", "Desenvolvimento"),
  ]);
  const report = analyzeTaskEnvironmentConsistency(
    createTask(),
    columns,
    {},
  );

  assert.equal(report.status, "untracked");
});

test("summarizes consistency and calculates organization percentage", () => {
  const { summarizeEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const summary = summarizeEnvironmentConsistency([
    { status: "compatible" },
    { status: "compatible" },
    { status: "incompatible" },
    { status: "untracked" },
    { status: "not_applicable" },
  ]);

  assert.deepEqual(summary, {
    total: 5,
    applicable: 4,
    compatible: 2,
    incompatible: 1,
    untracked: 1,
    not_applicable: 1,
    organizationPercentage: 50,
  });
});

function createTrackedColumns() {
  const { resolveTrackedEnvironmentColumns } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  return resolveTrackedEnvironmentColumns([
    createTag("local", "Sem Ambiente"),
    createTag("dev", "Desenvolvimento"),
    createTag("hom", "Homologacao"),
    createTag("prod", "Producao"),
  ]);
}

test("ignores availability of tasks without environment", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ environment_scope: "none", ambiente: "" }),
    createTrackedColumns(),
    { "task-1": { dev: "available", prod: "available" } },
  );

  assert.equal(report.status, "not_applicable");
  assert.equal(report.availableEnvironmentCount, 0);
});

test("skips environments that do not apply in the progression", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Producao" }),
    createTrackedColumns(),
    { "task-1": { dev: "available", hom: "not_applicable", prod: "available" } },
  );

  assert.equal(report.status, "compatible");
  assert.equal(report.availableEnvironmentCount, 2);
});

test("requires the previous applicable environment", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Producao" }),
    createTrackedColumns(),
    { "task-1": { dev: "unavailable", hom: "not_applicable", prod: "available" } },
  );

  assert.equal(report.status, "incompatible");
  assert.match(report.reasons.join(" "), /Produção está disponível sem Desenvolvimento/);
});

test("accepts tasks that apply only to one environment", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Producao" }),
    createTrackedColumns(),
    {
      "task-1": {
        dev: "not_applicable",
        hom: "not_applicable",
        prod: "available",
      },
    },
  );

  assert.equal(report.status, "compatible");
});

test("reports a current environment that does not apply to the task", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "Homologacao" }),
    createTrackedColumns(),
    { "task-1": { dev: "available", hom: "not_applicable" } },
  );

  assert.equal(report.status, "incompatible");
  assert.match(report.reasons.join(" "), /não se aplica à tarefa/);
});

test("treats tasks without any applicable environment as not applicable", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ ambiente: "" }),
    createTrackedColumns(),
    {
      "task-1": {
        local: "not_applicable",
        dev: "not_applicable",
        hom: "not_applicable",
        prod: "not_applicable",
      },
    },
  );

  assert.equal(report.status, "not_applicable");
});

test("exposes the local tag and the columns that apply to the task", () => {
  const {
    findLocalEnvironmentTagId,
    getLocalEnvironmentTagId,
    isTrackedColumnInTaskScope,
  } = loadTypeScript("lib/environment-tracking.ts");
  const columns = createTrackedColumns();
  const task = createTask();
  const availability = { "task-1": { dev: "not_applicable" } };

  assert.equal(getLocalEnvironmentTagId(columns), "local");
  assert.equal(findLocalEnvironmentTagId([createTag("dev", "Dev")]), null);
  assert.deepEqual(
    columns
      .filter((column) => isTrackedColumnInTaskScope(task, column, availability))
      .map((column) => column.key),
    ["local", "homologation", "production"],
  );
});
