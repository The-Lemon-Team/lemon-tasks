import {
  TaskActivityEntryView,
  TaskBoardColumn,
  TaskBoardView,
  TaskCommentView,
  TaskLinkType,
  TaskLinkView,
  TaskMediaAttachment,
  TaskPerformerRole,
  TaskPerformerView,
  TaskPriority,
  TaskTodoItem,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import {
  DEFAULT_BOARD_COLUMNS,
  INITIAL_ACCOUNTS_SEED,
  INITIAL_BOARDS_SEED,
  INITIAL_COMMENTS_SEED,
  INITIAL_TASKS_SEED,
} from './tasks.seed';

export interface MemoryLinkRecord {
  id: string;
  sourceTaskId: string;
  targetTaskId: string;
  linkType: TaskLinkType;
  note: string | null;
  createdAt: string;
}

export interface MemoryPerformerRecord {
  accountId: string;
  role: TaskPerformerRole;
  assignedAt: string;
}

export interface MemoryTasksStore {
  accounts: Map<string, TaskTrackerAccountView>;
  boards: Map<string, TaskBoardView>;
  tasks: Map<string, Omit<TaskView, 'performers' | 'links' | 'commentsCount'>>;
  performers: Map<string, MemoryPerformerRecord[]>;
  links: Map<string, MemoryLinkRecord>;
  comments: Map<string, TaskCommentView>;
  activity: TaskActivityEntryView[];
}

export function toSlug(input: string, fallback = 'board'): string {
  const cleaned = (input || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

export function normalizeTodoItems(raw: any[] | undefined, authorFallback?: string): TaskTodoItem[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  return raw
    .filter((item) => item && typeof item.title === 'string' && item.title.trim())
    .map((item, idx) => {
      const completed = Boolean(item.completed);
      const rawAssignees = [
        ...(Array.isArray(item.assigneeAccountIds) ? item.assigneeAccountIds : []),
        ...(typeof item.assigneeAccountId === 'string' ? [item.assigneeAccountId] : []),
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const assigneeAccountIds = Array.from(new Set(rawAssignees));
      return {
        id: item.id || `todo-${Date.now()}-${idx + 1}`,
        title: item.title.trim(),
        completed,
        priority: item.priority || 'MEDIUM',
        scope: item.scope || 'PROJECT',
        targetAppName: item.targetAppName,
        author: item.author || authorFallback || 'lemon-tasks',
        ...(assigneeAccountIds.length > 0 ? { assigneeAccountIds } : {}),
        isReactive: Boolean(item.isReactive),
        triggerType: item.triggerType || (item.isReactive ? 'FLOW_EVENT' : 'MANUAL'),
        triggerDescription: item.triggerDescription,
        targetFilter: item.targetFilter,
        completedBy: item.completedBy ?? (completed ? 'manual' : null),
        createdAt: item.createdAt || now,
        completedAt: completed ? item.completedAt || now : null,
      };
    });
}

export function normalizeMediaAttachments(raw: any[] | undefined): TaskMediaAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m.url === 'string' && m.url.trim())
    .map((m, idx) => ({
      id: m.id || `media-${Date.now()}-${idx + 1}`,
      mediaAssetId: m.mediaAssetId ?? null,
      url: m.url.trim(),
      thumbnailUrl: m.thumbnailUrl ?? m.url.trim(),
      filename: m.filename ?? null,
      mimeType: m.mimeType ?? null,
      sizeBytes: typeof m.sizeBytes === 'number' ? m.sizeBytes : null,
      caption: m.caption ?? null,
      kind: m.kind ?? 'IMAGE',
    }));
}

export function createSeededMemoryStore(): MemoryTasksStore {
  const now = new Date().toISOString();
  const accounts = new Map<string, TaskTrackerAccountView>();
  for (const acc of INITIAL_ACCOUNTS_SEED) {
    accounts.set(acc.id, { ...acc, createdAt: now, updatedAt: now });
  }

  const boards = new Map<string, TaskBoardView>();
  for (const b of INITIAL_BOARDS_SEED) {
    boards.set(b.id, {
      ...b,
      columns: b.columns.map((c) => ({ ...c })),
      tasksCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  const tasks = new Map<string, Omit<TaskView, 'performers' | 'links' | 'commentsCount'>>();
  const performers = new Map<string, MemoryPerformerRecord[]>();
  for (let i = 0; i < INITIAL_TASKS_SEED.length; i++) {
    const t = INITIAL_TASKS_SEED[i];
    tasks.set(t.id, {
      id: t.id,
      boardId: t.boardId,
      key: t.key,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      taskKind: t.taskKind,
      reporterAccountId: t.reporterAccountId,
      todoItems: normalizeTodoItems(t.todoItems),
      tags: [...t.tags],
      mediaAttachments: [],
      lemonCoreFlowId: null,
      lemonCoreFlowType: null,
      lemonCoreFlowStatus: null,
      seasonsNoteId: null,
      seasonsFeedSlug: null,
      timelineBoardId: null,
      timelineNoteId: null,
      towerElement: t.towerElement ?? null,
      dueDate: null,
      position: i,
      createdAt: now,
      updatedAt: now,
      completedAt: t.status === 'DONE' ? now : null,
    });
    performers.set(
      t.id,
      t.performers.map((p) => ({
        accountId: p.accountId,
        role: p.role,
        assignedAt: now,
      })),
    );
  }

  const links = new Map<string, MemoryLinkRecord>();
  links.set('link-seed-1', {
    id: 'link-seed-1',
    sourceTaskId: 'task-lt-1',
    targetTaskId: 'task-lt-2',
    linkType: 'RELATES_TO',
    note: 'Дневник героев строится поверх аккаунтов трекера',
    createdAt: now,
  });

  const comments = new Map<string, TaskCommentView>();
  for (const c of INITIAL_COMMENTS_SEED) {
    comments.set(c.id, { ...c, createdAt: now, updatedAt: now });
  }

  return {
    accounts,
    boards,
    tasks,
    performers,
    links,
    comments,
    activity: [],
  };
}

export function mapAccountRow(row: any): TaskTrackerAccountView {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    actorId: row.actor_id ?? null,
    profileId: row.profile_id ?? null,
    towerElement: row.tower_element ?? null,
    avatarIcon: row.avatar_icon ?? null,
    avatarImageUrl: row.avatar_image_url ?? null,
    roleLabel: row.role_label ?? null,
    seasonsStreamSlug: row.seasons_stream_slug || 'lemon-tasks',
    seasonsFeedSlug: row.seasons_feed_slug,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function mapBoardRow(row: any, tasksCount = 0): TaskBoardView {
  const cols: TaskBoardColumn[] = Array.isArray(row.columns)
    ? row.columns
    : DEFAULT_BOARD_COLUMNS;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description ?? null,
    keyPrefix: row.key_prefix || 'LT',
    columns: cols,
    towerElement: row.tower_element ?? null,
    seasonsStreamSlug: row.seasons_stream_slug || 'lemon-tasks',
    seasonsFeedSlug: row.seasons_feed_slug,
    defaultFlowId: row.default_flow_id ?? null,
    timelineBoardId: row.timeline_board_id ?? null,
    tasksCount,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function mapCommentRow(row: any): TaskCommentView {
  return {
    id: row.id,
    taskId: row.task_id,
    parentCommentId: row.parent_comment_id ?? null,
    authorAccountId: row.author_account_id,
    authorActorId: row.author_actor_id ?? null,
    authorName: row.author_name,
    authorAvatar: row.author_avatar ?? null,
    body: row.body,
    mediaAttachments: Array.isArray(row.media_attachments) ? row.media_attachments : [],
    likesCount: Number(row.likes_count ?? 0),
    likedByAccountIds: Array.isArray(row.liked_by_account_ids) ? row.liked_by_account_ids : [],
    isPinned: Boolean(row.is_pinned),
    isEdited: Boolean(row.is_edited),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function resolvePerformerView(
  account: TaskTrackerAccountView | undefined,
  accountId: string,
  role: TaskPerformerRole,
  assignedAt: string,
): TaskPerformerView {
  return {
    accountId,
    actorId: account?.actorId ?? null,
    handle: account?.handle ?? accountId,
    displayName: account?.displayName ?? accountId,
    avatarIcon: account?.avatarIcon ?? null,
    avatarImageUrl: account?.avatarImageUrl ?? null,
    towerElement: account?.towerElement ?? null,
    role,
    assignedAt,
  };
}

export function mapLinkRowForTask(
  taskId: string,
  link: MemoryLinkRecord,
  tasksById: Map<string, { id: string; boardId: string; key: string; title: string; status: string; priority: TaskPriority }>,
): TaskLinkView {
  const isOutgoing = link.sourceTaskId === taskId;
  const peerId = isOutgoing ? link.targetTaskId : link.sourceTaskId;
  const peer = tasksById.get(peerId);
  return {
    id: link.id,
    sourceTaskId: link.sourceTaskId,
    targetTaskId: link.targetTaskId,
    linkType: link.linkType,
    direction: isOutgoing ? 'OUTGOING' : 'INCOMING',
    note: link.note ?? null,
    peerTask: peer
      ? {
          id: peer.id,
          boardId: peer.boardId,
          key: peer.key,
          title: peer.title,
          status: peer.status,
          priority: peer.priority,
        }
      : null,
    createdAt: link.createdAt,
  };
}
