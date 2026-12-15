import { sanitizeEnvironmentScope } from "@/lib/task-environment-scope";
import {
  getEnvironmentAvailability,
  isEnvironmentTagInTaskScope,
} from "@/lib/task-environments";
import type { TaskEnvironmentAvailability } from "@/lib/task-environments";
import type { TagOptionRow, TaskStatusRow } from "@/types/database";

export type TrackedEnvironmentKey =
  | "local"
  | "development"
  | "homologation"
  | "production";

export type TrackedEnvironmentDefinition = {
  key: TrackedEnvironmentKey;
  label: string;
  persistedName: string;
  color: string;
  aliases: string[];
};

export type TrackedEnvironmentColumn = TrackedEnvironmentDefinition & {
  tag: TagOptionRow | null;
};

export type EnvironmentConsistencyStatus =
  | "compatible"
  | "incompatible"
  | "untracked"
  | "not_applicable";

export type EnvironmentConsistencyReport = {
  taskId: string;
  status: EnvironmentConsistencyStatus;
  reasons: string[];
  availableEnvironmentCount: number;
};

export type EnvironmentConsistencySummary = Record<
  EnvironmentConsistencyStatus,
  number
> & {
  total: number;
  /** Tarefas que participam do rastreamento: total menos "não se aplica". */
  applicable: number;
  organizationPercentage: number;
};

export const TRACKED_ENVIRONMENT_DEFINITIONS: TrackedEnvironmentDefinition[] = [
  {
    key: "local",
    label: "Local / Sem ambiente",
    persistedName: "Sem Ambiente",
    color: "#64748b",
    aliases: ["local", "sem ambiente", "local sem ambiente"],
  },
  {
    key: "development",
    label: "Desenvolvimento",
    persistedName: "Desenvolvimento",
    color: "#0891b2",
    aliases: ["desenvolvimento", "development", "dev"],
  },
  {
    key: "homologation",
    label: "Homologação",
    persistedName: "Homologacao",
    color: "#7c3aed",
    aliases: ["homologacao", "homolog", "hmg"],
  },
  {
    key: "production",
    label: "Produção",
    persistedName: "Producao",
    color: "#15803d",
    aliases: ["producao", "production", "prod"],
  },
];

/**
 * Relaciona as tags dinâmicas às quatro colunas operacionais.
 * Exemplo: resolveTrackedEnvironmentColumns(tags).find(({ key }) => key === "production").
 */
export function resolveTrackedEnvironmentColumns(
  environmentTags: TagOptionRow[],
): TrackedEnvironmentColumn[] {
  return TRACKED_ENVIRONMENT_DEFINITIONS.map((definition) => ({
    ...definition,
    tag:
      environmentTags.find((tag) =>
        definition.aliases.includes(normalizeEnvironmentName(tag.nome)),
      ) ?? null,
  }));
}

/**
 * Lista os ambientes padrão que ainda não possuem uma tag correspondente.
 * Exemplo: getMissingTrackedEnvironmentDefinitions([]) retorna as quatro definições.
 */
export function getMissingTrackedEnvironmentDefinitions(
  environmentTags: TagOptionRow[],
): TrackedEnvironmentDefinition[] {
  return resolveTrackedEnvironmentColumns(environmentTags)
    .filter((column) => !column.tag)
    .map(({ tag: _tag, ...definition }) => definition);
}

/**
 * Localiza a tag usada como Local / Sem ambiente.
 * Exemplo: getLocalEnvironmentTagId(columns) retorna o id da tag "Sem Ambiente".
 */
export function getLocalEnvironmentTagId(
  columns: TrackedEnvironmentColumn[],
): string | null {
  return columns.find((column) => column.key === "local")?.tag?.id ?? null;
}

/**
 * Localiza a tag Local diretamente na lista de tags de ambiente.
 * Exemplo: findLocalEnvironmentTagId(environmentTags) retorna o id de "Sem Ambiente".
 */
export function findLocalEnvironmentTagId(
  environmentTags: TagOptionRow[],
): string | null {
  return getLocalEnvironmentTagId(
    resolveTrackedEnvironmentColumns(environmentTags),
  );
}

/**
 * Indica se uma coluna operacional se aplica à tarefa.
 * Exemplo: isTrackedColumnInTaskScope(task, column, availability).
 */
export function isTrackedColumnInTaskScope(
  task: Pick<TaskStatusRow, "id" | "environment_scope">,
  column: TrackedEnvironmentColumn,
  availability: TaskEnvironmentAvailability,
): boolean {
  if (!column.tag) {
    return sanitizeEnvironmentScope(task.environment_scope) === "pipeline";
  }

  return isEnvironmentTagInTaskScope(task, availability, column.tag.id);
}

/**
 * Analisa a coerência da progressão e do ambiente atual de uma tarefa.
 * Exemplo: analyzeTaskEnvironmentConsistency(task, columns, availability).
 */
