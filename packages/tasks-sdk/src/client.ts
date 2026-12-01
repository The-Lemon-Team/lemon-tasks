import {
  BoardWorkspaceView,
  CharacterTaskDiaryView,
  EconomyTasksMigrationReport,
  ExternalSpaceTaskInput,
  TaskBoardView,
  TaskCommentView,
  TaskDetailView,
  TaskLinkType,
  TaskLinkView,
  TaskPerformerRole,
  TaskReorderItem,
  TaskTrackerAccountView,
  TaskView,
} from './types';

export class LemonTasksClient {
  constructor(private readonly baseUrl: string) {}

  private url(path: string): string {
    return `${this.baseUrl.replace(/\/+$/, '')}${path}`;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.url(path), {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as any)?.message || `HTTP ${res.status}`);
    }
    return data as T;
  }

  listBoards(towerElement?: string): Promise<TaskBoardView[]> {
    const qs = towerElement ? `?towerElement=${encodeURIComponent(towerElement)}` : '';
    return this.request(`/boards${qs}`);
  }

  getBoardByTower(towerElement: string): Promise<BoardWorkspaceView> {
    return this.request(`/boards/by-tower/${encodeURIComponent(towerElement)}`);
  }

  migrateFromEconomy(body?: {
    economyApiUrl?: string;
    tasks?: ExternalSpaceTaskInput[];
  }): Promise<EconomyTasksMigrationReport> {
    return this.request('/boards/migrate/economy', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    });
  }

  getBoardWorkspace(boardIdOrSlug: string): Promise<BoardWorkspaceView> {
    return this.request(`/boards/${encodeURIComponent(boardIdOrSlug)}`);
  }

  createBoard(body: Record<string, unknown>): Promise<TaskBoardView> {
    return this.request('/boards', { method: 'POST', body: JSON.stringify(body) });
  }

  updateBoard(boardIdOrSlug: string, body: Record<string, unknown>): Promise<TaskBoardView> {
    return this.request(`/boards/${encodeURIComponent(boardIdOrSlug)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  listTasks(query?: {
    boardId?: string;
    status?: string;
    performerActorId?: string;
    towerElement?: string;
    search?: string;
  }): Promise<TaskView[]> {
    const params = new URLSearchParams();
    if (query?.boardId) params.set('boardId', query.boardId);
    if (query?.status) params.set('status', query.status);
    if (query?.performerActorId) params.set('performerActorId', query.performerActorId);
    if (query?.towerElement) params.set('towerElement', query.towerElement);
    if (query?.search) params.set('search', query.search);
    const qs = params.toString();
    return this.request(`/tasks${qs ? `?${qs}` : ''}`);
  }

  getTask(taskIdOrKey: string): Promise<TaskDetailView> {
    return this.request(`/tasks/${encodeURIComponent(taskIdOrKey)}`);
  }

  createTask(body: Record<string, unknown>): Promise<TaskDetailView> {
    return this.request('/tasks', { method: 'POST', body: JSON.stringify(body) });
  }

  updateTask(taskId: string, body: Record<string, unknown>): Promise<TaskDetailView> {
    return this.request(`/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  reorderTasks(boardId: string, items: TaskReorderItem[]): Promise<{ updatedCount: number }> {
    return this.request(`/boards/${encodeURIComponent(boardId)}/tasks/reorder`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }

  deleteTask(taskId: string): Promise<{ deleted: boolean; id: string }> {
    return this.request(`/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
  }

  assignPerformer(
    taskId: string,
    body: { accountId?: string; actorId?: string; role?: TaskPerformerRole },
  ): Promise<TaskDetailView> {
    return this.request(`/tasks/${encodeURIComponent(taskId)}/performers`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  removePerformer(taskId: string, accountId: string): Promise<TaskDetailView> {
    return this.request(
      `/tasks/${encodeURIComponent(taskId)}/performers/${encodeURIComponent(accountId)}`,
      { method: 'DELETE' },
    );
  }

  addComment(
    taskId: string,
    body: {
      authorAccountId: string;
      body: string;
      parentCommentId?: string;
      mediaAttachments?: unknown[];
    },
  ): Promise<TaskCommentView> {
    return this.request(`/tasks/${encodeURIComponent(taskId)}/comments`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  toggleCommentLike(commentId: string, accountId: string): Promise<TaskCommentView> {
    return this.request(`/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'POST',
      body: JSON.stringify({ accountId }),
    });
  }

  linkTasks(
    taskId: string,
    body: { targetTaskId: string; linkType: TaskLinkType; note?: string },
  ): Promise<TaskLinkView> {
    return this.request(`/tasks/${encodeURIComponent(taskId)}/links`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  listAccounts(): Promise<TaskTrackerAccountView[]> {
    return this.request('/accounts');
  }

  bindAccount(body: Record<string, unknown>): Promise<TaskTrackerAccountView> {
    return this.request('/accounts/bind', { method: 'POST', body: JSON.stringify(body) });
  }

  getCharacterDiary(actorOrAccountId: string): Promise<CharacterTaskDiaryView> {
    return this.request(`/accounts/${encodeURIComponent(actorOrAccountId)}/diary`);
  }
}
