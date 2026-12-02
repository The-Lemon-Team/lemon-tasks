import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TaskPerformerView, TaskTrackerAccountView, TaskView } from '@lemon/tasks-sdk';
import {
  TaskCardBadgeClickEvent,
  TaskCardHeroInterestEvent,
  performerToStackItem,
  resolveStackClickEvent,
  resolveStackInterestEvent,
} from '@lemon/tasks-ui';
import { HeroAvatarStackComponent, HeroAvatarStackItem } from '@lemon/universe-ui';
import { TaskQuickPopupTab } from '../../../components/task-quick-popup/task-quick-popup.component';

@Component({
  selector: 'app-board-list-view',
  standalone: true,
  imports: [RouterLink, HeroAvatarStackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-list-view.component.html',
})
export class BoardListViewComponent {
  readonly tasks = input<TaskView[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeBoardRouteKey = input.required<string>();

  readonly quickPopupOpened = output<{ event: TaskCardBadgeClickEvent; tab: TaskQuickPopupTab }>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();

  private readonly accountsById = computed(
    () => new Map(this.accounts().map((a) => [a.id, a])),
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
      this.heroInterested.emit(payload);
    }
  }

  onListPerformerClicked(
    hero: HeroAvatarStackItem,
    task: TaskView,
    wrapper: HTMLElement,
  ): void {
    const heroes = this.performersToStack(task.performers);
    const performersById = new Map(task.performers.map((p) => [p.accountId, p]));
    this.heroInterested.emit(
      resolveStackClickEvent(hero, heroes, wrapper, this.accountsById(), performersById),
    );
  }

  openQuickPopup(event: Event, task: TaskView, tab: TaskQuickPopupTab): void {
    event.stopPropagation();
    this.quickPopupOpened.emit({
      event: { task, anchorEl: (event.currentTarget as HTMLElement | null) ?? null },
      tab,
    });
  }
}
