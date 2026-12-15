"use client";

import { useEffect } from "react";
import { Check, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ModalPortal } from "@/components/ui/modal-portal";
import { TaskGithubFields } from "@/components/tasks/task-github-cell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  SprintRow,
  TagOptionRow,
  TaskArea,
  TaskEnvironmentScope,
  TaskStatusInsert,
  TaskStatusRow,
  TaskType,
} from "@/types/database";
import {
  DEFAULT_TASK_ENVIRONMENT_SCOPE,
  NOT_APPLICABLE_ENVIRONMENT_LABEL,
  normalizeTaskEnvironmentFields,
  sanitizeEnvironmentScope,
  TASK_ENVIRONMENT_SCOPE_LABELS,
  TASK_ENVIRONMENT_SCOPES,
} from "@/lib/task-environment-scope";
import {
  DEFAULT_TASK_TYPE,
  getSuggestedEnvironmentScope,
  sanitizeTaskType,
  TASK_TYPE_LABELS,
  TASK_TYPES,
} from "@/lib/task-types";
import {
  createEmptyTaskGithubReference,
  getEditableTaskGithubReferences,
} from "@/lib/task-github";
import { TASK_AREAS, TASK_AREA_LABELS, sanitizeTaskAreas } from "@/lib/task-areas";

export type TaskFormState = Pick<
  TaskStatusInsert,
  | "nome"
  | "azure"
  | "azure_url"
  | "liveops_url"
  | "github_references"
  | "areas"
  | "sprint_id"
  | "status"
  | "ambiente"
> &
  Pick<TaskStatusRow, "task_type" | "environment_scope"> & {
    /** Tags de ambiente marcadas como "não se aplica" para a tarefa. */
    not_applicable_environment_tag_ids: string[];
  };

export const emptyTaskForm: TaskFormState = {
  nome: "",
  azure: "",
  azure_url: "",
  liveops_url: "",
  github_references: [createEmptyTaskGithubReference()],
  areas: [],
  sprint_id: null,
  status: "",
  ambiente: "",
  task_type: DEFAULT_TASK_TYPE,
  environment_scope: DEFAULT_TASK_ENVIRONMENT_SCOPE,
  not_applicable_environment_tag_ids: [],
};

const environmentScopeFormFields: Array<keyof TaskFormState> = [
  "task_type",
  "environment_scope",
  "not_applicable_environment_tag_ids",
];

/**
 * Aplica uma alteração e mantém tipo, escopo, ambientes aplicáveis e ambiente atual coerentes.
 * Trocar o tipo aplica o escopo sugerido; o usuário pode ajustá-lo depois.
 * Exemplo: updateTaskForm(form, "task_type", "documentation", environmentTags).
 */
export function updateTaskForm<Field extends keyof TaskFormState>(
  form: TaskFormState,
  field: Field,
  value: TaskFormState[Field],
  environmentTags: TagOptionRow[],
): TaskFormState {
  const nextForm: TaskFormState = { ...form, [field]: value };

  if (field === "task_type") {
    nextForm.environment_scope = getSuggestedEnvironmentScope(
      value as TaskType,
    );
  }
  if (!environmentScopeFormFields.includes(field)) {
    return nextForm;
  }

  return normalizeTaskEnvironmentFields(
    nextForm,
    environmentTags,
    nextForm.not_applicable_environment_tag_ids,
  );
}

/** Valida regras que o formulário não garante sozinho. Exemplo: getTaskFormValidationError(form, environmentTags). */
export function getTaskFormValidationError(
  form: TaskFormState,
  environmentTags: TagOptionRow[],
): string {
  const hasApplicableEnvironment = environmentTags.some(
    (tag) => !form.not_applicable_environment_tag_ids.includes(tag.id),
  );

  return sanitizeEnvironmentScope(form.environment_scope) === "pipeline" &&
    environmentTags.length &&
    !hasApplicableEnvironment
    ? "Marque ao menos um ambiente que se aplica ou use o escopo Não se aplica."
    : "";
}

