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
    { "task-1": { dev: true, hom: true, prod: false } },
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
    { "task-1": { dev: false, hom: false, prod: true } },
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

function createSingleTask(overrides = {}) {
  return createTask({
    environment_scope: "single",
    scope_environment_tag_id: "prod",
    ambiente: "Producao",
    ...overrides,
  });
}

test("ignores availability of tasks without environment", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createTask({ environment_scope: "none", ambiente: "" }),
    createTrackedColumns(),
    { "task-1": { dev: true, prod: true } },
  );

  assert.equal(report.status, "not_applicable");
  assert.equal(report.availableEnvironmentCount, 0);
});

test("does not require progression for single environment tasks", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createSingleTask(),
    createTrackedColumns(),
    { "task-1": { local: true, prod: true } },
  );

  assert.equal(report.status, "compatible");
  assert.equal(report.availableEnvironmentCount, 2);
});

test("reports environments marked outside the single scope", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createSingleTask(),
    createTrackedColumns(),
    { "task-1": { hom: true, prod: true } },
  );

  assert.equal(report.status, "incompatible");
  assert.match(report.reasons.join(" "), /Homologação está marcado fora do escopo/);
  assert.doesNotMatch(report.reasons.join(" "), /sem Homologação|sem Desenvolvimento/);
});

test("reports a current environment outside the single scope", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createSingleTask({ ambiente: "Desenvolvimento" }),
    createTrackedColumns(),
    { "task-1": { prod: true } },
  );

  assert.equal(report.status, "incompatible");
  assert.match(report.reasons.join(" "), /fora do escopo da tarefa/);
});

test("reports single scope tasks without a valid target", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const withoutTarget = analyzeTaskEnvironmentConsistency(
    createSingleTask({ scope_environment_tag_id: null, ambiente: "" }),
    createTrackedColumns(),
    {},
  );
  const localTarget = analyzeTaskEnvironmentConsistency(
    createSingleTask({ scope_environment_tag_id: "local", ambiente: "" }),
    createTrackedColumns(),
    {},
  );

  assert.equal(withoutTarget.status, "incompatible");
  assert.match(withoutTarget.reasons.join(" "), /sem ambiente alvo/);
  assert.equal(localTarget.status, "incompatible");
  assert.match(localTarget.reasons.join(" "), /ambiente alvo deve ser/);
});

test("marks single scope tasks without availability as untracked", () => {
  const { analyzeTaskEnvironmentConsistency } = loadTypeScript(
    "lib/environment-tracking.ts",
  );
  const report = analyzeTaskEnvironmentConsistency(
    createSingleTask({ ambiente: "" }),
    createTrackedColumns(),
    {},
  );

  assert.equal(report.status, "untracked");
});

test("exposes the local tag and the valid single scope targets", () => {
  const {
    getLocalEnvironmentTagId,
    getSingleScopeTargetColumns,
    isTrackedColumnInTaskScope,
  } = loadTypeScript("lib/environment-tracking.ts");
  const columns = createTrackedColumns();
  const task = createSingleTask();

  assert.equal(getLocalEnvironmentTagId(columns), "local");
  assert.deepEqual(
    getSingleScopeTargetColumns(columns).map((column) => column.tag.id),
    ["dev", "hom", "prod"],
  );
  assert.deepEqual(
    columns
      .filter((column) => isTrackedColumnInTaskScope(task, column, columns))
      .map((column) => column.key),
    ["local", "production"],
  );
});

test("finds the local tag and single scope targets from environment tags", () => {
  const { findLocalEnvironmentTagId, getSingleScopeTargetTags } =
    loadTypeScript("lib/environment-tracking.ts");
  const tags = [
    createTag("qa", "QA"),
    createTag("local", "Sem Ambiente"),
    createTag("prod", "Produção"),
    createTag("dev", "Dev"),
  ];

  assert.equal(findLocalEnvironmentTagId(tags), "local");
  assert.equal(findLocalEnvironmentTagId([createTag("dev", "Dev")]), null);
  assert.deepEqual(
    getSingleScopeTargetTags(tags).map((tag) => tag.id),
    ["dev", "prod"],
  );
});
