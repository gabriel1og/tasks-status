const assert = require("node:assert/strict");
const test = require("node:test");

const { loadTypeScript } = require("./helpers/load-typescript.cjs");

// O módulo importa as regras de escopo, por isso usa o carregador com alias "@/".
function loadTaskEnvironments() {
  return loadTypeScript("lib/task-environments.ts");
}

test("builds availability lookup by task and environment", () => {
  const {
    buildTaskEnvironmentAvailability,
    getEnvironmentAvailability,
    getEnvironmentState,
  } = loadTaskEnvironments();

  const availability = buildTaskEnvironmentAvailability([
    { task_id: "task-1", environment_tag_id: "dev", available: true, applicable: true },
    { task_id: "task-1", environment_tag_id: "hom", available: false, applicable: true },
    { task_id: "task-2", environment_tag_id: "prod", available: true },
    { task_id: "task-2", environment_tag_id: "hom", available: false, applicable: false },
  ]);

  assert.equal(getEnvironmentState(availability, "task-2", "hom"), "not_applicable");
  assert.equal(getEnvironmentState(availability, "task-2", "local"), "unavailable");

  assert.equal(getEnvironmentAvailability(availability, "task-1", "dev"), true);
  assert.equal(getEnvironmentAvailability(availability, "task-1", "hom"), false);
  assert.equal(getEnvironmentAvailability(availability, "task-2", "prod"), true);
  assert.equal(getEnvironmentAvailability(availability, "task-2", "dev"), false);
});

test("filters tasks by available environment", () => {
  const { taskMatchesAvailableEnvironment } = loadTaskEnvironments();
  const task = { id: "task-1" };
  const availability = {
    "task-1": { dev: "available", hom: "unavailable" },
  };

  assert.equal(taskMatchesAvailableEnvironment(task, availability, ""), true);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "dev"), true);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "hom"), false);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "prod"), false);
});

test("ignores environments that do not apply to the task", () => {
  const { taskMatchesAvailableEnvironment, isEnvironmentTagInTaskScope } =
    loadTaskEnvironments();
  const availability = {
    "task-1": { dev: "available", hom: "not_applicable" },
  };
  const pipeline = { id: "task-1", environment_scope: "pipeline" };
  const none = { id: "task-1", environment_scope: "none" };

  assert.equal(isEnvironmentTagInTaskScope(pipeline, availability, "dev"), true);
  assert.equal(isEnvironmentTagInTaskScope(pipeline, availability, "hom"), false);
  assert.equal(isEnvironmentTagInTaskScope(pipeline, availability, "prod"), true);
  assert.equal(isEnvironmentTagInTaskScope(none, availability, "dev"), false);
  assert.equal(taskMatchesAvailableEnvironment(pipeline, availability, "dev"), true);
  assert.equal(taskMatchesAvailableEnvironment(none, availability, "dev"), false);
  assert.equal(taskMatchesAvailableEnvironment(none, availability, ""), true);
});

test("builds payloads that never keep a not applicable environment available", () => {
  const { buildEnvironmentStatusPayload } = loadTaskEnvironments();

  assert.deepEqual(
    buildEnvironmentStatusPayload("user-1", "task-1", "prod", "not_applicable"),
    {
      user_id: "user-1",
      task_id: "task-1",
      environment_tag_id: "prod",
      available: false,
      applicable: false,
    },
  );
  assert.deepEqual(
    buildEnvironmentStatusPayload("user-1", "task-1", "dev", "available"),
    {
      user_id: "user-1",
      task_id: "task-1",
      environment_tag_id: "dev",
      available: true,
      applicable: true,
    },
  );
});

test("upserts only the environments whose applicability changed", () => {
  const {
    buildEnvironmentApplicabilityChanges,
    getNotApplicableEnvironmentTagIds,
  } = loadTaskEnvironments();
  const tags = ["local", "dev", "hom", "prod"].map((id) => ({ id }));
  const availability = {
    "task-1": { dev: "available", hom: "not_applicable", prod: "unavailable" },
  };

  assert.deepEqual(getNotApplicableEnvironmentTagIds(availability, "task-1"), ["hom"]);
  assert.deepEqual(
    buildEnvironmentApplicabilityChanges("user-1", "task-1", tags, availability, [
      "dev",
      "prod",
    ]).map(({ environment_tag_id, available, applicable }) => [
      environment_tag_id,
      available,
      applicable,
    ]),
    [
      ["dev", false, false],
      ["hom", false, true],
      ["prod", false, false],
    ],
  );
  assert.deepEqual(
    buildEnvironmentApplicabilityChanges("user-1", "task-1", tags, availability, ["hom"]),
    [],
  );
});
