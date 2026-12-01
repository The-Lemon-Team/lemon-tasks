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
import { computeBoardReorderUpdates } from './dnd/board-dnd.utils';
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
  readonly todoToggled = output<{ taskId: string; todoId: string }>();
  readonly columnAdded = output<{ title: string; color: string }>();
  readonly configureColumnsRequested = output<TaskBoardColumn | null>();

  protected readonly quickColors = QUICK_COLUMN_COLORS;
  readonly addingColumn = signal<boolean>(false);
  readonly newColumnTitle = signal<string>('');
  readonly newColumnColor = signal<string>('sky');

  readonly columnsSorted = computed(() =>
    [...this.board().columns].sort((a, b) => a.order - b.order),
  );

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

  readonly dnd = new TrelloDndController<TaskView>({
    ngZone: this.ngZone,
    gapPx: 8,
    defaultHeightPx: 110,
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

  ngOnDestroy(): void {
    this.dnd.destroy();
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
