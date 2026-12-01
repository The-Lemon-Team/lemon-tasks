import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TaskBoardView, TaskView } from '@lemon/tasks-sdk';
import { TaskCardComponent } from './task-card.component';

const COLUMN_DOT_CLASSES: Record<string, string> = {
  slate: 'bg-text-muted',
  sky: 'bg-info',
  amber: 'bg-warning',
  indigo: 'bg-indigo-400',
  emerald: 'bg-success',
  rose: 'bg-danger',
};

@Component({
  selector: 'lemon-tasks-board',
  standalone: true,
  imports: [TaskCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tasks-board.component.html',
})
export class TasksBoardComponent {
  readonly board = input.required<TaskBoardView>();
  readonly tasks = input.required<TaskView[]>();
  readonly selectedTaskId = input<string | null>(null);

  readonly taskSelected = output<TaskView>();
  readonly addTaskInColumn = output<string>();
  readonly taskMoved = output<{ taskId: string; status: string }>();

  readonly columnsSorted = computed(() =>
    [...this.board().columns].sort((a, b) => a.order - b.order),
  );

  columnDotClass(color?: string): string {
    return (color && COLUMN_DOT_CLASSES[color]) || 'bg-primary';
  }

  tasksInColumn(columnId: string): TaskView[] {
    return this.tasks().filter((t) => t.status === columnId);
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

  move(event: Event, taskId: string, status: string | null): void {
    event.stopPropagation();
    if (!status) return;
    this.taskMoved.emit({ taskId, status });
  }
}
