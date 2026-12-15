import type {
  TagOptionRow,
  TaskEnvironmentScope,
  TaskStatusRow,
} from "@/types/database";

export const TASK_ENVIRONMENT_SCOPES: TaskEnvironmentScope[] = [
  "pipeline",
  "none",
];

export const DEFAULT_TASK_ENVIRONMENT_SCOPE: TaskEnvironmentScope = "pipeline";

export const TASK_ENVIRONMENT_SCOPE_LABELS: Record<
  TaskEnvironmentScope,
  string
> = {
  pipeline: "Ambientes rastreados",
  none: "Não se aplica",
};

/** Rótulo exibido no lugar do ambiente quando a tarefa não usa ambientes. */
export const NOT_APPLICABLE_ENVIRONMENT_LABEL = "Não se aplica";

export type TaskEnvironmentFields = Pick<
  TaskStatusRow,
  "environment_scope" | "ambiente"
>;

/**
 * Normaliza o escopo persistido. Valores antigos, como "single", voltam ao padrão.
 * Exemplo: sanitizeEnvironmentScope(undefined) retorna "pipeline".
 */
export function sanitizeEnvironmentScope(value: unknown): TaskEnvironmentScope {
  return TASK_ENVIRONMENT_SCOPES.includes(value as TaskEnvironmentScope)
    ? (value as TaskEnvironmentScope)
    : DEFAULT_TASK_ENVIRONMENT_SCOPE;
}

/** Indica se a tarefa participa do rastreamento de ambientes. Exemplo: isEnvironmentTrackedTask(task). */
export function isEnvironmentTrackedTask(
  task: Pick<TaskStatusRow, "environment_scope">,
): boolean {
  return sanitizeEnvironmentScope(task.environment_scope) !== "none";
}

/**
 * Ajusta o ambiente atual conforme o escopo e os ambientes que não se aplicam.
 * Exemplo: normalizeTaskEnvironmentFields(form, environmentTags, ["environment-prod"]).
 */
export function normalizeTaskEnvironmentFields<
  Fields extends TaskEnvironmentFields,
>(
  fields: Fields,
  environmentTags: TagOptionRow[],
  notApplicableEnvironmentTagIds: string[] = [],
): Fields {
  const scope = sanitizeEnvironmentScope(fields.environment_scope);

  if (scope === "none") {
    return { ...fields, environment_scope: scope, ambiente: "" };
  }

  const applicableTags = environmentTags.filter(
    (tag) => !notApplicableEnvironmentTagIds.includes(tag.id),
  );
  const currentIsApplicable =
    !fields.ambiente ||
    applicableTags.some((tag) => tag.nome === fields.ambiente);

  return {
    ...fields,
    environment_scope: scope,
    ambiente: currentIsApplicable
      ? fields.ambiente
      : (applicableTags[0]?.nome ?? ""),
  };
}

/** Texto do ambiente atual para tabelas e resumos. Exemplo: getTaskEnvironmentDisplayName(task). */
export function getTaskEnvironmentDisplayName(
  task: Pick<TaskStatusRow, "environment_scope" | "ambiente">,
): string {
  return isEnvironmentTrackedTask(task)
    ? task.ambiente
    : NOT_APPLICABLE_ENVIRONMENT_LABEL;
}
