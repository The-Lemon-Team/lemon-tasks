# Заведение задач в LemonStack

Регламент для людей и AI-агентов: как завести задачу так, чтобы она жила в одном месте, была
связана с историей TimeLines и не потерялась между `lemon-tasks`, `lemon-economy` и башнями.

## 1. Кто за что отвечает (SSoT)

| Система | Роль | Адрес |
|---|---|---|
| **Lemon Tasks** | SSoT задачи: доска, статус, шаги, исполнители, комментарии, связи | `:4230` UI · `:3030/api` · `:4330/mcp` |
| **Lemon Economy** | SSoT денег: SpaceTask-реестр, награды, Double-Entry Ledger | `:4220` UI · `:3020/api` · `:4329/mcp` |
| **TimeLines** | История и анонсы: заметки, отчёты, кросс-ссылки | `:4210` UI · `:3010/api` |
| **Lemon Space** | Витрины башен: читает доски задач и экономику через BFF | `:4240` UI · `:3040/api` |

Правило: **статус задачи ведём в Lemon Tasks**, деньги и награды — в Economy, историю и приёмку
фиксируем в TimeLines. Не дублируем статус в трёх местах вручную: для старых баунти есть
идемпотентная реконсиляция (см. §5).

## 2. Куда заводить

Пять башенных досок:

| Башня | Доска | Префикс |
|---|---|---|
| GENESIS | `board-tower-genesis` | `GEN` |
| FIRE | `board-tower-fire` | `FIRE` |
| WATER | `board-tower-water` | `WTR` |
| AIR | `board-tower-air` | `AIR` |
| EARTH | `board-tower-earth` | `ERTH` |

Плюс служебные доски: `board-lemon-stack` (`LT`), `board-vibe-roomer` (`VR`),
`board-ecosystem-integration-test` (`ECO`).

## 3. Восемь шагов

1. **Проверь дубль.** Поиск по `lemon-tasks` (`/api/tasks?search=`) и по реестру
   `GET :3020/api/space/tasks`. Если задача уже есть — не создавай вторую, обнови существующую.
2. **Определи башню.** Задача принадлежит одной башне; если работа кооперационная — выбери
   основную башню, остальные укажи исполнителями/участниками.
3. **Заведи запись в Economy.** `POST :3020/api/space/tasks` — заголовок, описание, шаги,
   награда (`rewards`), эмитент, `towerElement`. Для задач без выплаты ставь `rewardAmount: 0`.
4. **Заведи карточку в Lemon Tasks.** `POST :3030/api/tasks` — `boardId`, `title`, `description`,
   `status`, `priority`, `taskKind`, `reporterAccountId`, `performers`, `todoItems`, `tags`.
   Обязательный тег: `bounty:<economy-task-id>` — он связывает реестр и карточку и делает
   миграцию/реконсиляцию идемпотентной.
5. **Свяжи с TimeLines.** Карточка должна иметь `timelineBoardId` и `timelineNoteId`.
   Если анонса нет — создай заметку в `board-lemon-space` или `board-coding-sessions` и
   проставь `timeline_note_id` (для API-карточек — через обновление/бэкфилл, см. §5).
6. **Назначь исполнителей и шаги.** `performers` — `LEAD` / `PERFORMER` / `REVIEWER` /
   `OBSERVER`; `todoItems` — шаги задачи. Эмитент (`actor-master-ai`, `genesis-emitter`)
   **не** является исполнителем.
7. **Веди работу в Lemon Tasks.** Статусы: `BACKLOG → TODO → IN_PROGRESS → IN_REVIEW → DONE`.
   Перед `DONE` — тесты/сборка/проверка на живом стенде и приёмка (см. §6).
8. **Закрой и отчитайся.** Закрой карточку, проведи выплату в Economy, оставь отчёт в
   TimeLines (`board-coding-sessions`) со ссылками на карточку, реестр и проводки.

## 4. Теги и связи

- `bounty:<id>` — связь с SpaceTask в Economy (обязателен для баунти).
- `timeline-task` — задача, пришедшая из TimeLines.
- `note:<note-id>` — якорь в TimeLines.
- `reward:<amount>-<CUR>` — краткая награда для фильтров.
- `space-bounty`, `epic`, `timelines`, `weather` и т.п. — тематические метки.

