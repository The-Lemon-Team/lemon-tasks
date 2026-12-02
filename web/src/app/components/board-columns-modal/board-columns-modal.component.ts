import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskBoardColumn, TaskView } from '@lemon/tasks-sdk';
import { TasksNativeDialogDirective } from '@lemon/tasks-ui/core';

interface EditableColumn {
  id: string;
  title: string;
  color: string;
  isNew?: boolean;
}

const COLUMN_COLORS = [
  { id: 'slate', label: 'Серый', dotClass: 'bg-text-muted' },
  { id: 'sky', label: 'Голубой', dotClass: 'bg-info' },
  { id: 'amber', label: 'Янтарный', dotClass: 'bg-warning' },
  { id: 'indigo', label: 'Индиго', dotClass: 'bg-indigo-400' },
  { id: 'emerald', label: 'Изумрудный', dotClass: 'bg-success' },
  { id: 'rose', label: 'Розовый', dotClass: 'bg-danger' },
] as const;

function slugifyColumnId(title: string, existingIds: ReadonlySet<string>): string {
  const ascii = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = ascii || 'LIST';
  let candidate = base;
  let i = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}_${i++}`;
  }
  return candidate;
}

@Component({
  selector: 'app-board-columns-modal',
  standalone: true,
  imports: [FormsModule, TasksNativeDialogDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-columns-modal.component.html',
})
export class BoardColumnsModalComponent implements OnInit {
  readonly boardTitle = input<string>('Доска');
  readonly columns = input.required<TaskBoardColumn[]>();
  readonly tasks = input<TaskView[]>([]);
  readonly focusColumnId = input<string | null>(null);

  readonly saved = output<TaskBoardColumn[]>();
  readonly closed = output<void>();

  protected readonly colorOptions = COLUMN_COLORS;
  readonly draftColumns = signal<EditableColumn[]>([]);
  readonly saving = signal<boolean>(false);

  newTitle = '';
  newColor = 'sky';

  readonly taskCountsByColumn = computed(() => {
    const counts = new Map<string, number>();
    for (const t of this.tasks()) {
      counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
    }
    return counts;
  });

  readonly canSave = computed(() => {
    const cols = this.draftColumns();
    return cols.length > 0 && cols.every((c) => c.title.trim().length > 0);
  });

  ngOnInit(): void {
    const sorted = [...this.columns()].sort((a, b) => a.order - b.order);
    this.draftColumns.set(
      sorted.map((c) => ({ id: c.id, title: c.title, color: c.color || 'slate' })),
    );
  }

  taskCountFor(colId: string): number {
    return this.taskCountsByColumn().get(colId) ?? 0;
  }

  updateTitle(index: number, title: string): void {
    this.draftColumns.update((list) =>
      list.map((col, idx) => (idx === index ? { ...col, title } : col)),
    );
  }

  updateColor(index: number, color: string): void {
    this.draftColumns.update((list) =>
      list.map((col, idx) => (idx === index ? { ...col, color } : col)),
    );
  }

  moveColumn(index: number, direction: -1 | 1): void {
    const target = index + direction;
    this.draftColumns.update((list) => {
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  removeColumn(index: number): void {
    this.draftColumns.update((list) => {
      if (list.length <= 1) return list;
      return list.filter((_, idx) => idx !== index);
    });
  }

  addColumn(): void {
    const title = this.newTitle.trim();
    if (!title) return;
    const existingIds = new Set(this.draftColumns().map((c) => c.id));
    const id = slugifyColumnId(title, existingIds);
    this.draftColumns.update((list) => [
      ...list,
      { id, title, color: this.newColor, isNew: true },
    ]);
    this.newTitle = '';
    this.newColor = 'sky';
  }

  submit(): void {
    if (!this.canSave()) return;
    const payload: TaskBoardColumn[] = this.draftColumns().map((col, idx) => ({
      id: col.id,
      title: col.title.trim(),
      color: col.color || 'slate',
      order: idx,
    }));
    this.saved.emit(payload);
  }
}
