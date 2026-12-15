import { isEnvironmentTrackedTask } from "@/lib/task-environment-scope";
import type {
  TagOptionRow,
  TaskEnvironmentStatusInsert,
  TaskEnvironmentStatusRow,
  TaskStatusRow,
} from "@/types/database";

/** Estado de um ambiente para uma tarefa; sem registro vale "unavailable". */
export type EnvironmentAvailabilityState =
  | "available"
  | "unavailable"
  | "not_applicable";

export const ENVIRONMENT_AVAILABILITY_STATE_LABELS: Record<
  EnvironmentAvailabilityState,
  string
> = {
  available: "Disponível",
  unavailable: "Indisponível",
  not_applicable: "Não se aplica",
};

export type TaskEnvironmentAvailability = Record<
  string,
  Record<string, EnvironmentAvailabilityState>
>;

/** Converte um registro persistido em estado. Exemplo: getEnvironmentStatusState(row) retorna "not_applicable". */
export function getEnvironmentStatusState(
  status: Pick<TaskEnvironmentStatusRow, "available" | "applicable">,
): EnvironmentAvailabilityState {
  if (status.applicable === false) {
    return "not_applicable";
  }

  return status.available ? "available" : "unavailable";
}

export function buildTaskEnvironmentAvailability(
  statuses: TaskEnvironmentStatusRow[],
): TaskEnvironmentAvailability {
  return statuses.reduce<TaskEnvironmentAvailability>((availability, status) => {
    return {
      ...availability,
      [status.task_id]: {
        ...(availability[status.task_id] ?? {}),
        [status.environment_tag_id]: getEnvironmentStatusState(status),
      },
    };
  }, {});
}

/** Estado do ambiente para a tarefa. Exemplo: getEnvironmentState(availability, task.id, tag.id). */
export function getEnvironmentState(
  availability: TaskEnvironmentAvailability,
  taskId: string,
  environmentTagId: string,
): EnvironmentAvailabilityState {
  return availability[taskId]?.[environmentTagId] ?? "unavailable";
}

export function getEnvironmentAvailability(
  availability: TaskEnvironmentAvailability,
  taskId: string,
  environmentTagId: string,
) {
  return getEnvironmentState(availability, taskId, environmentTagId) === "available";
}

/**
 * Indica se o ambiente vale para a tarefa: o escopo não é "none" e o ambiente
 * não foi marcado como "não se aplica".
 * Exemplo: isEnvironmentTagInTaskScope(task, availability, tag.id).
 */
export function isEnvironmentTagInTaskScope(
  task: Pick<TaskStatusRow, "id" | "environment_scope">,
  availability: TaskEnvironmentAvailability,
  environmentTagId: string,
): boolean {
  return (
    isEnvironmentTrackedTask(task) &&
    getEnvironmentState(availability, task.id, environmentTagId) !==
      "not_applicable"
  );
}

/** Ids das tags marcadas como "não se aplica". Exemplo: getNotApplicableEnvironmentTagIds(availability, task.id). */
export function getNotApplicableEnvironmentTagIds(
  availability: TaskEnvironmentAvailability,
  taskId: string,
): string[] {
  return Object.entries(availability[taskId] ?? {})
    .filter(([, state]) => state === "not_applicable")
    .map(([environmentTagId]) => environmentTagId);
}

/** Payload de upsert para um estado. Exemplo: buildEnvironmentStatusPayload(userId, taskId, tagId, "not_applicable"). */
export function buildEnvironmentStatusPayload(
  userId: string,
  taskId: string,
  environmentTagId: string,
  state: EnvironmentAvailabilityState,
): TaskEnvironmentStatusInsert {
  return {
    user_id: userId,
    task_id: taskId,
    environment_tag_id: environmentTagId,
    available: state === "available",
    applicable: state !== "not_applicable",
  };
}

/**
 * Upserts necessários para que somente as tags informadas fiquem como
 * "não se aplica". Ambientes que voltam a se aplicar ficam indisponíveis.
 * Exemplo: buildEnvironmentApplicabilityChanges(userId, taskId, tags, availability, ["prod"]).
 */
export function buildEnvironmentApplicabilityChanges(
  userId: string,
  taskId: string,
  environmentTags: TagOptionRow[],
  availability: TaskEnvironmentAvailability,
  notApplicableEnvironmentTagIds: string[],
): TaskEnvironmentStatusInsert[] {
  return environmentTags.flatMap((tag) => {
    const currentState = getEnvironmentState(availability, taskId, tag.id);
    const shouldBeNotApplicable = notApplicableEnvironmentTagIds.includes(tag.id);

    if (shouldBeNotApplicable && currentState !== "not_applicable") {
      return [buildEnvironmentStatusPayload(userId, taskId, tag.id, "not_applicable")];
    }
    if (!shouldBeNotApplicable && currentState === "not_applicable") {
      return [buildEnvironmentStatusPayload(userId, taskId, tag.id, "unavailable")];
    }

    return [];
  });
}

export function getEnvironmentFilterOptions(environmentTags: TagOptionRow[]) {
  return environmentTags.map((tag) => ({
    value: tag.id,
    label: tag.nome,
  }));
}

/**
 * Filtra pela disponibilidade, ignorando ambientes que não se aplicam à tarefa.
 * Exemplo: taskMatchesAvailableEnvironment(task, availability, tagId).
 */
export function taskMatchesAvailableEnvironment(
  task: TaskStatusRow,
  availability: TaskEnvironmentAvailability,
  environmentTagId: string,
) {
  if (!environmentTagId) {
    return true;
  }

  return (
    isEnvironmentTagInTaskScope(task, availability, environmentTagId) &&
    getEnvironmentAvailability(availability, task.id, environmentTagId)
  );
}
