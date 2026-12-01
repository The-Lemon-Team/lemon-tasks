import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { computeTodoProgress, TaskPerformerView, TaskView } from '@lemon/tasks-sdk';

interface TrelloLabelBar {
  label: string;
  colorClass: string;
}

const TOWER_AVATAR_RINGS: Record<string, string> = {
  WATER: 'border-sky-400/80 bg-sky-500/15 text-sky-600 dark:text-sky-200',
  FIRE: 'border-amber-400/80 bg-amber-500/15 text-amber-700 dark:text-amber-200',
  AIR: 'border-cyan-400/80 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200',
  EARTH: 'border-emerald-400/80 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200',
  GENESIS: 'border-indigo-400/80 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200',
};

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

  readonly trelloLabels = computed<TrelloLabelBar[]>(() => {
    const bars: TrelloLabelBar[] = [];
    switch (this.task().priority) {
      case 'CRITICAL':
        bars.push({ label: 'Критично', colorClass: 'bg-danger' });
        break;
      case 'HIGH':
        bars.push({ label: 'Высокий приоритет', colorClass: 'bg-warning' });
        break;
      case 'MEDIUM':
        bars.push({ label: 'Средний приоритет', colorClass: 'bg-info' });
        break;
      default:
        bars.push({ label: 'Низкий приоритет', colorClass: 'bg-success/80' });
        break;
    }

    switch (this.task().taskKind) {
      case 'BUG':
        bars.push({ label: 'Bug', colorClass: 'bg-rose-500' });
        break;
      case 'STORY':
        bars.push({ label: 'Story', colorClass: 'bg-emerald-500' });
        break;
      case 'EPIC':
        bars.push({ label: 'Epic', colorClass: 'bg-violet-500' });
        break;
      case 'FLOW_TASK':
        bars.push({ label: 'Flow Task', colorClass: 'bg-primary' });
        break;
      default:
        break;
    }
    return bars;
  });

  readonly priorityClass = computed(() => {
    switch (this.task().priority) {
      case 'CRITICAL':
        return 'bg-danger/15 text-danger border-danger/35';
      case 'HIGH':
        return 'bg-warning/15 text-warning border-warning/35';
      case 'MEDIUM':
        return 'bg-info/15 text-info border-info/35';
      default:
        return 'bg-tile-muted text-text-secondary border-tile-border';
    }
  });

  avatarRingClass(performer: TaskPerformerView): string {
    const towerKey = performer.towerElement?.toUpperCase() || '';
    if (towerKey && TOWER_AVATAR_RINGS[towerKey]) {
      return TOWER_AVATAR_RINGS[towerKey];
    }
    return 'border-primary-border bg-primary-container text-primary';
  }
}
