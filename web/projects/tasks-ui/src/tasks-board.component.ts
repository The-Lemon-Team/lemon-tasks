import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  NgZone,
  OnDestroy,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TaskBoardColumn,
  TaskBoardView,
  TaskReorderItem,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import {
  BoardBackgroundConfig,
  isBoardBackgroundActive,
} from './board-background.utils';
import { BoardBackgroundLayerComponent } from './board-background-layer.component';
import {
  arrayMove,
  computeBoardReorderUpdates,
  computeColumnReorderUpdates,
} from './dnd/board-dnd.utils';
import {
  LemonDndBoardScrollDirective,
  LemonDndContainerDirective,
  LemonDndItemDirective,
  LemonDndOverlayDirective,
} from './dnd/dnd.directives';
import { TrelloDndController } from './dnd/trello-dnd.controller';
import {
  TaskCardBadgeClickEvent,
  TaskCardComponent,
  TaskCardHeroInterestEvent,
} from './task-card.component';

const COLUMNS_CONTAINER_ID = 'columns';

const COLUMN_DOT_CLASSES: Record<string, string> = {
  slate: 'bg-text-muted',
  sky: 'bg-info',
  amber: 'bg-warning',
  indigo: 'bg-indigo-400',
  emerald: 'bg-success',
  rose: 'bg-danger',
};

const QUICK_COLUMN_COLORS = [
  { id: 'slate', label: 'Серый', dotClass: 'bg-text-muted' },
  { id: 'sky', label: 'Голубой', dotClass: 'bg-info' },
  { id: 'amber', label: 'Янтарный', dotClass: 'bg-warning' },
  { id: 'indigo', label: 'Индиго', dotClass: 'bg-indigo-400' },
  { id: 'emerald', label: 'Изумрудный', dotClass: 'bg-success' },
  { id: 'rose', label: 'Розовый', dotClass: 'bg-danger' },
] as const;

