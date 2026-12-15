"use client";

import { Ban, CheckCircle2, MinusCircle, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  ENVIRONMENT_AVAILABILITY_STATE_LABELS,
  type EnvironmentAvailabilityState,
} from "@/lib/task-environments";

type EnvironmentStateControlProps = {
  state: EnvironmentAvailabilityState;
  environmentLabel: string;
  taskName: string;
  isSaving?: boolean;
  /** Sem handler, o estado é exibido somente para leitura. */
  onChange?: (state: EnvironmentAvailabilityState) => void;
};

/**
 * Alterna Disponível/Indisponível e permite marcar o ambiente como "Não se aplica".
 * Exemplo: <EnvironmentStateControl state="available" environmentLabel="Produção" taskName={task.nome} onChange={save} />.
 */
export function EnvironmentStateControl({
  state,
  environmentLabel,
  taskName,
  isSaving = false,
  onChange,
}: EnvironmentStateControlProps) {
  const savingLabel = isSaving ? "Salvando..." : null;

  if (state === "not_applicable") {
    return (
      <Tooltip content={onChange ? "Não se aplica. Clique para voltar a aplicar." : "Não se aplica à tarefa"}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="border border-dashed border-border text-muted-foreground"
          disabled={isSaving || !onChange}
          aria-label={`${environmentLabel} de ${taskName}: não se aplica${onChange ? ", voltar a aplicar" : ""}`}
          onClick={() => onChange?.("unavailable")}
        >
          <MinusCircle className="h-4 w-4" />
          {savingLabel ?? ENVIRONMENT_AVAILABILITY_STATE_LABELS.not_applicable}
        </Button>
      </Tooltip>
    );
  }

  const available = state === "available";
  const StatusIcon = available ? CheckCircle2 : XCircle;

  return (
    <span className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={
          available
            ? "text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
            : "text-destructive hover:text-destructive"
        }
        disabled={isSaving || !onChange}
        aria-pressed={available}
        aria-label={`${environmentLabel} de ${taskName}: ${available ? "disponível" : "indisponível"}`}
        onClick={() => onChange?.(available ? "unavailable" : "available")}
      >
        <StatusIcon className="h-4 w-4" />
        {savingLabel ?? ENVIRONMENT_AVAILABILITY_STATE_LABELS[state]}
      </Button>
      {onChange ? (
        <Tooltip content="Marcar como não se aplica">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            disabled={isSaving}
            aria-label={`Marcar ${environmentLabel} como não se aplica para ${taskName}`}
            onClick={() => onChange("not_applicable")}
          >
            <Ban className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
      ) : null}
    </span>
  );
}
