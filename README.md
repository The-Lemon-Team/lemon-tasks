# Lemon Tasks

Standalone modular **Task Tracker** for the Lemon Stack (`lemon-tasks`):
separated Trello/Jira-style Kanban boards, hero performers, YouTube-style threaded comments, task-to-task links, checklist/reactive todos (`lemon-core`), media attachments (`@lemon/media-hub-neurons`), overview notes (`@lemon/seasons-neurons` for `feed-app`), TimeLines sharing, character account binding (`/party/heroes` diary), MCP server, and exportable Angular 18 UI (`@lemon/tasks-ui` + `@lemon/tasks-sdk`).

## Ports
- **Web UI (`lemon-tasks-web`):** `http://localhost:4230`
- **REST API & Swagger (`lemon-tasks-api`):** `http://localhost:3030/api` · `http://localhost:3030/api/docs`
- **MCP Server (`lemon-tasks-mcp`):** `http://localhost:4330/mcp`
- **PostgreSQL (`lemon_tasks_db`):** `localhost:5444`

## Reusable Packages
- `@lemon/tasks-sdk` (`packages/tasks-sdk`): TypeScript types, `buildCommentForest`, `computeTodoProgress`, and `LemonTasksClient`.
- `@lemon/tasks-ui` (`web/projects/tasks-ui`): Standalone Angular 18 `OnPush` components:
  - `<lemon-tasks-board>`
  - `<lemon-task-card>`
  - `<lemon-task-comments>`
  - `<lemon-hero-task-diary>`

## Scripts
```bash
npm run build:sdk
npm run test:server
npm run build:web
npm run test:web
```

## Economy → Tasks reconciliation
After migrating SpaceTask bounties from `lemon-economy`, the cards can drift (statuses, checklist
completion, performers). The idempotent reconciliation script never moves a card backwards, never
un-completes local work, and never removes local performers:

```bash
node scripts/reconcile-economy.mjs          # dry run: prints the exact plan
node scripts/reconcile-economy.mjs --apply  # applies the plan and verifies idempotency
```

`TASKS_API_URL` (default `http://127.0.0.1:3030/api`) and `ECONOMY_API_URL` (default
`http://127.0.0.1:3020/api`) override the endpoints.