@Component({
  selector: 'lemon-tasks-board',
  standalone: true,
  imports: [
    FormsModule,
    TaskCardComponent,
    BoardBackgroundLayerComponent,
    LemonDndContainerDirective,
    LemonDndItemDirective,
    LemonDndOverlayDirective,
    LemonDndBoardScrollDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tasks-board.component.html',
  styles: [
    ':host { display: block; }',
    '.lemon-column-scroll { scrollbar-gutter: stable; }',
    `.lemon-board-column {
      content-visibility: auto;
      contain-intrinsic-size: auto 272px auto 600px;
    }`,
    `@supports not (content-visibility: auto) {
      .lemon-board-column {
        contain: layout style paint;
      }
    }`,
    `.lemon-board-column:has([data-column-dnd-handle]:focus-visible) {
      outline: 2px solid rgb(var(--lemon-primary-rgb));
      outline-offset: 2px;
    }`,
  ],
})
export class TasksBoardComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);

  readonly board = input.required<TaskBoardView>();
  readonly tasks = input.required<TaskView[]>();
  readonly allTasks = input<TaskView[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly selectedTaskId = input<string | null>(null);
  readonly background = input<BoardBackgroundConfig | null>(null);

  readonly hasActiveBackground = computed(() => isBoardBackgroundActive(this.background()));

  readonly taskSelected = output<TaskView>();
  readonly taskLinksClicked = output<TaskCardBadgeClickEvent>();
  readonly taskCommentsClicked = output<TaskCardBadgeClickEvent>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();
  readonly addTaskInColumn = output<string>();
  readonly taskMoved = output<{ taskId: string; status: string }>();
  readonly tasksReordered = output<{ boardId: string; items: TaskReorderItem[] }>();
  readonly columnsReordered = output<TaskBoardColumn[]>();
  readonly todoToggled = output<{ taskId: string; todoId: string }>();
  readonly columnAdded = output<{ title: string; color: string }>();
  readonly configureColumnsRequested = output<TaskBoardColumn | null>();

  protected readonly columnsContainerId = COLUMNS_CONTAINER_ID;
  protected readonly quickColors = QUICK_COLUMN_COLORS;
  readonly addingColumn = signal<boolean>(false);
  readonly newColumnTitle = signal<string>('');
  readonly newColumnColor = signal<string>('sky');
  readonly keyboardGrabbedColumnId = signal<string | null>(null);
  readonly keyboardDraftOrder = signal<string[] | null>(null);
  readonly liveAnnouncement = signal<string>('');

  private keyboardOriginOrder: string[] | null = null;
  private ignoreNextHandleBlur = false;
  private announceTimer: ReturnType<typeof setTimeout> | null = null;
  private refocusRaf: number | null = null;

  readonly columnsSorted = computed(() =>
    [...this.board().columns].sort((a, b) => a.order - b.order),
  );

  readonly displayColumns = computed<TaskBoardColumn[]>(() => {
    const sorted = this.columnsSorted();
    const draft = this.keyboardDraftOrder();
    if (!draft) return sorted;
    const byId = new Map(sorted.map((c) => [c.id, c]));
    const ordered: TaskBoardColumn[] = [];
    const seen = new Set<string>();
    for (const id of draft) {
      const col = byId.get(id);
      if (col && !seen.has(id)) {
        seen.add(id);
        ordered.push(col);
      }
    }
    for (const col of sorted) {
      if (!seen.has(col.id)) {
        ordered.push(col);
      }
    }
    return ordered;
  });

  readonly tasksByColumn = computed(() => {
    const map: Record<string, TaskView[]> = {};
    for (const col of this.columnsSorted()) {
      map[col.id] = [];
    }
    for (const task of this.tasks()) {
      if (!map[task.status]) {
        map[task.status] = [];
      }
      map[task.status].push(task);
    }
    for (const colId of Object.keys(map)) {
      map[colId].sort((a, b) => a.position - b.position);
    }
    return map;
  });

  readonly dnd: TrelloDndController<TaskView> = new TrelloDndController<TaskView>({
    ngZone: this.ngZone,
    gapPx: 8,
    defaultHeightPx: 110,
    canStartDrag: (): boolean =>
      this.columnDnd.activeId() === null && this.keyboardGrabbedColumnId() === null,
    getContainerIds: () => this.columnsSorted().map((c) => c.id),
    getItems: () => {
      const byCol = this.tasksByColumn();
      const ordered: TaskView[] = [];
      for (const col of this.columnsSorted()) {
        ordered.push(...(byCol[col.id] || []));
      }
      return ordered;
    },
    getItemId: (task) => task.id,
    getItemContainerId: (task) => task.status,
    onCommit: (finalDraft) => {
      const visible = this.tasks();
      const visibleIds = new Set(visible.map((t) => t.id));
      const all = this.allTasks().length > 0 ? this.allTasks() : visible;
      const updates = computeBoardReorderUpdates(
        finalDraft,
        this.columnsSorted(),
        all,
        visibleIds,
      );
      if (updates.length > 0) {
        this.tasksReordered.emit({ boardId: this.board().id, items: updates });
      }
    },
  });

  readonly columnDnd: TrelloDndController<TaskBoardColumn> = new TrelloDndController<TaskBoardColumn>({
    ngZone: this.ngZone,
    axis: 'x',
    gapPx: 12,
    defaultWidthPx: 272,
    defaultHeightPx: 200,
    tiltDeg: 2.2,
    handleSelector: '[data-column-dnd-handle]',
    requireHandle: true,
    canStartDrag: (): boolean =>
      this.dnd.activeId() === null && this.keyboardGrabbedColumnId() === null,
    getContainerIds: () => [COLUMNS_CONTAINER_ID],
    getItems: () => this.columnsSorted(),
    getItemId: (col) => col.id,
    getItemContainerId: () => COLUMNS_CONTAINER_ID,
    onCommit: (finalDraft, movedId, _from, _to, targetIndex) => {
      const orderedIds = finalDraft[COLUMNS_CONTAINER_ID] || [];
      const current = this.columnsSorted();
      const reordered = computeColumnReorderUpdates(orderedIds, current);
      const changed = reordered.some((c, idx) => c.id !== current[idx]?.id);
      if (!changed) return;
      this.columnsReordered.emit(reordered);
      const movedCol = reordered.find((c) => c.id === movedId);
      if (movedCol) {
        this.announceReorder(
          `Список «${movedCol.title}» перемещён на позицию ${targetIndex + 1} из ${reordered.length}.`,
        );
      }
    },
  });

  ngOnDestroy(): void {
    this.dnd.destroy();
    this.columnDnd.destroy();
    if (this.announceTimer) {
      clearTimeout(this.announceTimer);
      this.announceTimer = null;
    }
    if (this.refocusRaf !== null) {
      cancelAnimationFrame(this.refocusRaf);
      this.refocusRaf = null;
    }
  }

  getColumnShiftX(colId: string, index: number): number {
    if (this.columnDnd.activeId() === colId) {
      return this.columnDnd.getActiveItemShiftX();
    }
    return this.columnDnd.getItemNudgeX(COLUMNS_CONTAINER_ID, colId, index);
  }

  onColumnHandleKeydown(event: KeyboardEvent, col: TaskBoardColumn): void {
    if (this.columnDnd.activeId() !== null || this.dnd.activeId() !== null) return;
    const grabbedId = this.keyboardGrabbedColumnId();

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (grabbedId === col.id) {
        this.commitKeyboardColumnMove(col);
      } else {
        const ids = this.columnsSorted().map((c) => c.id);
        if (ids.length <= 1) return;
        this.keyboardOriginOrder = ids;
        this.keyboardDraftOrder.set(ids);
        this.keyboardGrabbedColumnId.set(col.id);
        const idx = ids.indexOf(col.id);
        this.announceReorder(
          `Список «${col.title}» захвачен, позиция ${idx + 1} из ${ids.length}. Стрелки влево и вправо для перемещения, Space или Enter для фиксации, Escape для отмены.`,
        );
      }
      return;
    }

    if (grabbedId !== col.id) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.keyboardGrabbedColumnId.set(null);
      this.keyboardDraftOrder.set(null);
      this.keyboardOriginOrder = null;
      this.scrollAndFocusColumnHandle(col.id);
      this.announceReorder(`Перемещение списка «${col.title}» отменено.`);
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      const draft = this.keyboardDraftOrder() ?? this.columnsSorted().map((c) => c.id);
      const idx = draft.indexOf(col.id);
      if (idx < 0) return;

      const colEl = this.columnDnd.getItemElement(col.id);
      const isRtl =
        typeof window !== 'undefined' &&
        colEl &&
        window.getComputedStyle(colEl).direction === 'rtl';
      const step = (event.key === 'ArrowRight' ? 1 : -1) * (isRtl ? -1 : 1);
      const nextIdx = idx + step;
      if (nextIdx < 0 || nextIdx >= draft.length) return;

      const nextOrder = arrayMove(draft, idx, nextIdx);
      this.ignoreNextHandleBlur = true;
      this.keyboardDraftOrder.set(nextOrder);
      this.scrollAndFocusColumnHandle(col.id);
      this.announceReorder(
        `Список «${col.title}», позиция ${nextIdx + 1} из ${nextOrder.length}.`,
      );
    }
  }

  onColumnHandleBlur(colId: string): void {
    if (this.ignoreNextHandleBlur || this.keyboardGrabbedColumnId() !== colId) return;
    const col = this.displayColumns().find((c) => c.id === colId);
    if (col) {
      this.commitKeyboardColumnMove(col);
    } else {
      this.keyboardGrabbedColumnId.set(null);
      this.keyboardDraftOrder.set(null);
      this.keyboardOriginOrder = null;
    }
  }

  onColumnHandleFocusIn(event: FocusEvent, colId: string): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (typeof target.matches === 'function' && !target.matches(':focus-visible')) return;
    if (this.columnDnd.activeId() !== null) return;
    const colEl = this.columnDnd.getItemElement(colId);
    colEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private commitKeyboardColumnMove(col: TaskBoardColumn): void {
    const draft = this.keyboardDraftOrder();
    const origin = this.keyboardOriginOrder;
    this.keyboardGrabbedColumnId.set(null);
    this.keyboardDraftOrder.set(null);
    this.keyboardOriginOrder = null;

    if (!draft || !origin) return;
    const changed = draft.some((id, idx) => id !== origin[idx]);
    if (!changed) return;

    const reordered = computeColumnReorderUpdates(draft, this.columnsSorted());
    this.columnsReordered.emit(reordered);
    const newIdx = reordered.findIndex((c) => c.id === col.id);
    if (newIdx >= 0) {
      this.announceReorder(
        `Список «${col.title}» зафиксирован на позиции ${newIdx + 1} из ${reordered.length}.`,
      );
    }
  }

  private scrollAndFocusColumnHandle(colId: string): void {
    if (typeof window === 'undefined') {
      this.ignoreNextHandleBlur = false;
      return;
    }
    if (this.refocusRaf !== null) {
      cancelAnimationFrame(this.refocusRaf);
    }
    this.refocusRaf = requestAnimationFrame(() => {
      this.refocusRaf = null;
      const colEl = this.columnDnd.getItemElement(colId);
      colEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const handleBtn = colEl?.querySelector('[data-test-id="board-column-drag-grip"]') as HTMLElement | null;
      handleBtn?.focus({ preventScroll: true });
      this.ignoreNextHandleBlur = false;
    });
  }

  private announceReorder(message: string): void {
    if (this.announceTimer) {
      clearTimeout(this.announceTimer);
      this.announceTimer = null;
    }
    this.liveAnnouncement.set('');
    this.announceTimer = setTimeout(() => {
      this.announceTimer = null;
      this.liveAnnouncement.set(message);
    }, 60);
  }

  columnDotClass(color?: string): string {
    return (color && COLUMN_DOT_CLASSES[color]) || 'bg-primary';
  }

  tasksInColumn(columnId: string): TaskView[] {
    return this.tasksByColumn()[columnId] || [];
  }

  nextColumnId(currentId: string): string | null {
    const cols = this.columnsSorted();
    const idx = cols.findIndex((c) => c.id === currentId);
    if (idx < 0 || idx >= cols.length - 1) return null;
    return cols[idx + 1].id;
  }

  prevColumnId(currentId: string): string | null {
    const cols = this.columnsSorted();
    const idx = cols.findIndex((c) => c.id === currentId);
    if (idx <= 0) return null;
    return cols[idx - 1].id;
  }

  onTaskClicked(task: TaskView): void {
    if (this.dnd.shouldIgnoreClick()) return;
    this.taskSelected.emit(task);
  }

  onTaskLinksClicked(ev: TaskCardBadgeClickEvent): void {
    if (this.dnd.shouldIgnoreClick()) return;
    this.taskLinksClicked.emit(ev);
  }

  onTaskCommentsClicked(ev: TaskCardBadgeClickEvent): void {
    if (this.dnd.shouldIgnoreClick()) return;
    this.taskCommentsClicked.emit(ev);
  }

  onHeroInterested(ev: TaskCardHeroInterestEvent): void {
    if (this.dnd.activeId() !== null) return;
    this.heroInterested.emit(ev);
  }

  onHeroBlur(): void {
    this.heroBlur.emit();
  }

  openAddColumnForm(): void {
    this.addingColumn.set(true);
    this.newColumnTitle.set('');
    this.newColumnColor.set('sky');
  }

  cancelAddColumn(): void {
    this.addingColumn.set(false);
    this.newColumnTitle.set('');
  }

  submitNewColumn(): void {
    const clean = this.newColumnTitle().trim();
    if (!clean) return;
    this.columnAdded.emit({ title: clean, color: this.newColumnColor() });
    this.addingColumn.set(false);
    this.newColumnTitle.set('');
  }

  move(event: Event, taskId: string, status: string | null): void {
    event.stopPropagation();
    if (!status) return;
    this.taskMoved.emit({ taskId, status });
  }
}
