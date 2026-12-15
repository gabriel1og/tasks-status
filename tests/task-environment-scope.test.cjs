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

test("clears the current environment for tasks without environment", () => {
  const { normalizeTaskEnvironmentFields } = scopeModule();

  assert.deepEqual(
    normalizeTaskEnvironmentFields(
      {
        nome: "Documentar API",
        environment_scope: "none",
        ambiente: "Desenvolvimento",
      },
      environmentTags,
    ),
    { nome: "Documentar API", environment_scope: "none", ambiente: "" },
  );
});

test("treats the removed single scope as tracked environments", () => {
  const { sanitizeEnvironmentScope } = scopeModule();

  assert.equal(sanitizeEnvironmentScope("single"), "pipeline");
});

test("keeps the current environment only when it applies to the task", () => {
  const { normalizeTaskEnvironmentFields } = scopeModule();
  const pipeline = { environment_scope: "pipeline" };

  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...pipeline, ambiente: "Homologacao" },
      environmentTags,
      ["prod"],
    ).ambiente,
    "Homologacao",
  );
  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...pipeline, ambiente: "Producao" },
      environmentTags,
      ["local", "prod"],
    ).ambiente,
    "Desenvolvimento",
  );
  assert.equal(
    normalizeTaskEnvironmentFields(
      { ...pipeline, ambiente: "" },
      environmentTags,
      ["prod"],
    ).ambiente,
    "",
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
      environment_scope: "pipeline",
      ambiente: "Producao",
    }),
    "Producao",
  );
});
