import {
  isEnvironmentTagInTaskScope,
  sanitizeEnvironmentScope,
} from "@/lib/task-environment-scope";
import { getEnvironmentAvailability } from "@/lib/task-environments";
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
 * Tags que podem ser escolhidas como alvo do ambiente único.
 * Exemplo: getSingleScopeTargetTags(environmentTags).map((tag) => tag.nome).
 */
export function getSingleScopeTargetTags(
  environmentTags: TagOptionRow[],
): TagOptionRow[] {
  return getSingleScopeTargetColumns(
    resolveTrackedEnvironmentColumns(environmentTags),
  ).map((column) => column.tag);
}

/**
 * Colunas que podem ser alvo do escopo de ambiente único.
 * Exemplo: getSingleScopeTargetColumns(columns).map(({ tag }) => tag.nome).
 */
export function getSingleScopeTargetColumns(
  columns: TrackedEnvironmentColumn[],
): Array<TrackedEnvironmentColumn & { tag: TagOptionRow }> {
  return columns.filter(
    (column): column is TrackedEnvironmentColumn & { tag: TagOptionRow } =>
      column.key !== "local" && Boolean(column.tag),
  );
}

/**
 * Indica se uma coluna operacional pertence ao escopo da tarefa.
 * Exemplo: isTrackedColumnInTaskScope(task, column, columns).
 */
export function isTrackedColumnInTaskScope(
  task: Pick<TaskStatusRow, "environment_scope" | "scope_environment_tag_id">,
  column: TrackedEnvironmentColumn,
  columns: TrackedEnvironmentColumn[],
): boolean {
  if (!column.tag) {
    return sanitizeEnvironmentScope(task.environment_scope) === "pipeline";
  }

  return isEnvironmentTagInTaskScope(
    task,
    column.tag.id,
    getLocalEnvironmentTagId(columns),
  );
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
    isTrackedColumnInTaskScope(task, column, columns),
  );
  const scopeIssues =
    scope === "single"
      ? getSingleScopeIssues(task, columns, inScopeColumns, availableByKey)
      : [];
  const availableEnvironmentCount = inScopeColumns.filter(
    (column) => availableByKey[column.key],
  ).length;

  if (!availableEnvironmentCount && !scopeIssues.length) {
    return {
      taskId: task.id,
      status: "untracked",
      reasons: ["Nenhum ambiente está marcado como disponível."],
      availableEnvironmentCount,
    };
  }

  const reasons = [
    ...scopeIssues,
    ...(scope === "pipeline" ? getProgressionIssues(availableByKey) : []),
  ];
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
      : [
          scope === "single"
            ? "Ambiente único disponível conforme o escopo."
            : "Progressão entre ambientes sem lacunas.",
        ],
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

function getProgressionIssues(
  availableByKey: Record<TrackedEnvironmentKey, boolean>,
): string[] {
  const reasons: string[] = [];

  if (availableByKey.homologation && !availableByKey.development) {
    reasons.push("Homologação está disponível sem Desenvolvimento.");
  }
  if (availableByKey.production && !availableByKey.homologation) {
    reasons.push("Produção está disponível sem Homologação.");
  }

  return reasons;
}

function getSingleScopeIssues(
  task: TaskStatusRow,
  columns: TrackedEnvironmentColumn[],
  inScopeColumns: TrackedEnvironmentColumn[],
  availableByKey: Record<TrackedEnvironmentKey, boolean>,
): string[] {
  const reasons: string[] = [];
  const targetColumn = getSingleScopeTargetColumns(columns).find(
    (column) => column.tag.id === task.scope_environment_tag_id,
  );

  if (!task.scope_environment_tag_id) {
    reasons.push("Ambiente único sem ambiente alvo definido.");
  } else if (!targetColumn) {
    reasons.push(
      "O ambiente alvo deve ser Desenvolvimento, Homologação ou Produção.",
    );
  }

  columns
    .filter(
      (column) =>
        availableByKey[column.key] && !inScopeColumns.includes(column),
    )
    .forEach((column) => {
      reasons.push(`${column.label} está marcado fora do escopo da tarefa.`);
    });

  return reasons;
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
    return `O ambiente atual "${task.ambiente}" está fora do escopo da tarefa.`;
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
