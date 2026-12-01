import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  computeTodoProgress,
  TaskTodoItem,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import { HeroAvatarStackComponent, HeroAvatarStackItem } from '@lemon/universe-ui';
import {
  HeroProfileCardData,
  performerToStackItem,
  resolveHeroProfile,
  todoAssigneesToStackItems,
} from './hero-ui.helpers';

interface TrelloLabelBar {
  label: string;
  colorClass: string;
}

export interface TaskCardBadgeClickEvent {
  task: TaskView;
  anchorEl: HTMLElement | null;
}

export interface TaskCardHeroInterestEvent {
  profile: HeroProfileCardData;
  anchorEl: HTMLElement | null;
  immediate?: boolean;
}

@Component({
  selector: 'lemon-task-card',
  standalone: true,
  imports: [HeroAvatarStackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-card.component.html',
  styles: [':host { display: block; contain: layout style; }'],
})
export class TaskCardComponent {
  readonly task = input.required<TaskView>();
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly selected = input<boolean>(false);
  readonly isDragging = input<boolean>(false);
  readonly isGhost = input<boolean>(false);
  readonly isSettling = input<boolean>(false);
  readonly isOverlay = input<boolean>(false);
  readonly showDragHandle = input<boolean>(true);

  readonly taskClicked = output<TaskView>();
  readonly todoToggled = output<{ taskId: string; todoId: string }>();
  readonly linksClicked = output<TaskCardBadgeClickEvent>();
  readonly commentsClicked = output<TaskCardBadgeClickEvent>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();

  readonly todoStats = computed(() => computeTodoProgress(this.task().todoItems));
  readonly visibleTodos = computed(() => this.task().todoItems.slice(0, 3));
  readonly performerStack = computed<HeroAvatarStackItem[]>(() =>
    this.task().performers.map(performerToStackItem),
  );
  private readonly accountsById = computed(
    () => new Map(this.accounts().map((a) => [a.id, a])),
  );
  readonly visibleTodoEntries = computed<Array<{ todo: TaskTodoItem; heroes: HeroAvatarStackItem[] }>>(() => {
    const accountsMap = this.accountsById();
    return this.visibleTodos().map((todo) => ({
      todo,
      heroes: todoAssigneesToStackItems(todo, accountsMap),
    }));
  });

  todoAssignees(todo: TaskTodoItem): HeroAvatarStackItem[] {
    return todoAssigneesToStackItems(todo, this.accountsById());
  }

  onToggleTodo(event: Event, todoId: string): void {
    event.stopPropagation();
    this.todoToggled.emit({ taskId: this.task().id, todoId });
  }

  onLinksClick(event: Event): void {
    event.stopPropagation();
    if (this.isOverlay() || this.isDragging()) return;
    this.linksClicked.emit({
      task: this.task(),
      anchorEl: (event.currentTarget as HTMLElement | null) ?? null,
    });
  }

  onCommentsClick(event: Event): void {
    event.stopPropagation();
    if (this.isOverlay() || this.isDragging()) return;
    this.commentsClicked.emit({
      task: this.task(),
      anchorEl: (event.currentTarget as HTMLElement | null) ?? null,
    });
  }

  onPerformerStackInterest(event: Event, immediate = false): void {
    if (this.isOverlay() || this.isDragging()) return;
    const target = event.target as HTMLElement | null;
    const btn = target?.closest('.lemon-stack-item-btn') as HTMLElement | null;
    if (!btn || btn.classList.contains('lemon-stack-overflow')) return;
    const wrapper = event.currentTarget as HTMLElement | null;
    const buttons = wrapper
      ? Array.from(wrapper.querySelectorAll('.lemon-stack-item-btn:not(.lemon-stack-overflow)'))
      : [];
    const idx = buttons.indexOf(btn);
    const performer = idx >= 0 ? this.task().performers[idx] : undefined;
    if (!performer) return;
    const profile = resolveHeroProfile({
      id: performer.accountId,
      performer,
      account: this.accountsById().get(performer.accountId) ?? null,
    });
    this.heroInterested.emit({ profile, anchorEl: btn, immediate });
  }

  onPerformerHeroClicked(hero: HeroAvatarStackItem, wrapper: HTMLElement): void {
    if (this.isOverlay() || this.isDragging()) return;
    const idx = this.task().performers.findIndex((p) => p.accountId === hero.id);
    const performer = idx >= 0 ? this.task().performers[idx] : undefined;
    const buttons = Array.from(
      wrapper.querySelectorAll('.lemon-stack-item-btn:not(.lemon-stack-overflow)'),
    ) as HTMLElement[];
    const anchorEl = (idx >= 0 ? buttons[idx] : null) ?? wrapper;
    const profile = resolveHeroProfile({
      id: hero.id || performer?.accountId || hero.displayName,
      performer: performer ?? null,
      account: hero.id ? (this.accountsById().get(hero.id) ?? null) : null,
      fallbackName: hero.displayName,
      fallbackAvatarIcon: hero.avatarIcon,
      fallbackImageUrl: hero.imageUrl,
      fallbackTower: hero.towerElement,
    });
    this.heroInterested.emit({ profile, anchorEl, immediate: true });
  }

  onPerformerStackLeave(): void {
    this.heroBlur.emit();
  }

  onCardClick(): void {
    if (this.isOverlay() || this.isDragging()) return;
    this.taskClicked.emit(this.task());
  }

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
}
