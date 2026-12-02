import { BadRequestException, Injectable } from '@nestjs/common';
import {
  EconomyTasksMigrationReport,
  ExternalSpaceTaskInput,
  resolveBoardIdForTower,
  TaskTrackerAccountView,
  TOWER_BOARD_IDS,
} from '@lemon/tasks-sdk';
import { TaskAccountsService } from './task-accounts.service';
import { TaskBoardsService } from './task-boards.service';
import { TaskItemsService } from './task-items.service';
import {
  INITIAL_ACCOUNTS_SEED,
  INITIAL_BOARDS_SEED,
  INITIAL_COMMENTS_SEED,
  INITIAL_SPACE_BOUNTIES_SEED,
  INITIAL_TASKS_SEED,
} from './tasks.seed';
import { buildMigratedSpaceTaskDraft, normalizeTodoItems } from './tasks.store-helpers';
import { TasksStoreContext } from './tasks-store.context';

/** Handles idempotent PostgreSQL seeding and SpaceTask bounty migrations into Tower boards. */
@Injectable()
export class TaskMigrationService {
  constructor(
    private readonly ctx: TasksStoreContext,
    private readonly accounts: TaskAccountsService,
    private readonly boards: TaskBoardsService,
    private readonly items: TaskItemsService,
  ) {}

  async seedDbIfEmpty(): Promise<void> {
    for (const acc of INITIAL_ACCOUNTS_SEED) {
      await this.ctx.db.query(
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
      await this.ctx.db.query(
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

    const countRes = await this.ctx.db.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM tasks`);
    if (Number(countRes.rows[0]?.cnt ?? 0) === 0) {
      for (let i = 0; i < INITIAL_TASKS_SEED.length; i++) {
        const t = INITIAL_TASKS_SEED[i];
        await this.ctx.db.query(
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
          await this.ctx.db.query(
            `INSERT INTO task_performers (task_id, account_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
            [t.id, p.accountId, p.role],
          );
        }
      }
      await this.ctx.db.query(
        `INSERT INTO task_links (id, source_task_id, target_task_id, link_type, note)
         VALUES ('link-seed-1', 'task-lt-1', 'task-lt-2', 'RELATES_TO', 'Дневник героев строится поверх аккаунтов трекера')
         ON CONFLICT DO NOTHING`,
      );
      for (const c of INITIAL_COMMENTS_SEED) {
        await this.ctx.db.query(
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

  async migrateSpaceTasks(input?: {
    economyApiUrl?: string;
    tasks?: ExternalSpaceTaskInput[];
    sourceUrl?: string;
  }): Promise<EconomyTasksMigrationReport> {
    const boardsEnsured = await this.boards.ensureTowerBoards();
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
      this.boards.listBoards(),
      this.accounts.readAccountsFromStore(),
      this.items.listTasks(),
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

      if (!this.ctx.db.isAvailable) {
        this.ctx.mem.tasks.set(draft.id, {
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
        this.ctx.mem.performers.set(
          draft.id,
          draft.performers.map((p) => ({
            accountId: p.accountId,
            role: p.role,
            assignedAt: now,
          })),
        );
      } else {
        await this.ctx.db.withTransaction(async (client) => {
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
      this.ctx.bus.emit('tasks', 'economy_tasks_migrated', {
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
}
