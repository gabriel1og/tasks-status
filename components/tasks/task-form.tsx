"use client";

import { useEffect } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  findLocalEnvironmentTagId,
  getSingleScopeTargetTags,
} from "@/lib/environment-tracking";
import {
  DEFAULT_TASK_ENVIRONMENT_SCOPE,
  isEnvironmentTagInTaskScope,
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
  Pick<
    TaskStatusRow,
    "task_type" | "environment_scope" | "scope_environment_tag_id"
  >;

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
  scope_environment_tag_id: null,
};

const environmentScopeFormFields: Array<keyof TaskFormState> = [
  "task_type",
  "environment_scope",
  "scope_environment_tag_id",
];

/**
 * Aplica uma alteração e mantém tipo, escopo, alvo e ambiente coerentes.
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
    findLocalEnvironmentTagId(environmentTags),
  );
}

/** Valida regras que o formulário não garante sozinho. Exemplo: getTaskFormValidationError(form). */
export function getTaskFormValidationError(form: TaskFormState): string {
  return sanitizeEnvironmentScope(form.environment_scope) === "single" &&
    !form.scope_environment_tag_id
    ? "Selecione o ambiente alvo da tarefa de ambiente único."
    : "";
}

export const selectInputClassName =
  "h-10 w-full rounded-md border border-input bg-secondary px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type CreateTaskModalProps = {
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
};

export type TaskFormChangeHandler = <Field extends keyof TaskFormState>(
  field: Field,
  value: TaskFormState[Field],
) => void;

export function CreateTaskModal({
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
}: CreateTaskModalProps) {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-title"
      onMouseDown={onClose}
    >
      <div
        className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-6 text-card-foreground shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="create-task-title" className="text-lg font-semibold">
            {isFutureTask ? "Nova tarefa futura" : "Nova tarefa"}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Fechar modal de nova tarefa"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form className="space-y-5" onSubmit={onSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TaskTextField
              label="Nome"
              value={taskForm.nome}
              onChange={(value) => onFieldChange("nome", value)}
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
            />
            {!isFutureTask ? (
              <Field label="GitHub" className="sm:col-span-2">
                <TaskGithubFields
                  references={taskForm.github_references}
                  onChange={(references) =>
                    onFieldChange("github_references", references)
                  }
                />
              </Field>
            ) : null}
            {!isFutureTask ? (
              <TaskAreasField
                areas={taskForm.areas}
                onChange={(areas) => onFieldChange("areas", areas)}
              />
            ) : null}
            {!isFutureTask ? (
              <SprintSelectField
                label="Sprint"
                value={taskForm.sprint_id}
                sprints={sprints}
                onChange={(value) => onFieldChange("sprint_id", value)}
              />
            ) : null}
            <TaskTypeSelectField
              label="Tipo"
              value={taskForm.task_type}
              onChange={(value) => onFieldChange("task_type", value)}
            />
            <TaskEnvironmentScopeFields
              taskForm={taskForm}
              environmentTags={environmentTags}
              onFieldChange={onFieldChange}
            />
            {!isFutureTask ? (
              <>
                <TagSelectField
                  label="Status"
                  value={taskForm.status}
                  options={statusTags}
                  onChange={(value) => onFieldChange("status", value)}
                />
                <ScopedEnvironmentSelect
                  label="Ambiente atual"
                  taskForm={taskForm}
                  environmentTags={environmentTags}
                  onChange={(value) => onFieldChange("ambiente", value)}
                />
              </>
            ) : null}
          </div>

          {feedback ? (
            <p className="text-sm text-destructive">{feedback}</p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving || !taskForm.nome}>
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          </div>
        </form>
      </div>
    </div>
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
    scope_environment_tag_id: task.scope_environment_tag_id ?? null,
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
 * Escopo de ambientes e, no ambiente único, o ambiente alvo.
 * Exemplo: <TaskEnvironmentScopeFields taskForm={form} environmentTags={tags} onFieldChange={change} />.
 */
export function TaskEnvironmentScopeFields({
  taskForm,
  environmentTags,
  onFieldChange,
  compact = false,
}: {
  taskForm: TaskFormState;
  environmentTags: TagOptionRow[];
  onFieldChange: TaskFormChangeHandler;
  compact?: boolean;
}) {
  const scope = sanitizeEnvironmentScope(taskForm.environment_scope);
  const targetTags = getSingleScopeTargetTags(environmentTags);
  const scopeSelect = (
    <select
      className={selectInputClassName}
      value={scope}
      onChange={(event) =>
        onFieldChange(
          "environment_scope",
          event.target.value as TaskEnvironmentScope,
        )
      }
      aria-label={compact ? "Escopo de ambientes" : undefined}
    >
      {TASK_ENVIRONMENT_SCOPES.map((option) => (
        <option key={option} value={option}>
          {TASK_ENVIRONMENT_SCOPE_LABELS[option]}
        </option>
      ))}
    </select>
  );
  const targetSelect =
    scope === "single" ? (
      <select
        className={selectInputClassName}
        value={taskForm.scope_environment_tag_id ?? ""}
        onChange={(event) =>
          onFieldChange("scope_environment_tag_id", event.target.value || null)
        }
        aria-label={compact ? "Ambiente alvo" : undefined}
        required
      >
        <option value="">Selecione o alvo</option>
        {targetTags.map((tag) => (
          <option key={tag.id} value={tag.id}>
            {tag.nome}
          </option>
        ))}
      </select>
    ) : null;

  if (compact) {
    return (
      <>
        {scopeSelect}
        {targetSelect}
      </>
    );
  }

  return (
    <>
      <Field label="Escopo de ambientes">{scopeSelect}</Field>
      {targetSelect ? <Field label="Ambiente alvo">{targetSelect}</Field> : null}
    </>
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
  const localEnvironmentTagId = findLocalEnvironmentTagId(environmentTags);
  const options = environmentTags.filter((tag) =>
    isEnvironmentTagInTaskScope(taskForm, tag.id, localEnvironmentTagId),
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
  compact = false,
}: {
  areas: TaskArea[];
  onChange: (areas: TaskArea[]) => void;
  compact?: boolean;
}) {
  return (
    <Field label="Áreas envolvidas" className={compact ? "min-w-36" : ""}>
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
  ...inputProps
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
} & Pick<
  React.ComponentProps<typeof Input>,
  "autoFocus" | "placeholder" | "required"
>) {
  return (
    <Field label={label}>
      <Input
        {...inputProps}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}
