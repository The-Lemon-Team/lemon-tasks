import {
  ExternalSpaceTaskInput,
  normalizeTowerElement,
  resolveBoardIdForTower,
  TaskActivityEntryView,
  TaskBoardColumn,
  TaskBoardView,
  TaskCommentView,
  TaskKind,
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
  INITIAL_SPACE_BOUNTIES_SEED,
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
      const rewards = Array.isArray(item.rewards)
        ? item.rewards
            .filter((r: any) => r && typeof r.currency === 'string' && r.currency.trim() && Number(r.amount) > 0)
            .map((r: any) => ({ currency: r.currency.trim().toUpperCase(), amount: Number(r.amount) }))
        : undefined;
      const payoutTxIds = Array.isArray(item.payoutTxIds)
        ? Array.from(
            new Set(
              item.payoutTxIds
                .map((v: any) => (typeof v === 'string' ? v.trim() : ''))
                .filter(Boolean),
            ),
          ) as string[]
        : undefined;
      const paidAt = typeof item.paidAt === 'string' && item.paidAt.trim() ? item.paidAt.trim() : undefined;
      const economyPoolId =
        typeof item.economyPoolId === 'string' && item.economyPoolId.trim()
          ? item.economyPoolId.trim()
          : undefined;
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
        ...(rewards && rewards.length > 0 ? { rewards } : {}),
        ...(payoutTxIds && payoutTxIds.length > 0 ? { payoutTxIds } : {}),
        ...(paidAt ? { paidAt } : {}),
        ...(economyPoolId ? { economyPoolId } : {}),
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

export function mapSpaceStatusToBoardStatus(raw?: string | null): string {
  const s = (raw || '').trim().toUpperCase();
  if (s === 'COMPLETED' || s === 'DONE') return 'DONE';
  if (s === 'UNDER_REVIEW' || s === 'IN_REVIEW') return 'IN_REVIEW';
  if (s === 'IN_PROGRESS') return 'IN_PROGRESS';
  if (s === 'BACKLOG') return 'BACKLOG';
  return 'TODO';
}

export interface MigratedSpaceTaskDraft {
  id: string;
  boardId: string;
  key: string;
  title: string;
  description: string | null;
  status: string;
  priority: TaskPriority;
  taskKind: TaskKind;
  reporterAccountId: string | null;
  todoItems: TaskTodoItem[];
  tags: string[];
  timelineBoardId: string | null;
  seasonsFeedSlug: string;
  towerElement: string;
  performers: Array<{ accountId: string; role: TaskPerformerRole }>;
}

export function buildMigratedSpaceTaskDraft(
  input: ExternalSpaceTaskInput,
  boardsById: ReadonlyMap<string, Pick<TaskBoardView, 'id' | 'keyPrefix' | 'timelineBoardId' | 'seasonsFeedSlug'>>,
  accountsByActorOrId: ReadonlyMap<string, TaskTrackerAccountView>,
  keyNumber: number,
): MigratedSpaceTaskDraft {
  const tower = normalizeTowerElement(input.towerElement) ?? 'GENESIS';
  const boardId = resolveBoardIdForTower(tower);
  const board = boardsById.get(boardId);
  const prefix = board?.keyPrefix || 'GEN';
  const taskKey = `${prefix}-${keyNumber}`;

  const resolveAccountId = (actorOrId?: string | null): string | null => {
    const clean = (actorOrId || '').trim();
    if (!clean) return null;
    const acc = accountsByActorOrId.get(clean.toLowerCase());
    return acc?.id ?? null;
  };

  const performers: Array<{ accountId: string; role: TaskPerformerRole }> = [];
  const seenPerf = new Set<string>();
  const addPerformer = (actorOrId: string | null | undefined, role: TaskPerformerRole) => {
    const accountId = resolveAccountId(actorOrId);
    if (!accountId || seenPerf.has(accountId)) return;
    seenPerf.add(accountId);
    performers.push({ accountId, role });
  };
  addPerformer(input.assigneeActorId, 'LEAD');
  for (const p of input.participants ?? []) {
    addPerformer(p, 'PERFORMER');
  }

  const rewards =
    Array.isArray(input.rewards) && input.rewards.length > 0
      ? input.rewards.filter((r) => Number(r.amount) > 0)
      : Number(input.rewardAmount ?? 0) > 0
        ? [{ currency: input.currency || 'AP', amount: Number(input.rewardAmount) }]
        : [];
  const rewardSummary = rewards.map((r) => `${r.amount} ${r.currency}`).join(' + ');
  const primaryAmount = rewards.reduce((max, r) => Math.max(max, Number(r.amount || 0)), 0);
  const priority: TaskPriority = primaryAmount >= 1000 ? 'CRITICAL' : primaryAmount >= 400 ? 'HIGH' : 'MEDIUM';
  const taskKind: TaskKind = input.id.startsWith('bounty-1') ? 'EPIC' : 'STORY';

  const descriptionParts = [
    input.description?.trim() || '',
    rewardSummary ? `Награда: ${rewardSummary}` : '',
    input.issuer ? `Эмитент: ${input.issuer}` : '',
  ].filter(Boolean);

  const todoItems = normalizeTodoItems(
    (input.steps ?? []).map((step, idx) => {
      const assigneeId = resolveAccountId(step.assigneeActorId);
      const stepDone = String(step.status || '').toUpperCase() === 'DONE';
      return {
        id: step.stepId || `todo-${input.id}-${idx + 1}`,
        title: step.title,
        completed: stepDone,
        priority: 'MEDIUM',
        ...(assigneeId ? { assigneeAccountIds: [assigneeId] } : {}),
      };
    }),
    'lemon-economy',
  );

  const tags = Array.from(
    new Set(
      [
        `bounty:${input.id}`,
        'space-bounty',
        tower.toLowerCase(),
        ...(rewards.length > 0 ? [`reward:${rewards[0].amount}-${rewards[0].currency}`] : []),
      ].filter(Boolean),
    ),
  );

  const reporterAccountId =
    resolveAccountId('actor-alexey') ?? resolveAccountId('actor-starleader') ?? null;

  return {
    id: input.id,
    boardId,
    key: taskKey,
    title: input.title.trim(),
    description: descriptionParts.length > 0 ? descriptionParts.join('\n') : null,
    status: mapSpaceStatusToBoardStatus(input.status),
    priority,
    taskKind,
    reporterAccountId,
    todoItems,
    tags,
    timelineBoardId: input.sourceBoardId ?? board?.timelineBoardId ?? null,
    seasonsFeedSlug: board?.seasonsFeedSlug ?? `tasks-board-${tower.toLowerCase()}`,
    towerElement: tower,
    performers,
  };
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
  const boardTaskCounters = new Map<string, number>();

  for (let i = 0; i < INITIAL_TASKS_SEED.length; i++) {
    const t = INITIAL_TASKS_SEED[i];
    const nextPos = boardTaskCounters.get(t.boardId) ?? 0;
    boardTaskCounters.set(t.boardId, nextPos + 1);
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
      position: nextPos,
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

  const accountsIndex = new Map<string, TaskTrackerAccountView>();
  for (const acc of accounts.values()) {
    accountsIndex.set(acc.id.toLowerCase(), acc);
    if (acc.actorId) accountsIndex.set(acc.actorId.toLowerCase(), acc);
  }
  const keyCounters = new Map<string, number>();
  for (const spaceTask of INITIAL_SPACE_BOUNTIES_SEED) {
    const tower = normalizeTowerElement(spaceTask.towerElement) ?? 'GENESIS';
    const boardId = resolveBoardIdForTower(tower);
    const nextNum = (keyCounters.get(boardId) ?? 0) + 1;
    keyCounters.set(boardId, nextNum);
    const draft = buildMigratedSpaceTaskDraft(spaceTask, boards, accountsIndex, nextNum);
    const nextPos = boardTaskCounters.get(draft.boardId) ?? 0;
    boardTaskCounters.set(draft.boardId, nextPos + 1);
    tasks.set(draft.id, {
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
      position: nextPos,
      createdAt: now,
      updatedAt: now,
      completedAt: draft.status === 'DONE' ? now : null,
    });
    performers.set(
      draft.id,
      draft.performers.map((p) => ({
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

export function mapTaskRow(
  r: any,
): Omit<TaskView, 'performers' | 'links' | 'commentsCount'> {
  return {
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
  };
}

export function mapActivityRow(r: any): TaskActivityEntryView {
  return {
    id: r.id,
    taskId: r.task_id ?? null,
    boardId: r.board_id ?? null,
    actorAccountId: r.actor_account_id ?? null,
    eventType: r.event_type,
    summary: r.summary,
    payload: r.payload ?? {},
    createdAt: new Date(r.created_at).toISOString(),
  };
}
