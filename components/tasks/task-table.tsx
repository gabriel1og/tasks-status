"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Info,
  MinusCircle,
  Pencil,
  Trash2,
} from "lucide-react";

import { TaskInfoModal } from "@/components/environments/task-info-modal";
import { useSidebarLayout } from "@/components/sidebar-layout";
import { selectInputClassName } from "@/components/tasks/task-form";
import { TaskEnvironmentModal } from "@/components/tasks/task-environment-modal";
import { TaskGithubCell } from "@/components/tasks/task-github-cell";
import {
  TaskIconLink,
  TaskTextLink,
} from "@/components/tasks/task-links";
import {
  emptyTaskFilters,
  TaskFilters,
  type TaskFilterState,
} from "@/components/tasks/task-filters";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  buildTaskEnvironmentAvailability,
  getNotApplicableEnvironmentTagIds,
  taskMatchesAvailableEnvironment,
  type EnvironmentAvailabilityState,
  type TaskEnvironmentAvailability,
} from "@/lib/task-environments";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { sanitizeTaskAreas, TASK_AREA_LABELS } from "@/lib/task-areas";
import {
  getTaskEnvironmentDisplayName,
  NOT_APPLICABLE_ENVIRONMENT_LABEL,
  sanitizeEnvironmentScope,
} from "@/lib/task-environment-scope";
import { sanitizeTaskType, TASK_TYPE_LABELS } from "@/lib/task-types";
import type {
  SprintRow,
  TagOptionRow,
  TaskEnvironmentStatusRow,
  TaskStatusRow,
} from "@/types/database";
type FilterableTaskField = "nome" | "azure" | "sprint" | "status" | "ambiente";
type SortField = "sprint" | "status" | "ambiente";
type SprintCellMode = "editable" | "assign" | "readonly";
type SortState = { field: SortField; direction: "asc" | "desc" } | null;

type TaskTableProps = {
  tasks: TaskStatusRow[];
  tags: TagOptionRow[];
  taskEnvironmentStatuses?: TaskEnvironmentStatusRow[];
  statusTags: TagOptionRow[];
  environmentTags: TagOptionRow[];
  sprints: SprintRow[];
  sprintCellMode?: SprintCellMode;
  showSprintFilter?: boolean;
  showGithubInfo?: boolean;
  showEnvironmentMonitor?: boolean;
  showAreaInfo?: boolean;
  emptyMessage?: string;
  onAssignSprint?: (taskId: string, sprintId: string) => void;
  onDelete?: (taskId: string) => void;
  /** Abre a edição da tarefa; a edição acontece em modal, fora da tabela. */
  onEdit?: (task: TaskStatusRow) => void;
  onToggleEnvironment?: (
    task: TaskStatusRow,
    environmentTag: TagOptionRow,
    state: EnvironmentAvailabilityState,
  ) => void;
};

const taskFieldLabels: Record<FilterableTaskField, string> = {
  nome: "Nome",
  azure: "Azure",
  sprint: "Sprint",
  status: "Status",
  ambiente: "Ambiente",
};

/**
 * Abaixo desta largura (em px) da área da tabela, Azure, LiveOps, GitHub e
 * Áreas saem da tabela e ficam no modal de informações. A medida é da própria
 * tabela, então vale para sidebar aberta, fechada ou telas menores.
 */
const COMPACT_TASK_TABLE_MAX_WIDTH = 1280;

const taskCollator = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});

