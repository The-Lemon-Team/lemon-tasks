import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TaskDetailView, TaskPerformerView, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import {
  TaskCardHeroInterestEvent,
  TasksViewportSelectDirective,
  accountToSelectOption,
  performerToStackItem,
  resolveHeroAvatarIcon,
  resolveHeroImageUrl,
  resolveHeroProfile,
  resolveStackClickEvent,
  resolveStackInterestEvent,
} from '@lemon/tasks-ui';
import {
  ActorAvatarComponent,
  CloudSelectOption,
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';

@Component({
  selector: 'app-task-performers-section',
  standalone: true,
  imports: [
    ActorAvatarComponent,
    HeroAvatarStackComponent,
    CloudThemedSelectComponent,
    TasksViewportSelectDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-performers-section.component.html',
})
export class TaskPerformersSectionComponent {
  readonly task = input.required<TaskDetailView>();
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly assigningPerformer = input<boolean>(false);

  readonly performerAssigned = output<{ taskId: string; accountId: string }>();
  readonly performerRemoved = output<{ taskId: string; accountId: string }>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();

  readonly performerStack = computed<HeroAvatarStackItem[]>(() =>
    this.task().performers.map(performerToStackItem),
  );

  private readonly accountsById = computed(
    () => new Map(this.accounts().map((a) => [a.id, a])),
  );

  private readonly performersByAccountId = computed(
    () => new Map(this.task().performers.map((p) => [p.accountId, p])),
  );

  readonly unassignedAccounts = computed(() => {
    const assigned = new Set(this.task().performers.map((p) => p.accountId));
    return this.accounts().filter((a) => !assigned.has(a.id));
  });

  readonly unassignedHeroOptions = computed<CloudSelectOption<string>[]>(() =>
    this.unassignedAccounts().map(accountToSelectOption),
  );

  performerAvatarIcon(p: TaskPerformerView): string {
    return resolveHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle);
  }

  performerAvatarImage(p: TaskPerformerView): string | null {
    return resolveHeroImageUrl(p.avatarImageUrl, p.actorId, p.handle);
  }

  onPerformerSelected(accountId: string | null): void {
    if (!accountId || this.assigningPerformer()) return;
    this.performerAssigned.emit({ taskId: this.task().id, accountId });
  }

  onPerformerChipInterest(event: Event, performer: TaskPerformerView, immediate = false): void {
    const account = this.accountsById().get(performer.accountId) ?? null;
    const profile = resolveHeroProfile({ id: performer.accountId, performer, account });
    this.heroInterested.emit({
      profile,
      anchorEl: (event.currentTarget as HTMLElement | null) ?? null,
      immediate,
    });
  }

  onPerformerStackInterest(event: Event, immediate = false): void {
    const payload = resolveStackInterestEvent(
      event,
      this.performerStack(),
      this.accountsById(),
      immediate,
      this.performersByAccountId(),
    );
    if (payload) {
      this.heroInterested.emit(payload);
    }
  }

  onPerformerStackClicked(hero: HeroAvatarStackItem, wrapper: HTMLElement): void {
    this.heroInterested.emit(
      resolveStackClickEvent(
        hero,
        this.performerStack(),
        wrapper,
        this.accountsById(),
        this.performersByAccountId(),
      ),
    );
  }
}
