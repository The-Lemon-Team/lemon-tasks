import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as crypto from 'crypto';
import { HeroesApiClient } from '@lemon/heroes-sdk';
import {
  BoardWorkspaceView,
  buildCommentForest,
  CharacterTaskDiaryView,
  EconomyTasksMigrationReport,
  ExternalSpaceTaskInput,
  normalizeTowerElement,
  resolveBoardIdForTower,
  TaskActivityEntryView,
  TaskBoardColumn,
  TaskBoardView,
  TaskCommentView,
  TaskDetailView,
  TaskLinkType,
  TaskLinkView,
  TaskPerformerRole,
  TaskPerformerView,
  TaskPriority,
  TaskTrackerAccountView,
  TaskView,
  TOWER_BOARD_IDS,
} from '@lemon/tasks-sdk';
import { DatabaseService } from '../database/database.service';
import {
  AddCommentDto,
  BindAccountDto,
  CreateBoardDto,
  CreateTaskDto,
  CreateTaskLinkDto,
  ReorderTasksDto,
  UpdateBoardDto,
  UpdateCommentDto,
  UpdateTaskDto,
} from './tasks.dto';
import { TasksBusService } from './tasks-bus.service';
import {
  DEFAULT_BOARD_COLUMNS,
  INITIAL_ACCOUNTS_SEED,
  INITIAL_BOARDS_SEED,
  INITIAL_COMMENTS_SEED,
  INITIAL_SPACE_BOUNTIES_SEED,
  INITIAL_TASKS_SEED,
  mapHeroDtoToTaskAccount,
  TOWER_BOARDS_SEED,
} from './tasks.seed';
import {
  buildMigratedSpaceTaskDraft,
  createSeededMemoryStore,
  mapAccountRow,
  mapBoardRow,
  mapCommentRow,
  mapLinkRowForTask,
  MemoryTasksStore,
  normalizeMediaAttachments,
  normalizeTodoItems,
  resolvePerformerView,
  toSlug,
} from './tasks.store-helpers';

