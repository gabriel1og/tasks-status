const assert = require("node:assert/strict");
const test = require("node:test");

const { loadTypeScript } = require("./helpers/load-typescript.cjs");

const scopeModule = () => loadTypeScript("lib/task-environment-scope.ts");
const typesModule = () => loadTypeScript("lib/task-types.ts");

const environmentTags = [
  { id: "local", nome: "Sem Ambiente", tipo: "ambiente" },
  { id: "dev", nome: "Desenvolvimento", tipo: "ambiente" },
  { id: "hom", nome: "Homologacao", tipo: "ambiente" },
  { id: "prod", nome: "Producao", tipo: "ambiente" },
];

test("defaults unknown task types and scopes to the previous behavior", () => {
  const { sanitizeEnvironmentScope } = scopeModule();
  const { sanitizeTaskType } = typesModule();

  assert.equal(sanitizeEnvironmentScope(undefined), "pipeline");
  assert.equal(sanitizeEnvironmentScope("staging"), "pipeline");
  assert.equal(sanitizeEnvironmentScope("none"), "none");
  assert.equal(sanitizeTaskType(null), "development");
  assert.equal(sanitizeTaskType("planning"), "planning");
});

test("suggests no environment for documentation and planning tasks", () => {
  const { getSuggestedEnvironmentScope } = typesModule();

  assert.equal(getSuggestedEnvironmentScope("development"), "pipeline");
  assert.equal(getSuggestedEnvironmentScope("documentation"), "none");
  assert.equal(getSuggestedEnvironmentScope("planning"), "none");
});

test("limits environment tags according to the task scope", () => {
  const { isEnvironmentTagInTaskScope } = scopeModule();
  const pipeline = { environment_scope: "pipeline", scope_environment_tag_id: null };
  const none = { environment_scope: "none", scope_environment_tag_id: null };
  const single = { environment_scope: "single", scope_environment_tag_id: "prod" };

  assert.equal(isEnvironmentTagInTaskScope(pipeline, "hom", "local"), true);
  assert.equal(isEnvironmentTagInTaskScope(none, "dev", "local"), false);
  assert.equal(isEnvironmentTagInTaskScope(single, "prod", "local"), true);
  assert.equal(isEnvironmentTagInTaskScope(single, "local", "local"), true);
  assert.equal(isEnvironmentTagInTaskScope(single, "hom", "local"), false);
  assert.equal(isEnvironmentTagInTaskScope(single, "local", null), false);
});

test("flags a single environment scope without target as incomplete", () => {
  const { hasIncompleteEnvironmentScope } = scopeModule();

  assert.equal(
    hasIncompleteEnvironmentScope({
      environment_scope: "single",
      scope_environment_tag_id: null,
    }),
    true,
  );
  assert.equal(
    hasIncompleteEnvironmentScope({
      environment_scope: "none",
      scope_environment_tag_id: null,
    }),
    false,
  );
});

test("clears target and current environment for tasks without environment", () => {
  const { normalizeTaskEnvironmentFields } = scopeModule();

  assert.deepEqual(
    normalizeTaskEnvironmentFields(
      {
        nome: "Documentar API",
        environment_scope: "none",
        scope_environment_tag_id: "prod",
        ambiente: "Desenvolvimento",
      },
      environmentTags,
      "local",
    ),
    {
      nome: "Documentar API",
      environment_scope: "none",
      scope_environment_tag_id: null,
      ambiente: "",
    },
  );
});

test("drops the target of full pipeline tasks and keeps their environment", () => {
  const { normalizeTaskEnvironmentFields } = scopeModule();
  const normalized = normalizeTaskEnvironmentFields(
    {
      environment_scope: "pipeline",
      scope_environment_tag_id: "prod",
      ambiente: "Homologacao",
    },
    environmentTags,
    "local",
  );

  assert.equal(normalized.scope_environment_tag_id, null);
  assert.equal(normalized.ambiente, "Homologacao");
});

test("keeps single scope environments inside local or the target", () => {
  const { normalizeTaskEnvironmentFields } = scopeModule();
  const single = {
    environment_scope: "single",
    scope_environment_tag_id: "prod",
  };

  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...single, ambiente: "Producao" },
      environmentTags,
      "local",
    ).ambiente,
    "Producao",
  );
  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...single, ambiente: "Homologacao" },
      environmentTags,
      "local",
    ).ambiente,
    "Sem Ambiente",
  );
  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...single, ambiente: "" },
      environmentTags,
      null,
    ).ambiente,
    "Producao",
  );
});

test("displays not applicable instead of the stored environment", () => {
  const { getTaskEnvironmentDisplayName } = scopeModule();

  assert.equal(
    getTaskEnvironmentDisplayName({ environment_scope: "none", ambiente: "" }),
    "Não se aplica",
  );
  assert.equal(
    getTaskEnvironmentDisplayName({
      environment_scope: "single",
      ambiente: "Producao",
    }),
    "Producao",
  );
});
