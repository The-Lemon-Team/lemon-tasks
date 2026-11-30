import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BoardWorkspaceView,
  CharacterTaskDiaryView,
  TaskBoardView,
  TaskDetailView,
  TaskLinkType,
  TaskMediaAttachment,
  TaskPerformerRole,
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
  readonly sseConnected = signal<boolean>(false);
  readonly loading = signal<boolean>(false);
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

  async loadBoardWorkspace(boardId: string): Promise<void> {
    this.activeBoardId.set(boardId);
    const ws = await firstValueFrom(
      this.http.get<BoardWorkspaceView>(`${this.apiBase}/boards/${encodeURIComponent(boardId)}`),
    );
    this.tasks.set(ws.tasks);
    this.accounts.set(ws.accounts);
    if (!ws.accounts.some((a) => a.id === this.activeAccountId()) && ws.accounts.length > 0) {
      this.activeAccountId.set(ws.accounts[0].id);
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

  async openTask(taskId: string): Promise<void> {
    const detail = await firstValueFrom(
      this.http.get<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}`),
    );
    this.selectedTask.set(detail);
  }

  async createBoard(body: Record<string, unknown>): Promise<TaskBoardView> {
    const created = await firstValueFrom(
      this.http.post<TaskBoardView>(`${this.apiBase}/boards`, body),
    );
    await this.loadAll();
    await this.loadBoardWorkspace(created.id);
    return created;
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

  async deleteTask(taskId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}`));
    if (this.selectedTask()?.id === taskId) {
      this.selectedTask.set(null);
    }
    await this.loadBoardWorkspace(this.activeBoardId());
  }

  async assignPerformer(taskId: string, accountId: string, role: TaskPerformerRole = 'PERFORMER'): Promise<void> {
    const updated = await firstValueFrom(
      this.http.post<TaskDetailView>(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/performers`, {
        accountId,
        role,
      }),
    );
    this.selectedTask.set(updated);
    await this.loadBoardWorkspace(updated.boardId);
  }

  async removePerformer(taskId: string, accountId: string): Promise<void> {
    const updated = await firstValueFrom(
      this.http.delete<TaskDetailView>(
        `${this.apiBase}/tasks/${encodeURIComponent(taskId)}/performers/${encodeURIComponent(accountId)}`,
      ),
    );
    this.selectedTask.set(updated);
    await this.loadBoardWorkspace(updated.boardId);
  }

  async toggleTodo(taskId: string, todoId: string): Promise<void> {
    const updated = await firstValueFrom(
      this.http.post<TaskDetailView>(
        `${this.apiBase}/tasks/${encodeURIComponent(taskId)}/todos/${encodeURIComponent(todoId)}/toggle`,
        { completedBy: this.activeAccount()?.displayName || 'user' },
      ),
    );
    this.selectedTask.set(updated);
    await this.loadBoardWorkspace(updated.boardId);
  }

  async linkTask(taskId: string, targetTaskId: string, linkType: TaskLinkType, note?: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/links`, {
        targetTaskId,
        linkType,
        note,
      }),
    );
    await this.refreshSelectedTask();
    await this.loadBoardWorkspace(this.activeBoardId());
  }

  async unlinkTask(taskId: string, linkId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/links/${encodeURIComponent(linkId)}`),
    );
    await this.refreshSelectedTask();
    await this.loadBoardWorkspace(this.activeBoardId());
  }

  async addComment(taskId: string, body: string, parentCommentId?: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiBase}/tasks/${encodeURIComponent(taskId)}/comments`, {
        authorAccountId: this.activeAccountId(),
        body,
        parentCommentId,
      }),
    );
    await this.refreshSelectedTask();
    await this.loadBoardWorkspace(this.activeBoardId());
  }

  async toggleCommentLike(commentId: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiBase}/comments/${encodeURIComponent(commentId)}/like`, {
        accountId: this.activeAccountId(),
      }),
    );
    await this.refreshSelectedTask();
  }

  async toggleCommentPin(commentId: string, isPinned: boolean): Promise<void> {
    await firstValueFrom(
      this.http.patch(`${this.apiBase}/comments/${encodeURIComponent(commentId)}`, { isPinned }),
    );
    await this.refreshSelectedTask();
  }

  async deleteComment(commentId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.apiBase}/comments/${encodeURIComponent(commentId)}`),
    );
    await this.refreshSelectedTask();
    await this.loadBoardWorkspace(this.activeBoardId());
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
      void this.loadBoardWorkspace(this.activeBoardId());
      void this.refreshSelectedTask();
    };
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
