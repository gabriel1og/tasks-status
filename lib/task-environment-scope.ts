import type {
  TagOptionRow,
  TaskEnvironmentScope,
  TaskStatusRow,
} from "@/types/database";

export const TASK_ENVIRONMENT_SCOPES: TaskEnvironmentScope[] = [
  "pipeline",
  "single",
  "none",
];

export const DEFAULT_TASK_ENVIRONMENT_SCOPE: TaskEnvironmentScope = "pipeline";

export const TASK_ENVIRONMENT_SCOPE_LABELS: Record<
  TaskEnvironmentScope,
  string
> = {
  pipeline: "Fluxo completo",
  single: "Ambiente único",
  none: "Não se aplica",
};

/** Rótulo exibido no lugar do ambiente quando a tarefa não usa ambientes. */
export const NOT_APPLICABLE_ENVIRONMENT_LABEL = "Não se aplica";

type ScopedTask = Pick<
  TaskStatusRow,
  "environment_scope" | "scope_environment_tag_id"
>;

export type TaskEnvironmentFields = Pick<
  TaskStatusRow,
  "environment_scope" | "scope_environment_tag_id" | "ambiente"
>;

/** Normaliza o escopo persistido. Exemplo: sanitizeEnvironmentScope(undefined) retorna "pipeline". */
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

/** Indica um ambiente único sem alvo, por exemplo após a exclusão da tag. */
export function hasIncompleteEnvironmentScope(task: ScopedTask): boolean {
  return (
    sanitizeEnvironmentScope(task.environment_scope) === "single" &&
    !task.scope_environment_tag_id
  );
}

/**
 * Indica se uma tag de ambiente pertence ao escopo da tarefa.
 * No ambiente único, o Local (tag "Sem Ambiente") continua válido.
 * Exemplo: isEnvironmentTagInTaskScope(task, tag.id, localTag?.id ?? null).
 */
export function isEnvironmentTagInTaskScope(
  task: ScopedTask,
  environmentTagId: string,
  localEnvironmentTagId: string | null,
): boolean {
  const scope = sanitizeEnvironmentScope(task.environment_scope);

  if (scope === "none") {
    return false;
  }
  if (scope === "pipeline") {
    return true;
  }

  return (
    environmentTagId === task.scope_environment_tag_id ||
    (Boolean(localEnvironmentTagId) &&
      environmentTagId === localEnvironmentTagId)
  );
}

/**
 * Ajusta alvo e ambiente atual conforme o escopo antes de salvar.
 * Exemplo: normalizeTaskEnvironmentFields(form, environmentTags, localTag?.id ?? null).
 */
export function normalizeTaskEnvironmentFields<
  Fields extends TaskEnvironmentFields,
>(
  fields: Fields,
  environmentTags: TagOptionRow[],
  localEnvironmentTagId: string | null,
): Fields {
  const scope = sanitizeEnvironmentScope(fields.environment_scope);

  if (scope === "none") {
    return {
      ...fields,
      environment_scope: scope,
      scope_environment_tag_id: null,
      ambiente: "",
    };
  }
  if (scope === "pipeline") {
    return {
      ...fields,
      environment_scope: scope,
      scope_environment_tag_id: null,
    };
  }

  const allowedTags = environmentTags.filter((tag) =>
    isEnvironmentTagInTaskScope(fields, tag.id, localEnvironmentTagId),
  );
  const currentIsAllowed = allowedTags.some(
    (tag) => tag.nome === fields.ambiente,
  );
  const fallbackTag =
    allowedTags.find((tag) => tag.id === localEnvironmentTagId) ??
    allowedTags[0];

  return {
    ...fields,
    environment_scope: scope,
    ambiente: currentIsAllowed ? fields.ambiente : (fallbackTag?.nome ?? ""),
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
