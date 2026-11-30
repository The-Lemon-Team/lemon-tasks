import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  NoteMediaAttachmentInput,
  NoteTodoItem,
  SeasonsApiClient,
  SeasonsCombinatorBridge,
  SeasonsSseBus,
  computeTodoStats,
} from '@lemon/seasons-neurons';
import { TaskBoardView, TaskDetailView, TaskView } from '@lemon/tasks-sdk';
import { TasksBusService } from '../tasks/tasks-bus.service';
import { TasksService } from '../tasks/tasks.service';

export const TASKS_SEASONS_STREAM_SLUG = 'lemon-tasks';
export const TASKS_OVERVIEW_FEED_SLUG = 'tasks-overview';

@Injectable()
export class SeasonsIntegrationService implements OnModuleDestroy {
  private readonly logger = new Logger(SeasonsIntegrationService.name);
  public readonly baseUrl: string;
  private readonly client: SeasonsApiClient;
  private readonly bridge: SeasonsCombinatorBridge;
  private readonly sseBus: SeasonsSseBus;
  private ensuredStream = false;

  constructor(
    private readonly tasksService: TasksService,
    private readonly bus: TasksBusService,
  ) {
    this.baseUrl = (process.env.LEMON_SEASONS_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    const token =
      process.env.LEMON_SEASONS_TOKEN ||
      process.env.ADMIN_TOKEN ||
      'lenta_adm_master_permanent_7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c';

    this.client = new SeasonsApiClient({ baseUrl: this.baseUrl, token });
    this.bridge = new SeasonsCombinatorBridge({
      seasons: this.client,
      defaultStreamSlug: TASKS_SEASONS_STREAM_SLUG,
      defaultPrivacy: 'private',
      bestEffortTelemetry: true,
    });
    this.sseBus = new SeasonsSseBus({
      baseUrl: this.baseUrl,
      token,
      includeTopology: false,
    });
  }

  onModuleDestroy(): void {
    this.bridge.destroy();
    this.sseBus.disconnect();
  }

  async getStatus(): Promise<{ connected: boolean; baseUrl: string; streamSlug: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) });
      return {
        connected: res.ok,
        baseUrl: this.baseUrl,
        streamSlug: TASKS_SEASONS_STREAM_SLUG,
      };
    } catch (err) {
      return {
        connected: false,
        baseUrl: this.baseUrl,
        streamSlug: TASKS_SEASONS_STREAM_SLUG,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async ensureNamespace(boards: TaskBoardView[]): Promise<void> {
    if (this.ensuredStream) return;
    await this.bridge.ensureTopology({
      streamSlug: TASKS_SEASONS_STREAM_SLUG,
      streamTitle: 'Lemon Tasks Workspace',
      streamIcon: '✅',
      streamColor: '#f59e0b',
      privacy: 'private',
      feeds: [
        {
          slug: TASKS_OVERVIEW_FEED_SLUG,
          title: 'Tasks Overview (Feed-App)',
          description: 'Обзор задач и чек-листов Lemon Tasks для отображения в Lemon Seasons feed-app',
          icon: '📋',
          color: '#3b82f6',
          hashtags: ['lemon-tasks', 'overview'],
        },
        ...boards.map((b) => ({
          slug: b.seasonsFeedSlug,
          title: `${b.title} (${b.keyPrefix})`,
          description: b.description || undefined,
          icon: '🗂️',
          hashtags: ['lemon-tasks', b.slug],
        })),
      ],
    });
    this.ensuredStream = true;
  }

  async syncTaskToSeasons(taskOrId: TaskView | string): Promise<{
    synced: boolean;
    noteId?: string;
    feedSlug: string;
    error?: string;
  }> {
    const task: TaskDetailView =
      typeof taskOrId === 'string'
        ? await this.tasksService.getTask(taskOrId)
        : await this.tasksService.getTask(taskOrId.id);
    const boards = await this.tasksService.listBoards();
    const board = boards.find((b) => b.id === task.boardId);
    const feedSlug = board?.seasonsFeedSlug || TASKS_OVERVIEW_FEED_SLUG;

    const todoList: NoteTodoItem[] = task.todoItems.map((t) => ({
      id: t.id,
      title: t.title,
      completed: t.completed,
      priority: t.priority || 'MEDIUM',
      scope: t.scope || 'PROJECT',
      targetAppName: t.targetAppName,
      author: t.author || task.performers[0]?.displayName || 'lemon-tasks',
      createdAt: t.createdAt,
      completedAt: t.completedAt ?? null,
    }));

    const images: NoteMediaAttachmentInput[] = task.mediaAttachments.map((m, idx) => ({
      url: m.url,
      thumbnailUrl: m.thumbnailUrl ?? undefined,
      filename: m.filename ?? undefined,
      mimeType: m.mimeType ?? undefined,
      sizeBytes: m.sizeBytes ?? undefined,
      caption: m.caption ?? undefined,
      isMain: idx === 0,
      mediaAssetId: m.mediaAssetId ?? undefined,
    }));

    const performersLine =
      task.performers.length > 0
        ? task.performers.map((p) => `@${p.handle} (${p.role})`).join(', ')
        : 'Не назначены';
    const content = [
      task.description || task.title,
      '',
      `- **Статус**: \`${task.status}\` · **Приоритет**: \`${task.priority}\``,
      `- **Исполнители**: ${performersLine}`,
      `- **Связей с задачами**: ${task.links.length} · **Комментариев**: ${task.commentsCount}`,
    ].join('\n');

    try {
      await this.ensureNamespace(boards);
      const res = await this.bridge.ingestNote({
        externalId: `lemon-tasks:task:${task.id}`,
        title: `[${task.key}] ${task.title}`,
        content,
        summary: `${task.status} · ${task.priority} · ${performersLine}`,
        type: todoList.length > 0 ? 'PERIOD' : 'SINGLE',
        status: 'PUBLISHED',
        privacy: 'private',
        streamSlug: TASKS_SEASONS_STREAM_SLUG,
        feedSlug,
        icon: task.status === 'DONE' ? '✅' : '📌',
        author: task.performers[0]?.displayName || 'lemon-tasks',
        tags: Array.from(new Set(['lemon-tasks', task.key.toLowerCase(), task.status.toLowerCase(), ...task.tags])),
        origin: 'LEMON_TASKS',
        todoList: todoList.length > 0 ? todoList : undefined,
        images: images.length > 0 ? images : undefined,
        mediaAssetIds: images.map((i) => i.mediaAssetId).filter((v): v is string => Boolean(v)),
        metadata: {
          taskId: task.id,
          taskKey: task.key,
          boardId: task.boardId,
          status: task.status,
          priority: task.priority,
          performers: task.performers.map((p) => ({
            accountId: p.accountId,
            actorId: p.actorId,
            displayName: p.displayName,
          })),
          todoStats: computeTodoStats(todoList),
        },
      });

      await this.tasksService.recordSeasonsSync(task.id, res.noteId, feedSlug);
      this.bus.emit('seasons', 'task_synced', { taskId: task.id, noteId: res.noteId, feedSlug });
      return { synced: true, noteId: res.noteId, feedSlug };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Seasons sync skipped (${task.key}): ${message}`);
      return { synced: false, feedSlug, error: message };
    }
  }

  /**
   * Produces a feed-app-ready overview of tasks (live Seasons feed when online + local tasks projection fallback).
   */
  async getFeedOverview(feedSlug?: string): Promise<{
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
  }> {
    const targetFeed = feedSlug || TASKS_OVERVIEW_FEED_SLUG;
    const tasks = await this.tasksService.listTasks();
    const projectedNotes = tasks.map((t) => ({
      externalId: `lemon-tasks:task:${t.id}`,
      taskId: t.id,
      key: t.key,
      title: `[${t.key}] ${t.title}`,
      status: t.status,
      priority: t.priority,
      performers: t.performers.map((p) => p.displayName),
      todoStats: computeTodoStats(
        t.todoItems.map((i) => ({ id: i.id, title: i.title, completed: i.completed })),
      ),
      seasonsNoteId: t.seasonsNoteId,
      updatedAt: t.updatedAt,
    }));

    try {
      const page = await this.client.getStreamNotesPage(TASKS_SEASONS_STREAM_SLUG, {
        privacy: 'all',
        limit: 40,
        offset: 0,
      });
      return {
        connected: true,
        streamSlug: TASKS_SEASONS_STREAM_SLUG,
        feedSlug: targetFeed,
        remoteItems: page.items || [],
        projectedNotes,
      };
    } catch {
      return {
        connected: false,
        streamSlug: TASKS_SEASONS_STREAM_SLUG,
        feedSlug: targetFeed,
        remoteItems: [],
        projectedNotes,
      };
    }
  }
}
