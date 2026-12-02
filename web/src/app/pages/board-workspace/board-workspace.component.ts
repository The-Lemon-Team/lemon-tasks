import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import {
  TaskBoardColumn,
  TaskLinkType,
  TaskPerformerView,
  TaskReorderItem,
  TaskView,
} from '@lemon/tasks-sdk';
import {
  BoardBackgroundConfig,
  BoardBackgroundLayerComponent,
  HeroProfileCardData,
  HeroProfileHovercardComponent,
  HeroTaskDiaryComponent,
  TaskCardBadgeClickEvent,
  TaskCardHeroInterestEvent,
  TasksBoardComponent,
  TasksViewportSelectDirective,
  accountToSelectOption,
  getBoardBackgroundPattern,
  isBoardBackgroundActive,
  performerToStackItem,
  resolveStackClickEvent,
  resolveStackInterestEvent,
} from '@lemon/tasks-ui';
import {
  CloudSelectOption,
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';
import { filter, map, startWith } from 'rxjs';
import { BoardColumnsModalComponent } from '../../components/board-columns-modal/board-columns-modal.component';
import { BoardPatternsModalComponent } from '../../components/board-patterns-modal/board-patterns-modal.component';
import { CreateTaskModalComponent } from '../../components/create-task-modal/create-task-modal.component';
import { TaskDetailModalComponent } from '../../components/task-detail-modal/task-detail-modal.component';
import {
  TaskQuickPopupComponent,
  TaskQuickPopupTab,
} from '../../components/task-quick-popup/task-quick-popup.component';
import { TasksApiService } from '../../services/tasks-api.service';
import { ThemeBackgroundService } from '../../services/theme-background.service';

function makeColumnId(title: string, existingIds: ReadonlySet<string>): string {
  const base =
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'LIST';
  let candidate = base;
  let i = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}_${i++}`;
  }
  return candidate;
}

@Component({
  selector: 'app-board-workspace',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    RouterOutlet,
    TasksBoardComponent,
    BoardBackgroundLayerComponent,
    HeroProfileHovercardComponent,
    HeroTaskDiaryComponent,
    CreateTaskModalComponent,
    BoardPatternsModalComponent,
    BoardColumnsModalComponent,
    TaskDetailModalComponent,
    TaskQuickPopupComponent,
    CloudThemedSelectComponent,
    TasksViewportSelectDirective,
    HeroAvatarStackComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace.component.html',
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        flex: 1 1 0%;
        min-height: 0;
      }

      /* Reserve the widest label track across states so toggling never resizes the button */
      .patterns-toggle-label {
        display: inline-grid;
        place-items: center;
      }

      .patterns-toggle-label > span,
      .patterns-toggle-label::before,
      .patterns-toggle-label::after {
        grid-area: 1 / 1;
      }

      .patterns-toggle-label::before,
      .patterns-toggle-label::after {
        visibility: hidden;
        pointer-events: none;
        user-select: none;
      }

      .patterns-toggle-label::before {
        content: '✦ Паттерны: Вкл';
        content: '✦ Паттерны: Вкл' / '';
      }

      .patterns-toggle-label::after {
        content: 'Паттерны: Выкл';
        content: 'Паттерны: Выкл' / '';
      }
    `,
  ],
})
export class BoardWorkspaceComponent implements OnDestroy {
  protected readonly api = inject(TasksApiService);
  protected readonly themeBg = inject(ThemeBackgroundService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly boardId = input<string | undefined>(undefined);
  readonly taskId = input<string | undefined>(undefined);

  readonly viewMode = signal<'BOARD' | 'LIST' | 'SEASONS' | 'DIARY'>('BOARD');
  readonly searchQuery = signal<string>('');
  readonly performerFilter = signal<string>('');
  readonly createTaskColumn = signal<string | null>(null);
  readonly patternsModalOpen = signal<boolean>(false);
  readonly columnsModalOpen = signal<boolean>(false);
  readonly focusedColumnId = signal<string | null>(null);
  readonly quickPopup = signal<{
    task: TaskView;
    tab: TaskQuickPopupTab;
    anchorEl: HTMLElement | null;
  } | null>(null);
  readonly heroHovercard = signal<{
    profile: HeroProfileCardData;
    anchorEl: HTMLElement | null;
  } | null>(null);
  readonly modalTaskLoading = signal<boolean>(false);
  readonly modalTaskError = signal<string | null>(null);
  readonly assigningPerformer = signal<boolean>(false);

  private heroShowTimer: ReturnType<typeof setTimeout> | null = null;
  private heroHideTimer: ReturnType<typeof setTimeout> | null = null;
  private heroCardHovered = false;

  private readonly childTaskId = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.firstChild?.snapshot.paramMap.get('taskId') ?? null),
    ),
    { initialValue: this.route.firstChild?.snapshot.paramMap.get('taskId') ?? null },
  );

  readonly activeModalTaskId = computed<string | null>(() => {
    const direct = this.taskId()?.trim();
    if (direct) return direct;
    return this.childTaskId();
  });

  readonly activeBoardForTheme = computed(() => {
    const board = this.api.activeBoard();
    if (board) return board;
    const fallbackId = this.boardId() || this.api.selectedTask()?.boardId || 'board-default';
    return {
      id: fallbackId,
      slug: fallbackId,
      keyPrefix: '',
      towerElement: null,
    };
  });

  readonly boardBackground = computed<BoardBackgroundConfig>(() =>
    this.themeBg.getBoardBackground(this.activeBoardForTheme()),
  );

  readonly hasIndividualBoardTheme = computed<boolean>(() =>
    this.themeBg.hasBoardOverride(this.activeBoardForTheme().id),
  );

  readonly activePatternMeta = computed(() =>
    getBoardBackgroundPattern(this.boardBackground().patternId),
  );
  readonly isPatternsModeActive = computed(() => isBoardBackgroundActive(this.boardBackground()));

  readonly performerFilterOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Все исполнители', emoji: '👥' },
    ...this.api.accounts().map(accountToSelectOption),
  ]);

  readonly boardSwitchOptions = computed<CloudSelectOption<string>[]>(() =>
    this.api.boards().map((b) => ({
      value: b.slug || b.id,
      label: `${b.keyPrefix} · ${b.title}`,
      badge: String(b.tasksCount),
      emoji: '🗂',
    })),
  );

  readonly activeBoardRouteKey = computed<string>(() => {
    const b = this.api.activeBoard();
    if (b) return b.slug || b.id;
    return this.boardId() || this.api.selectedTask()?.boardId || 'lemon-stack';
  });

  readonly activeModalTask = computed(() => {
    const target = this.activeModalTaskId();
    const sel = this.api.selectedTask();
    if (!target || !sel) return null;
    const norm = target.toLowerCase();
    if (sel.id.toLowerCase() === norm || sel.key.toLowerCase() === norm) {
      return sel;
    }
    return null;
  });

  readonly activeTaskColumns = computed<TaskBoardColumn[]>(() => {
    const taskBoardId = this.activeModalTask()?.boardId;
    const board =
      (taskBoardId ? this.api.boards().find((b) => b.id === taskBoardId) : null) ??
      this.api.activeBoard();
    return board?.columns ?? [];
  });

  readonly activeTaskBoardTitle = computed<string | null>(() => {
    const taskBoardId = this.activeModalTask()?.boardId;
    const board =
      (taskBoardId ? this.api.boards().find((b) => b.id === taskBoardId) : null) ??
      this.api.activeBoard();
    return board?.title ?? null;
  });

  readonly defaultCreateColumnId = computed<string>(() => {
    const cols = this.api.activeBoard()?.columns ?? [];
    const sorted = [...cols].sort((a, b) => a.order - b.order);
    return sorted.find((c) => c.id === 'TODO')?.id ?? sorted[0]?.id ?? 'TODO';
  });

  readonly filteredTasks = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const perf = this.performerFilter();
    return this.api.tasks().filter((t) => {
      if (perf && !t.performers.some((p) => p.accountId === perf || p.actorId === perf)) {
        return false;
      }
      if (!q) return true;
      return `${t.key} ${t.title} ${t.description ?? ''} ${t.tags.join(' ')}`.toLowerCase().includes(q);
    });
  });

  private lastLoadedBoardKey: string | null = null;
  private lastOpenedTaskKey: string | null = null;
  private lastQuickPopupClosed: { taskId: string; tab: TaskQuickPopupTab; at: number } | null = null;

  constructor() {
    // Priority 1: If a task modal route is active (including direct /tasks/:taskId links),
    // load and open the task FIRST, then load the board workspace in the background!
    effect(
      () => {
        const modalTaskId = this.activeModalTaskId();
        untracked(() => {
          if (!modalTaskId) {
            this.lastOpenedTaskKey = null;
            this.modalTaskLoading.set(false);
            this.modalTaskError.set(null);
            return;
          }
          if (this.lastOpenedTaskKey === modalTaskId) return;
          this.lastOpenedTaskKey = modalTaskId;
          this.quickPopup.set(null);
          void this.loadModalTask(modalTaskId);
        });
      },
      { allowSignalWrites: true },
    );

    // Load board workspace when boardId route parameter is present
    effect(
      () => {
        const id = this.boardId();
        if (!id) return;
        untracked(() => {
          if (this.lastLoadedBoardKey === id && this.api.activeBoard()?.slug === id) {
            return;
          }
          this.lastLoadedBoardKey = id;
          void this.api.loadBoardWorkspace(id);
        });
      },
      { allowSignalWrites: true },
    );
  }

  private async loadModalTask(taskIdOrKey: string): Promise<void> {
    this.modalTaskLoading.set(true);
    this.modalTaskError.set(null);
    try {
      await this.api.openTask(taskIdOrKey, { loadBoardInBackground: true });
    } catch (err) {
      this.modalTaskError.set(err instanceof Error ? err.message : 'Задача не найдена');
    } finally {
      this.modalTaskLoading.set(false);
    }
  }

  switchBoard(routeKey: string | null): void {
    if (!routeKey) return;
    void this.router.navigate(['/boards', routeKey]);
  }

  private readonly accountsById = computed(
    () => new Map(this.api.accounts().map((a) => [a.id, a])),
  );

  performersToStack(performers: TaskPerformerView[]): HeroAvatarStackItem[] {
    return performers.map(performerToStackItem);
  }

  onListPerformerInterest(event: Event, task: TaskView, immediate = false): void {
    const heroes = this.performersToStack(task.performers);
    const performersById = new Map(task.performers.map((p) => [p.accountId, p]));
    const payload = resolveStackInterestEvent(
      event,
      heroes,
      this.accountsById(),
      immediate,
      performersById,
    );
    if (payload) {
      this.onHeroInterested(payload);
    }
  }

  onListPerformerClicked(
    hero: HeroAvatarStackItem,
    task: TaskView,
    wrapper: HTMLElement,
  ): void {
    const heroes = this.performersToStack(task.performers);
    const performersById = new Map(task.performers.map((p) => [p.accountId, p]));
    this.onHeroInterested(
      resolveStackClickEvent(hero, heroes, wrapper, this.accountsById(), performersById),
    );
  }

  async openDiaryTab(): Promise<void> {
    this.viewMode.set('DIARY');
    const accId = this.api.activeAccountId();
    if (accId) await this.api.loadDiary(accId);
  }

  async openSeasonsTab(): Promise<void> {
    this.viewMode.set('SEASONS');
    await this.api.loadSeasonsOverview();
  }

  openTaskRoute(task: Pick<TaskView, 'id' | 'key'>): void {
    this.quickPopup.set(null);
    const taskSegment = task.key || task.id;
    const boardKey = this.api.activeBoard()?.slug || this.boardId();
    if (boardKey) {
      void this.router.navigate(['/boards', boardKey, 'tasks', taskSegment]);
    } else {
      void this.router.navigate(['/tasks', taskSegment]);
    }
  }

  openLinkedTaskRoute(taskIdOrKey: string): void {
    this.quickPopup.set(null);
    const boardKey = this.api.activeBoard()?.slug || this.boardId();
    if (boardKey) {
      void this.router.navigate(['/boards', boardKey, 'tasks', taskIdOrKey]);
    } else {
      void this.router.navigate(['/tasks', taskIdOrKey]);
    }
  }

  closeTaskModal(): void {
    const taskBoardId = this.activeModalTask()?.boardId;
    const resolvedBoard =
      (taskBoardId ? this.api.boards().find((b) => b.id === taskBoardId) : null) ??
      this.api.activeBoard();
    const targetBoardKey = resolvedBoard?.slug || resolvedBoard?.id || this.boardId();
    this.api.selectedTask.set(null);
    if (targetBoardKey) {
      void this.router.navigate(['/boards', targetBoardKey]);
    } else {
      void this.router.navigate(['/boards']);
    }
  }

  openTaskQuickPopup(ev: TaskCardBadgeClickEvent, tab: TaskQuickPopupTab): void {
    const current = this.quickPopup();
    if (current && current.task.id === ev.task.id && current.tab === tab) {
      this.quickPopup.set(null);
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      this.lastQuickPopupClosed &&
      this.lastQuickPopupClosed.taskId === ev.task.id &&
      this.lastQuickPopupClosed.tab === tab &&
      now - this.lastQuickPopupClosed.at < 200
    ) {
      this.lastQuickPopupClosed = null;
      return;
    }
    this.lastQuickPopupClosed = null;
    this.quickPopup.set({ task: ev.task, tab, anchorEl: ev.anchorEl });
  }

  closeTaskQuickPopup(): void {
    const current = this.quickPopup();
    if (current) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.lastQuickPopupClosed = { taskId: current.task.id, tab: current.tab, at: now };
    }
    this.quickPopup.set(null);
  }

  onHeroInterested(ev: TaskCardHeroInterestEvent): void {
    if (this.heroHideTimer) {
      clearTimeout(this.heroHideTimer);
      this.heroHideTimer = null;
    }
    if (this.heroShowTimer) {
      clearTimeout(this.heroShowTimer);
      this.heroShowTimer = null;
    }
    // Immediate when keyboard-focused, clicked, or switching between adjacent hero avatars
    if (ev.immediate || this.heroHovercard() !== null) {
      this.heroHovercard.set({ profile: ev.profile, anchorEl: ev.anchorEl });
      return;
    }
    this.heroShowTimer = setTimeout(() => {
      this.heroShowTimer = null;
      this.heroHovercard.set({ profile: ev.profile, anchorEl: ev.anchorEl });
    }, 150);
  }

  onHeroBlur(): void {
    if (this.heroShowTimer) {
      clearTimeout(this.heroShowTimer);
      this.heroShowTimer = null;
    }
    if (this.heroHideTimer) clearTimeout(this.heroHideTimer);
    this.heroHideTimer = setTimeout(() => {
      this.heroHideTimer = null;
      if (!this.heroCardHovered) {
        this.heroHovercard.set(null);
      }
    }, 180);
  }

  onHeroHovercardHoveredChange(hovered: boolean): void {
    this.heroCardHovered = hovered;
    if (hovered) {
      if (this.heroHideTimer) {
        clearTimeout(this.heroHideTimer);
        this.heroHideTimer = null;
      }
    } else {
      this.onHeroBlur();
    }
  }

  onFilterByHeroProfile(hero: HeroProfileCardData): void {
    this.clearHeroHovercard();
    if (this.activeModalTaskId()) {
      this.closeTaskModal();
    }
    this.performerFilter.set(hero.accountId || hero.id);
    this.viewMode.set('BOARD');
  }

  async onOpenHeroProfileDiary(hero: HeroProfileCardData): Promise<void> {
    this.clearHeroHovercard();
    if (this.activeModalTaskId()) {
      this.closeTaskModal();
    }
    const targetId = hero.actorId || hero.accountId || hero.id;
    this.viewMode.set('DIARY');
    await this.api.loadDiary(targetId);
  }

  private clearHeroHovercard(): void {
    if (this.heroShowTimer) clearTimeout(this.heroShowTimer);
    if (this.heroHideTimer) clearTimeout(this.heroHideTimer);
    this.heroShowTimer = null;
    this.heroHideTimer = null;
    this.heroCardHovered = false;
    this.heroHovercard.set(null);
  }

  ngOnDestroy(): void {
    this.clearHeroHovercard();
  }

  openListTaskQuickPopup(event: Event, task: TaskView, tab: TaskQuickPopupTab): void {
    event.stopPropagation();
    this.openTaskQuickPopup(
      { task, anchorEl: (event.currentTarget as HTMLElement | null) ?? null },
      tab,
    );
  }

  openColumnsConfig(col: TaskBoardColumn | null): void {
    this.focusedColumnId.set(col?.id ?? null);
    this.columnsModalOpen.set(true);
  }

  async handleQuickAddColumn(ev: { title: string; color: string }): Promise<void> {
    const board = this.api.activeBoard();
    if (!board) return;
    const existingIds = new Set(board.columns.map((c) => c.id));
    const sorted = [...board.columns].sort((a, b) => a.order - b.order);
    const nextColumns: TaskBoardColumn[] = [
      ...sorted.map((c, idx) => ({ ...c, order: idx })),
      {
        id: makeColumnId(ev.title, existingIds),
        title: ev.title,
        color: ev.color || 'sky',
        order: sorted.length,
      },
    ];
    await this.api.updateBoard(board.id, { columns: nextColumns });
    this.api.statusMessage.set(`Добавлен список «${ev.title}»`);
  }

  async handleSaveColumns(columns: TaskBoardColumn[]): Promise<void> {
    const board = this.api.activeBoard();
    if (!board) return;
    await this.api.updateBoard(board.id, { columns });
    this.columnsModalOpen.set(false);
    this.focusedColumnId.set(null);
    this.api.statusMessage.set(`Списки доски «${board.title}» обновлены (${columns.length})`);
  }

  async handleCreateTask(payload: Record<string, unknown>): Promise<void> {
    const created = await this.api.createTask(payload);
    this.createTaskColumn.set(null);
    this.api.statusMessage.set(`Создана задача ${created.key}`);
  }

  async handleMoveTask(ev: { taskId: string; status: string }): Promise<void> {
    await this.api.updateTask(ev.taskId, { status: ev.status });
  }

  async handleReorderTasks(ev: { boardId: string; items: TaskReorderItem[] }): Promise<void> {
    await this.api.reorderTasks(ev.boardId, ev.items);
  }

  async handleReorderColumns(columns: TaskBoardColumn[]): Promise<void> {
    const board = this.api.activeBoard();
    if (!board) return;
    await this.api.reorderColumns(board.id, columns);
  }

  async handleToggleTodo(ev: { taskId: string; todoId: string }): Promise<void> {
    await this.api.toggleTodo(ev.taskId, ev.todoId);
  }

  async handleModalSaveTask(ev: { taskId: string; patch: Record<string, unknown> }): Promise<void> {
    const updated = await this.api.updateTask(ev.taskId, ev.patch);
    this.api.statusMessage.set(`Сохранено (${updated.key})`);
  }

  async handleModalDeleteTask(taskId: string): Promise<void> {
    const key = this.activeModalTask()?.key ?? taskId;
    await this.api.deleteTask(taskId);
    this.api.statusMessage.set(`Задача ${key} удалена`);
    this.closeTaskModal();
  }

  async handleModalAssignPerformer(ev: { taskId: string; accountId: string }): Promise<void> {
    if (this.assigningPerformer()) return;
    this.assigningPerformer.set(true);
    try {
      await this.api.assignPerformer(ev.taskId, ev.accountId);
    } finally {
      this.assigningPerformer.set(false);
    }
  }

  async handleModalRemovePerformer(ev: { taskId: string; accountId: string }): Promise<void> {
    await this.api.removePerformer(ev.taskId, ev.accountId);
  }

  async handleModalAddTodo(ev: {
    taskId: string;
    title: string;
    assigneeAccountId?: string;
    isReactive: boolean;
    triggerType: string;
  }): Promise<void> {
    const t = this.activeModalTask();
    if (!t) return;
    await this.api.updateTask(ev.taskId, {
      todoItems: [
        ...t.todoItems,
        {
          title: ev.title,
          completed: false,
          ...(ev.assigneeAccountId ? { assigneeAccountIds: [ev.assigneeAccountId] } : {}),
          isReactive: ev.isReactive,
          triggerType: ev.triggerType,
        },
      ],
    });
  }

  async handleModalAddLink(ev: {
    taskId: string;
    targetTaskId: string;
    linkType: TaskLinkType;
  }): Promise<void> {
    await this.api.linkTask(ev.taskId, ev.targetTaskId, ev.linkType);
  }

  async handleModalRemoveLink(ev: { taskId: string; linkId: string }): Promise<void> {
    await this.api.unlinkTask(ev.taskId, ev.linkId);
  }

  async handleModalUploadMedia(ev: { taskId: string; file: File }): Promise<void> {
    const t = this.activeModalTask();
    if (!t) return;
    const uploaded = await this.api.uploadMedia(ev.file);
    await this.api.updateTask(ev.taskId, {
      mediaAttachments: [...t.mediaAttachments, uploaded],
    });
    this.api.statusMessage.set(`Файл ${uploaded.filename} прикреплён`);
  }

  async handleModalAddComment(ev: {
    taskId: string;
    body: string;
    parentCommentId?: string;
  }): Promise<void> {
    await this.api.addComment(ev.taskId, ev.body, ev.parentCommentId);
  }

  async handleModalSyncSeasons(taskId: string): Promise<void> {
    const res = await this.api.syncTaskSeasons(taskId);
    this.api.statusMessage.set(
      res.synced
        ? `Синхронизировано в Seasons (${res.feedSlug})`
        : `Seasons offline: ${res.error || 'fallback'}`,
    );
  }

  async handleModalTriggerImpulse(ev: { taskId: string; triggerType: string }): Promise<void> {
    const res = await this.api.triggerImpulse(ev.triggerType, ev.taskId);
    this.api.statusMessage.set(`Импульс ${ev.triggerType}: обновлено задач — ${res.matchedCount}`);
  }

  async handleModalShareTimeline(ev: { taskId: string; boardId: string }): Promise<void> {
    const res = await this.api.shareToTimeline(ev.taskId, ev.boardId);
    this.api.statusMessage.set(
      res.shared
        ? `Задача опубликована в TimeLines (${res.timelineBoardId})`
        : `TimeLines offline: ${res.error || 'unavailable'}`,
    );
  }

  togglePatternsMode(): void {
    const current = this.boardBackground();
    if (isBoardBackgroundActive(current)) {
      this.updateBoardBackground({ ...current, enabled: false });
      return;
    }
    const nextPattern = current.patternId === 'NONE' ? 'COZY_VALLEY' : current.patternId;
    const preset = getBoardBackgroundPattern(nextPattern);
    this.updateBoardBackground({
      ...current,
      enabled: true,
      patternId: nextPattern,
      texture: current.texture === 'none' ? preset.defaultTexture : current.texture,
    });
  }

  updateBoardBackground(config: BoardBackgroundConfig): void {
    const targetId = this.activeBoardForTheme().id;
    this.themeBg.setBoardBackground(targetId, config);
  }

  applyBoardThemeToProject(config: BoardBackgroundConfig): void {
    this.themeBg.setProjectBackground(config);
    this.api.statusMessage.set('Тема фона применена ко всему проекту');
  }

  resetBoardBackground(): void {
    const targetId = this.activeBoardForTheme().id;
    this.themeBg.resetBoardBackground(targetId);
  }
}
