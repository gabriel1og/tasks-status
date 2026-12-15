# TaskFlow

A personal hub built with Next.js, React, TypeScript, shadcn-ui, and Supabase for managing tasks and time tracking.

## Documentation

- [Scope and Rules for the Time Tracking MVP](docs/time-tracking/mvp-scope.md)
- [ADR-0001 — Modular Monolith](docs/adr/0001-modular-monolith.md)
- [Time Tracking Domain Testing Strategy](docs/time-tracking/testing-strategy.md)

## How to Run

1. Install the dependencies:

```bash
npm install
```

2. Create `.env.local` using `.env.example` as a template. For the local database, replace the values with those displayed by `npm run supabase:status`; for the remote database, use the project’s credentials:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anonymous-key
```

3. Start and reset the local database:

```bash
npm run supabase:start
npm run supabase:db:reset
```

4. Run the project:

```bash
npm run dev
```

## Screens

- `/login`: Login and registration via email/password or Google sign-in.
- `/dashboard`: Hub entry point for task and time tracking.
- `/status`: Task registration and tracking table.
- `/environments`: availability matrix, compatibility analysis, and optional comparison between Frontend and Backend by environment.
- `/sprints`: hub for the current or selected sprint, with tasks, metrics,
  objective, success criteria, notes, and useful links.
- `/future-tasks`: registration and tracking of tasks that do not yet have a defined plan.
- `/queries`: library of queries, favorites, and folders.
- `/queries/new`: create a query with a preview of the results.
- `/queries/[id]`: view tasks found by the saved query and edit the criteria.
- `/settings`: edit Status and Environment tags and manage sprints.
- `/time-tracking`: structure reserved for the time overview.
- `/time-tracking/entries`: structure reserved for entries and history.
- `/time-tracking/categories`: structure reserved for editable categories.
- `/time-tracking/settings`: structure reserved for daily goals and preferences.

## Supabase

The database is rebuilt using the migrations in `supabase/migrations`, while `supabase/schemas` maintains the declarative organization by domain. The tables use RLS with `auth.uid()` so that each account can access only its own records.

In the Supabase dashboard:

1. Keep the email provider enabled under **Authentication > Providers**.
2. Enable Google and enter the Client ID and Client Secret you created in Google Cloud.
3. In Google Cloud, use `https://SEU-PROJECT-REF.supabase.co/auth/v1/callback` as the authorized redirect URI.
4. Under **Authentication > URL Configuration**, configure the application URL and allow the `/status` path among the redirect URLs.

The schema recreates the keys for `auth.users` with `NOT VALID` to avoid deleting or blocking records from the old shared access. These legacy records must be manually assigned to a real account before validating the constraints.

## Environment Tracking

The `/environments` route consolidates current tasks into a matrix with Local/No Environment, Development, Staging, and Production. Each status can be toggled directly in the cell and uses the same `task_environment_statuses` relationship as the individual monitoring available at `/status`.

The `Frontend × Backend` view uses one environment at a time and compares only the areas selected in the task. Tasks from a single area show the other as not applicable, while tasks involving both areas can be classified as aligned, ahead, incomplete, or blocked. The statuses are stored in `task_environment_area_statuses`; the absence of an area in `task_statuses.areas` means that it is not part of the task.

Missing default tags are created idempotently when the route is loaded, including for existing accounts. Variations that have already been registered, such as `Homologation`, `HMG`, `Production`, or `Prod`, are recognized without duplicating the tag.

Each task has a type (`task_type`: Development, Documentation, or Planning) and an environment scope (`environment_scope`). Choosing a type suggests a scope, which can still be changed:

- **Tracked environments** (`pipeline`, default): the task follows Development → Staging → Production.
- **Not applicable** (`none`): documentation or planning tasks with no environment. They are stored with an empty `ambiente`, stay out of the analysis, and are hidden by default in `/environments` (use the **Not applicable** filter to see them).

Each environment can also be marked as **Not applicable** for a single task (`task_environment_statuses.applicable = false`), which covers tasks that only apply to one, two, or three specific environments. Uncheck them under **Environments that apply** in the task form, or use the ban button next to each cell in the `/environments` matrix and in the task environments dialog at `/status`. A not applicable environment can never be available.

"Not applicable" is not the `Sem Ambiente` tag, which still means Local (code not yet published). Switching a task to the `none` scope keeps previous availability marks; they are ignored and can be cleared directly in the matrix.

The analysis considers a task incompatible when an environment is available without the previous environment that applies to the task (with Staging not applicable, Production depends on Development), or when its current environment does not apply or is not marked as available. Tasks with no available environments are identified separately as untracked, and tasks where no environment applies count as "Not applicable". The organization percentage considers only compatible tasks among the trackable ones.

## Queries

The query tables store the criteria, favorites, and folders for each account; no tasks are copied to a query.

In the library, use **Create New Query**, enter a name, and add conditions. Choose **All (AND)** to require all conditions or **Any (OR)** to accept at least one. Without conditions, the query returns all tasks in the account, including future tasks. You can filter by name, Azure, Azure/LiveOps links, sprint, IDs, status, environment, task type, environment scope, future task, and creation date.

The available operators depend on the field: text comparison, contains, does not contain, starts with, empty/not empty, dates, and Booleans. Text is case-insensitive and ignores accents; dates use the day in the browser’s local time zone. Each query accepts up to 50 conditions. The editor preview uses the draft; **Save** persists the changes. When you open the query or refresh the results, the app reads the account’s current tasks, scrolling through all Supabase pages.

Use the star to favorite, the library’s side menu to filter by folder, and the editor’s folder field to move a query. Folders can be created, renamed, and deleted. Deleting a folder moves its queries to **No Folder**; deleting a query preserves its tasks.

Filter and persistence tests (without relying on an external connection):

```powershell
node --test tests/*.test.cjs
```
