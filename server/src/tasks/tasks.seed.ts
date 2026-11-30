import {
  TaskBoardColumn,
  TaskBoardView,
  TaskCommentView,
  TaskTrackerAccountView,
} from '@lemon/tasks-sdk';

export const DEFAULT_BOARD_COLUMNS: TaskBoardColumn[] = [
  { id: 'BACKLOG', title: 'Бэклог', color: 'slate', order: 0 },
  { id: 'TODO', title: 'К выполнению', color: 'sky', order: 1 },
  { id: 'IN_PROGRESS', title: 'В работе', color: 'amber', order: 2 },
  { id: 'IN_REVIEW', title: 'На проверке', color: 'violet', order: 3 },
  { id: 'DONE', title: 'Готово', color: 'emerald', order: 4 },
];

export const INITIAL_ACCOUNTS_SEED: Array<
  Omit<TaskTrackerAccountView, 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'acc-task-alexey',
    handle: 'alexey_bathrobe',
    displayName: 'Алексей (в халате)',
    actorId: 'actor-alexey',
    profileId: '1f3e6a64-721c-4d1d-8d52-6c3f4e30d30b',
    towerElement: null,
    avatarIcon: 'alexey',
    avatarImageUrl: null,
    roleLabel: 'Архитектор Уюта & Мастер',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-alexey',
  },
  {
    id: 'acc-task-alisa',
    handle: 'alisa_earth',
    displayName: 'Алиса',
    actorId: 'actor-alisa',
    profileId: null,
    towerElement: 'EARTH',
    avatarIcon: 'alisa',
    avatarImageUrl: null,
    roleLabel: 'Приёмка, дизайн и эстетика влажных облачков',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-alisa',
  },
  {
    id: 'acc-task-berkhoven',
    handle: 'berkhoven_water',
    displayName: 'Берховен',
    actorId: 'actor-berkhoven',
    profileId: null,
    towerElement: 'WATER',
    avatarIcon: 'berkhoven',
    avatarImageUrl: null,
    roleLabel: 'Потоки, посредники и архитектура БД',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-berkhoven',
  },
  {
    id: 'acc-task-ansy',
    handle: 'ansy_fire',
    displayName: 'Анси (Ansy)',
    actorId: 'actor-ansy',
    profileId: null,
    towerElement: 'FIRE',
    avatarIcon: 'ansy',
    avatarImageUrl: null,
    roleLabel: 'Фронтенд-витрины, карточки и промо',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-ansy',
  },
  {
    id: 'acc-task-akin',
    handle: 'akin_fire',
    displayName: 'Акин',
    actorId: 'actor-akin',
    profileId: null,
    towerElement: 'FIRE',
    avatarIcon: 'akin',
    avatarImageUrl: null,
    roleLabel: 'Реактивная полировка и баланс',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-akin',
  },
  {
    id: 'acc-task-easy',
    handle: 'easy_air',
    displayName: 'Изи (Easy)',
    actorId: 'actor-easy',
    profileId: null,
    towerElement: 'AIR',
    avatarIcon: 'easy',
    avatarImageUrl: null,
    roleLabel: 'Архитектура шины, шардов и конструкторов',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-easy',
  },
  {
    id: 'acc-task-starleader',
    handle: 'starleader',
    displayName: 'ТимЛид Старлидер',
    actorId: 'actor-starleader',
    profileId: null,
    towerElement: null,
    avatarIcon: 'starleader',
    avatarImageUrl: null,
    roleLabel: 'Координация спринтов и интеграций',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-starleader',
  },
  {
    id: 'acc-task-antigravity-agent',
    handle: 'antigravity_agent',
    displayName: 'Antigravity Agent',
    actorId: 'actor-antigravity-agent',
    profileId: 'a7e49c10-9100-4b22-a811-9000a6e17001',
    towerElement: 'GENESIS',
    avatarIcon: 'antigravity-agent',
    avatarImageUrl: null,
    roleLabel: 'ИИ-агент разработки Lemon Stack',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-antigravity-agent',
  },
];

