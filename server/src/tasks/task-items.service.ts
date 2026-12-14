import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  buildCommentForest,
  normalizeTowerElement,
  TaskDetailView,
  TaskLinkType,
  TaskLinkView,
  TaskPerformerRole,
  TaskPerformerView,
  TaskView,
} from '@lemon/tasks-sdk';
import { TaskAccountsService } from './task-accounts.service';
import { TaskBoardsService } from './task-boards.service';
import { TaskCommentsService } from './task-comments.service';
import {
  CreateTaskDto,
  CreateTaskLinkDto,
  ReorderTasksDto,
  UpdateTaskDto,
} from './tasks.dto';
import {
  mapLinkRowForTask,
  mapTaskRow,
  normalizeMediaAttachments,
  normalizeTodoItems,
  resolvePerformerView,
  toSlug,
} from './tasks.store-helpers';
import { TasksStoreContext } from './tasks-store.context';

/** Manages task items CRUD, atomic Kanban reordering, performers, checklist toggles, task links, and integration state. */
@Injectable()
export class TaskItemsService {
  constructor(
    private readonly ctx: TasksStoreContext,
    private readonly accounts: TaskAccountsService,
    private readonly boards: TaskBoardsService,
    private readonly comments: TaskCommentsService,
  ) {}

  async listTasks(filter?: {
    boardId?: string;
    status?: string;
    performerActorId?: string;
    towerElement?: string;
    search?: string;
  }): Promise<TaskView[]> {
    // Include archived accounts so historical tasks keep full performer name/avatar (HPB-16)
    const accounts = await this.accounts.listAccounts(true);
    const accountById = new Map(accounts.map((a) => [a.id, a]));

    let baseTasks: Array<Omit<TaskView, 'performers' | 'links' | 'commentsCount'>>;
    let performersMap: Map<string, TaskPerformerView[]>;
    let linksList: Array<{
      id: string;
      sourceTaskId: string;
      targetTaskId: string;
      linkType: TaskLinkType;
      note: string | null;
      createdAt: string;
    }>;
    let commentCounts: Map<string, number>;

    if (!this.ctx.db.isAvailable) {
      baseTasks = Array.from(this.ctx.mem.tasks.values()).sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return b.createdAt.localeCompare(a.createdAt);
      });
      performersMap = new Map();
      for (const [taskId, list] of this.ctx.mem.performers.entries()) {
        performersMap.set(
          taskId,
          list.map((p) =>
            resolvePerformerView(accountById.get(p.accountId), p.accountId, p.role, p.assignedAt),
          ),
        );
      }
      linksList = Array.from(this.ctx.mem.links.values());
      commentCounts = new Map();
      for (const c of this.ctx.mem.comments.values()) {
        commentCounts.set(c.taskId, (commentCounts.get(c.taskId) ?? 0) + 1);
      }
    } else {
      const [tasksRes, perfRes, linksRes, cmtRes] = await Promise.all([
        this.ctx.db.query(`SELECT * FROM tasks ORDER BY position ASC, created_at DESC`),
        this.ctx.db.query(`SELECT * FROM task_performers ORDER BY assigned_at ASC`),
        this.ctx.db.query(`SELECT * FROM task_links ORDER BY created_at ASC`),
        this.ctx.db.query<{ task_id: string; cnt: string }>(
          `SELECT task_id, COUNT(*)::text AS cnt FROM task_comments GROUP BY task_id`,
        ),
      ]);

      baseTasks = tasksRes.rows.map(mapTaskRow);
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

    const comments = await this.comments.listCommentsForTask(task.id);
    return {
      ...task,
      comments,
      commentThreads: buildCommentForest(comments, 'TOP'),
    };
  }

  async createTask(dto: CreateTaskDto): Promise<TaskDetailView> {
    const board = await this.boards.findBoardOrThrow(dto.boardId);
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
    const resolvedPerformers = await this.accounts.resolvePerformerInputs(dto.performers ?? []);
    let resolvedReporterAccountId: string | null = null;
    if (dto.reporterAccountId?.trim()) {
      try {
        const reporter = await this.accounts.resolveAccount(dto.reporterAccountId.trim());
        resolvedReporterAccountId = reporter.id;
      } catch {
        throw new BadRequestException(
          `Unknown reporterAccountId '${dto.reporterAccountId}'. Pass a valid task account id (acc-task-*) or canonical actorId (actor-*).`,
        );
      }
    }

    if (!this.ctx.db.isAvailable) {
      this.ctx.mem.tasks.set(id, {
        id,
        boardId: board.id,
        key: taskKey,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        status,
        priority: dto.priority ?? 'MEDIUM',
        taskKind: dto.taskKind ?? 'TASK',
        reporterAccountId: resolvedReporterAccountId,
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
      this.ctx.mem.performers.set(
        id,
        resolvedPerformers.map((p) => ({ accountId: p.accountId, role: p.role, assignedAt: now })),
      );
    } else {
      await this.ctx.db.withTransaction(async (client) => {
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
            resolvedReporterAccountId,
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

    await this.ctx.recordActivity({
      taskId: id,
      boardId: board.id,
      actorAccountId: resolvedReporterAccountId ?? resolvedPerformers[0]?.accountId ?? null,
      eventType: 'TASK_CREATED',
      summary: `Создана задача ${taskKey}: ${dto.title.trim()}`,
      payload: { status, priority: dto.priority ?? 'MEDIUM' },
    });

    const created = await this.getTask(id);
    this.ctx.bus.emit('tasks', 'task_created', { task: created }, { boardId: board.id, taskId: id });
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

    if (!this.ctx.db.isAvailable) {
      const stored = this.ctx.mem.tasks.get(current.id)!;
      this.ctx.mem.tasks.set(current.id, {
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
      await this.ctx.db.query(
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
      await this.ctx.recordActivity({
        taskId: current.id,
        boardId: current.boardId,
        actorAccountId: current.performers[0]?.accountId ?? null,
        eventType: 'TASK_MOVED',
        summary: `${current.key}: статус ${current.status} → ${nextStatus}`,
        payload: { from: current.status, to: nextStatus },
      });
    }

    const updated = await this.getTask(current.id);
    this.ctx.bus.emit(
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
    const board = await this.boards.findBoardOrThrow(boardIdOrSlug);
    const items = dto.items ?? [];
    if (items.length === 0) return { updatedCount: 0 };

    const now = new Date().toISOString();
    const movedEvents: Array<{ taskId: string; key: string; from: string; to: string }> = [];

    if (!this.ctx.db.isAvailable) {
      for (const item of items) {
        const stored = this.ctx.mem.tasks.get(item.id);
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
        this.ctx.mem.tasks.set(stored.id, {
          ...stored,
          status: nextStatus,
          position: item.position,
          completedAt,
          updatedAt: now,
        });
      }
    } else {
      await this.ctx.db.withTransaction(async (client) => {
        for (const item of items) {
          const nextStatus = item.status.trim().toUpperCase();
          const curRes = await client.query<{
            id: string;
            task_key: string;
            status: string;
            completed_at: string | null;
          }>(`SELECT id, task_key, status, completed_at FROM tasks WHERE id = $1 AND board_id = $2`, [
            item.id,
            board.id,
          ]);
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
      await this.ctx.recordActivity({
        taskId: mv.taskId,
        boardId: board.id,
        actorAccountId: null,
        eventType: 'TASK_MOVED',
        summary: `${mv.key}: статус ${mv.from} → ${mv.to}`,
        payload: { from: mv.from, to: mv.to },
      });
    }

    this.ctx.bus.emit(
      'tasks',
      'task_moved',
      { boardId: board.id, updatedCount: items.length },
      { boardId: board.id },
    );
    return { updatedCount: items.length };
  }

  async deleteTask(taskId: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.getTask(taskId);
    if (!this.ctx.db.isAvailable) {
      this.ctx.mem.tasks.delete(existing.id);
      this.ctx.mem.performers.delete(existing.id);
      for (const [lid, l] of this.ctx.mem.links.entries()) {
        if (l.sourceTaskId === existing.id || l.targetTaskId === existing.id) {
          this.ctx.mem.links.delete(lid);
        }
      }
      for (const [cid, c] of this.ctx.mem.comments.entries()) {
        if (c.taskId === existing.id) {
          this.ctx.mem.comments.delete(cid);
        }
      }
    } else {
      await this.ctx.db.query(`DELETE FROM tasks WHERE id = $1`, [existing.id]);
    }

    this.ctx.bus.emit(
      'tasks',
      'task_deleted',
      { id: existing.id, key: existing.key },
      { boardId: existing.boardId, taskId: existing.id },
    );
    return { deleted: true, id: existing.id };
  }

  async assignPerformer(
    taskId: string,
    input: { accountId?: string; actorId?: string; role?: TaskPerformerRole },
  ): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const ref = input.accountId || input.actorId;
    if (!ref) throw new BadRequestException('accountId or actorId is required');
    const account = await this.accounts.resolveAccount(ref);
    const role: TaskPerformerRole = input.role ?? 'PERFORMER';
    const now = new Date().toISOString();

    if (!this.ctx.db.isAvailable) {
      const list = this.ctx.mem.performers.get(task.id) ?? [];
      const next = list.filter((p) => p.accountId !== account.id);
      next.push({ accountId: account.id, role, assignedAt: now });
      this.ctx.mem.performers.set(task.id, next);
    } else {
      await this.ctx.db.query(
        `INSERT INTO task_performers (task_id, account_id, role)
         VALUES ($1,$2,$3)
         ON CONFLICT (task_id, account_id) DO UPDATE SET role = EXCLUDED.role`,
        [task.id, account.id, role],
      );
    }

    await this.ctx.recordActivity({
      taskId: task.id,
      boardId: task.boardId,
      actorAccountId: account.id,
      eventType: 'PERFORMER_ASSIGNED',
      summary: `${account.displayName} назначен(а) на ${task.key} (${role})`,
      payload: { role, actorId: account.actorId },
    });

    const updated = await this.getTask(task.id);
    this.ctx.bus.emit(
      'tasks',
      'performer_assigned',
      { task: updated, account },
      { boardId: updated.boardId, taskId: updated.id, actorId: account.actorId },
    );
    return updated;
  }

  async removePerformer(taskId: string, accountOrActorId: string): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const account = await this.accounts.resolveAccount(accountOrActorId);
    if (!this.ctx.db.isAvailable) {
      const list = this.ctx.mem.performers.get(task.id) ?? [];
      this.ctx.mem.performers.set(
        task.id,
        list.filter((p) => p.accountId !== account.id),
      );
    } else {
      await this.ctx.db.query(`DELETE FROM task_performers WHERE task_id = $1 AND account_id = $2`, [
        task.id,
        account.id,
      ]);
    }
    const updated = await this.getTask(task.id);
    this.ctx.bus.emit(
      'tasks',
      'performer_removed',
      { task: updated, accountId: account.id },
      { boardId: updated.boardId, taskId: updated.id },
    );
    return updated;
  }

  async toggleTodoItem(taskId: string, todoId: string, completedBy?: string): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const now = new Date().toISOString();
    let found = false;
    let toggledItem: TaskDetailView['todoItems'][number] | null = null;
    let becameDone = false;
    const nextTodos = task.todoItems.map((item) => {
      if (item.id !== todoId) return item;
      found = true;
      const nextDone = !item.completed;
      becameDone = nextDone;
      toggledItem = {
        ...item,
        completed: nextDone,
        completedBy: nextDone ? completedBy || 'manual' : null,
        completedAt: nextDone ? now : null,
      };
      return toggledItem;
    });
    if (!found) throw new NotFoundException(`Todo item '${todoId}' not found on task ${task.key}`);
    const updated = await this.updateTask(task.id, { todoItems: nextTodos });

    // HPB-20: when a rewarded todo transitions false -> true, settle partial payout in lemon-economy (idempotent)
    if (becameDone && toggledItem && Array.isArray((toggledItem as any).rewards) && (toggledItem as any).rewards.length > 0) {
      await this.dispatchTodoRewardPayout(updated, toggledItem, completedBy).catch(() => {});
    }

    return updated;
  }

  private async dispatchTodoRewardPayout(
    task: TaskDetailView,
    todo: TaskDetailView['todoItems'][number],
    completedBy?: string,
  ): Promise<void> {
    const rewards = (todo.rewards ?? []).filter((r) => Number(r?.amount) > 0 && String(r?.currency || '').trim());
    if (rewards.length === 0) return;

    const cleanCompletedBy = String(completedBy ?? '').trim();
    const performerActor =
      (cleanCompletedBy.startsWith('actor-') ? cleanCompletedBy : null) ||
      task.performers.find((p) => p.actorId && p.actorId.startsWith('actor-'))?.actorId ||
      null;
    if (!performerActor) return;

    const economyBase = (process.env.LEMON_ECONOMY_API_URL || 'http://127.0.0.1:3020/api').replace(/\/+$/, '');
    const toAccountId = `acc:char:${performerActor}`;

    // Try matching an existing SpaceTask in lemon-economy by stepId or task key prefix
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      const listRes = await fetch(`${economyBase}/space/tasks`, { signal: ctrl.signal });
      clearTimeout(t);
      if (listRes.ok) {
        const spaceTasks = (await listRes.json()) as Array<{
          id: string;
          title?: string;
          steps?: Array<{ stepId?: string }>;
        }>;
        const matched = spaceTasks.find(
          (st) =>
            Array.isArray(st.steps) &&
            st.steps.some((s) => s.stepId === todo.id) &&
            (!st.title || st.title.includes(task.key)),
        );
        if (matched) {
          const ctrl2 = new AbortController();
          const t2 = setTimeout(() => ctrl2.abort(), 4000);
          await fetch(`${economyBase}/space/tasks/${encodeURIComponent(matched.id)}/payouts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              todoId: todo.id,
              toAccountId,
              markTodoDone: true,
              markTaskCompleted: false,
              reason: `${task.key} · Частичный todo: ${todo.title}`,
            }),
            signal: ctrl2.signal,
          });
          clearTimeout(t2);
          return;
        }
      }
    } catch {
      // Fall through to direct idempotent transaction below
    }

    // Fallback: direct idempotent MINT/REWARD transaction per currency so Space auto-XP fires reliably
    for (const r of rewards) {
      const currency = String(r.currency).trim().toUpperCase();
      const amount = Math.floor(Number(r.amount));
      if (!currency || amount <= 0) continue;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      try {
        await fetch(`${economyBase}/economy/transactions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'MINT',
            currency,
            amount,
            fromAccountId: 'acc:system:mint',
            toAccountId,
            towerElement: task.towerElement ?? 'GENESIS',
            taskId: task.key,
            todoId: todo.id,
            projectSlug: 'lemon-tasks',
            issuer: 'lemon-tasks-todo',
            reason: `${task.key} · Частичный todo: ${todo.title}`,
            idempotencyKey: `tasks-todo:${task.id}:${todo.id}:${currency}`,
          }),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(t);
      }
    }
  }

  async linkTasks(taskId: string, dto: CreateTaskLinkDto): Promise<TaskLinkView> {
    const source = await this.getTask(taskId);
    const target = await this.getTask(dto.targetTaskId);
    if (source.id === target.id) {
      throw new BadRequestException('Cannot link a task to itself');
    }

    const id = `link-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (!this.ctx.db.isAvailable) {
      for (const existing of this.ctx.mem.links.values()) {
        if (
          existing.sourceTaskId === source.id &&
          existing.targetTaskId === target.id &&
          existing.linkType === dto.linkType
        ) {
          throw new BadRequestException('Task link already exists');
        }
      }
      this.ctx.mem.links.set(id, {
        id,
        sourceTaskId: source.id,
        targetTaskId: target.id,
        linkType: dto.linkType,
        note: dto.note?.trim() || null,
        createdAt: now,
      });
    } else {
      await this.ctx.db.query(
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
    this.ctx.bus.emit('tasks', 'tasks_linked', { link: view }, { boardId: source.boardId, taskId: source.id });
    return view;
  }

  async unlinkTasks(taskId: string, linkId: string): Promise<{ deleted: boolean; id: string }> {
    const task = await this.getTask(taskId);
    if (!this.ctx.db.isAvailable) {
      this.ctx.mem.links.delete(linkId);
    } else {
      await this.ctx.db.query(
        `DELETE FROM task_links WHERE id = $1 AND (source_task_id = $2 OR target_task_id = $2)`,
        [linkId, task.id],
      );
    }
    this.ctx.bus.emit('tasks', 'tasks_unlinked', { linkId }, { boardId: task.boardId, taskId: task.id });
    return { deleted: true, id: linkId };
  }

  async recordSeasonsSync(
    taskId: string,
    seasonsNoteId: string,
    seasonsFeedSlug: string,
  ): Promise<TaskDetailView> {
    const task = await this.getTask(taskId);
    const now = new Date().toISOString();
    if (!this.ctx.db.isAvailable) {
      const stored = this.ctx.mem.tasks.get(task.id)!;
      this.ctx.mem.tasks.set(task.id, { ...stored, seasonsNoteId, seasonsFeedSlug, updatedAt: now });
    } else {
      await this.ctx.db.query(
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
    if (!this.ctx.db.isAvailable) {
      const stored = this.ctx.mem.tasks.get(task.id)!;
      this.ctx.mem.tasks.set(task.id, { ...stored, timelineBoardId, timelineNoteId, updatedAt: now });
    } else {
      await this.ctx.db.query(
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

    this.ctx.bus.emit('flows', 'impulse_processed', {
      triggerType: cleanTrigger,
      matchedCount: updatedTaskIds.length,
      updatedTaskIds,
    });
    return { matchedCount: updatedTaskIds.length, updatedTaskIds };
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
}