export function TaskTable({
  tasks,
  tags,
  taskEnvironmentStatuses = [],
  statusTags,
  environmentTags,
  sprints,
  sprintCellMode = "editable",
  showSprintFilter = true,
  showGithubInfo = true,
  showEnvironmentMonitor = true,
  showAreaInfo = true,
  emptyMessage = "Nenhuma tarefa cadastrada.",
  onAssignSprint,
  onDelete,
  onEdit,
  onToggleEnvironment,
}: TaskTableProps) {
  const [filters, setFilters] = useState<TaskFilterState>(emptyTaskFilters);
  const [sort, setSort] = useState<SortState>(null);
  const [selectedEnvironmentTask, setSelectedEnvironmentTask] =
    useState<TaskStatusRow | null>(null);
  const taskEnvironmentAvailability = useMemo(
    () => buildTaskEnvironmentAvailability(taskEnvironmentStatuses),
    [taskEnvironmentStatuses],
  );
  const visibleTasks = useMemo(
    () =>
      filterAndSortTasks(
        tasks,
        filters,
        sort,
        taskEnvironmentAvailability,
        showEnvironmentMonitor,
      ),
    [
      filters,
      showEnvironmentMonitor,
      sort,
      taskEnvironmentAvailability,
      tasks,
    ],
  );
  const hasActiveFilters = Object.values(filters).some(Boolean);
  const containerRef = useRef<HTMLDivElement>(null);
  const isCompact = useIsNarrowerThan(
    containerRef,
    COMPACT_TASK_TABLE_MAX_WIDTH,
    tasks.length > 0,
  );
  const [selectedInfoTask, setSelectedInfoTask] =
    useState<TaskStatusRow | null>(null);
  const showSecondaryColumns = !isCompact;
  const visibleGithubInfo = showGithubInfo && showSecondaryColumns;
  const visibleAreaInfo = showAreaInfo && showSecondaryColumns;

  if (!tasks.length) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <div ref={containerRef} className="space-y-4">
      <TaskFilters
        filters={filters}
        hasActiveFilters={hasActiveFilters}
        hasSort={Boolean(sort)}
        showAvailableEnvironmentFilter={showEnvironmentMonitor}
        showSprintFilter={showSprintFilter}
        sprints={sprints}
        statusTags={statusTags}
        environmentTags={environmentTags}
        onChange={setFilterField}
        onClear={clearFilters}
      />

      <Table
        key={isCompact ? "compact" : "full"}
        className="animate-table-layout"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-48">Nome</TableHead>
            {showSecondaryColumns ? <TableHead>Azure</TableHead> : null}
            {showSecondaryColumns ? <TableHead>LiveOps</TableHead> : null}
            {visibleGithubInfo ? <TableHead>GitHub</TableHead> : null}
            {visibleAreaInfo ? <TableHead>Áreas</TableHead> : null}
            <SortableTableHead field="sprint" sort={sort} onSort={toggleSort} />
            <SortableTableHead field="status" sort={sort} onSort={toggleSort} />
            <SortableTableHead field="ambiente" sort={sort} onSort={toggleSort} />
            <TableHead className="w-px whitespace-nowrap">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibleTasks.length ? (
            visibleTasks.map((task) => (
              <ReadonlyTaskRow
                key={task.id}
                task={task}
                tags={tags}
                environmentTags={environmentTags}
                environmentAvailability={taskEnvironmentAvailability}
                sprints={sprints}
                showSecondaryColumns={showSecondaryColumns}
                showGithubInfo={visibleGithubInfo}
                showEnvironmentMonitor={showEnvironmentMonitor}
                showAreaInfo={visibleAreaInfo}
                sprintCellMode={sprintCellMode}
                onAssignSprint={onAssignSprint}
                onDelete={onDelete}
                onEdit={onEdit}
                onShowEnvironments={setSelectedEnvironmentTask}
                onShowInfo={setSelectedInfoTask}
              />
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={getTaskTableColumnCount(
                  showSecondaryColumns,
                  visibleGithubInfo,
                  visibleAreaInfo,
                )}
                className="h-24 text-center text-muted-foreground"
              >
                Nenhuma tarefa encontrada com os filtros atuais.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {selectedInfoTask ? (
        <TaskInfoModal
          task={selectedInfoTask}
          tags={tags}
          availability={taskEnvironmentAvailability}
          onClose={() => setSelectedInfoTask(null)}
        />
      ) : null}

      {selectedEnvironmentTask ? (
        <TaskEnvironmentModal
          task={selectedEnvironmentTask}
          environmentTags={environmentTags}
          environmentAvailability={taskEnvironmentAvailability}
          onClose={() => setSelectedEnvironmentTask(null)}
          onToggleEnvironment={onToggleEnvironment}
        />
      ) : null}
    </div>
  );

  function setFilterField(field: keyof TaskFilterState, value: string) {
    setFilters((currentFilters) => ({ ...currentFilters, [field]: value }));
  }

  function clearFilters() {
    setFilters(emptyTaskFilters);
    setSort(null);
  }

  function toggleSort(field: SortField) {
    setSort((currentSort) => getNextSort(currentSort, field));
  }
}

function ReadonlyTaskRow({
  task,
  tags,
  environmentTags,
  environmentAvailability,
  sprints,
  showSecondaryColumns,
  showGithubInfo,
  showEnvironmentMonitor,
  showAreaInfo,
  sprintCellMode,
  onAssignSprint,
  onDelete,
  onEdit,
  onShowEnvironments,
  onShowInfo,
}: {
  task: TaskStatusRow;
  tags: TagOptionRow[];
  environmentTags: TagOptionRow[];
  environmentAvailability: TaskEnvironmentAvailability;
  sprints: SprintRow[];
  showSecondaryColumns: boolean;
  showGithubInfo: boolean;
  showEnvironmentMonitor: boolean;
  showAreaInfo: boolean;
  sprintCellMode: SprintCellMode;
  onAssignSprint?: (taskId: string, sprintId: string) => void;
  onDelete?: (taskId: string) => void;
  onEdit?: (task: TaskStatusRow) => void;
  onShowEnvironments: (task: TaskStatusRow) => void;
  onShowInfo: (task: TaskStatusRow) => void;
}) {
  return (
    <TableRow>
      <TableCell className="min-w-48 font-medium">
        {task.nome}
        <TaskTypeLabel task={task} />
      </TableCell>
      {showSecondaryColumns ? (
        <>
          <TableCell><TaskTextLink text={task.azure} url={task.azure_url} /></TableCell>
          <TableCell><TaskIconLink label={`Abrir LiveOps de ${task.nome}`} url={task.liveops_url} /></TableCell>
        </>
      ) : null}
      {showGithubInfo ? (
        <TableCell>
          <TaskGithubCell
            nome={task.nome}
            references={task.github_references}
          />
        </TableCell>
      ) : null}
      {showAreaInfo ? (
        <TableCell>
          {sanitizeTaskAreas(task.areas).length
            ? sanitizeTaskAreas(task.areas)
                .map((area) => TASK_AREA_LABELS[area])
                .join(" + ")
            : "Não definida"}
        </TableCell>
      ) : null}
      <TableCell>
        {sprintCellMode === "assign" && onAssignSprint ? (
          <select
            className={selectInputClassName}
            value=""
            onChange={(event) => onAssignSprint(task.id, event.target.value)}
            aria-label={`Associar ${task.nome} a uma sprint`}
            disabled={!sprints.length}
          >
            <option value="">{sprints.length ? "Associar" : "Sem sprints"}</option>
            {sprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.nome}</option>)}
          </select>
        ) : (
          task.sprint || "-"
        )}
      </TableCell>
      <TableCell><TagBadge name={task.status} tags={tags} /></TableCell>
      <TableCell>
        <TaskEnvironmentCell
          task={task}
          tags={tags}
          environmentTags={environmentTags}
          environmentAvailability={environmentAvailability}
        />
      </TableCell>
      <TableCell className="w-px">
        <div className="flex flex-nowrap items-center gap-1">
          <Tooltip content="Ver informações da tarefa">
            <Button variant="ghost" size="icon" onClick={() => onShowInfo(task)} aria-label={`Ver informações de ${task.nome}`}>
              <Info className="h-4 w-4" />
            </Button>
          </Tooltip>
          {showEnvironmentMonitor ? (
            <EnvironmentStatusAction task={task} onClick={onShowEnvironments} />
          ) : null}
          {onEdit ? (
            <Button variant="ghost" size="icon" onClick={() => onEdit(task)} aria-label={`Editar ${task.nome}`}>
              <Pencil className="h-4 w-4" />
            </Button>
          ) : null}
          {onDelete ? (
            <Button variant="ghost" size="icon" onClick={() => onDelete(task.id)} aria-label={`Remover ${task.nome}`}>
              <Trash2 className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}

function EnvironmentStatusAction({
  task,
  onClick,
}: {
  task: TaskStatusRow;
  onClick: (task: TaskStatusRow) => void;
}) {
  return (
    <Tooltip content="Ver Status dos Ambientes">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Ver Status dos Ambientes de ${task.nome}`}
        onClick={() => onClick(task)}
      >
        <Eye className="h-4 w-4" />
      </Button>
    </Tooltip>
  );
}

function SortableTableHead({ field, sort, onSort }: { field: SortField; sort: SortState; onSort: (field: SortField) => void }) {
  const isActive = sort?.field === field;
  const SortIcon = !isActive ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  const ariaSort = !isActive ? "none" : sort.direction === "asc" ? "ascending" : "descending";

  return (
    <TableHead aria-sort={ariaSort}>
      <Button type="button" variant="ghost" size="sm" className="-ml-3 h-8 px-3 text-muted-foreground" onClick={() => onSort(field)} aria-label={`Ordenar por ${taskFieldLabels[field]}`}>
        {taskFieldLabels[field]} <SortIcon className="h-4 w-4" />
      </Button>
    </TableHead>
  );
}

/** Destaca somente tipos diferentes de Desenvolvimento, que é o padrão. */
function TaskTypeLabel({ task }: { task: TaskStatusRow }) {
  const taskType = sanitizeTaskType(task.task_type);
  if (taskType === "development") return null;

  return (
    <span className="block text-xs font-normal text-muted-foreground">
      {TASK_TYPE_LABELS[taskType]}
    </span>
  );
}

function TaskEnvironmentCell({
  task,
  tags,
  environmentTags,
  environmentAvailability,
}: {
  task: TaskStatusRow;
  tags: TagOptionRow[];
  environmentTags: TagOptionRow[];
  environmentAvailability: TaskEnvironmentAvailability;
}) {
  const scope = sanitizeEnvironmentScope(task.environment_scope);
  if (scope === "none") {
    return (
      <span className="inline-flex rounded-md border border-dashed border-border px-2 py-1 text-xs font-medium text-muted-foreground">
        {NOT_APPLICABLE_ENVIRONMENT_LABEL}
      </span>
    );
  }

  const notApplicableIds = getNotApplicableEnvironmentTagIds(
    environmentAvailability,
    task.id,
  );
  const notApplicableNames = environmentTags
    .filter((tag) => notApplicableIds.includes(tag.id))
    .map((tag) => tag.nome);
  const notApplicableDescription = `${NOT_APPLICABLE_ENVIRONMENT_LABEL}: ${notApplicableNames.join(", ")}`;
  return (
    <div className="flex items-center gap-1.5">
      <TagBadge name={task.ambiente} tags={tags} />
      {notApplicableNames.length ? (
        <Tooltip content={notApplicableDescription}>
          <span
            role="img"
            tabIndex={0}
            aria-label={notApplicableDescription}
            className="inline-flex rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MinusCircle className="h-4 w-4" aria-hidden="true" />
          </span>
        </Tooltip>
      ) : null}
    </div>
  );
}

function TagBadge({ name, tags }: { name: string; tags: TagOptionRow[] }) {
  const tag = tags.find((currentTag) => currentTag.nome === name);
  return <span className="inline-flex rounded-md px-2 py-1 text-xs font-medium text-white" style={{ backgroundColor: tag?.cor ?? "#475569" }}>{name || "-"}</span>;
}

function filterAndSortTasks(
  tasks: TaskStatusRow[],
  filters: TaskFilterState,
  sort: SortState,
  environmentAvailability: TaskEnvironmentAvailability,
  showEnvironmentMonitor: boolean,
) {
  const query = normalizeValue(filters.query);
  const filteredTasks = tasks.filter((task) => {
    const matchesFields = (Object.keys(taskFieldLabels) as FilterableTaskField[]).every((field) => !normalizeValue(filters[field]) || normalizeValue(task[field]).includes(normalizeValue(filters[field])));
    const matchesType = !filters.task_type || sanitizeTaskType(task.task_type) === filters.task_type;
    const matchesScope = !filters.environment_scope || sanitizeEnvironmentScope(task.environment_scope) === filters.environment_scope;
    const matchesEnvironment = !showEnvironmentMonitor || taskMatchesAvailableEnvironment(task, environmentAvailability, filters.availableEnvironment);
    return matchesFields && matchesType && matchesScope && matchesEnvironment && (!query || (Object.keys(taskFieldLabels) as FilterableTaskField[]).some((field) => normalizeValue(task[field]).includes(query)));
  });

  if (!sort) return filteredTasks;
  return filteredTasks.map((task, index) => ({ task, index })).sort((left, right) => {
    const comparison = taskCollator.compare(getSortValue(left.task, sort.field), getSortValue(right.task, sort.field));
    return comparison === 0 ? left.index - right.index : sort.direction === "asc" ? comparison : -comparison;
  }).map(({ task }) => task);
}

function getSortValue(task: TaskStatusRow, field: SortField) {
  return (field === "ambiente" ? getTaskEnvironmentDisplayName(task) : task[field]) || "";
}

function getNextSort(currentSort: SortState, field: SortField): SortState {
  if (currentSort?.field !== field) return { field, direction: "asc" };
  if (currentSort.direction === "asc") return { field, direction: "desc" };
  return null;
}

function normalizeValue(value: string | null | undefined) {
  return (value ?? "").trim().toLocaleLowerCase("pt-BR");
}

/** Nome, Sprint, Status, Ambiente e Ações sempre aparecem; o restante depende da largura. */
function getTaskTableColumnCount(
  showSecondaryColumns: boolean,
  showGithubInfo: boolean,
  showAreaInfo: boolean,
) {
  return (
    5 +
    (showSecondaryColumns ? 2 : 0) +
    (showGithubInfo ? 1 : 0) +
    (showAreaInfo ? 1 : 0)
  );
}

/**
 * Indica quando a largura do elemento fica abaixo do limite.
 * Ao abrir ou fechar a sidebar, prevê a largura final e troca o layout junto com o
 * início da animação, ignorando as larguras intermediárias; ao fim, confirma a medida.
 * Exemplo: const isCompact = useIsNarrowerThan(ref, 1280, hasContent).
 */
function useIsNarrowerThan(
  ref: React.RefObject<HTMLElement | null>,
  maxWidth: number,
  isMounted: boolean,
) {
  const { sidebarWidth, isSidebarTransitioning } = useSidebarLayout();
  const [isNarrow, setIsNarrow] = useState(false);
  const layoutRef = useRef({ sidebarWidth, isSidebarTransitioning });
  const measurementRef = useRef<{
    width: number;
    sidebarWidth: number | null;
  } | null>(null);

  // Mantém o estado da sidebar acessível ao ResizeObserver sem recriá-lo.
  useLayoutEffect(() => {
    layoutRef.current = { sidebarWidth, isSidebarTransitioning };
  }, [isSidebarTransitioning, sidebarWidth]);

  const measure = useCallback(() => {
    const element = ref.current;
    if (!element || layoutRef.current.isSidebarTransitioning) {
      return;
    }

    measurementRef.current = {
      width: element.clientWidth,
      sidebarWidth: layoutRef.current.sidebarWidth,
    };
    setIsNarrow(element.clientWidth < maxWidth);
  }, [maxWidth, ref]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !isMounted) {
      return;
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isMounted, measure, ref]);

  // A sidebar só desloca o conteúdo no desktop (md+), onde fica fixa ao lado.
  useLayoutEffect(() => {
    const measurement = measurementRef.current;
    if (
      !measurement ||
      sidebarWidth === null ||
      measurement.sidebarWidth === null ||
      !window.matchMedia("(min-width: 768px)").matches
    ) {
      return;
    }

    const predictedWidth =
      measurement.width - (sidebarWidth - measurement.sidebarWidth);
    setIsNarrow(predictedWidth < maxWidth);
  }, [maxWidth, sidebarWidth]);

  useLayoutEffect(() => {
    if (!isSidebarTransitioning) {
      measure();
    }
  }, [isSidebarTransitioning, measure]);

  return isNarrow;
}
