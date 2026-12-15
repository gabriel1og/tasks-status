import type { TaskEnvironmentScope, TaskType } from "@/types/database";

export const TASK_TYPES: TaskType[] = [
  "development",
  "documentation",
  "planning",
];

export const DEFAULT_TASK_TYPE: TaskType = "development";

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  development: "Desenvolvimento",
  documentation: "Documentação",
  planning: "Planejamento",
};

const suggestedEnvironmentScopes: Record<TaskType, TaskEnvironmentScope> = {
  development: "pipeline",
  documentation: "none",
  planning: "none",
};

/** Normaliza o tipo persistido. Exemplo: sanitizeTaskType("planning") retorna "planning". */
export function sanitizeTaskType(value: unknown): TaskType {
  return TASK_TYPES.includes(value as TaskType)
    ? (value as TaskType)
    : DEFAULT_TASK_TYPE;
}

/** Sugere o escopo de ambientes ao escolher o tipo. Exemplo: getSuggestedEnvironmentScope("documentation") retorna "none". */
export function getSuggestedEnvironmentScope(
  taskType: TaskType,
): TaskEnvironmentScope {
  return suggestedEnvironmentScopes[sanitizeTaskType(taskType)];
}
