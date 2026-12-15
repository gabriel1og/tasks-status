-- "Nao se aplica" por ambiente, substituindo o escopo de ambiente unico.
-- task_environment_statuses.applicable = false indica que o ambiente nao faz parte da tarefa.
-- Ausencia de registro continua significando "se aplica e esta indisponivel".

ALTER TABLE public.task_environment_statuses
  ADD COLUMN IF NOT EXISTS applicable boolean DEFAULT true NOT NULL;

ALTER TABLE public.task_environment_statuses
  DROP CONSTRAINT IF EXISTS task_environment_statuses_applicable_check;

-- Um ambiente que nao se aplica nunca pode estar disponivel.
ALTER TABLE public.task_environment_statuses
  ADD CONSTRAINT task_environment_statuses_applicable_check
    CHECK (applicable OR NOT available);

-- Converte tarefas de ambiente unico: todo ambiente diferente do alvo e do
-- Local ("Sem Ambiente") passa a "nao se aplica".
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'task_statuses'
      AND column_name = 'scope_environment_tag_id'
  ) THEN
    INSERT INTO public.task_environment_statuses
      (user_id, task_id, environment_tag_id, available, applicable)
    SELECT task.user_id, task.id, tag.id, false, false
    FROM public.task_statuses task
    JOIN public.tag_options tag
      ON tag.user_id = task.user_id
     AND tag.tipo = 'ambiente'
    WHERE task.environment_scope = 'single'
      AND task.scope_environment_tag_id IS NOT NULL
      AND tag.id <> task.scope_environment_tag_id
      AND btrim(lower(regexp_replace(
            translate(tag.nome, 'ÁÀÃÂÉÊÍÓÔÕÚÇáàãâéêíóôõúç', 'AAAAEEIOOOUCaaaaeeiooouc'),
            '[^a-zA-Z0-9]+', ' ', 'g'
          ))) NOT IN ('local', 'sem ambiente', 'local sem ambiente')
    ON CONFLICT (task_id, environment_tag_id)
      DO UPDATE SET available = false, applicable = false;
  END IF;
END $$;

-- Ambiente unico sem alvo volta ao rastreamento normal.
UPDATE public.task_statuses
  SET environment_scope = 'pipeline'
  WHERE environment_scope = 'single';

ALTER TABLE public.task_statuses
  DROP CONSTRAINT IF EXISTS task_statuses_scope_environment_target_check,
  DROP CONSTRAINT IF EXISTS task_statuses_scope_environment_owner_fkey,
  DROP CONSTRAINT IF EXISTS task_statuses_environment_scope_check;

DROP INDEX IF EXISTS public.task_statuses_scope_environment_owner_idx;

ALTER TABLE public.task_statuses
  DROP COLUMN IF EXISTS scope_environment_tag_id;

ALTER TABLE public.task_statuses
  ADD CONSTRAINT task_statuses_environment_scope_check
    CHECK (environment_scope = ANY (ARRAY['pipeline', 'none']));