Связи `timelineBoardId` / `timelineNoteId` — не косметика: по ним строятся отчёты, витрины
башен и проверка «у каждой задачи есть история».

## 5. Миграция и реконсиляция

### Перенос из Economy

```bash
# идемпотентно: уже перенесённые карточки пропускаются по bounty:<id>
POST http://127.0.0.1:3030/api/boards/migrate/economy
```

Официальный путь со стороны Economy (после деплоя `bounty-43`):

```bash
POST http://127.0.0.1:3020/api/space/migrate/tasks-boards
```

### Сверка и реконсиляция

```bash
cd lemon-tasks
node scripts/reconcile-economy.mjs          # dry-run: печатает точный план
node scripts/reconcile-economy.mjs --apply  # применяет и проверяет идемпотентность
```

Правила реконсиляции:

- Economy **терминально** `COMPLETED` → карточка переводится в `DONE`;
- карточка никогда не откатывается назад и локальный прогресс не снимается;
- шаги Economy со статусом `DONE` закрывают соответствующие чеклисты;
- недостающие исполнители добавляются, лишние не удаляются;
- эмитент (`actor-master-ai`, `genesis-emitter`) исключён из исполнителей;
- «Lemon Tasks впереди Economy» — это заметка в отчёте, а не откат.

### Уникальные задачи TimeLines

Задачи, которых нет в Economy (например, эпик #13 и weather #20), переносятся вручную:
карточка создаётся в Lemon Tasks, тег `bounty:<time-lines-source-id>` или `timeline-task`,
`timelineNoteId` — на исходную заметку. Номера баунти в TimeLines и Economy могут совпадать
(например, #19/#20), поэтому сверяй **id**, а не только номер.

## 6. Приёмка и выплаты

- Награда начисляется только после проверки: тесты, сборка, живой стенд, приёмка.
- `IN_REVIEW` — задача ждёт приёмки; `DONE` — приёмка состоялась.
- Выплата — отдельная проводка в Economy (`MINT`/`SPLIT`/`REWARD`), не автоматически из `DONE`.
- Спорные/зависшие статусы: сначала фиксируем расхождение в отчёте, потом решаем, кто
  источник истины. Для старых баунти — Economy до момента, когда карточка признана канонической.

## 7. Частые ошибки

1. **Коллизия номеров TimeLines vs Economy.** #19/#20 в Economy — шардирование, а в TimeLines —
   UX-drawers/weather. Сверяй id и `sourceNoteId`.
2. **Seed-карточки не обновляются миграцией.** Если карточка уже была в сиде, `migrate` её
   пропускает; расхождение лечится реконсиляцией.
3. **Эмитент в исполнителях.** `actor-master-ai` — автор задачи, а не исполнитель.
4. **Карточка без `timelineNoteId`.** Проверяй: `GET /api/tasks` → фильтр по пустому
   `timelineNoteId`; для баунти таких быть не должно.
5. **Дубли по названию.** Поиск перед созданием; один `bounty:<id>` — одна карточка.

## 8. Текущее состояние (06.12.2026)

- 41/41 SpaceTask из Economy присутствуют в Lemon Tasks; повторный `migrate` — `scanned 41 /
  migrated 0 / skipped 41`.
- 47/47 bounty-карточек связаны с TimeLines; 5/5 башен отдают `tasksBoard`.
- Восстановлены пропущенные задачи TimeLines: эпик #13 (`ERTH-3`) и weather #20 (`WTR-1`).
- Реконсиляция `reconcile-economy.mjs`: 6 действий применено, повторный прогон — 0.
- Economy передеплоен до `19053f9` (06.12.2026): работают `GET /api/space/towers/:tower`,
  `PATCH /api/space/towers/:tower/board`, `POST /api/space/migrate/tasks-boards`.
  MCP отдаёт 15 инструментов; ledger `SUM(delta)=0` по AP/FP/GAP; sandbox `zeroSumOk=true`.
- Economy API получает адрес трекера через `LEMON_TASKS_API_URL` (в compose:
  `http://host.docker.internal:3030/api`).
- Web `:4220` собран из локального `web/dist` и упакован в nginx-образ: текущий
  `docker/web/Dockerfile` не умеет собирать sibling-пакеты (`@lemon/tasks-ui`, `@lemon/themes`,
  `@lemon/universe-ui`) — это техдолг для CI.