export const selectInputClassName =
  "h-10 w-full rounded-md border border-input bg-secondary px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type TaskFormModalProps = {
  mode: "create" | "edit";
  environmentTags: TagOptionRow[];
  feedback: string;
  isFutureTask: boolean;
  isSaving: boolean;
  onClose: () => void;
  onFieldChange: TaskFormChangeHandler;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  sprints: SprintRow[];
  statusTags: TagOptionRow[];
  taskForm: TaskFormState;
  /** Nome original exibido no cabeçalho durante a edição. */
  taskName?: string;
};

export type TaskFormChangeHandler = <Field extends keyof TaskFormState>(
  field: Field,
  value: TaskFormState[Field],
) => void;

/**
 * Modal único de criação e edição de tarefas, com seções e rodapé fixo para
 * manter as ações sempre visíveis. Exemplo: <TaskFormModal mode="edit" ... />.
 */
export function TaskFormModal({
  mode,
  environmentTags,
  feedback,
  isFutureTask,
  isSaving,
  onClose,
  onFieldChange,
  onSubmit,
  sprints,
  statusTags,
  taskForm,
  taskName,
}: TaskFormModalProps) {
  const isEditing = mode === "edit";
  const title = isEditing
    ? isFutureTask
      ? "Editar tarefa futura"
      : "Editar tarefa"
    : isFutureTask
      ? "Nova tarefa futura"
      : "Nova tarefa";
  const SubmitIcon = isEditing ? Check : Plus;

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-title"
        onMouseDown={onClose}
      >
        <form
          className="flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-lg"
          onMouseDown={(event) => event.stopPropagation()}
          onSubmit={onSubmit}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div className="min-w-0 space-y-1">
              <h2 id="task-form-title" className="text-lg font-semibold">
                {title}
              </h2>
              {isEditing && taskName ? (
                <p className="truncate text-sm text-muted-foreground">
                  {taskName}
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              disabled={isSaving}
              aria-label={`Fechar ${title.toLocaleLowerCase("pt-BR")}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <TaskFormSection title="Identificação">
              <TaskTextField
                label="Nome"
                value={taskForm.nome}
                onChange={(value) => onFieldChange("nome", value)}
                className="sm:col-span-2"
                required
                autoFocus
              />
              <TaskTextField
                label="Azure"
                value={taskForm.azure}
                onChange={(value) => onFieldChange("azure", value)}
                placeholder="#12345"
              />
              <TaskTextField
                label="Link Azure"
                value={taskForm.azure_url}
                onChange={(value) => onFieldChange("azure_url", value)}
                placeholder="https://dev.azure.com/..."
              />
              <TaskTextField
                label="LiveOps"
                value={taskForm.liveops_url}
                onChange={(value) => onFieldChange("liveops_url", value)}
                placeholder="https://..."
                className="sm:col-span-2"
              />
            </TaskFormSection>

            {!isFutureTask ? (
              <TaskFormSection title="Desenvolvimento">
                <Field label="GitHub" className="sm:col-span-2">
                  <TaskGithubFields
                    references={taskForm.github_references}
                    onChange={(references) =>
                      onFieldChange("github_references", references)
                    }
                  />
                </Field>
                <TaskAreasField
                  areas={taskForm.areas}
                  onChange={(areas) => onFieldChange("areas", areas)}
                />
                <SprintSelectField
                  label="Sprint"
                  value={taskForm.sprint_id}
                  sprints={sprints}
                  onChange={(value) => onFieldChange("sprint_id", value)}
                />
              </TaskFormSection>
            ) : null}

            <TaskFormSection title="Classificação e ambientes">
              <TaskTypeSelectField
                label="Tipo"
                value={taskForm.task_type}
                onChange={(value) => onFieldChange("task_type", value)}
              />
              {!isFutureTask ? (
                <TagSelectField
                  label="Status"
                  value={taskForm.status}
                  options={statusTags}
                  onChange={(value) => onFieldChange("status", value)}
                />
              ) : null}
              <TaskEnvironmentScopeFields
                taskForm={taskForm}
                onFieldChange={onFieldChange}
              />
              {!isFutureTask ? (
                <ScopedEnvironmentSelect
                  label="Ambiente atual"
                  taskForm={taskForm}
                  environmentTags={environmentTags}
                  onChange={(value) => onFieldChange("ambiente", value)}
                />
              ) : null}
              <TaskApplicableEnvironmentsField
                taskForm={taskForm}
                environmentTags={environmentTags}
                onFieldChange={onFieldChange}
                className="sm:col-span-2"
              />
            </TaskFormSection>

            {feedback ? (
              <p role="alert" className="text-sm text-destructive">
                {feedback}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving || !taskForm.nome.trim()}>
              <SubmitIcon className="h-4 w-4" />
              {isSaving
                ? "Salvando..."
                : isEditing
                  ? "Salvar alterações"
                  : "Adicionar"}
            </Button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}

function TaskFormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function TagSelectField({
  label,
  value,
  options,
  placeholder = "Selecione",
  onChange,
}: {
  label: string;
  value: string;
  options: TagOptionRow[];
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <select
        className={selectInputClassName}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.nome}>
            {option.nome}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function SprintSelectField({
  label,
  value,
  sprints,
  placeholder = "Sem sprint",
  onChange,
}: {
  label: string;
  value: string | null;
  sprints: SprintRow[];
  placeholder?: string;
  onChange: (value: string | null) => void;
}) {
  const sprintSelect = (
    <select
      className={selectInputClassName}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{placeholder}</option>
      {sprints.map((sprint) => (
        <option key={sprint.id} value={sprint.id}>
          {sprint.nome}
        </option>
      ))}
    </select>
  );

  return label ? <Field label={label}>{sprintSelect}</Field> : sprintSelect;
}

export function getTaskFormState(
  task: TaskStatusRow,
  sprints: SprintRow[],
  notApplicableEnvironmentTagIds: string[] = [],
): TaskFormState {
  const matchingSprint = sprints.find((sprint) => sprint.nome === task.sprint);

  return {
    nome: task.nome,
    azure: task.azure,
    azure_url: task.azure_url || "",
    liveops_url: task.liveops_url || "",
    github_references: getEditableTaskGithubReferences(task.github_references),
    areas: sanitizeTaskAreas(task.areas),
    sprint_id: task.sprint_id ?? matchingSprint?.id ?? null,
    status: task.status,
    ambiente: task.ambiente,
    task_type: sanitizeTaskType(task.task_type),
    environment_scope: sanitizeEnvironmentScope(task.environment_scope),
    not_applicable_environment_tag_ids: notApplicableEnvironmentTagIds,
  };
}

/** Seleciona o tipo da tarefa. Exemplo: <TaskTypeSelectField label="Tipo" value={type} onChange={setType} />. */
export function TaskTypeSelectField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TaskType;
  onChange: (value: TaskType) => void;
}) {
  const typeSelect = (
    <select
      className={selectInputClassName}
      value={value}
      onChange={(event) => onChange(event.target.value as TaskType)}
      aria-label={label ? undefined : "Tipo da tarefa"}
    >
      {TASK_TYPES.map((taskType) => (
        <option key={taskType} value={taskType}>
          {TASK_TYPE_LABELS[taskType]}
        </option>
      ))}
    </select>
  );

  return label ? <Field label={label}>{typeSelect}</Field> : typeSelect;
}

/**
 * Escopo de ambientes: rastreados ou "Não se aplica" para a tarefa inteira.
 * Exemplo: <TaskEnvironmentScopeFields taskForm={form} onFieldChange={change} />.
 */
export function TaskEnvironmentScopeFields({
  taskForm,
  onFieldChange,
}: {
  taskForm: TaskFormState;
  onFieldChange: TaskFormChangeHandler;
}) {
  return (
    <Field label="Escopo de ambientes">
      <select
        className={selectInputClassName}
        value={sanitizeEnvironmentScope(taskForm.environment_scope)}
        onChange={(event) =>
          onFieldChange(
            "environment_scope",
            event.target.value as TaskEnvironmentScope,
          )
        }
      >
        {TASK_ENVIRONMENT_SCOPES.map((option) => (
          <option key={option} value={option}>
            {TASK_ENVIRONMENT_SCOPE_LABELS[option]}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * Ambientes que se aplicam à tarefa; os desmarcados são gravados como "não se aplica".
 * Exemplo: <TaskApplicableEnvironmentsField taskForm={form} environmentTags={tags} onFieldChange={change} />.
 */
export function TaskApplicableEnvironmentsField({
  taskForm,
  environmentTags,
  onFieldChange,
  className = "",
}: {
  taskForm: TaskFormState;
  environmentTags: TagOptionRow[];
  onFieldChange: TaskFormChangeHandler;
  className?: string;
}) {
  if (
    sanitizeEnvironmentScope(taskForm.environment_scope) === "none" ||
    !environmentTags.length
  ) {
    return null;
  }

  const notApplicableIds = taskForm.not_applicable_environment_tag_ids;

  return (
    <Field label="Ambientes que se aplicam" className={className}>
      <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-md border border-input bg-secondary px-3 py-2">
        {environmentTags.map((tag) => {
          const applies = !notApplicableIds.includes(tag.id);

          return (
            <label key={tag.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={applies}
                onChange={() =>
                  onFieldChange(
                    "not_applicable_environment_tag_ids",
                    applies
                      ? [...notApplicableIds, tag.id]
                      : notApplicableIds.filter((id) => id !== tag.id),
                  )
                }
              />
              {tag.nome}
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Desmarque os ambientes que não fazem parte da tarefa; eles ficam como
        &quot;Não se aplica&quot; no rastreamento.
      </p>
    </Field>
  );
}

/**
 * Ambiente atual limitado ao escopo; sem ambiente, mostra "Não se aplica".
 * Exemplo: <ScopedEnvironmentSelect label="Ambiente atual" taskForm={form} environmentTags={tags} onChange={change} />.
 */
export function ScopedEnvironmentSelect({
  label,
  taskForm,
  environmentTags,
  onChange,
}: {
  label: string;
  taskForm: TaskFormState;
  environmentTags: TagOptionRow[];
  onChange: (value: string) => void;
}) {
  const isNotApplicable =
    sanitizeEnvironmentScope(taskForm.environment_scope) === "none";
  const options = environmentTags.filter(
    (tag) => !taskForm.not_applicable_environment_tag_ids.includes(tag.id),
  );
  const environmentSelect = (
    <select
      className={selectInputClassName}
      value={isNotApplicable ? "" : taskForm.ambiente}
      onChange={(event) => onChange(event.target.value)}
      disabled={isNotApplicable}
      aria-label={label ? undefined : "Ambiente atual"}
    >
      <option value="">
        {isNotApplicable ? NOT_APPLICABLE_ENVIRONMENT_LABEL : "Selecione"}
      </option>
      {options.map((option) => (
        <option key={option.id} value={option.nome}>
          {option.nome}
        </option>
      ))}
    </select>
  );

  return label ? <Field label={label}>{environmentSelect}</Field> : environmentSelect;
}

/** Edita as áreas participantes da tarefa. Exemplo: <TaskAreasField areas={areas} onChange={setAreas} />. */
export function TaskAreasField({
  areas,
  onChange,
}: {
  areas: TaskArea[];
  onChange: (areas: TaskArea[]) => void;
}) {
  return (
    <Field label="Áreas envolvidas">
      <div className="flex flex-wrap gap-3 rounded-md border border-input bg-secondary px-3 py-2">
        {TASK_AREAS.map((area) => (
          <label key={area} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={areas.includes(area)}
              onChange={() =>
                onChange(
                  areas.includes(area)
                    ? areas.filter((currentArea) => currentArea !== area)
                    : [...areas, area],
                )
              }
            />
            {TASK_AREA_LABELS[area]}
          </label>
        ))}
      </div>
    </Field>
  );
}

function TaskTextField({
  label,
  value,
  onChange,
  className = "",
  ...inputProps
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
} & Pick<
  React.ComponentProps<typeof Input>,
  "autoFocus" | "placeholder" | "required"
>) {
  return (
    <Field label={label} className={className}>
      <Input
        {...inputProps}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}
