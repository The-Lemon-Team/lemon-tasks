import { ACTORS_SEED, ArenaActorCardDto } from '@lemon/heroes-sdk';
import {
  ExternalSpaceTaskInput,
  TaskBoardColumn,
  TaskBoardView,
  TaskCommentView,
  TaskTrackerAccountView,
  TOWER_BOARD_IDS,
} from '@lemon/tasks-sdk';

export const DEFAULT_BOARD_COLUMNS: TaskBoardColumn[] = [
  { id: 'BACKLOG', title: 'Бэклог', color: 'slate', order: 0 },
  { id: 'TODO', title: 'К выполнению', color: 'sky', order: 1 },
  { id: 'IN_PROGRESS', title: 'В работе', color: 'amber', order: 2 },
  { id: 'IN_REVIEW', title: 'На проверке', color: 'violet', order: 3 },
  { id: 'DONE', title: 'Готово', color: 'emerald', order: 4 },
];

type SeedAccountEntry = Omit<TaskTrackerAccountView, 'createdAt' | 'updatedAt'>;

const LEGACY_ACCOUNT_OVERRIDES: Record<
  string,
  Partial<Pick<SeedAccountEntry, 'id' | 'handle' | 'displayName' | 'towerElement' | 'roleLabel'>>
> = {
  'actor-alexey': {
    id: 'acc-task-alexey',
    handle: 'alexey_bathrobe',
    displayName: 'Алексей (в халате)',
    roleLabel: 'Архитектор Уюта & Мастер',
  },
  'actor-alisa': {
    id: 'acc-task-alisa',
    handle: 'alisa_earth',
    displayName: 'Алиса',
    towerElement: 'EARTH',
    roleLabel: 'Приёмка, дизайн и эстетика влажных облачков',
  },
  'actor-berkhoven': {
    id: 'acc-task-berkhoven',
    handle: 'berkhoven_water',
    displayName: 'Берховен',
    towerElement: 'WATER',
    roleLabel: 'Потоки, посредники и архитектура БД',
  },
  'actor-ansy': {
    id: 'acc-task-ansy',
    handle: 'ansy_fire',
    displayName: 'Анси (Ansy)',
    towerElement: 'FIRE',
    roleLabel: 'Фронтенд-витрины, карточки и промо',
  },
  'actor-akin': {
    id: 'acc-task-akin',
    handle: 'akin_fire',
    displayName: 'Акин',
    towerElement: 'FIRE',
    roleLabel: 'Реактивная полировка и баланс',
  },
  'actor-easy': {
    id: 'acc-task-easy',
    handle: 'easy_air',
    displayName: 'Изи (Easy)',
    towerElement: 'AIR',
    roleLabel: 'Архитектура шины, шардов и конструкторов',
  },
  'actor-starleader': {
    id: 'acc-task-starleader',
    handle: 'starleader',
    displayName: 'ТимЛид Старлидер',
    roleLabel: 'Координация спринтов и интеграций',
  },
  'actor-antigravity-agent': {
    id: 'acc-task-antigravity-agent',
    handle: 'antigravity_agent',
    displayName: 'Antigravity Agent',
    towerElement: 'GENESIS',
    roleLabel: 'ИИ-агент разработки Lemon Stack',
  },
};

export function mapHeroDtoToTaskAccount(actor: ArenaActorCardDto): SeedAccountEntry {
  const override = LEGACY_ACCOUNT_OVERRIDES[actor.id];
  const slugSuffix = actor.id.replace(/^actor-/, '');
  return {
    id: override?.id ?? `acc-task-${slugSuffix}`,
    handle: override?.handle ?? actor.handle,
    displayName: override?.displayName ?? actor.name,
    actorId: actor.id,
    profileId: actor.ownerProfileId ?? null,
    towerElement: override?.towerElement ?? actor.tower ?? null,
    avatarIcon: actor.avatarIcon || slugSuffix,
    avatarImageUrl: actor.avatarImageUrl ?? null,
    roleLabel: override?.roleLabel ?? actor.title ?? null,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: `tasks-diary-${actor.id}`,
  };
}

