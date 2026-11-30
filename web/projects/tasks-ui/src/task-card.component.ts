import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { computeTodoProgress, TaskView } from '@lemon/tasks-sdk';

@Component({
  selector: 'lemon-task-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-card.component.html',
})
export class TaskCardComponent {
  readonly task = input.required<TaskView>();
  readonly selected = input<boolean>(false);

  readonly taskClicked = output<TaskView>();

  readonly todoStats = computed(() => computeTodoProgress(this.task().todoItems));

  readonly priorityClass = computed(() => {
    switch (this.task().priority) {
      case 'CRITICAL':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'HIGH':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'MEDIUM':
        return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
      default:
        return 'bg-slate-700/60 text-slate-300 border-slate-600';
    }
  });
}
