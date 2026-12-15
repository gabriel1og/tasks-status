"use client";

import { MinusCircle, X } from "lucide-react";

import { EnvironmentStateControl } from "@/components/tasks/environment-state-control";
import { Button } from "@/components/ui/button";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  sanitizeEnvironmentScope,
  TASK_ENVIRONMENT_SCOPE_LABELS,
} from "@/lib/task-environment-scope";
import {
  getEnvironmentAvailability,
  getEnvironmentState,
  type EnvironmentAvailabilityState,
} from "@/lib/task-environments";
import type {
  TagOptionRow,
  TaskStatusRow,
} from "@/types/database";
import type { TaskEnvironmentAvailability } from "@/lib/task-environments";

type TaskEnvironmentModalProps = {
  task: TaskStatusRow;
  environmentTags: TagOptionRow[];
  environmentAvailability: TaskEnvironmentAvailability;
  onClose: () => void;
  onToggleEnvironment?: (
    task: TaskStatusRow,
    environmentTag: TagOptionRow,
    state: EnvironmentAvailabilityState,
  ) => void;
};

export function TaskEnvironmentModal({
  task,
  environmentTags,
  environmentAvailability,
  onClose,
  onToggleEnvironment,
}: TaskEnvironmentModalProps) {
  const scope = sanitizeEnvironmentScope(task.environment_scope);
  // Marcações feitas antes de mudar o escopo para "Não se aplica" são mantidas, mas ignoradas.
  const hasIgnoredMarks =
    scope === "none" &&
    environmentTags.some((tag) =>
      getEnvironmentAvailability(environmentAvailability, task.id, tag.id),
    );

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-environments-title"
        onMouseDown={onClose}
      >
        <div
          className="w-full max-w-xl rounded-lg border border-border bg-card p-6 text-card-foreground shadow-lg"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 id="task-environments-title" className="text-lg font-semibold">
                Ambientes da tarefa
              </h2>
              <p className="text-sm text-muted-foreground">{task.nome}</p>
              <p className="text-xs text-muted-foreground">
                Escopo: {TASK_ENVIRONMENT_SCOPE_LABELS[scope]}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Fechar ambientes da tarefa"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {scope === "none" ? (
            <p className="mb-4 rounded-md border border-dashed px-4 py-3 text-sm text-muted-foreground">
              Esta tarefa não usa ambientes e fica fora do rastreamento.
            </p>
          ) : null}
          {hasIgnoredMarks ? (
            <p className="mb-4 text-xs text-muted-foreground">
              Há marcações anteriores à mudança de escopo. Elas são mantidas, mas
              ignoradas no rastreamento.
            </p>
          ) : null}

          <div className="divide-y rounded-md border">
            {environmentTags.length ? (
              environmentTags.map((tag) => (
                <EnvironmentStatusRow
                  key={tag.id}
                  task={task}
                  environmentTag={tag}
                  state={getEnvironmentState(
                    environmentAvailability,
                    task.id,
                    tag.id,
                  )}
                  isTracked={scope !== "none"}
                  onToggleEnvironment={onToggleEnvironment}
                />
              ))
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                Nenhum ambiente cadastrado.
              </p>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

function EnvironmentStatusRow({
  task,
  environmentTag,
  state,
  isTracked,
  onToggleEnvironment,
}: {
  task: TaskStatusRow;
  environmentTag: TagOptionRow;
  state: EnvironmentAvailabilityState;
  isTracked: boolean;
  onToggleEnvironment?: TaskEnvironmentModalProps["onToggleEnvironment"];
}) {
  if (!isTracked) {
    return (
      <div className="flex items-center justify-between gap-4 px-4 py-3 text-muted-foreground">
        <span className="text-sm font-medium">{environmentTag.nome}</span>
        <span className="inline-flex items-center gap-2 px-4 text-sm">
          <MinusCircle className="h-4 w-4" />
          Não se aplica
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="text-sm font-medium">{environmentTag.nome}</span>
      <EnvironmentStateControl
        state={state}
        environmentLabel={environmentTag.nome}
        taskName={task.nome}
        onChange={
          onToggleEnvironment
            ? (nextState) => onToggleEnvironment(task, environmentTag, nextState)
            : undefined
        }
      />
    </div>
  );
}