export const INITIAL_BOARDS_SEED: Array<
  Omit<TaskBoardView, 'tasksCount' | 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'board-lemon-stack',
    slug: 'lemon-stack',
    title: 'Lemon Stack Core Board',
    description:
      'Главная доска задач экосистемы Lemon Stack (не привязана к башням — башни подключают её как модуль).',
    keyPrefix: 'LT',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: null,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-lemon-stack',
    defaultFlowId: null,
    timelineBoardId: 'board-global-day',
  },
  {
    id: 'board-vibe-roomer',
    slug: 'vibe-roomer',
    title: 'Vibe-Roomer & Design Sprint',
    description: 'Отдельная доска для дизайн-спринтов, комнат и реактивных UI-модулей.',
    keyPrefix: 'VR',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: null,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-vibe-roomer',
    defaultFlowId: null,
    timelineBoardId: 'board-coding-sessions',
  },
];

export interface SeedTaskEntry {
  id: string;
  boardId: string;
  key: string;
  title: string;
  description: string;
  status: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  taskKind: 'TASK' | 'STORY' | 'BUG' | 'EPIC' | 'FLOW_TASK';
  reporterAccountId: string;
  performers: Array<{ accountId: string; role: 'LEAD' | 'PERFORMER' | 'REVIEWER' | 'OBSERVER' }>;
  tags: string[];
  todoItems: Array<{
    id: string;
    title: string;
    completed: boolean;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH';
    isReactive?: boolean;
    triggerType?: 'MANUAL' | 'FLOW_EVENT' | 'SERVICE_REGISTERED' | 'HEALTHCHECK_PING';
    triggerDescription?: string;
  }>;
  towerElement?: string | null;
}

