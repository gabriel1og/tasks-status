-- Tipo da tarefa e escopo de ambientes.
-- task_type: development | documentation | planning.
-- environment_scope: pipeline (Desenvolvimento -> Homologacao -> Producao),
--   single (um unico ambiente alvo) ou none (nao se aplica, ex.: documentacao).
-- Tarefas existentes permanecem como development/pipeline; a reclassificacao e manual.

ALTER TABLE public.task_statuses
  ADD COLUMN IF NOT EXISTS task_type text DEFAULT 'development' NOT NULL,
  ADD COLUMN IF NOT EXISTS environment_scope text DEFAULT 'pipeline' NOT NULL,
  ADD COLUMN IF NOT EXISTS scope_environment_tag_id uuid;

ALTER TABLE public.task_statuses
  DROP CONSTRAINT IF EXISTS task_statuses_task_type_check,
  DROP CONSTRAINT IF EXISTS task_statuses_environment_scope_check,
  DROP CONSTRAINT IF EXISTS task_statuses_scope_environment_target_check,
  DROP CONSTRAINT IF EXISTS task_statuses_scope_environment_owner_fkey;

ALTER TABLE public.task_statuses
  ADD CONSTRAINT task_statuses_task_type_check
    CHECK (task_type = ANY (ARRAY['development', 'documentation', 'planning'])),
  ADD CONSTRAINT task_statuses_environment_scope_check
    CHECK (environment_scope = ANY (ARRAY['pipeline', 'single', 'none'])),
  -- O ambiente alvo so existe no escopo unico. Um escopo unico sem alvo e
  -- permitido para sobreviver a exclusao da tag e e sinalizado pela UI.
  ADD CONSTRAINT task_statuses_scope_environment_target_check
    CHECK (environment_scope = 'single' OR scope_environment_tag_id IS NULL),
  -- FK composta garante que o alvo pertence a mesma conta da tarefa.
  -- Ao remover a tag, somente scope_environment_tag_id e limpo.
  ADD CONSTRAINT task_statuses_scope_environment_owner_fkey
    FOREIGN KEY (scope_environment_tag_id, user_id)
    REFERENCES public.tag_options(id, user_id)
    ON DELETE SET NULL (scope_environment_tag_id);

CREATE INDEX IF NOT EXISTS task_statuses_scope_environment_owner_idx
  ON public.task_statuses USING btree (scope_environment_tag_id, user_id)
  WHERE scope_environment_tag_id IS NOT NULL;
