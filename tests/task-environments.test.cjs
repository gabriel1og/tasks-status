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
  } = loadTaskEnvironments();

  const availability = buildTaskEnvironmentAvailability([
    { task_id: "task-1", environment_tag_id: "dev", available: true },
    { task_id: "task-1", environment_tag_id: "hom", available: false },
    { task_id: "task-2", environment_tag_id: "prod", available: true },
  ]);

  assert.equal(getEnvironmentAvailability(availability, "task-1", "dev"), true);
  assert.equal(getEnvironmentAvailability(availability, "task-1", "hom"), false);
  assert.equal(getEnvironmentAvailability(availability, "task-2", "prod"), true);
  assert.equal(getEnvironmentAvailability(availability, "task-2", "dev"), false);
});

test("filters tasks by available environment", () => {
  const { taskMatchesAvailableEnvironment } = loadTaskEnvironments();
  const task = { id: "task-1" };
  const availability = {
    "task-1": { dev: true, hom: false },
  };

  assert.equal(taskMatchesAvailableEnvironment(task, availability, ""), true);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "dev"), true);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "hom"), false);
  assert.equal(taskMatchesAvailableEnvironment(task, availability, "prod"), false);
});

test("ignores availability outside the task environment scope", () => {
  const { taskMatchesAvailableEnvironment } = loadTaskEnvironments();
  const availability = {
    "task-1": { local: true, dev: true, prod: true },
  };
  const single = {
    id: "task-1",
    environment_scope: "single",
    scope_environment_tag_id: "prod",
  };
  const none = { id: "task-1", environment_scope: "none" };

  assert.equal(taskMatchesAvailableEnvironment(single, availability, "prod", "local"), true);
  assert.equal(taskMatchesAvailableEnvironment(single, availability, "local", "local"), true);
  assert.equal(taskMatchesAvailableEnvironment(single, availability, "dev", "local"), false);
  assert.equal(taskMatchesAvailableEnvironment(none, availability, "dev", "local"), false);
  assert.equal(taskMatchesAvailableEnvironment(none, availability, "", "local"), true);
});