export const INITIAL_TASKS_SEED: SeedTaskEntry[] = [
  {
    id: 'task-lt-1',
    boardId: 'board-lemon-stack',
    key: 'LT-1',
    title: 'Запустить независимый модуль Task Tracker для Lemon Stack',
    description:
      'Выделить трекер задач в самостоятельный сервис с Kanban-доской, комментариями как в YouTube, связями между задачами, медиа через Media Hub и обзором в Lemon Seasons.',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    taskKind: 'EPIC',
    reporterAccountId: 'acc-task-alexey',
    performers: [
      { accountId: 'acc-task-berkhoven', role: 'LEAD' },
      { accountId: 'acc-task-ansy', role: 'PERFORMER' },
      { accountId: 'acc-task-antigravity-agent', role: 'PERFORMER' },
    ],
    tags: ['lemon-tasks', 'architecture', 'kanban'],
    todoItems: [
      {
        id: 'todo-lt1-1',
        title: 'Поднять Postgres-схему boards, tasks, performers, links, comments',
        completed: true,
        priority: 'HIGH',
      },
      {
        id: 'todo-lt1-2',
        title: 'Интегрировать @lemon/seasons-neurons и @lemon/media-hub-neurons',
        completed: true,
        priority: 'HIGH',
      },
      {
        id: 'todo-lt1-3',
        title: 'Подключить потоки lemon-core (FSM/Observer) для авто-реакции чек-листов',
        completed: false,
        priority: 'MEDIUM',
        isReactive: true,
        triggerType: 'FLOW_EVENT',
        triggerDescription: 'Закрывается при приходе FLOW_EVENT от lemon-core',
      },
    ],
  },
  {
    id: 'task-lt-2',
    boardId: 'board-lemon-stack',
    key: 'LT-2',
    title: 'Связать аккаунты героев (/party/heroes) с дневником задач',
    description:
      'Обеспечить двустороннюю привязку ArenaActor / Profile к TaskTrackerAccountView, чтобы каждый герой видел свои задачи, комментарии и прогресс.',
    status: 'TODO',
    priority: 'HIGH',
    taskKind: 'STORY',
    reporterAccountId: 'acc-task-starleader',
    performers: [
      { accountId: 'acc-task-easy', role: 'LEAD' },
      { accountId: 'acc-task-alisa', role: 'REVIEWER' },
    ],
    tags: ['party-heroes', 'accounts', 'diary'],
    todoItems: [
      {
        id: 'todo-lt2-1',
        title: 'Экспортировать компонент <lemon-hero-task-diary> из @lemon/tasks-ui',
        completed: true,
        priority: 'HIGH',
      },
      {
        id: 'todo-lt2-2',
        title: 'Отобразить дневник задач на странице /party/heroes в lemon-universe',
        completed: false,
        priority: 'MEDIUM',
      },
    ],
  },
  {
    id: 'task-lt-3',
    boardId: 'board-lemon-stack',
    key: 'LT-3',
    title: 'Подготовить шаринг карточки задачи в TimeLines Board',
    description:
      'Добавить публикацию снапшота задачи на выбранный TimeLine-борд с сохранением timelineBoardId и timelineNoteId.',
    status: 'BACKLOG',
    priority: 'MEDIUM',
    taskKind: 'TASK',
    reporterAccountId: 'acc-task-alexey',
    performers: [{ accountId: 'acc-task-akin', role: 'PERFORMER' }],
    tags: ['timelines', 'cross-app'],
    todoItems: [
      {
        id: 'todo-lt3-1',
        title: 'Сформировать payload заметки для /api/timelines/notes',
        completed: false,
        priority: 'MEDIUM',
      },
    ],
  },
  {
    id: 'task-vr-1',
    boardId: 'board-vibe-roomer',
    key: 'VR-1',
    title: 'Дизайн влажных облачков для карточек задач и комнат',
    description: 'Собрать лёгкий визуальный слой карточек с природной атмосферой и мягкой типографикой.',
    status: 'IN_REVIEW',
    priority: 'MEDIUM',
    taskKind: 'STORY',
    reporterAccountId: 'acc-task-alisa',
    performers: [
      { accountId: 'acc-task-alisa', role: 'LEAD' },
      { accountId: 'acc-task-ansy', role: 'PERFORMER' },
    ],
    tags: ['design', 'clouds', 'vibe-roomer'],
    todoItems: [
      {
        id: 'todo-vr1-1',
        title: 'Загрузить референсы в Media Hub (tasks/vibe-roomer)',
        completed: false,
        priority: 'LOW',
      },
    ],
  },
];

export const INITIAL_COMMENTS_SEED: Array<
  Omit<TaskCommentView, 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'cmt-lt1-1',
    taskId: 'task-lt-1',
    parentCommentId: null,
    authorAccountId: 'acc-task-berkhoven',
    authorActorId: 'actor-berkhoven',
    authorName: 'Берховен',
    authorAvatar: 'berkhoven',
    body: 'Разделение на @lemon/tasks-sdk и @lemon/tasks-ui держит границы чистыми: башни смогут подключать доску так же, как экономику.',
    mediaAttachments: [],
    likesCount: 4,
    likedByAccountIds: ['acc-task-alexey', 'acc-task-alisa', 'acc-task-easy', 'acc-task-ansy'],
    isPinned: true,
    isEdited: false,
  },
  {
    id: 'cmt-lt1-2',
    taskId: 'task-lt-1',
    parentCommentId: 'cmt-lt1-1',
    authorAccountId: 'acc-task-ansy',
    authorActorId: 'actor-ansy',
    authorName: 'Анси (Ansy)',
    authorAvatar: 'ansy',
    body: 'Поддерживаю! В UI уже заложили YouTube-ветки комментариев и реактивные туду-айтемы.',
    mediaAttachments: [],
    likesCount: 2,
    likedByAccountIds: ['acc-task-berkhoven', 'acc-task-alexey'],
    isPinned: false,
    isEdited: false,
  },
];
