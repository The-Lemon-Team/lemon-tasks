import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BoardWorkspaceView,
  CharacterTaskDiaryView,
  TaskBoardColumn,
  TaskBoardView,
  TaskDetailView,
  TaskLinkType,
  TaskMediaAttachment,
  TaskPerformerRole,
  TaskReorderItem,
  TaskTodoItem,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import { firstValueFrom } from 'rxjs';

export interface SeasonsOverviewResponse {
  connected: boolean;
  streamSlug: string;
  feedSlug: string;
  remoteItems: any[];
  projectedNotes: Array<{
    externalId: string;
    taskId: string;
    key: string;
    title: string;
    status: string;
    priority: string;
    performers: string[];
    todoStats: { total: number; completed: number; pending: number };
    seasonsNoteId: string | null;
    updatedAt: string;
  }>;
}

@Injectable({ providedIn: 'root' })
export class TasksApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api';

  readonly boards = signal<TaskBoardView[]>([]);
  readonly activeBoardId = signal<string>('board-lemon-stack');
  readonly tasks = signal<TaskView[]>([]);
  readonly accounts = signal<TaskTrackerAccountView[]>([]);
  readonly activeAccountId = signal<string>('acc-task-alexey');
  readonly selectedTask = signal<TaskDetailView | null>(null);
  readonly activeDiary = signal<CharacterTaskDiaryView | null>(null);
  readonly seasonsOverview = signal<SeasonsOverviewResponse | null>(null);
  readonly recentBoardIds = signal<string[]>(this.readRecentBoardIds());
  readonly statusMessage = signal<string | null>(null);
  readonly createBoardModalOpen = signal<boolean>(false);
  readonly bindAccountModalOpen = signal<boolean>(false);
  readonly sseConnected = signal<boolean>(false);
  readonly loading = signal<boolean>(false);
  readonly directoryLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly activeBoard = computed<TaskBoardView | null>(() => {
    const id = this.activeBoardId();
    return this.boards().find((b) => b.id === id) ?? this.boards()[0] ?? null;
  });

  readonly activeAccount = computed<TaskTrackerAccountView | null>(() => {
    const id = this.activeAccountId();
    return this.accounts().find((a) => a.id === id) ?? this.accounts()[0] ?? null;
  });

  private sse: EventSource | null = null;
  private skipSseRefreshUntil = 0;
  private directoryInFlightCount = 0;

  private readRecentBoardIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('lemon_tasks_recent_boards');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }

  private markBoardViewed(boardId: string): void {
    const next = [boardId, ...this.recentBoardIds().filter((id) => id !== boardId)].slice(0, 8);
    this.recentBoardIds.set(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('lemon_tasks_recent_boards', JSON.stringify(next));
      } catch {}
    }
  }

  async loadDirectory(): Promise<void> {
    this.directoryInFlightCount += 1;
    this.directoryLoading.set(true);
    this.loading.set(true);
    this.error.set(null);
    try {
      const [boards, accounts] = await Promise.all([
        firstValueFrom(this.http.get<TaskBoardView[]>(`${this.apiBase}/boards`)),
        firstValueFrom(this.http.get<TaskTrackerAccountView[]>(`${this.apiBase}/accounts`)),
      ]);
      this.boards.set(boards);
      this.accounts.set(accounts);
      if (!accounts.some((a) => a.id === this.activeAccountId()) && accounts.length > 0) {
        this.activeAccountId.set(accounts[0].id);
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Ошибка загрузки Lemon Tasks');
    } finally {
      this.directoryInFlightCount = Math.max(0, this.directoryInFlightCount - 1);
      this.directoryLoading.set(this.directoryInFlightCount > 0);
      this.loading.set(false);
    }
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const boards = await firstValueFrom(this.http.get<TaskBoardView[]>(`${this.apiBase}/boards`));
      this.boards.set(boards);
      const targetBoardId = boards.some((b) => b.id === this.activeBoardId())
        ? this.activeBoardId()
        : (boards[0]?.id ?? 'board-lemon-stack');
      this.activeBoardId.set(targetBoardId);
      await this.loadBoardWorkspace(targetBoardId);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Ошибка загрузки Lemon Tasks');
    } finally {
      this.loading.set(false);
    }
  }

  async loadBoardWorkspace(boardIdOrSlug: string): Promise<TaskBoardView> {
    this.loading.set(true);
    this.error.set(null);
    try {
      if (this.boards().length === 0) {
        const boards = await firstValueFrom(this.http.get<TaskBoardView[]>(`${this.apiBase}/boards`));
        this.boards.set(boards);
      }
      const ws = await firstValueFrom(
        this.http.get<BoardWorkspaceView>(`${this.apiBase}/boards/${encodeURIComponent(boardIdOrSlug)}`),
      );
      this.activeBoardId.set(ws.board.id);
      this.markBoardViewed(ws.board.id);
      this.boards.update((prev) =>
        prev.some((b) => b.id === ws.board.id)
          ? prev.map((b) => (b.id === ws.board.id ? { ...b, ...ws.board } : b))
          : [...prev, ws.board],
      );
      this.tasks.set(ws.tasks);
      this.accounts.set(ws.accounts);
      if (!ws.accounts.some((a) => a.id === this.activeAccountId()) && ws.accounts.length > 0) {
        this.activeAccountId.set(ws.accounts[0].id);
      }
      return ws.board;
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Доска не найдена');
      throw err;
    } finally {
      this.loading.set(false);
    }
  }

  async refreshSelectedTask(): Promise<void> {
    const current = this.selectedTask();
    if (!current) return;
    const detail = await firstValueFrom(
      this.http.get<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(current.id)}`),
    );
    this.selectedTask.set(detail);
  }

  async fetchTaskDetail(taskIdOrKey: string): Promise<TaskDetailView> {
    const detail = await firstValueFrom(
      this.http.get<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskIdOrKey)}`),
    );
    this.syncTaskSummaryInList(detail);
    return detail;
  }

  private syncTaskSummaryInList(detail: TaskDetailView): void {
    this.tasks.update((list) =>
      list.map((t) =>
        t.id === detail.id
          ? {
              ...t,
              title: detail.title,
              description: detail.description,
              status: detail.status,
              priority: detail.priority,
              taskKind: detail.taskKind,
              performers: detail.performers,
              todoItems: detail.todoItems,
              tags: detail.tags,
              mediaAttachments: detail.mediaAttachments,
              links: detail.links,
              commentsCount: detail.commentsCount,
              updatedAt: detail.updatedAt,
            }
          : t,
      ),
    );
  }

  async openTask(taskIdOrKey: string, options?: { loadBoardInBackground?: boolean }): Promise<TaskDetailView> {
    const loadInBackground = options?.loadBoardInBackground ?? true;
    this.error.set(null);
    // Show instant preview from already-loaded board tasks if available while fetching full detail
    const cached = this.tasks().find(
      (t) =>
        t.id.toLowerCase() === taskIdOrKey.toLowerCase() ||
        t.key.toLowerCase() === taskIdOrKey.toLowerCase(),
    );
    if (cached && this.selectedTask()?.id !== cached.id) {
      this.selectedTask.set({
        ...cached,
        comments: [],
        commentThreads: [],
      });
    }
    try {
      const detail = await firstValueFrom(
        this.http.get<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskIdOrKey)}`),
      );
      this.selectedTask.set(detail);
      this.syncTaskSummaryInList(detail);
      const needsBoard =
        this.boards().length === 0 ||
        this.activeBoardId() !== detail.boardId ||
        this.tasks().length === 0;
      if (needsBoard) {
        if (loadInBackground) {
          void this.loadBoardWorkspace(detail.boardId).catch(() => {});
        } else {
          await this.loadBoardWorkspace(detail.boardId);
        }
      }
      return detail;
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Задача не найдена');
      throw err;
    }
  }

  async createBoard(body: Record<string, unknown>): Promise<TaskBoardView> {
    const created = await firstValueFrom(
      this.http.post<TaskBoardView>(`${this.apiBase}/boards`, body),
    );
    await this.loadAll();
    await this.loadBoardWorkspace(created.id);
    return created;
  }

  async updateBoard(boardIdOrSlug: string, body: Record<string, unknown>): Promise<TaskBoardView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    const updated = await firstValueFrom(
      this.http.patch<TaskBoardView>(`${this.apiBase}/boards/${encodeURIComponent(boardIdOrSlug)}`, body),
    );
    this.boards.update((prev) =>
      prev.some((b) => b.id === updated.id)
        ? prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b))
        : [...prev, updated],
    );
    // Keep local task statuses aligned if a removed column caused server-side fallback migration
    if (updated.columns.length > 0) {
      const validIds = new Set(updated.columns.map((c) => c.id));
      const fallbackStatus = updated.columns[0].id;
      this.tasks.update((list) =>
        list.map((t) =>
          t.boardId === updated.id && !validIds.has(t.status) ? { ...t, status: fallbackStatus } : t,
        ),
      );
    }
    return updated;
  }

  async reorderColumns(boardId: string, columns: TaskBoardColumn[]): Promise<void> {
    if (columns.length === 0) return;
    const prevBoards = this.boards();
    this.skipSseRefreshUntil = Date.now() + 800;

    // Optimistic layout commit on Frame 1 (zero snap-back or network lag)
    this.boards.update((prev) =>
      prev.map((b) => (b.id === boardId ? { ...b, columns } : b)),
    );

    try {
      const updated = await firstValueFrom(
        this.http.patch<TaskBoardView>(`${this.apiBase}/boards/${encodeURIComponent(boardId)}`, {
          columns,
        }),
      );
      this.boards.update((prev) =>
        prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)),
      );
    } catch (err) {
      this.boards.set(prevBoards);
      this.error.set(err instanceof Error ? err.message : 'Ошибка сохранения порядка колонок');
    }
  }

  async createTask(body: Record<string, unknown>): Promise<TaskDetailView> {
    const created = await firstValueFrom(
      this.http.post<TaskDetailView>(`${this.apiBase}/tasks`, body),
    );
    await this.loadBoardWorkspace(created.boardId);
    return created;
  }

  async updateTask(taskId: string, body: Record<string, unknown>): Promise<TaskDetailView> {
    const updated = await firstValueFrom(
      this.http.patch<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}`, body),
    );
    await this.loadBoardWorkspace(updated.boardId);
    if (this.selectedTask()?.id === updated.id) {
      this.selectedTask.set(updated);
    }
    return updated;
  }

  async reorderTasks(boardId: string, items: TaskReorderItem[]): Promise<void> {
    if (items.length === 0) return;
    const prevTasks = this.tasks();
    const byId = new Map(items.map((i) => [i.id, i]));
    this.skipSseRefreshUntil = Date.now() + 800;

    // Optimistic layout commit on Frame 1 (zero snap-back or network lag)
    this.tasks.update((list) =>
      list
        .map((t) => {
          const upd = byId.get(t.id);
          return upd ? { ...t, status: upd.status, position: upd.position } : t;
        })
        .sort((a, b) => a.position - b.position),
    );

    try {
      await firstValueFrom(
        this.http.post(`${this.apiBase}/boards/${encodeURIComponent(boardId)}/tasks/reorder`, {
          items,
        }),
      );
    } catch (err) {
      this.tasks.set(prevTasks);
      this.error.set(err instanceof Error ? err.message : 'Ошибка сохранения порядка карточек');
    }
  }

  async reorderTodos(taskId: string, todoItems: TaskTodoItem[]): Promise<void> {
    const prevSelected = this.selectedTask();
    const prevTasks = this.tasks();
    this.skipSseRefreshUntil = Date.now() + 800;

    if (prevSelected?.id === taskId) {
      this.selectedTask.set({ ...prevSelected, todoItems });
    }
    this.tasks.update((list) =>
      list.map((t) => (t.id === taskId ? { ...t, todoItems } : t)),
    );

    try {
      const updated = await firstValueFrom(
        this.http.patch<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}`, {
          todoItems,
        }),
      );
      if (this.selectedTask()?.id === updated.id) {
        this.selectedTask.set(updated);
      }
      this.tasks.update((list) =>
        list.map((t) => (t.id === updated.id ? { ...t, todoItems: updated.todoItems } : t)),
      );
    } catch (err) {
      this.selectedTask.set(prevSelected);
      this.tasks.set(prevTasks);
      this.error.set(err instanceof Error ? err.message : 'Ошибка сохранения порядка чек-листа');
    }
  }

  async updateTodoItems(taskId: string, todoItems: TaskTodoItem[]): Promise<void> {
    await this.reorderTodos(taskId, todoItems);
  }

  async syncHeroes(): Promise<TaskTrackerAccountView[]> {
    const accounts = await firstValueFrom(
      this.http.post<TaskTrackerAccountView[]>(`${this.apiBase}/accounts/sync-heroes`, {}),
    );
    this.accounts.set(accounts);
    return accounts;
  }

  async deleteTask(taskId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}`));
    if (this.selectedTask()?.id === taskId) {
      this.selectedTask.set(null);
    }
    await this.loadBoardWorkspace(this.activeBoardId());
  }

  async assignPerformer(taskId: string, accountId: string, role: TaskPerformerRole = 'PERFORMER'): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    const updated = await firstValueFrom(
      this.http.post<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/performers`, {
        accountId,
        role,
      }),
    );
    if (this.selectedTask()?.id === updated.id) {
      this.selectedTask.set(updated);
    }
    this.syncTaskSummaryInList(updated);
    return updated;
  }

  async removePerformer(taskId: string, accountId: string): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    const updated = await firstValueFrom(
      this.http.delete<TaskDetailView>(
        `${this.apiBase}/tasks/${encodeURIComponent(taskId)}/performers/${encodeURIComponent(accountId)}`,
      ),
    );
    if (this.selectedTask()?.id === updated.id) {
      this.selectedTask.set(updated);
    }
    this.syncTaskSummaryInList(updated);
    return updated;
  }

  async toggleTodo(taskId: string, todoId: string): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    const updated = await firstValueFrom(
      this.http.post<TaskDetailView>(
        `${this.apiBase}/tasks/${encodeURIComponent(taskId)}/todos/${encodeURIComponent(todoId)}/toggle`,
        { completedBy: this.activeAccount()?.displayName || 'user' },
      ),
    );
    if (this.selectedTask()?.id === updated.id) {
      this.selectedTask.set(updated);
    }
    this.syncTaskSummaryInList(updated);
    return updated;
  }

  async linkTask(taskId: string, targetTaskId: string, linkType: TaskLinkType, note?: string): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/links`, {
        targetTaskId,
        linkType,
        note,
      }),
    );
    const detail = await this.fetchTaskDetail(taskId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async unlinkTask(taskId: string, linkId: string): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.delete(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/links/${encodeURIComponent(linkId)}`),
    );
    const detail = await this.fetchTaskDetail(taskId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async addComment(taskId: string, body: string, parentCommentId?: string): Promise<TaskDetailView> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/comments`, {
        authorAccountId: this.activeAccountId(),
        body,
        parentCommentId,
      }),
    );
    const detail = await this.fetchTaskDetail(taskId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async toggleCommentLike(commentId: string, taskId?: string): Promise<TaskDetailView | null> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.post(`${this.apiBase}/comments/${encodeURIComponent(commentId)}/like`, {
        accountId: this.activeAccountId(),
      }),
    );
    const targetId = taskId ?? this.selectedTask()?.id;
    if (!targetId) return null;
    const detail = await this.fetchTaskDetail(targetId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async toggleCommentPin(commentId: string, isPinned: boolean, taskId?: string): Promise<TaskDetailView | null> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.patch(`${this.apiBase}/comments/${encodeURIComponent(commentId)}`, { isPinned }),
    );
    const targetId = taskId ?? this.selectedTask()?.id;
    if (!targetId) return null;
    const detail = await this.fetchTaskDetail(targetId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async deleteComment(commentId: string, taskId?: string): Promise<TaskDetailView | null> {
    this.skipSseRefreshUntil = Date.now() + 800;
    await firstValueFrom(
      this.http.delete(`${this.apiBase}/comments/${encodeURIComponent(commentId)}`),
    );
    const targetId = taskId ?? this.selectedTask()?.id;
    if (!targetId) return null;
    const detail = await this.fetchTaskDetail(targetId);
    if (this.selectedTask()?.id === detail.id) {
      this.selectedTask.set(detail);
    }
    return detail;
  }

  async uploadMedia(file: File, caption?: string): Promise<TaskMediaAttachment> {
    const form = new FormData();
    form.append('file', file);
    form.append('folderPath', `tasks/${this.activeBoard()?.slug || 'boards'}`);
    if (caption) form.append('caption', caption);
    return firstValueFrom(
      this.http.post<TaskMediaAttachment>(`${this.apiBase}/media/upload`, form),
    );
  }

  async bindAccount(body: Record<string, unknown>): Promise<TaskTrackerAccountView> {
    const acc = await firstValueFrom(
      this.http.post<TaskTrackerAccountView>(`${this.apiBase}/accounts/bind`, body),
    );
    await this.loadBoardWorkspace(this.activeBoardId());
    this.activeAccountId.set(acc.id);
    return acc;
  }

  async loadDiary(actorOrAccountId: string): Promise<void> {
    const diary = await firstValueFrom(
      this.http.get<CharacterTaskDiaryView>(
        `${this.apiBase}/accounts/${encodeURIComponent(actorOrAccountId)}/diary`,
      ),
    );
    this.activeDiary.set(diary);
  }

  async loadSeasonsOverview(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<SeasonsOverviewResponse>(`${this.apiBase}/tasks/seasons/overview`),
    );
    this.seasonsOverview.set(res);
  }

  async syncTaskSeasons(taskId: string): Promise<any> {
    const res = await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/sync-seasons`, {}),
    );
    await this.refreshSelectedTask();
    return res;
  }

  async triggerImpulse(triggerType: string, taskId?: string): Promise<any> {
    const res = await firstValueFrom(
      this.http.post(`${this.apiBase}/flows/impulse`, { triggerType, taskId, source: 'lemon-tasks-ui' }),
    );
    await this.loadBoardWorkspace(this.activeBoardId());
    await this.refreshSelectedTask();
    return res;
  }

  async shareToTimeline(taskId: string, boardId: string): Promise<any> {
    const res = await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/share-timeline`, {
        boardId,
        actorId: this.activeAccount()?.actorId || undefined,
      }),
    );
    await this.refreshSelectedTask();
    return res;
  }

  connectStream(): void {
    if (this.sse || typeof EventSource === 'undefined') return;
    this.sse = new EventSource(`${this.apiBase}/tasks/stream`);
    this.sse.onopen = () => this.sseConnected.set(true);
    this.sse.onerror = () => this.sseConnected.set(false);
    const refresh = () => {
      if (Date.now() < this.skipSseRefreshUntil) return;
      void this.loadBoardWorkspace(this.activeBoardId());
      void this.refreshSelectedTask();
    };
    this.sse.addEventListener('tasks.board_created', refresh);
    this.sse.addEventListener('tasks.board_updated', refresh);
    this.sse.addEventListener('tasks.task_created', refresh);
    this.sse.addEventListener('tasks.task_updated', refresh);
    this.sse.addEventListener('tasks.task_moved', refresh);
    this.sse.addEventListener('tasks.task_deleted', refresh);
    this.sse.addEventListener('comments.comment_added', refresh);
    this.sse.addEventListener('comments.comment_liked', refresh);
  }

  disconnectStream(): void {
    if (this.sse) {
      this.sse.close();
      this.sse = null;
      this.sseConnected.set(false);
    }
  }
}
