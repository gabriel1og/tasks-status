export type TaskGithubReference = {
  branch: string;
  pr_url: string;
};

export type TaskArea = "frontend" | "backend";

export type TaskEnvironmentAreaStatus =
  | "not_started"
  | "in_progress"
  | "available"
  | "blocked";

/** Natureza da tarefa; documentacao e planejamento sugerem escopo "none". */
export type TaskType = "development" | "documentation" | "planning";

/**
 * pipeline: ambientes rastreados; cada ambiente pode ser marcado como
 * "nao se aplica" em task_environment_statuses.applicable.
 * none: nao se aplica; a tarefa fica fora do rastreamento de ambientes.
 */
export type TaskEnvironmentScope = "pipeline" | "none";

export type TaskStatusRow = {
  id: string;
  user_id: string;
  nome: string;
  azure: string;
  azure_url: string;
  liveops_url: string;
  github_references: TaskGithubReference[];
  areas: TaskArea[];
  sprint: string;
  sprint_id: string | null;
  is_future: boolean;
  status: string;
  ambiente: string;
  task_type: TaskType;
  environment_scope: TaskEnvironmentScope;
  created_at: string;
};

type TaskStatusDefaultedField = "task_type" | "environment_scope";

/** Os campos de tipo e escopo possuem default no banco e podem ser omitidos. */
export type TaskStatusInsert = Omit<
  TaskStatusRow,
  "id" | "created_at" | TaskStatusDefaultedField
> &
  Partial<Pick<TaskStatusRow, TaskStatusDefaultedField>>;

export type TaskEnvironmentStatusRow = {
  id: string;
  user_id: string;
  task_id: string;
  environment_tag_id: string;
  available: boolean;
  /** false = "nao se aplica"; nunca pode estar disponivel. */
  applicable: boolean;
  created_at: string;
  updated_at: string;
};

export type TaskEnvironmentStatusInsert = Omit<
  TaskEnvironmentStatusRow,
  "id" | "created_at" | "updated_at"
>;

export type TaskEnvironmentAreaStatusRow = {
  id: string;
  user_id: string;
  task_id: string;
  environment_tag_id: string;
  area: TaskArea;
  status: TaskEnvironmentAreaStatus;
  created_at: string;
  updated_at: string;
};

export type TaskEnvironmentAreaStatusInsert = Omit<
  TaskEnvironmentAreaStatusRow,
  "id" | "created_at" | "updated_at"
>;

export type UserSettingsRow = {
  user_id: string;
  nome: string;
  cargo: string;
  updated_at: string;
};

export type TagKind = "status" | "ambiente";

export type TagOptionRow = {
  id: string;
  user_id: string;
  tipo: TagKind;
  nome: string;
  cor: string;
  created_at: string;
};

export type TagOptionInsert = Omit<TagOptionRow, "id" | "created_at">;

export type SprintRow = {
  id: string;
  user_id: string;
  nome: string;
  data_inicio: string;
  data_fim: string;
  objetivo: string;
  criterios_sucesso: string;
  observacoes: string;
  links: SprintLink[];
  created_at: string;
  updated_at: string;
};

export type SprintLink = {
  label: string;
  url: string;
};

export type SprintInsert = Pick<
  SprintRow,
  "user_id" | "nome" | "data_inicio" | "data_fim"
> &
  Partial<
    Pick<
      SprintRow,
      "objetivo" | "criterios_sucesso" | "observacoes" | "links"
    >
  >;

export type SprintAdditionalInfoUpdate = Pick<
  SprintRow,
  "objetivo" | "criterios_sucesso" | "observacoes" | "links"
>;