@Injectable()
export class TasksService implements OnModuleInit {
  private readonly logger = new Logger(TasksService.name);
  private readonly mem: MemoryTasksStore = createSeededMemoryStore();
  private readonly heroesClient = new HeroesApiClient({
    baseUrl: process.env.LEMON_HEROES_API_URL || 'http://127.0.0.1:3050/api',
    timeoutMs: 1500,
    fallbackToSeeds: true,
  });
  private lastHeroSyncAt = 0;
  private heroSyncPromise: Promise<void> | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly bus: TasksBusService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.db.isAvailable) return;
    try {
      await this.seedDbIfEmpty();
    } catch (err) {
      this.logger.warn(`Tasks seed warning: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async seedDbIfEmpty(): Promise<void> {
    for (const acc of INITIAL_ACCOUNTS_SEED) {
      await this.db.query(
        `INSERT INTO task_tracker_accounts
         (id, handle, display_name, actor_id, profile_id, tower_element, avatar_icon, avatar_image_url, role_label, seasons_stream_slug, seasons_feed_slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET
           avatar_icon = COALESCE(NULLIF(task_tracker_accounts.avatar_icon, ''), EXCLUDED.avatar_icon),
           avatar_image_url = COALESCE(NULLIF(task_tracker_accounts.avatar_image_url, ''), EXCLUDED.avatar_image_url),
           tower_element = COALESCE(task_tracker_accounts.tower_element, EXCLUDED.tower_element),
           role_label = COALESCE(NULLIF(task_tracker_accounts.role_label, ''), EXCLUDED.role_label)`,
        [
          acc.id,
          acc.handle,
          acc.displayName,
          acc.actorId,
          acc.profileId,
          acc.towerElement,
          acc.avatarIcon,
          acc.avatarImageUrl,
          acc.roleLabel,
          acc.seasonsStreamSlug,
          acc.seasonsFeedSlug,
        ],
      );
    }

    for (const b of INITIAL_BOARDS_SEED) {
      await this.db.query(
        `INSERT INTO task_boards
         (id, slug, title, description, key_prefix, columns, tower_element, seasons_stream_slug, seasons_feed_slug, default_flow_id, timeline_board_id)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          b.id,
          b.slug,
          b.title,
          b.description,
          b.keyPrefix,
          JSON.stringify(b.columns),
          b.towerElement,
          b.seasonsStreamSlug,
          b.seasonsFeedSlug,
          b.defaultFlowId,
          b.timelineBoardId,
        ],
      );
    }

    const countRes = await this.db.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM tasks`);
    if (Number(countRes.rows[0]?.cnt ?? 0) === 0) {
      for (let i = 0; i < INITIAL_TASKS_SEED.length; i++) {
        const t = INITIAL_TASKS_SEED[i];
        await this.db.query(
          `INSERT INTO tasks
           (id, board_id, task_key, title, description, status, priority, task_kind, reporter_account_id, todo_items, tags, tower_element, position)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13)
           ON CONFLICT (id) DO NOTHING`,
          [
            t.id,
            t.boardId,
            t.key,
            t.title,
            t.description,
            t.status,
            t.priority,
            t.taskKind,
            t.reporterAccountId,
            JSON.stringify(normalizeTodoItems(t.todoItems)),
            JSON.stringify(t.tags),
            t.towerElement ?? null,
            i,
          ],
        );
        for (const p of t.performers) {
          await this.db.query(
            `INSERT INTO task_performers (task_id, account_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
            [t.id, p.accountId, p.role],
          );
        }
      }
      await this.db.query(
        `INSERT INTO task_links (id, source_task_id, target_task_id, link_type, note)
         VALUES ('link-seed-1', 'task-lt-1', 'task-lt-2', 'RELATES_TO', 'Дневник героев строится поверх аккаунтов трекера')
         ON CONFLICT DO NOTHING`,
      );
      for (const c of INITIAL_COMMENTS_SEED) {
        await this.db.query(
          `INSERT INTO task_comments
           (id, task_id, parent_comment_id, author_account_id, author_actor_id, author_name, author_avatar, body, media_attachments, likes_count, liked_by_account_ids, is_pinned, is_edited)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11::jsonb,$12,$13)
           ON CONFLICT (id) DO NOTHING`,
          [
            c.id,
            c.taskId,
            c.parentCommentId,
            c.authorAccountId,
            c.authorActorId,
            c.authorName,
            c.authorAvatar,
            c.body,
            JSON.stringify(c.mediaAttachments),
            c.likesCount,
            JSON.stringify(c.likedByAccountIds),
            c.isPinned,
            c.isEdited,
          ],
        );
      }
    }

    await this.migrateSpaceTasks({
      tasks: INITIAL_SPACE_BOUNTIES_SEED,
      sourceUrl: 'seed://space-bounties',
    });
  }

  /* -------------------------------------------------------------------------- */
  /* Accounts & Character Diary                                                 */
  /* -------------------------------------------------------------------------- */

  async syncHeroesFromSdk(force = false): Promise<TaskTrackerAccountView[]> {
    const nowMs = Date.now();
    if (!force && nowMs - this.lastHeroSyncAt < 30_000) {
      return this.readAccountsFromStore();
    }
    if (!this.heroSyncPromise) {
      this.heroSyncPromise = (async () => {
        try {
          const heroes = await this.heroesClient.listHeroes();
          const nowIso = new Date().toISOString();
          for (const hero of heroes) {
            const mapped = mapHeroDtoToTaskAccount(hero);
            if (!this.db.isAvailable) {
              const existing =
                this.mem.accounts.get(mapped.id) ??
                Array.from(this.mem.accounts.values()).find(
                  (a) => a.actorId && a.actorId === mapped.actorId,
                );
              if (!existing) {
                this.mem.accounts.set(mapped.id, {
                  ...mapped,
                  createdAt: nowIso,
                  updatedAt: nowIso,
                });
              } else {
                this.mem.accounts.set(existing.id, {
                  ...existing,
                  avatarIcon: existing.avatarIcon || mapped.avatarIcon,
                  avatarImageUrl: existing.avatarImageUrl || mapped.avatarImageUrl,
                  towerElement: existing.towerElement || mapped.towerElement,
                  roleLabel: existing.roleLabel || mapped.roleLabel,
                });
              }
            } else {
              await this.db.query(
                `INSERT INTO task_tracker_accounts
                 (id, handle, display_name, actor_id, profile_id, tower_element, avatar_icon, avatar_image_url, role_label, seasons_stream_slug, seasons_feed_slug)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                 ON CONFLICT (id) DO UPDATE SET
                   avatar_icon = COALESCE(NULLIF(task_tracker_accounts.avatar_icon, ''), EXCLUDED.avatar_icon),
                   avatar_image_url = COALESCE(NULLIF(task_tracker_accounts.avatar_image_url, ''), EXCLUDED.avatar_image_url),
                   tower_element = COALESCE(task_tracker_accounts.tower_element, EXCLUDED.tower_element),
                   role_label = COALESCE(NULLIF(task_tracker_accounts.role_label, ''), EXCLUDED.role_label)`,
                [
                  mapped.id,
                  mapped.handle,
                  mapped.displayName,
                  mapped.actorId,
                  mapped.profileId,
                  mapped.towerElement,
                  mapped.avatarIcon,
                  mapped.avatarImageUrl,
                  mapped.roleLabel,
                  mapped.seasonsStreamSlug,
                  mapped.seasonsFeedSlug,
                ],
              );
            }
          }
          this.lastHeroSyncAt = Date.now();
        } catch (err) {
          this.logger.debug(
            `Heroes SDK sync skipped: ${err instanceof Error ? err.message : String(err)}`,
          );
        } finally {
          this.heroSyncPromise = null;
        }
      })();
    }
    await this.heroSyncPromise;
    return this.readAccountsFromStore();
  }

  private async readAccountsFromStore(): Promise<TaskTrackerAccountView[]> {
    if (!this.db.isAvailable) {
      return Array.from(this.mem.accounts.values()).sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'ru'),
      );
    }
    const res = await this.db.query(`SELECT * FROM task_tracker_accounts ORDER BY display_name ASC`);
    return res.rows.map(mapAccountRow);
  }

  async listAccounts(): Promise<TaskTrackerAccountView[]> {
    if (process.env.LEMON_HEROES_SYNC !== 'false') {
      return this.syncHeroesFromSdk(false);
    }
    return this.readAccountsFromStore();
  }

  async resolveAccount(idOrActorOrHandle: string): Promise<TaskTrackerAccountView> {
    const accounts = await this.listAccounts();
    const key = idOrActorOrHandle.trim().toLowerCase();
    const found = accounts.find(
      (a) =>
        a.id.toLowerCase() === key ||
        a.handle.toLowerCase() === key ||
        (a.actorId && a.actorId.toLowerCase() === key) ||
        (a.profileId && a.profileId.toLowerCase() === key),
    );
    if (!found) {
      throw new NotFoundException(`Task tracker account '${idOrActorOrHandle}' not found`);
    }
    return found;
  }

  async bindAccount(dto: BindAccountDto): Promise<TaskTrackerAccountView> {
    const cleanHandle = toSlug(dto.handle, `user-${Date.now()}`);
    const id = dto.id?.trim() || (dto.actorId ? `acc-task-${dto.actorId.replace(/^actor-/, '')}` : `acc-${cleanHandle}`);
    const seasonsFeedSlug = dto.actorId
      ? `tasks-diary-${toSlug(dto.actorId)}`
      : `tasks-diary-${cleanHandle}`;
    const now = new Date().toISOString();

    let saved: TaskTrackerAccountView;
    if (!this.db.isAvailable) {
      const existing = this.mem.accounts.get(id);
      saved = {
        id,
        handle: cleanHandle,
        displayName: dto.displayName.trim(),
        actorId: dto.actorId?.trim() || existing?.actorId || null,
        profileId: dto.profileId?.trim() || existing?.profileId || null,
        towerElement: dto.towerElement?.trim().toUpperCase() || existing?.towerElement || null,
        avatarIcon: dto.avatarIcon?.trim() || existing?.avatarIcon || null,
        avatarImageUrl: dto.avatarImageUrl?.trim() || existing?.avatarImageUrl || null,
        roleLabel: dto.roleLabel?.trim() || existing?.roleLabel || null,
        seasonsStreamSlug: 'lemon-tasks',
        seasonsFeedSlug,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      this.mem.accounts.set(id, saved);
    } else {
      const res = await this.db.query(
        `INSERT INTO task_tracker_accounts
         (id, handle, display_name, actor_id, profile_id, tower_element, avatar_icon, avatar_image_url, role_label, seasons_stream_slug, seasons_feed_slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'lemon-tasks',$10)
         ON CONFLICT (id) DO UPDATE SET
           handle = EXCLUDED.handle,
           display_name = EXCLUDED.display_name,
           actor_id = COALESCE(EXCLUDED.actor_id, task_tracker_accounts.actor_id),
           profile_id = COALESCE(EXCLUDED.profile_id, task_tracker_accounts.profile_id),
           tower_element = COALESCE(EXCLUDED.tower_element, task_tracker_accounts.tower_element),
           avatar_icon = COALESCE(EXCLUDED.avatar_icon, task_tracker_accounts.avatar_icon),
           avatar_image_url = COALESCE(EXCLUDED.avatar_image_url, task_tracker_accounts.avatar_image_url),
           role_label = COALESCE(EXCLUDED.role_label, task_tracker_accounts.role_label),
           updated_at = NOW()
         RETURNING *`,
        [
          id,
          cleanHandle,
          dto.displayName.trim(),
          dto.actorId?.trim() || null,
          dto.profileId?.trim() || null,
          dto.towerElement?.trim().toUpperCase() || null,
          dto.avatarIcon?.trim() || null,
          dto.avatarImageUrl?.trim() || null,
          dto.roleLabel?.trim() || null,
          seasonsFeedSlug,
        ],
      );
      saved = mapAccountRow(res.rows[0]);
    }

    this.bus.emit('accounts', 'account_bound', { account: saved }, { actorId: saved.actorId });
    return saved;
  }

  async getCharacterDiary(actorOrAccountId: string): Promise<CharacterTaskDiaryView> {
    const account = await this.resolveAccount(actorOrAccountId);
    const allTasks = await this.listTasks();
    const assignedTasks = allTasks.filter((t) =>
      t.performers.some(
        (p) =>
          p.accountId === account.id ||
          (account.actorId && p.actorId === account.actorId),
      ),
    );
    const reportedTasks = allTasks.filter((t) => t.reporterAccountId === account.id);
    const recentComments = await this.listCommentsByAccount(account.id);
    const activity = await this.listActivityForAccount(account.id);

    let todosTotal = 0;
    let todosCompleted = 0;
    for (const t of assignedTasks) {
      todosTotal += t.todoItems.length;
      todosCompleted += t.todoItems.filter((item) => item.completed).length;
    }

    return {
      account,
      assignedTasks,
      reportedTasks,
      recentComments,
      activity,
      stats: {
        assignedTotal: assignedTasks.length,
        assignedOpen: assignedTasks.filter((t) => t.status === 'BACKLOG' || t.status === 'TODO').length,
        assignedInProgress: assignedTasks.filter(
          (t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW',
        ).length,
        assignedDone: assignedTasks.filter((t) => t.status === 'DONE').length,
        todosTotal,
        todosCompleted,
        commentsCount: recentComments.length,
      },
    };
  }

  /* -------------------------------------------------------------------------- */
  /* Boards                                                                     */
  /* -------------------------------------------------------------------------- */

  async listBoards(towerElement?: string): Promise<TaskBoardView[]> {
    const normalizedFilter = towerElement?.trim()
      ? normalizeTowerElement(towerElement) ?? towerElement.trim().toUpperCase()
      : null;

    let boards: TaskBoardView[];
    if (!this.db.isAvailable) {
      const counts = new Map<string, number>();
      for (const t of this.mem.tasks.values()) {
        counts.set(t.boardId, (counts.get(t.boardId) ?? 0) + 1);
      }
      boards = Array.from(this.mem.boards.values()).map((b) => ({
        ...b,
        tasksCount: counts.get(b.id) ?? 0,
      }));
    } else {
      const [boardsRes, countsRes] = await Promise.all([
        this.db.query(`SELECT * FROM task_boards ORDER BY created_at ASC`),
        this.db.query<{ board_id: string; cnt: string }>(
          `SELECT board_id, COUNT(*)::text AS cnt FROM tasks GROUP BY board_id`,
        ),
      ]);
      const counts = new Map<string, number>();
      for (const row of countsRes.rows) {
        counts.set(row.board_id, Number(row.cnt));
      }
      boards = boardsRes.rows.map((r) => mapBoardRow(r, counts.get(r.id) ?? 0));
    }

    if (!normalizedFilter) return boards;
    return boards.filter((b) => (b.towerElement || '').toUpperCase() === normalizedFilter);
  }

  async getBoardByTower(towerElement: string): Promise<BoardWorkspaceView> {
    const normalized = normalizeTowerElement(towerElement) ?? towerElement.trim().toUpperCase();
    const boards = await this.listBoards();
    const expectedId =
      normalized in TOWER_BOARD_IDS
        ? TOWER_BOARD_IDS[normalized as keyof typeof TOWER_BOARD_IDS]
        : null;
    const board =
      boards.find((b) => (b.towerElement || '').toUpperCase() === normalized) ??
      (expectedId ? boards.find((b) => b.id === expectedId) : undefined);
    if (!board) {
      throw new NotFoundException(`Board for tower '${towerElement}' not found`);
    }
    return this.getBoardWorkspace(board.id);
  }

  private async ensureTowerBoards(): Promise<string[]> {
    const existing = await this.listBoards();
    const existingIds = new Set(existing.map((b) => b.id));
    const ensured: string[] = [];
    const now = new Date().toISOString();

    for (const b of TOWER_BOARDS_SEED) {
      if (existingIds.has(b.id)) continue;
      if (!this.db.isAvailable) {
        this.mem.boards.set(b.id, {
          ...b,
          columns: b.columns.map((c) => ({ ...c })),
          tasksCount: 0,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await this.db.query(
          `INSERT INTO task_boards
           (id, slug, title, description, key_prefix, columns, tower_element, seasons_stream_slug, seasons_feed_slug, default_flow_id, timeline_board_id)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO NOTHING`,
          [
            b.id,
            b.slug,
            b.title,
            b.description,
            b.keyPrefix,
            JSON.stringify(b.columns),
            b.towerElement,
            b.seasonsStreamSlug,
            b.seasonsFeedSlug,
            b.defaultFlowId,
            b.timelineBoardId,
          ],
        );
      }
      ensured.push(b.id);
    }

    return ensured;
  }

  async migrateSpaceTasks(input?: {
    economyApiUrl?: string;
    tasks?: ExternalSpaceTaskInput[];
    sourceUrl?: string;
  }): Promise<EconomyTasksMigrationReport> {
    const boardsEnsured = await this.ensureTowerBoards();
    const resolvedBase = (
      input?.economyApiUrl ||
      process.env.LEMON_ECONOMY_API_URL ||
      'http://127.0.0.1:3020/api'
    ).replace(/\/+$/, '');
    const sourceUrl = input?.sourceUrl || `${resolvedBase}/space/tasks`;

    let sourceTasks: ExternalSpaceTaskInput[];
    if (Array.isArray(input?.tasks)) {
      sourceTasks = input.tasks;
    } else {
      const res = await fetch(`${resolvedBase}/space/tasks`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new BadRequestException(
          `Failed to fetch Lemon Economy space tasks from ${resolvedBase}/space/tasks (${res.status})`,
        );
      }
      sourceTasks = (await res.json()) as ExternalSpaceTaskInput[];
    }

    const [boards, accounts, existingTasks] = await Promise.all([
      this.listBoards(),
      this.readAccountsFromStore(),
      this.listTasks(),
    ]);
    const boardsById = new Map(boards.map((b) => [b.id, b]));
    const accountsByActorOrId = new Map<string, TaskTrackerAccountView>();
    for (const acc of accounts) {
      accountsByActorOrId.set(acc.id.toLowerCase(), acc);
      if (acc.actorId) accountsByActorOrId.set(acc.actorId.toLowerCase(), acc);
    }

    const existingIds = new Set(existingTasks.map((t) => t.id));
    const existingBountyTags = new Set<string>();
    const maxKeyByBoard = new Map<string, number>();
    const countByBoard = new Map<string, number>();
    for (const t of existingTasks) {
      countByBoard.set(t.boardId, (countByBoard.get(t.boardId) ?? 0) + 1);
      for (const tag of t.tags) {
        if (tag.startsWith('bounty:')) existingBountyTags.add(tag.slice('bounty:'.length));
      }
      const board = boardsById.get(t.boardId);
      const prefix = board?.keyPrefix || 'LT';
      const match = new RegExp(`^${prefix}-(\\d+)$`, 'i').exec(t.key);
      if (match) {
        const n = Number(match[1]);
        if (Number.isFinite(n) && n > (maxKeyByBoard.get(t.boardId) ?? 0)) {
          maxKeyByBoard.set(t.boardId, n);
        }
      }
    }

    let tasksMigrated = 0;
    let tasksSkipped = 0;
    const now = new Date().toISOString();

    for (const rawTask of sourceTasks) {
      const cleanId = String(rawTask?.id || '').trim();
      if (!cleanId || !rawTask?.title) continue;
      if (existingIds.has(cleanId) || existingBountyTags.has(cleanId)) {
        tasksSkipped += 1;
        continue;
      }

      const targetBoardId = resolveBoardIdForTower(rawTask.towerElement);
      const nextKeyNum = (maxKeyByBoard.get(targetBoardId) ?? 0) + 1;
      maxKeyByBoard.set(targetBoardId, nextKeyNum);
      const position = countByBoard.get(targetBoardId) ?? 0;
      countByBoard.set(targetBoardId, position + 1);

      const draft = buildMigratedSpaceTaskDraft(
        rawTask,
        boardsById,
        accountsByActorOrId,
        nextKeyNum,
      );

      if (!this.db.isAvailable) {
        this.mem.tasks.set(draft.id, {
          id: draft.id,
          boardId: draft.boardId,
          key: draft.key,
          title: draft.title,
          description: draft.description,
          status: draft.status,
          priority: draft.priority,
          taskKind: draft.taskKind,
          reporterAccountId: draft.reporterAccountId,
          todoItems: draft.todoItems,
          tags: draft.tags,
          mediaAttachments: [],
          lemonCoreFlowId: null,
          lemonCoreFlowType: null,
          lemonCoreFlowStatus: null,
          seasonsNoteId: null,
          seasonsFeedSlug: draft.seasonsFeedSlug,
          timelineBoardId: draft.timelineBoardId,
          timelineNoteId: null,
          towerElement: draft.towerElement,
          dueDate: null,
          position,
          createdAt: now,
          updatedAt: now,
          completedAt: draft.status === 'DONE' ? now : null,
        });
        this.mem.performers.set(
          draft.id,
          draft.performers.map((p) => ({
            accountId: p.accountId,
            role: p.role,
            assignedAt: now,
          })),
        );
      } else {
        await this.db.withTransaction(async (client) => {
          await client.query(
            `INSERT INTO tasks
             (id, board_id, task_key, title, description, status, priority, task_kind, reporter_account_id, todo_items, tags, seasons_feed_slug, timeline_board_id, tower_element, position, completed_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14,$15,$16)
             ON CONFLICT (id) DO NOTHING`,
            [
              draft.id,
              draft.boardId,
              draft.key,
              draft.title,
              draft.description,
              draft.status,
              draft.priority,
              draft.taskKind,
              draft.reporterAccountId,
              JSON.stringify(draft.todoItems),
              JSON.stringify(draft.tags),
              draft.seasonsFeedSlug,
              draft.timelineBoardId,
              draft.towerElement,
              position,
              draft.status === 'DONE' ? now : null,
            ],
          );
          for (const p of draft.performers) {
            await client.query(
              `INSERT INTO task_performers (task_id, account_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
              [draft.id, p.accountId, p.role],
            );
          }
        });
      }

      existingIds.add(draft.id);
      existingBountyTags.add(cleanId);
      tasksMigrated += 1;
    }

    if (tasksMigrated > 0 && sourceUrl !== 'seed://space-bounties') {
      this.bus.emit('tasks', 'economy_tasks_migrated', {
        tasksMigrated,
        tasksSkipped,
        boardsEnsured,
      });
    }

    return {
      sourceUrl,
      boardsEnsured,
      tasksScanned: sourceTasks.length,
      tasksMigrated,
      tasksSkipped,
      boardMapping: { ...TOWER_BOARD_IDS },
    };
  }

  async getBoardWorkspace(boardIdOrSlug: string): Promise<BoardWorkspaceView> {
    const boards = await this.listBoards();
    const key = boardIdOrSlug.trim().toLowerCase();
    const board = boards.find((b) => b.id.toLowerCase() === key || b.slug.toLowerCase() === key);
    if (!board) throw new NotFoundException(`Board '${boardIdOrSlug}' not found`);
    const [tasks, accounts] = await Promise.all([
      this.listTasks({ boardId: board.id }),
      this.listAccounts(),
    ]);
    return { board, tasks, accounts };
  }

  async createBoard(dto: CreateBoardDto): Promise<TaskBoardView> {
    const slug = toSlug(dto.slug || dto.title, `board-${Date.now()}`);
    const id = `board-${slug}`;
    const keyPrefix =
      (dto.keyPrefix?.trim() || slug.replace(/[^a-z0-9]/gi, '').slice(0, 3) || 'LT').toUpperCase();
    const columns =
      dto.columns && dto.columns.length > 0
        ? dto.columns.map((c, idx) => ({
            id: c.id.trim().toUpperCase(),
            title: c.title.trim(),
            color: c.color || 'slate',
            order: c.order ?? idx,
          }))
        : DEFAULT_BOARD_COLUMNS;
    const seasonsStreamSlug = dto.seasonsStreamSlug?.trim() || 'lemon-tasks';
    const seasonsFeedSlug = dto.seasonsFeedSlug?.trim() || `tasks-board-${slug}`;
    const now = new Date().toISOString();

    const normalizedTower = dto.towerElement?.trim()
      ? normalizeTowerElement(dto.towerElement) ?? dto.towerElement.trim().toUpperCase()
      : null;

    let created: TaskBoardView;
    if (!this.db.isAvailable) {
      if (this.mem.boards.has(id)) {
        throw new BadRequestException(`Board '${slug}' already exists`);
      }
      created = {
        id,
        slug,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        keyPrefix,
        columns,
        towerElement: normalizedTower,
        seasonsStreamSlug,
        seasonsFeedSlug,
        defaultFlowId: dto.defaultFlowId?.trim() || null,
        timelineBoardId: dto.timelineBoardId?.trim() || null,
        tasksCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      this.mem.boards.set(id, created);
    } else {
      const res = await this.db.query(
        `INSERT INTO task_boards
         (id, slug, title, description, key_prefix, columns, tower_element, seasons_stream_slug, seasons_feed_slug, default_flow_id, timeline_board_id)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          id,
          slug,
          dto.title.trim(),
          dto.description?.trim() || null,
          keyPrefix,
          JSON.stringify(columns),
          normalizedTower,
          seasonsStreamSlug,
          seasonsFeedSlug,
          dto.defaultFlowId?.trim() || null,
          dto.timelineBoardId?.trim() || null,
        ],
      );
      created = mapBoardRow(res.rows[0], 0);
    }

    this.bus.emit('tasks', 'board_created', { board: created }, { boardId: created.id });
    return created;
  }

  private normalizeBoardColumns(raw: NonNullable<UpdateBoardDto['columns']>): TaskBoardColumn[] {
    const allowedColors = new Set(['slate', 'sky', 'amber', 'indigo', 'emerald', 'rose']);
    const seen = new Set<string>();
    const normalized: TaskBoardColumn[] = [];
    for (let idx = 0; idx < raw.length; idx++) {
      const col = raw[idx];
      const title = col.title?.trim();
      if (!title) continue;
      let baseId = (col.id || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!baseId) {
        baseId = `LIST_${idx + 1}`;
      }
      let candidateId = baseId;
      let suffix = 2;
      while (seen.has(candidateId)) {
        candidateId = `${baseId}_${suffix++}`;
      }
      seen.add(candidateId);
      const color = col.color && allowedColors.has(col.color) ? col.color : 'slate';
      normalized.push({
        id: candidateId,
        title,
        color,
        order: normalized.length,
      });
    }
    if (normalized.length === 0) {
      throw new BadRequestException('Board must contain at least one tasklist column');
    }
    return normalized;
  }

  async updateBoard(boardIdOrSlug: string, dto: UpdateBoardDto): Promise<TaskBoardView> {
    const boards = await this.listBoards();
    const key = boardIdOrSlug.trim().toLowerCase();
    const existing = boards.find((b) => b.id.toLowerCase() === key || b.slug.toLowerCase() === key);
    if (!existing) throw new NotFoundException(`Board '${boardIdOrSlug}' not found`);

    const nextTitle = dto.title !== undefined ? dto.title.trim() || existing.title : existing.title;
    const nextDescription =
      dto.description !== undefined ? dto.description.trim() || null : existing.description;
    const nextColumns =
      dto.columns !== undefined ? this.normalizeBoardColumns(dto.columns) : existing.columns;
    const nextTower =
      dto.towerElement !== undefined
        ? dto.towerElement.trim().toUpperCase() || null
        : existing.towerElement;
    const nextDefaultFlow =
      dto.defaultFlowId !== undefined ? dto.defaultFlowId.trim() || null : existing.defaultFlowId;
    const nextTimelineBoard =
      dto.timelineBoardId !== undefined
        ? dto.timelineBoardId.trim() || null
        : existing.timelineBoardId;
    const validColumnIds = new Set(nextColumns.map((c) => c.id));
    const fallbackStatus = nextColumns[0].id;
    const now = new Date().toISOString();

    let updated: TaskBoardView;
    if (!this.db.isAvailable) {
      updated = {
        ...existing,
        title: nextTitle,
        description: nextDescription,
        columns: nextColumns,
        towerElement: nextTower,
        defaultFlowId: nextDefaultFlow,
        timelineBoardId: nextTimelineBoard,
        updatedAt: now,
      };
      this.mem.boards.set(existing.id, updated);

      if (dto.columns !== undefined) {
        for (const [taskId, task] of this.mem.tasks.entries()) {
          if (task.boardId === existing.id && !validColumnIds.has(task.status)) {
            this.mem.tasks.set(taskId, { ...task, status: fallbackStatus, updatedAt: now });
          }
        }
      }
    } else {
      const res = await this.db.query(
        `UPDATE task_boards
         SET title = $2,
             description = $3,
             columns = $4::jsonb,
             tower_element = $5,
             default_flow_id = $6,
             timeline_board_id = $7,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          existing.id,
          nextTitle,
          nextDescription,
          JSON.stringify(nextColumns),
          nextTower,
          nextDefaultFlow,
          nextTimelineBoard,
        ],
      );
      if (dto.columns !== undefined) {
        const keepIds = Array.from(validColumnIds);
        await this.db.query(
          `UPDATE tasks
           SET status = $2, updated_at = NOW()
           WHERE board_id = $1 AND NOT (status = ANY($3::text[]))`,
          [existing.id, fallbackStatus, keepIds],
        );
      }
      updated = mapBoardRow(res.rows[0], existing.tasksCount);
    }

    this.bus.emit('tasks', 'board_updated', { board: updated }, { boardId: updated.id });
    return updated;
  }

  /* -------------------------------------------------------------------------- */
  /* Tasks CRUD, Performers, Links, Todos                                       */
  /* -------------------------------------------------------------------------- */

  async listTasks(filter?: {
    boardId?: string;
    status?: string;
    performerActorId?: string;
    towerElement?: string;
    search?: string;
  }): Promise<TaskView[]> {
    const accounts = await this.listAccounts();
    const accountById = new Map(accounts.map((a) => [a.id, a]));

    let baseTasks: Array<Omit<TaskView, 'performers' | 'links' | 'commentsCount'>>;
    let performersMap: Map<string, TaskPerformerView[]>;
    let linksList: Array<{ id: string; sourceTaskId: string; targetTaskId: string; linkType: TaskLinkType; note: string | null; createdAt: string }>;
    let commentCounts: Map<string, number>;

    if (!this.db.isAvailable) {
      baseTasks = Array.from(this.mem.tasks.values()).sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return b.createdAt.localeCompare(a.createdAt);
      });
      performersMap = new Map();
      for (const [taskId, list] of this.mem.performers.entries()) {
        performersMap.set(
          taskId,
          list.map((p) => resolvePerformerView(accountById.get(p.accountId), p.accountId, p.role, p.assignedAt)),
        );
      }
      linksList = Array.from(this.mem.links.values());
      commentCounts = new Map();
      for (const c of this.mem.comments.values()) {
        commentCounts.set(c.taskId, (commentCounts.get(c.taskId) ?? 0) + 1);
      }
    } else {
      const [tasksRes, perfRes, linksRes, cmtRes] = await Promise.all([
        this.db.query(`SELECT * FROM tasks ORDER BY position ASC, created_at DESC`),
        this.db.query(`SELECT * FROM task_performers ORDER BY assigned_at ASC`),
        this.db.query(`SELECT * FROM task_links ORDER BY created_at ASC`),
        this.db.query<{ task_id: string; cnt: string }>(
          `SELECT task_id, COUNT(*)::text AS cnt FROM task_comments GROUP BY task_id`,
        ),
      ]);

      baseTasks = tasksRes.rows.map((r) => ({
        id: r.id,
        boardId: r.board_id,
        key: r.task_key,
        title: r.title,
        description: r.description ?? null,
        status: r.status,
        priority: r.priority as TaskPriority,
        taskKind: r.task_kind,
        reporterAccountId: r.reporter_account_id ?? null,
        todoItems: Array.isArray(r.todo_items) ? r.todo_items : [],
        tags: Array.isArray(r.tags) ? r.tags : [],
        mediaAttachments: Array.isArray(r.media_attachments) ? r.media_attachments : [],
        lemonCoreFlowId: r.lemon_core_flow_id ?? null,
        lemonCoreFlowType: r.lemon_core_flow_type ?? null,
        lemonCoreFlowStatus: r.lemon_core_flow_status ?? null,
        seasonsNoteId: r.seasons_note_id ?? null,
        seasonsFeedSlug: r.seasons_feed_slug ?? null,
        timelineBoardId: r.timeline_board_id ?? null,
        timelineNoteId: r.timeline_note_id ?? null,
        towerElement: r.tower_element ?? null,
        dueDate: r.due_date ? new Date(r.due_date).toISOString() : null,
        position: Number(r.position ?? 0),
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
        completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      }));

      performersMap = new Map();
      for (const row of perfRes.rows) {
        const list = performersMap.get(row.task_id) ?? [];
        list.push(
          resolvePerformerView(
            accountById.get(row.account_id),
            row.account_id,
            row.role as TaskPerformerRole,
            new Date(row.assigned_at).toISOString(),
          ),
        );
        performersMap.set(row.task_id, list);
      }

      linksList = linksRes.rows.map((r) => ({
        id: r.id,
        sourceTaskId: r.source_task_id,
        targetTaskId: r.target_task_id,
        linkType: r.link_type as TaskLinkType,
        note: r.note ?? null,
        createdAt: new Date(r.created_at).toISOString(),
      }));

      commentCounts = new Map();
      for (const row of cmtRes.rows) {
        commentCounts.set(row.task_id, Number(row.cnt));
      }
    }

    const byId = new Map(baseTasks.map((t) => [t.id, t]));
    const hydrated: TaskView[] = baseTasks.map((t) => {
      const links = linksList
        .filter((l) => l.sourceTaskId === t.id || l.targetTaskId === t.id)
        .map((l) => mapLinkRowForTask(t.id, l, byId));
      return {
        ...t,
        performers: performersMap.get(t.id) ?? [],
        links,
        commentsCount: commentCounts.get(t.id) ?? 0,
      };
    });

    const search = filter?.search?.trim().toLowerCase();
    const towerFilter = filter?.towerElement?.trim()
      ? normalizeTowerElement(filter.towerElement) ?? filter.towerElement.trim().toUpperCase()
      : null;
    return hydrated.filter((t) => {
      if (filter?.boardId && t.boardId !== filter.boardId) return false;
      if (filter?.status && t.status !== filter.status) return false;
      if (towerFilter && (t.towerElement || '').toUpperCase() !== towerFilter) return false;
      if (
        filter?.performerActorId &&
        !t.performers.some(
          (p) => p.actorId === filter.performerActorId || p.accountId === filter.performerActorId,
        )
      ) {
        return false;
      }
      if (search) {
        const hay = `${t.key} ${t.title} ${t.description ?? ''} ${t.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  async getTask(taskIdOrKey: string): Promise<TaskDetailView> {
    const tasks = await this.listTasks();
    const key = taskIdOrKey.trim().toLowerCase();
    const task = tasks.find((t) => t.id.toLowerCase() === key || t.key.toLowerCase() === key);
    if (!task) throw new NotFoundException(`Task '${taskIdOrKey}' not found`);

    const comments = await this.listCommentsForTask(task.id);
    return {
      ...task,
      comments,
      commentThreads: buildCommentForest(comments, 'TOP'),
    };
  }

  async createTask(dto: CreateTaskDto): Promise<TaskDetailView> {
    const boards = await this.listBoards();
    const board = boards.find((b) => b.id === dto.boardId || b.slug === dto.boardId);
    if (!board) throw new NotFoundException(`Board '${dto.boardId}' not found`);

    const existingOnBoard = (await this.listTasks({ boardId: board.id })).length;
    const prefix = board.keyPrefix || 'LT';
    const nextNum = await this.computeNextKeyNumber(board.id, prefix);
    const taskKey = `${prefix}-${nextNum}`;
    const id = `task-${toSlug(taskKey)}-${crypto.randomUUID().slice(0, 6)}`;
    const now = new Date().toISOString();

    const status = (dto.status || board.columns[0]?.id || 'TODO').toUpperCase();
    const todoItems = normalizeTodoItems(dto.todoItems);
    const mediaAttachments = normalizeMediaAttachments(dto.mediaAttachments);
    const tags = Array.from(new Set((dto.tags ?? []).map((t) => t.trim()).filter(Boolean)));
    const resolvedPerformers = await this.resolvePerformerInputs(dto.performers ?? []);

    if (!this.db.isAvailable) {
      this.mem.tasks.set(id, {
        id,
        boardId: board.id,
        key: taskKey,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        status,
        priority: dto.priority ?? 'MEDIUM',
        taskKind: dto.taskKind ?? 'TASK',
        reporterAccountId: dto.reporterAccountId ?? null,
        todoItems,
        tags,
        mediaAttachments,
        lemonCoreFlowId: dto.lemonCoreFlowId ?? board.defaultFlowId ?? null,
        lemonCoreFlowType: null,
        lemonCoreFlowStatus: null,
        seasonsNoteId: null,
        seasonsFeedSlug: board.seasonsFeedSlug,
        timelineBoardId: board.timelineBoardId ?? null,
        timelineNoteId: null,
        towerElement: dto.towerElement ?? board.towerElement ?? null,
        dueDate: dto.dueDate ?? null,
        position: existingOnBoard,
        createdAt: now,
        updatedAt: now,
        completedAt: status === 'DONE' ? now : null,
      });
      this.mem.performers.set(
        id,
        resolvedPerformers.map((p) => ({ accountId: p.accountId, role: p.role, assignedAt: now })),
      );
    } else {
      await this.db.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO tasks
           (id, board_id, task_key, title, description, status, priority, task_kind, reporter_account_id, todo_items, tags, media_attachments, lemon_core_flow_id, seasons_feed_slug, timeline_board_id, tower_element, due_date, position, completed_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14,$15,$16,$17,$18,$19)`,
          [
            id,
            board.id,
            taskKey,
            dto.title.trim(),
            dto.description?.trim() || null,
            status,
            dto.priority ?? 'MEDIUM',
            dto.taskKind ?? 'TASK',
            dto.reporterAccountId ?? null,
            JSON.stringify(todoItems),
            JSON.stringify(tags),
            JSON.stringify(mediaAttachments),
            dto.lemonCoreFlowId ?? board.defaultFlowId ?? null,
            board.seasonsFeedSlug,
            board.timelineBoardId ?? null,
            dto.towerElement ?? board.towerElement ?? null,
            dto.dueDate ?? null,
            existingOnBoard,
            status === 'DONE' ? now : null,
          ],
        );
        for (const p of resolvedPerformers) {
          await client.query(
            `INSERT INTO task_performers (task_id, account_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
            [id, p.accountId, p.role],
          );
        }
      });
    }

    await this.recordActivity({
      taskId: id,
      boardId: board.id,
      actorAccountId: dto.reporterAccountId ?? resolvedPerformers[0]?.accountId ?? null,
      eventType: 'TASK_CREATED',
      summary: `Создана задача ${taskKey}: ${dto.title.trim()}`,
      payload: { status, priority: dto.priority ?? 'MEDIUM' },
    });

    const created = await this.getTask(id);
    this.bus.emit('tasks', 'task_created', { task: created }, { boardId: board.id, taskId: id });
    return created;
  }

  async updateTask(taskId: string, dto: UpdateTaskDto): Promise<TaskDetailView> {
    const current = await this.getTask(taskId);
    const nextStatus = dto.status ? dto.status.toUpperCase() : current.status;
    const now = new Date().toISOString();
    const completedAt =
      nextStatus === 'DONE' ? current.completedAt || now : dto.status ? null : current.completedAt;

    const nextTodos =
      dto.todoItems !== undefined ? normalizeTodoItems(dto.todoItems) : current.todoItems;
    const nextMedia =
      dto.mediaAttachments !== undefined
        ? normalizeMediaAttachments(dto.mediaAttachments)
        : current.mediaAttachments;
    const nextTags =
      dto.tags !== undefined
        ? Array.from(new Set(dto.tags.map((t) => t.trim()).filter(Boolean)))
        : current.tags;

    if (!this.db.isAvailable) {
      const stored = this.mem.tasks.get(current.id)!;
      this.mem.tasks.set(current.id, {
        ...stored,
        title: dto.title !== undefined ? dto.title.trim() : stored.title,
        description: dto.description !== undefined ? dto.description : stored.description,
        status: nextStatus,
        priority: dto.priority ?? stored.priority,
        taskKind: dto.taskKind ?? stored.taskKind,
        todoItems: nextTodos,
        tags: nextTags,
        mediaAttachments: nextMedia,
        lemonCoreFlowId: dto.lemonCoreFlowId !== undefined ? dto.lemonCoreFlowId : stored.lemonCoreFlowId,
        lemonCoreFlowType: dto.lemonCoreFlowType !== undefined ? dto.lemonCoreFlowType : stored.lemonCoreFlowType,
        lemonCoreFlowStatus:
          dto.lemonCoreFlowStatus !== undefined ? dto.lemonCoreFlowStatus : stored.lemonCoreFlowStatus,
        towerElement: dto.towerElement !== undefined ? dto.towerElement : stored.towerElement,
        dueDate: dto.dueDate !== undefined ? dto.dueDate : stored.dueDate,
        position: dto.position !== undefined ? dto.position : stored.position,
        completedAt,
        updatedAt: now,
      });
    } else {
      await this.db.query(
        `UPDATE tasks SET
           title = COALESCE($2, title),
           description = COALESCE($3, description),
           status = $4,
           priority = COALESCE($5, priority),
           task_kind = COALESCE($6, task_kind),
           todo_items = $7::jsonb,
           tags = $8::jsonb,
           media_attachments = $9::jsonb,
           lemon_core_flow_id = COALESCE($10, lemon_core_flow_id),
           lemon_core_flow_type = COALESCE($11, lemon_core_flow_type),
           lemon_core_flow_status = COALESCE($12, lemon_core_flow_status),
           tower_element = COALESCE($13, tower_element),
           due_date = COALESCE($14::timestamptz, due_date),
           position = COALESCE($15, position),
           completed_at = $16::timestamptz,
           updated_at = NOW()
         WHERE id = $1`,
        [
          current.id,
          dto.title !== undefined ? dto.title.trim() : null,
          dto.description !== undefined ? dto.description : null,
          nextStatus,
          dto.priority ?? null,
          dto.taskKind ?? null,
          JSON.stringify(nextTodos),
          JSON.stringify(nextTags),
          JSON.stringify(nextMedia),
          dto.lemonCoreFlowId ?? null,
          dto.lemonCoreFlowType ?? null,
          dto.lemonCoreFlowStatus ?? null,
          dto.towerElement ?? null,
          dto.dueDate ?? null,
          dto.position ?? null,
          completedAt,
        ],
      );
    }

    if (nextStatus !== current.status) {
      await this.recordActivity({
        taskId: current.id,
        boardId: current.boardId,
        actorAccountId: current.performers[0]?.accountId ?? null,
        eventType: 'TASK_MOVED',
        summary: `${current.key}: статус ${current.status} → ${nextStatus}`,
        payload: { from: current.status, to: nextStatus },
      });
    }

    const updated = await this.getTask(current.id);
    this.bus.emit(
      'tasks',
      nextStatus !== current.status ? 'task_moved' : 'task_updated',
      { task: updated },
      { boardId: updated.boardId, taskId: updated.id },
    );
    return updated;
  }

  async reorderBoardTasks(
    boardIdOrSlug: string,
    dto: ReorderTasksDto,
  ): Promise<{ updatedCount: number }> {
    const boards = await this.listBoards();
    const key = boardIdOrSlug.trim().toLowerCase();
    const board = boards.find((b) => b.id.toLowerCase() === key || b.slug.toLowerCase() === key);
    if (!board) throw new NotFoundException(`Board '${boardIdOrSlug}' not found`);

    const items = dto.items ?? [];
    if (items.length === 0) return { updatedCount: 0 };

    const now = new Date().toISOString();
    const movedEvents: Array<{ taskId: string; key: string; from: string; to: string }> = [];

    if (!this.db.isAvailable) {
      for (const item of items) {
        const stored = this.mem.tasks.get(item.id);
        if (!stored || stored.boardId !== board.id) continue;
        const nextStatus = item.status.trim().toUpperCase();
        const completedAt =
          nextStatus === 'DONE'
            ? stored.completedAt || now
            : nextStatus !== stored.status
              ? null
              : stored.completedAt;
        if (nextStatus !== stored.status) {
          movedEvents.push({
            taskId: stored.id,
            key: stored.key,
            from: stored.status,
            to: nextStatus,
          });
        }
        this.mem.tasks.set(stored.id, {
          ...stored,
          status: nextStatus,
          position: item.position,
          completedAt,
          updatedAt: now,
        });
      }
    } else {
      await this.db.withTransaction(async (client) => {
        for (const item of items) {
          const nextStatus = item.status.trim().toUpperCase();
          const curRes = await client.query<{ id: string; task_key: string; status: string; completed_at: string | null }>(
            `SELECT id, task_key, status, completed_at FROM tasks WHERE id = $1 AND board_id = $2`,
            [item.id, board.id],
          );
          if (curRes.rows.length === 0) continue;
          const cur = curRes.rows[0];
          const completedAt =
            nextStatus === 'DONE'
              ? cur.completed_at || now
              : nextStatus !== cur.status
                ? null
                : cur.completed_at;
          if (nextStatus !== cur.status) {
            movedEvents.push({
              taskId: cur.id,
              key: cur.task_key,
              from: cur.status,
              to: nextStatus,
            });
          }
          await client.query(
            `UPDATE tasks
             SET status = $2, position = $3, completed_at = $4::timestamptz, updated_at = NOW()
             WHERE id = $1 AND board_id = $5`,
            [item.id, nextStatus, item.position, completedAt, board.id],
          );
        }
      });
    }

    for (const mv of movedEvents) {
      await this.recordActivity({
        taskId: mv.taskId,
        boardId: board.id,
        actorAccountId: null,
        eventType: 'TASK_MOVED',
        summary: `${mv.key}: статус ${mv.from} → ${mv.to}`,
        payload: { from: mv.from, to: mv.to },
      });
    }

    this.bus.emit(
      'tasks',
      'task_moved',
      { boardId: board.id, updatedCount: items.length },
      { boardId: board.id },
    );

    return { updatedCount: items.length };
  }

  async deleteTask(taskId: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.getTask(taskId);
    if (!this.db.isAvailable) {
      this.mem.tasks.delete(existing.id);
      this.mem.performers.delete(existing.id);
      for (const [lid, l] of this.mem.links.entries()) {
        if (l.sourceTaskId === existing.id || l.targetTaskId === existing.id) {
          this.mem.links.delete(lid);
        }
      }
      for (const [cid, c] of this.mem.comments.entries()) {
        if (c.taskId === existing.id) {
          this.mem.comments.delete(cid);
        }
      }
    } else {
      await this.db.query(`DELETE FROM tasks WHERE id = $1`, [existing.id]);
    }

    this.bus.emit('tasks', 'task_deleted', { id: existing.id, key: existing.key }, { boardId: existing.boardId, taskId: existing.id });
    return { deleted: true, id: existing.id };
  }

  async assignPerformer(
    taskId: string,
    input: { accountId?: string; actorId?: string; role?: TaskPerformerRole },
  ): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const ref = input.accountId || input.actorId;
    if (!ref) throw new BadRequestException('accountId or actorId is required');
    const account = await this.resolveAccount(ref);
    const role: TaskPerformerRole = input.role ?? 'PERFORMER';
    const now = new Date().toISOString();

    if (!this.db.isAvailable) {
      const list = this.mem.performers.get(task.id) ?? [];
      const next = list.filter((p) => p.accountId !== account.id);
      next.push({ accountId: account.id, role, assignedAt: now });
      this.mem.performers.set(task.id, next);
    } else {
      await this.db.query(
        `INSERT INTO task_performers (task_id, account_id, role)
         VALUES ($1,$2,$3)
         ON CONFLICT (task_id, account_id) DO UPDATE SET role = EXCLUDED.role`,
        [task.id, account.id, role],
      );
    }

    await this.recordActivity({
      taskId: task.id,
      boardId: task.boardId,
      actorAccountId: account.id,
      eventType: 'PERFORMER_ASSIGNED',
      summary: `${account.displayName} назначен(а) на ${task.key} (${role})`,
      payload: { role, actorId: account.actorId },
    });

    const updated = await this.getTask(task.id);
    this.bus.emit(
      'tasks',
      'performer_assigned',
      { task: updated, account },
      { boardId: updated.boardId, taskId: updated.id, actorId: account.actorId },
    );
    return updated;
  }

  async removePerformer(taskId: string, accountOrActorId: string): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const account = await this.resolveAccount(accountOrActorId);
    if (!this.db.isAvailable) {
      const list = this.mem.performers.get(task.id) ?? [];
      this.mem.performers.set(
        task.id,
        list.filter((p) => p.accountId !== account.id),
      );
    } else {
      await this.db.query(`DELETE FROM task_performers WHERE task_id = $1 AND account_id = $2`, [
        task.id,
        account.id,
      ]);
    }
    const updated = await this.getTask(task.id);
    this.bus.emit('tasks', 'performer_removed', { task: updated, accountId: account.id }, { boardId: updated.boardId, taskId: updated.id });
    return updated;
  }

  async toggleTodoItem(taskId: string, todoId: string, completedBy?: string): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const now = new Date().toISOString();
    let found = false;
    const nextTodos = task.todoItems.map((item) => {
      if (item.id !== todoId) return item;
      found = true;
      const nextDone = !item.completed;
      return {
        ...item,
        completed: nextDone,
        completedBy: nextDone ? completedBy || 'manual' : null,
        completedAt: nextDone ? now : null,
      };
    });
    if (!found) throw new NotFoundException(`Todo item '${todoId}' not found on task ${task.key}`);
    return this.updateTask(task.id, { todoItems: nextTodos });
  }

  /* -------------------------------------------------------------------------- */
  /* Task Links (Attach Other Tasks)                                            */
  /* -------------------------------------------------------------------------- */

  async linkTasks(taskId: string, dto: CreateTaskLinkDto): Promise<TaskLinkView> {
    const source = await this.getTask(taskId);
    const target = await this.getTask(dto.targetTaskId);
    if (source.id === target.id) {
      throw new BadRequestException('Cannot link a task to itself');
    }

    const id = `link-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (!this.db.isAvailable) {
      for (const existing of this.mem.links.values()) {
        if (
          existing.sourceTaskId === source.id &&
          existing.targetTaskId === target.id &&
          existing.linkType === dto.linkType
        ) {
          throw new BadRequestException('Task link already exists');
        }
      }
      this.mem.links.set(id, {
        id,
        sourceTaskId: source.id,
        targetTaskId: target.id,
        linkType: dto.linkType,
        note: dto.note?.trim() || null,
        createdAt: now,
      });
    } else {
      await this.db.query(
        `INSERT INTO task_links (id, source_task_id, target_task_id, link_type, note)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (source_task_id, target_task_id, link_type) DO UPDATE SET note = EXCLUDED.note`,
        [id, source.id, target.id, dto.linkType, dto.note?.trim() || null],
      );
    }

    const view: TaskLinkView = {
      id,
      sourceTaskId: source.id,
      targetTaskId: target.id,
      linkType: dto.linkType,
      direction: 'OUTGOING',
      note: dto.note?.trim() || null,
      peerTask: {
        id: target.id,
        boardId: target.boardId,
        key: target.key,
        title: target.title,
        status: target.status,
        priority: target.priority,
      },
      createdAt: now,
    };
    this.bus.emit('tasks', 'tasks_linked', { link: view }, { boardId: source.boardId, taskId: source.id });
    return view;
  }

  async unlinkTasks(taskId: string, linkId: string): Promise<{ deleted: boolean; id: string }> {
    const task = await this.getTask(taskId);
    if (!this.db.isAvailable) {
      this.mem.links.delete(linkId);
    } else {
      await this.db.query(
        `DELETE FROM task_links WHERE id = $1 AND (source_task_id = $2 OR target_task_id = $2)`,
        [linkId, task.id],
      );
    }
    this.bus.emit('tasks', 'tasks_unlinked', { linkId }, { boardId: task.boardId, taskId: task.id });
    return { deleted: true, id: linkId };
  }

  /* -------------------------------------------------------------------------- */
  /* YouTube-Style Threaded Comments                                            */
  /* -------------------------------------------------------------------------- */

  async listCommentsForTask(taskId: string): Promise<TaskCommentView[]> {
    if (!this.db.isAvailable) {
      return Array.from(this.mem.comments.values())
        .filter((c) => c.taskId === taskId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    const res = await this.db.query(
      `SELECT * FROM task_comments WHERE task_id = $1 ORDER BY created_at ASC`,
      [taskId],
    );
    return res.rows.map(mapCommentRow);
  }

  async addComment(taskId: string, dto: AddCommentDto): Promise<TaskCommentView> {
    const task = await this.getTask(taskId);
    const author = await this.resolveAccount(dto.authorAccountId);
    if (dto.parentCommentId) {
      const existingComments = await this.listCommentsForTask(task.id);
      if (!existingComments.some((c) => c.id === dto.parentCommentId)) {
        throw new NotFoundException(`Parent comment '${dto.parentCommentId}' not found`);
      }
    }

    const id = `cmt-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const mediaAttachments = normalizeMediaAttachments(dto.mediaAttachments);

    let saved: TaskCommentView;
    if (!this.db.isAvailable) {
      saved = {
        id,
        taskId: task.id,
        parentCommentId: dto.parentCommentId ?? null,
        authorAccountId: author.id,
        authorActorId: author.actorId,
        authorName: author.displayName,
        authorAvatar: author.avatarImageUrl || author.avatarIcon,
        body: dto.body.trim(),
        mediaAttachments,
        likesCount: 0,
        likedByAccountIds: [],
        isPinned: false,
        isEdited: false,
        createdAt: now,
        updatedAt: now,
      };
      this.mem.comments.set(id, saved);
    } else {
      const res = await this.db.query(
        `INSERT INTO task_comments
         (id, task_id, parent_comment_id, author_account_id, author_actor_id, author_name, author_avatar, body, media_attachments)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
         RETURNING *`,
        [
          id,
          task.id,
          dto.parentCommentId ?? null,
          author.id,
          author.actorId,
          author.displayName,
          author.avatarImageUrl || author.avatarIcon,
          dto.body.trim(),
          JSON.stringify(mediaAttachments),
        ],
      );
      saved = mapCommentRow(res.rows[0]);
    }

    await this.recordActivity({
      taskId: task.id,
      boardId: task.boardId,
      actorAccountId: author.id,
      eventType: dto.parentCommentId ? 'COMMENT_REPLY' : 'COMMENT_ADDED',
      summary: `${author.displayName} прокомментировал(а) ${task.key}: "${dto.body.trim().slice(0, 80)}"`,
      payload: { commentId: saved.id, parentCommentId: saved.parentCommentId },
    });

    this.bus.emit(
      'comments',
      'comment_added',
      { comment: saved, taskKey: task.key },
      { boardId: task.boardId, taskId: task.id, actorId: author.actorId },
    );
    return saved;
  }

  async updateComment(commentId: string, dto: UpdateCommentDto): Promise<TaskCommentView> {
    const existing = await this.requireComment(commentId);
    const now = new Date().toISOString();
    let updated: TaskCommentView;

    if (!this.db.isAvailable) {
      updated = {
        ...existing,
        body: dto.body !== undefined ? dto.body.trim() : existing.body,
        isPinned: dto.isPinned !== undefined ? dto.isPinned : existing.isPinned,
        isEdited: dto.body !== undefined ? true : existing.isEdited,
        updatedAt: now,
      };
      this.mem.comments.set(commentId, updated);
    } else {
      const res = await this.db.query(
        `UPDATE task_comments SET
           body = COALESCE($2, body),
           is_pinned = COALESCE($3, is_pinned),
           is_edited = CASE WHEN $2 IS NOT NULL THEN TRUE ELSE is_edited END,
           updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [commentId, dto.body !== undefined ? dto.body.trim() : null, dto.isPinned ?? null],
      );
      updated = mapCommentRow(res.rows[0]);
    }

    this.bus.emit('comments', 'comment_updated', { comment: updated }, { taskId: updated.taskId });
    return updated;
  }

  async toggleCommentLike(commentId: string, accountOrActorId: string): Promise<TaskCommentView> {
    const existing = await this.requireComment(commentId);
    const account = await this.resolveAccount(accountOrActorId);
    const likedSet = new Set(existing.likedByAccountIds);
    if (likedSet.has(account.id)) {
      likedSet.delete(account.id);
    } else {
      likedSet.add(account.id);
    }
    const likedBy = Array.from(likedSet);
    const likesCount = likedBy.length;
    const now = new Date().toISOString();

    let updated: TaskCommentView;
    if (!this.db.isAvailable) {
      updated = { ...existing, likedByAccountIds: likedBy, likesCount, updatedAt: now };
      this.mem.comments.set(commentId, updated);
    } else {
      const res = await this.db.query(
        `UPDATE task_comments SET liked_by_account_ids = $2::jsonb, likes_count = $3, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [commentId, JSON.stringify(likedBy), likesCount],
      );
      updated = mapCommentRow(res.rows[0]);
    }

    this.bus.emit('comments', 'comment_liked', { comment: updated }, { taskId: updated.taskId });
    return updated;
  }

  async deleteComment(commentId: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.requireComment(commentId);
    if (!this.db.isAvailable) {
      const toDelete = new Set<string>([commentId]);
      for (const c of this.mem.comments.values()) {
        if (c.parentCommentId === commentId) toDelete.add(c.id);
      }
      for (const id of toDelete) this.mem.comments.delete(id);
    } else {
      await this.db.query(`DELETE FROM task_comments WHERE id = $1`, [commentId]);
    }
    this.bus.emit('comments', 'comment_deleted', { id: commentId }, { taskId: existing.taskId });
    return { deleted: true, id: commentId };
  }

  /* -------------------------------------------------------------------------- */
  /* Integration State Helpers (Seasons / TimeLines / Flows)                    */
  /* -------------------------------------------------------------------------- */

  async recordSeasonsSync(taskId: string, seasonsNoteId: string, seasonsFeedSlug: string): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const now = new Date().toISOString();
    if (!this.db.isAvailable) {
      const stored = this.mem.tasks.get(task.id)!;
      this.mem.tasks.set(task.id, { ...stored, seasonsNoteId, seasonsFeedSlug, updatedAt: now });
    } else {
      await this.db.query(
        `UPDATE tasks SET seasons_note_id = $2, seasons_feed_slug = $3, updated_at = NOW() WHERE id = $1`,
        [task.id, seasonsNoteId, seasonsFeedSlug],
      );
    }
    return this.getTask(task.id);
  }

  async recordTimelineShare(
    taskId: string,
    timelineBoardId: string,
    timelineNoteId: string,
  ): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const now = new Date().toISOString();
    if (!this.db.isAvailable) {
      const stored = this.mem.tasks.get(task.id)!;
      this.mem.tasks.set(task.id, { ...stored, timelineBoardId, timelineNoteId, updatedAt: now });
    } else {
      await this.db.query(
        `UPDATE tasks SET timeline_board_id = $2, timeline_note_id = $3, updated_at = NOW() WHERE id = $1`,
        [task.id, timelineBoardId, timelineNoteId],
      );
    }
    return this.getTask(task.id);
  }

  async applyReactiveImpulse(
    triggerType: string,
    opts?: { taskId?: string; flowId?: string; source?: string },
  ): Promise<{ matchedCount: number; updatedTaskIds: string[] }> {
    const cleanTrigger = triggerType.trim().toUpperCase();
    const tasks = await this.listTasks();
    const now = new Date().toISOString();
    const updatedTaskIds: string[] = [];

    for (const task of tasks) {
      if (opts?.taskId && task.id !== opts.taskId && task.key !== opts.taskId) continue;
      if (opts?.flowId && task.lemonCoreFlowId !== opts.flowId) continue;

      let changed = false;
      const nextTodos = task.todoItems.map((item) => {
        if (!item.completed && item.isReactive && (item.triggerType || '').toUpperCase() === cleanTrigger) {
          changed = true;
          return {
            ...item,
            completed: true,
            completedAt: now,
            completedBy: `lemon-core (${cleanTrigger}${opts?.source ? ` · ${opts.source}` : ''})`,
          };
        }
        return item;
      });

      if (changed) {
        await this.updateTask(task.id, { todoItems: nextTodos });
        updatedTaskIds.push(task.id);
      }
    }

    this.bus.emit('flows', 'impulse_processed', {
      triggerType: cleanTrigger,
      matchedCount: updatedTaskIds.length,
      updatedTaskIds,
    });
    return { matchedCount: updatedTaskIds.length, updatedTaskIds };
  }

  /* -------------------------------------------------------------------------- */
  /* Internal Helpers                                                           */
  /* -------------------------------------------------------------------------- */

  private async requireComment(commentId: string): Promise<TaskCommentView> {
    if (!this.db.isAvailable) {
      const c = this.mem.comments.get(commentId);
      if (!c) throw new NotFoundException(`Comment '${commentId}' not found`);
      return c;
    }
    const res = await this.db.query(`SELECT * FROM task_comments WHERE id = $1`, [commentId]);
    if (res.rows.length === 0) throw new NotFoundException(`Comment '${commentId}' not found`);
    return mapCommentRow(res.rows[0]);
  }

  private async computeNextKeyNumber(boardId: string, prefix: string): Promise<number> {
    const tasks = await this.listTasks({ boardId });
    const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
    let max = 0;
    for (const t of tasks) {
      const m = re.exec(t.key);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > max) max = n;
      }
    }
    return max + 1;
  }

  private async resolvePerformerInputs(
    inputs: Array<{ accountId?: string; actorId?: string; role?: TaskPerformerRole }>,
  ): Promise<Array<{ accountId: string; role: TaskPerformerRole }>> {
    const out: Array<{ accountId: string; role: TaskPerformerRole }> = [];
    const seen = new Set<string>();
    for (const item of inputs) {
      const ref = item.accountId || item.actorId;
      if (!ref) continue;
      const account = await this.resolveAccount(ref);
      if (seen.has(account.id)) continue;
      seen.add(account.id);
      out.push({ accountId: account.id, role: item.role ?? 'PERFORMER' });
    }
    return out;
  }

  private async listCommentsByAccount(accountId: string): Promise<TaskCommentView[]> {
    if (!this.db.isAvailable) {
      return Array.from(this.mem.comments.values())
        .filter((c) => c.authorAccountId === accountId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30);
    }
    const res = await this.db.query(
      `SELECT * FROM task_comments WHERE author_account_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [accountId],
    );
    return res.rows.map(mapCommentRow);
  }

  private async listActivityForAccount(accountId: string): Promise<TaskActivityEntryView[]> {
    if (!this.db.isAvailable) {
      return this.mem.activity
        .filter((a) => a.actorAccountId === accountId)
        .slice(0, 40);
    }
    const res = await this.db.query(
      `SELECT * FROM task_activity_log WHERE actor_account_id = $1 ORDER BY created_at DESC LIMIT 40`,
      [accountId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      taskId: r.task_id ?? null,
      boardId: r.board_id ?? null,
      actorAccountId: r.actor_account_id ?? null,
      eventType: r.event_type,
      summary: r.summary,
      payload: r.payload ?? {},
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  private async recordActivity(entry: {
    taskId: string | null;
    boardId: string | null;
    actorAccountId: string | null;
    eventType: string;
    summary: string;
    payload: Record<string, unknown>;
  }): Promise<void> {
    const id = `act-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (!this.db.isAvailable) {
      this.mem.activity.unshift({ id, ...entry, createdAt: now });
      if (this.mem.activity.length > 300) this.mem.activity.length = 300;
      return;
    }
    await this.db.query(
      `INSERT INTO task_activity_log (id, task_id, board_id, actor_account_id, event_type, summary, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
      [id, entry.taskId, entry.boardId, entry.actorAccountId, entry.eventType, entry.summary, JSON.stringify(entry.payload)],
    );
  }
}
