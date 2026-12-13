export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskKind = 'TASK' | 'STORY' | 'BUG' | 'EPIC' | 'FLOW_TASK';
export type TaskPerformerRole = 'LEAD' | 'PERFORMER' | 'REVIEWER' | 'OBSERVER';
export type TaskLinkType = 'SUBTASK' | 'BLOCKS' | 'BLOCKED_BY' | 'RELATES_TO' | 'DUPLICATES';
export type TowerBoardElement = 'GENESIS' | 'FIRE' | 'WATER' | 'AIR' | 'EARTH';

export type TaskReactiveTriggerType =
  | 'MANUAL'
  | 'SERVICE_REGISTERED'
  | 'HEALTHCHECK_PING'
  | 'WORKER_TRIGGERED'
  | 'PORT_SHIELD'
  | 'CIRCUIT_BREAKER'
  | 'FLOW_EVENT'
  | 'TIMER_TICK'
  | 'BATCH_FLUSH';

export interface TaskBoardColumn {
  id: string;
  title: string;
  color: string;
  order: number;
}

export interface TaskBoardView {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  keyPrefix: string;
  columns: TaskBoardColumn[];
  towerElement: string | null;
  seasonsStreamSlug: string;
  seasonsFeedSlug: string;
  defaultFlowId: string | null;
  timelineBoardId: string | null;
  tasksCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskTrackerAccountView {
  id: string;
  handle: string;
  displayName: string;
  actorId: string | null;
  profileId: string | null;
  towerElement: string | null;
  avatarIcon: string | null;
  avatarImageUrl: string | null;
  roleLabel: string | null;
  seasonsStreamSlug: string;
  seasonsFeedSlug: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPerformerView {
  accountId: string;
  actorId: string | null;
  handle: string;
  displayName: string;
  avatarIcon: string | null;
  avatarImageUrl: string | null;
  towerElement: string | null;
  role: TaskPerformerRole;
  assignedAt: string;
}

export interface TaskTodoRewardItem {
  currency: string;
  amount: number;
}

export interface TaskTodoItem {
  id: string;
  title: string;
  completed: boolean;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  scope?: 'PROJECT' | 'APP';
  targetAppName?: string;
  author?: string;
  assigneeAccountIds?: string[];
  isReactive?: boolean;
  triggerType?: TaskReactiveTriggerType;
  triggerDescription?: string;
  targetFilter?: string;
  completedBy?: string | null;
  createdAt?: string;
  completedAt?: string | null;
  rewards?: TaskTodoRewardItem[];
  payoutTxIds?: string[];
  paidAt?: string | null;
  economyPoolId?: string | null;
}

export interface TaskMediaAttachment {
  id: string;
  mediaAssetId?: string | null;
  url: string;
  thumbnailUrl?: string | null;
  filename?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  caption?: string | null;
  kind?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
}

export interface TaskLinkPeerSummary {
  id: string;
  boardId: string;
  key: string;
  title: string;
  status: string;
  priority: TaskPriority;
}

export interface TaskLinkView {
  id: string;
  sourceTaskId: string;
  targetTaskId: string;
  linkType: TaskLinkType;
  direction: 'OUTGOING' | 'INCOMING';
  note: string | null;
  peerTask: TaskLinkPeerSummary | null;
  createdAt: string;
}

export interface TaskCommentView {
  id: string;
  taskId: string;
  parentCommentId: string | null;
  authorAccountId: string;
  authorActorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  mediaAttachments: TaskMediaAttachment[];
  likesCount: number;
  likedByAccountIds: string[];
  isPinned: boolean;
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentThreadNode {
  comment: TaskCommentView;
  replies: TaskCommentThreadNode[];
}

export interface TaskView {
  id: string;
  boardId: string;
  key: string;
  title: string;
  description: string | null;
  status: string;
  priority: TaskPriority;
  taskKind: TaskKind;
  reporterAccountId: string | null;
  performers: TaskPerformerView[];
  todoItems: TaskTodoItem[];
  tags: string[];
  mediaAttachments: TaskMediaAttachment[];
  links: TaskLinkView[];
  commentsCount: number;
  lemonCoreFlowId: string | null;
  lemonCoreFlowType: string | null;
  lemonCoreFlowStatus: string | null;
  seasonsNoteId: string | null;
  seasonsFeedSlug: string | null;
  timelineBoardId: string | null;
  timelineNoteId: string | null;
  towerElement: string | null;
  dueDate: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskDetailView extends TaskView {
  comments: TaskCommentView[];
  commentThreads: TaskCommentThreadNode[];
}

export interface TaskActivityEntryView {
  id: string;
  taskId: string | null;
  boardId: string | null;
  actorAccountId: string | null;
  eventType: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface CharacterTaskDiaryView {
  account: TaskTrackerAccountView;
  assignedTasks: TaskView[];
  reportedTasks: TaskView[];
  recentComments: TaskCommentView[];
  activity: TaskActivityEntryView[];
  stats: {
    assignedTotal: number;
    assignedOpen: number;
    assignedInProgress: number;
    assignedDone: number;
    todosTotal: number;
    todosCompleted: number;
    commentsCount: number;
  };
}

export interface BoardWorkspaceView {
  board: TaskBoardView;
  tasks: TaskView[];
  accounts: TaskTrackerAccountView[];
}

export interface TaskReorderItem {
  id: string;
  status: string;
  position: number;
}

export interface TasksStreamEvent {
  eventId: string;
  domain: 'tasks' | 'comments' | 'accounts' | 'flows' | 'seasons';
  event: string;
  boardId?: string | null;
  taskId?: string | null;
  actorId?: string | null;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface ExternalSpaceTaskInput {
  id: string;
  title: string;
  description?: string | null;
  towerElement?: string | null;
  issuer?: string | null;
  rewardAmount?: number;
  currency?: string;
  rewards?: Array<{ currency: string; amount: number }>;
  status?: string;
  assigneeActorId?: string | null;
  participants?: string[];
  steps?: Array<{
    stepId?: string;
    title: string;
    status?: string;
    assigneeActorId?: string | null;
  }>;
  projectSlug?: string | null;
  sourceBoardId?: string | null;
  sourceNoteId?: string | null;
}

export interface EconomyTasksMigrationReport {
  sourceUrl: string;
  boardsEnsured: string[];
  tasksScanned: number;
  tasksMigrated: number;
  tasksSkipped: number;
  boardMapping: Record<string, string>;
}