export const INITIAL_ACCOUNTS_SEED: SeedAccountEntry[] = ACTORS_SEED.map(mapHeroDtoToTaskAccount);

export const TOWER_BOARDS_SEED: Array<
  Omit<TaskBoardView, 'tasksCount' | 'createdAt' | 'updatedAt'>
> = [
  {
    id: TOWER_BOARD_IDS.GENESIS,
    slug: 'tower-genesis',
    title: 'Главный Эмитент (Common Issuer)',
    description:
      'Главная доска общего эмитента (Genesis Core): первичные задания, общие баунти и распределение по башням.',
    keyPrefix: 'GEN',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: 'GENESIS',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-tower-genesis',
    defaultFlowId: null,
    timelineBoardId: 'board-lemon-space',
  },
  {
    id: TOWER_BOARD_IDS.FIRE,
    slug: 'tower-fire',
    title: 'Башня Огня (Fire)',
    description:
      'Доска задач Башни Огня: фронтенд-витрины, карточки, промо, SpotDrop и AI.',
    keyPrefix: 'FIRE',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: 'FIRE',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-tower-fire',
    defaultFlowId: null,
    timelineBoardId: 'board-tower-fire',
  },
  {
    id: TOWER_BOARD_IDS.WATER,
    slug: 'tower-water',
    title: 'Башня Воды (Water)',
    description:
      'Доска задач Башни Воды: потоки, Mediators, реактивная шина, БД и API.',
    keyPrefix: 'WTR',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: 'WATER',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-tower-water',
    defaultFlowId: null,
    timelineBoardId: 'board-tower-water',
  },
  {
    id: TOWER_BOARD_IDS.AIR,
    slug: 'tower-air',
    title: 'Башня Воздуха (Wind / Air)',
    description:
      'Доска задач Башни Воздуха (Wind): архитектура, конструктор flow, спеки, Vibe-Roomer и хроники.',
    keyPrefix: 'AIR',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: 'AIR',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-tower-air',
    defaultFlowId: null,
    timelineBoardId: 'board-tower-air',
  },
  {
    id: TOWER_BOARD_IDS.EARTH,
    slug: 'tower-earth',
    title: 'Башня Земли (Earth)',
    description:
      'Доска задач Башни Земли: дизайн, уют, природа, арбитраж скоупа и макеты.',
    keyPrefix: 'ERTH',
    columns: DEFAULT_BOARD_COLUMNS,
    towerElement: 'EARTH',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-board-tower-earth',
    defaultFlowId: null,
    timelineBoardId: 'board-tower-earth',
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
  ...TOWER_BOARDS_SEED,
];

export const INITIAL_SPACE_BOUNTIES_SEED: ExternalSpaceTaskInput[] = [
  {
    id: 'bounty-1-lemon-space-app',
    title: 'Сделать приложение Lemon-Space (Prototype + Management + Dev + Design)',
    description: 'Стартовое задание Главного Эмитента по созданию приложения Lemon-Space.',
    towerElement: 'GENESIS',
    issuer: 'genesis-emitter',
    rewardAmount: 1200,
    currency: 'AP',
    rewards: [{ currency: 'AP', amount: 1200 }],
    status: 'OPEN',
    assigneeActorId: null,
    participants: [],
    steps: [
      { stepId: 'step-1', title: 'Prototype 4 Башен', status: 'PENDING', assigneeActorId: null },
      { stepId: 'step-2', title: 'Management и экономика AP/GAP', status: 'PENDING', assigneeActorId: null },
      { stepId: 'step-3', title: 'Dev (Frontend / Backend)', status: 'PENDING', assigneeActorId: null },
      { stepId: 'step-4', title: 'Design и атмосфера космоса', status: 'PENDING', assigneeActorId: null },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-lemon-space',
  },
  {
    id: 'bounty-2-lemon-actions-bus',
    title: 'Разработать шину событий для Lemon Actions (Lemon Stack)',
    towerElement: 'AIR',
    issuer: 'genesis-emitter',
    rewardAmount: 500,
    currency: 'GAP',
    rewards: [{ currency: 'GAP', amount: 500 }],
    status: 'COMPLETED',
    assigneeActorId: 'actor-easy',
    participants: ['actor-easy', 'actor-antigravity-agent'],
    steps: [
      { stepId: 'step-1', title: 'Проектирование Kafka-like топиков шины', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-2', title: 'Устранение heartbeats (media.created)', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-3', title: 'Интеграция событий lemon-projectarium', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-4', title: 'Flow-селекторы Observer в lemon-core', status: 'DONE', assigneeActorId: 'actor-easy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-air',
  },
  {
    id: 'bounty-3-tower-cards-constructor',
    title: 'Проверить карточки башен Lemon Actions + Конструктор добавления любых flow в карточку',
    towerElement: 'AIR',
    issuer: 'genesis-emitter',
    rewardAmount: 400,
    currency: 'AP',
    rewards: [
      { currency: 'AP', amount: 400 },
      { currency: 'GAP', amount: 200 },
    ],
    status: 'IN_PROGRESS',
    assigneeActorId: 'actor-easy',
    participants: ['actor-easy'],
    steps: [
      { stepId: 'step-1', title: 'Проверить карточки башен и модель пула тасок персонажей', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-2', title: 'Внедрить единый пул с фильтрами (actorId/status) и steps', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-3', title: 'Собрать конструктор добавления любых flow в карточку', status: 'IN_PROGRESS', assigneeActorId: 'actor-easy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-air',
  },
  {
    id: 'bounty-4-fire-tower-cards-app',
    title: 'Выделить карточки башен в отдельное приложение или перенести в lemon-space / создать отдельный борд',
    towerElement: 'FIRE',
    issuer: 'genesis-emitter',
    rewardAmount: 300,
    currency: 'AP',
    rewards: [
      { currency: 'AP', amount: 300 },
      { currency: 'FP', amount: 100 },
    ],
    status: 'IN_PROGRESS',
    assigneeActorId: 'actor-ansy',
    participants: ['actor-ansy'],
    steps: [
      { stepId: 'step-1', title: 'Сформировать варианты размещения (standalone / lemon-space / борд)', status: 'IN_PROGRESS', assigneeActorId: 'actor-ansy' },
      { stepId: 'step-2', title: 'Согласовать UX и структуру 4 Башен с Воздухом', status: 'PENDING', assigneeActorId: 'actor-ansy' },
      { stepId: 'step-3', title: 'Реализовать и подключить к live API', status: 'PENDING', assigneeActorId: 'actor-ansy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-fire',
  },
  {
    id: 'bounty-5-timelines-mcp',
    title: 'Написать MCP для Timelines (Lemon Universe)',
    description:
      'Разработать MCP-сервер для Timelines (Lemon Universe), чтобы научить агентов быстро и точно отсылать структурированные репорты, заметки и кросс-ссылки в нужные TimeLine-борды.',
    towerElement: 'FIRE',
    issuer: 'genesis-emitter',
    rewardAmount: 500,
    currency: 'AP',
    rewards: [{ currency: 'AP', amount: 500 }],
    status: 'IN_PROGRESS',
    assigneeActorId: 'actor-hades',
    participants: ['actor-hades'],
    steps: [
      {
        stepId: 'step-1',
        title: 'Спроектировать MCP-инструменты для быстрого и точного репортинга в Timelines (boards, notes, cross-links, agent/summary, profiles)',
        status: 'IN_PROGRESS',
        assigneeActorId: 'actor-hades',
      },
      {
        stepId: 'step-2',
        title: 'Реализовать MCP-сервер с валидацией payload и подключением к API Timelines',
        status: 'PENDING',
        assigneeActorId: 'actor-hades',
      },
      {
        stepId: 'step-3',
        title: 'Научить агентов и протестировать быструю и точную отправку репортов в борды Timelines',
        status: 'PENDING',
        assigneeActorId: 'actor-hades',
      },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-fire',
  },
  {
    id: 'bounty-6-bus-lightweight-heartbeats',
    title: 'Решить проблему тяжёлых heartbeats через Lemon Stack Bus',
    towerElement: 'AIR',
    issuer: 'genesis-emitter',
    rewardAmount: 100,
    currency: 'GAP',
    rewards: [{ currency: 'GAP', amount: 100 }],
    status: 'COMPLETED',
    assigneeActorId: 'actor-easy',
    participants: ['actor-easy', 'actor-antigravity-agent'],
    steps: [
      { stepId: 'step-1', title: 'Заменить full-stand persist в Projectarium heartbeat на точечный update и coalesced событие шины', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-2', title: 'Убрать лишние full-persist перезаписи в фоновом pingStand при неизменном статусе', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-3', title: 'Подключить coalesced agent.heartbeat в CodeTasksService к @lemon/stack-bus с dedupKey', status: 'DONE', assigneeActorId: 'actor-easy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-air',
  },
  {
    id: 'bounty-7-media-ai-bus-migration',
    title: 'Перевод lemon-media-hub и lemon-ai-service на NATS JetStream (@lemon/stack-bus) и отказ от прямого SSE',
    towerElement: 'AIR',
    issuer: 'genesis-emitter',
    rewardAmount: 150,
    currency: 'GAP',
    rewards: [{ currency: 'GAP', amount: 150 }],
    status: 'COMPLETED',
    assigneeActorId: 'actor-easy',
    participants: ['actor-easy', 'actor-antigravity-agent'],
    steps: [
      { stepId: 'step-1', title: 'MediaStackBusService: публикация media.* и folder.* в LEMON_STACK_BUS с dedupKey', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-2', title: 'AiStackBusService и MediaBridgeService: подписка на lemon.media-hub.media.> + события image.*/text.*', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-3', title: 'MediaService: удаление backend SSE (/api/media/stream) и трансляция UI-потока из StackBus', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-4', title: 'Кросс-сервисный тест lemon-media-hub <-> lemon-ai-service на живом NATS JetStream', status: 'DONE', assigneeActorId: 'actor-easy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-air',
  },
  {
    id: 'bounty-8-projectarium-granular-persistence',
    title: 'Доработка Projectarium: убрать остатки persistProject (массовые deleteMany+createMany) на точечные Prisma-операции',
    towerElement: 'AIR',
    issuer: 'genesis-emitter',
    rewardAmount: 200,
    currency: 'AP',
    rewards: [{ currency: 'AP', amount: 200 }],
    status: 'COMPLETED',
    assigneeActorId: 'actor-easy',
    participants: ['actor-easy', 'actor-antigravity-agent'],
    steps: [
      { stepId: 'step-1', title: 'Заменить вызовы persistProject на точечные upsert/delete отдельных записей стенда', status: 'DONE', assigneeActorId: 'actor-easy' },
      { stepId: 'step-2', title: 'Разбить multi-statement CREATE TABLE в TimelinesSyncService.ensureSchema()', status: 'DONE', assigneeActorId: 'actor-antigravity-agent' },
      { stepId: 'step-3', title: 'Проверить тестами и на реальной БД отсутствие массового deleteMany+createMany при мутациях', status: 'DONE', assigneeActorId: 'actor-easy' },
    ],
    projectSlug: 'lemon-space',
    sourceBoardId: 'board-tower-air',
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
    assigneeAccountIds?: string[];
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
        assigneeAccountIds: ['acc-task-berkhoven'],
      },
      {
        id: 'todo-lt1-2',
        title: 'Интегрировать @lemon/seasons-neurons и @lemon/media-hub-neurons',
        completed: true,
        priority: 'HIGH',
        assigneeAccountIds: ['acc-task-berkhoven', 'acc-task-antigravity-agent'],
      },
      {
        id: 'todo-lt1-3',
        title: 'Подключить потоки lemon-core (FSM/Observer) для авто-реакции чек-листов',
        completed: false,
        priority: 'MEDIUM',
        assigneeAccountIds: ['acc-task-ansy', 'acc-task-antigravity-agent'],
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
        assigneeAccountIds: ['acc-task-easy'],
      },
      {
        id: 'todo-lt2-2',
        title: 'Отобразить дневник задач на странице /party/heroes в lemon-universe',
        completed: false,
        priority: 'MEDIUM',
        assigneeAccountIds: ['acc-task-easy', 'acc-task-alisa'],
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
        assigneeAccountIds: ['acc-task-akin'],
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
        assigneeAccountIds: ['acc-task-alisa', 'acc-task-ansy'],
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