export function analyzeTaskEnvironmentConsistency(
  task: TaskStatusRow,
  columns: TrackedEnvironmentColumn[],
  availability: TaskEnvironmentAvailability,
): EnvironmentConsistencyReport {
  const scope = sanitizeEnvironmentScope(task.environment_scope);

  if (scope === "none") {
    return {
      taskId: task.id,
      status: "not_applicable",
      reasons: ["Tarefa sem ambiente aplicável."],
      availableEnvironmentCount: 0,
    };
  }

  const availableByKey = buildAvailableEnvironmentLookup(
    task.id,
    columns,
    availability,
  );
  const inScopeColumns = columns.filter((column) =>
    isTrackedColumnInTaskScope(task, column, availability),
  );

  if (!inScopeColumns.length) {
    return {
      taskId: task.id,
      status: "not_applicable",
      reasons: ["Nenhum ambiente se aplica à tarefa."],
      availableEnvironmentCount: 0,
    };
  }

  const availableEnvironmentCount = inScopeColumns.filter(
    (column) => availableByKey[column.key],
  ).length;

  if (!availableEnvironmentCount) {
    return {
      taskId: task.id,
      status: "untracked",
      reasons: ["Nenhum ambiente está marcado como disponível."],
      availableEnvironmentCount,
    };
  }

  const reasons = getProgressionIssues(inScopeColumns, availableByKey);
  const currentEnvironmentIssue = getCurrentEnvironmentIssue(
    task,
    columns,
    inScopeColumns,
    availableByKey,
  );

  if (currentEnvironmentIssue) {
    reasons.push(currentEnvironmentIssue);
  }

  return {
    taskId: task.id,
    status: reasons.length ? "incompatible" : "compatible",
    reasons: reasons.length
      ? reasons
      : ["Progressão entre ambientes sem lacunas."],
    availableEnvironmentCount,
  };
}

/**
 * Consolida os relatórios e calcula o percentual de tarefas compatíveis.
 * Exemplo: summarizeEnvironmentConsistency(reports).organizationPercentage.
 */
export function summarizeEnvironmentConsistency(
  reports: EnvironmentConsistencyReport[],
): EnvironmentConsistencySummary {
  const summary = reports.reduce<EnvironmentConsistencySummary>(
    (currentSummary, report) => ({
      ...currentSummary,
      [report.status]: currentSummary[report.status] + 1,
    }),
    {
      total: reports.length,
      applicable: 0,
      compatible: 0,
      incompatible: 0,
      untracked: 0,
      not_applicable: 0,
      organizationPercentage: 0,
    },
  );
  const applicable = summary.total - summary.not_applicable;

  return {
    ...summary,
    applicable,
    organizationPercentage: applicable
      ? Math.round((summary.compatible / applicable) * 100)
      : 0,
  };
}

function buildAvailableEnvironmentLookup(
  taskId: string,
  columns: TrackedEnvironmentColumn[],
  availability: TaskEnvironmentAvailability,
): Record<TrackedEnvironmentKey, boolean> {
  return columns.reduce<Record<TrackedEnvironmentKey, boolean>>(
    (lookup, column) => ({
      ...lookup,
      [column.key]: column.tag
        ? getEnvironmentAvailability(availability, taskId, column.tag.id)
        : false,
    }),
    {
      local: false,
      development: false,
      homologation: false,
      production: false,
    },
  );
}

/**
 * Cada ambiente publicado exige o ambiente anterior que se aplica à tarefa.
 * Exemplo: com Homologação "não se aplica", Produção depende de Desenvolvimento.
 */
function getProgressionIssues(
  inScopeColumns: TrackedEnvironmentColumn[],
  availableByKey: Record<TrackedEnvironmentKey, boolean>,
): string[] {
  const progression = inScopeColumns.filter(
    (column) => column.key !== "local",
  );

  return progression.flatMap((column, index) => {
    const previousColumn = progression[index - 1];

    return previousColumn &&
      availableByKey[column.key] &&
      !availableByKey[previousColumn.key]
      ? [`${column.label} está disponível sem ${previousColumn.label}.`]
      : [];
  });
}

function getCurrentEnvironmentIssue(
  task: TaskStatusRow,
  columns: TrackedEnvironmentColumn[],
  inScopeColumns: TrackedEnvironmentColumn[],
  availableByKey: Record<TrackedEnvironmentKey, boolean>,
): string | null {
  if (!task.ambiente.trim()) {
    return null;
  }

  const normalizedCurrentEnvironment = normalizeEnvironmentName(task.ambiente);
  const currentColumn = columns.find((column) =>
    column.aliases.includes(normalizedCurrentEnvironment),
  );

  if (!currentColumn) {
    return `O ambiente atual "${task.ambiente}" não faz parte do rastreamento padrão.`;
  }
  if (!inScopeColumns.includes(currentColumn)) {
    return `O ambiente atual "${task.ambiente}" não se aplica à tarefa.`;
  }
  if (!availableByKey[currentColumn.key]) {
    return `O ambiente atual "${task.ambiente}" não está marcado como disponível.`;
  }

  return null;
}

function normalizeEnvironmentName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLocaleLowerCase("pt-BR");
}
