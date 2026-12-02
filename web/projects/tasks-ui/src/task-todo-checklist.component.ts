import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  NgZone,
  OnDestroy,
  output,
} from '@angular/core';
import { TaskPerformerView, TaskTodoItem, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import {
  CloudSelectOption,
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';
import {
  LemonDndContainerDirective,
  LemonDndItemDirective,
  LemonDndOverlayDirective,
} from './dnd/dnd.directives';
import { TrelloDndController } from './dnd/trello-dnd.controller';
import {
  accountToSelectOption,
  resolveStackClickEvent,
  resolveStackInterestEvent,
  TaskCardHeroInterestEvent,
  todoAssigneesToStackItems,
} from './hero-ui.helpers';
import { TasksViewportSelectDirective } from './viewport-select.directive';

const TODOS_CONTAINER_ID = 'todos';

@Component({
  selector: 'lemon-task-todo-checklist',
  standalone: true,
  imports: [
    LemonDndContainerDirective,
    LemonDndItemDirective,
    LemonDndOverlayDirective,
    HeroAvatarStackComponent,
    CloudThemedSelectComponent,
    TasksViewportSelectDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-todo-checklist.component.html',
  styles: [':host { display: block; }'],
})
export class TaskTodoChecklistComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);

  readonly items = input.required<TaskTodoItem[]>();
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly performers = input<TaskPerformerView[]>([]);

  readonly todoToggled = output<string>();
  readonly todosReordered = output<TaskTodoItem[]>();
  readonly todoAssigneesChanged = output<{ todoId: string; assigneeAccountIds: string[] }>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();

  readonly containerId = TODOS_CONTAINER_ID;

  private readonly accountsById = computed(
    () => new Map(this.accounts().map((a) => [a.id, a])),
  );
  private readonly performersByAccountId = computed(
    () => new Map(this.performers().map((p) => [p.accountId, p])),
  );

  readonly dnd = new TrelloDndController<TaskTodoItem>({
    ngZone: this.ngZone,
    gapPx: 6,
    defaultHeightPx: 36,
    tiltDeg: 0,
    requireHandle: true,
    getContainerIds: () => [TODOS_CONTAINER_ID],
    getItems: () => this.items(),
    getItemId: (item) => item.id,
    getItemContainerId: () => TODOS_CONTAINER_ID,
    onCommit: (finalDraft) => {
      const orderedIds = finalDraft[TODOS_CONTAINER_ID] || [];
      const byId = new Map(this.items().map((item) => [item.id, item]));
      const reordered: TaskTodoItem[] = [];
      for (const id of orderedIds) {
        const match = byId.get(id);
        if (match) reordered.push(match);
      }
      if (reordered.length === this.items().length) {
        this.todosReordered.emit(reordered);
      }
    },
  });

  assigneesFor(item: TaskTodoItem): HeroAvatarStackItem[] {
    return todoAssigneesToStackItems(item, this.accountsById());
  }

  onTodoHeroInterest(
    event: Event,
    heroes: readonly HeroAvatarStackItem[],
    immediate = false,
  ): void {
    const payload = resolveStackInterestEvent(
      event,
      heroes,
      this.accountsById(),
      immediate,
      this.performersByAccountId(),
    );
    if (payload) {
      this.heroInterested.emit(payload);
    }
  }

  onTodoHeroClicked(
    hero: HeroAvatarStackItem,
    heroes: readonly HeroAvatarStackItem[],
    wrapper: HTMLElement,
  ): void {
    this.heroInterested.emit(
      resolveStackClickEvent(
        hero,
        heroes,
        wrapper,
        this.accountsById(),
        this.performersByAccountId(),
      ),
    );
  }

  heroOptionsFor(item: TaskTodoItem): CloudSelectOption<string>[] {
    const assigned = new Set(item.assigneeAccountIds ?? []);
    return this.accounts().map((acc) => {
      const base = accountToSelectOption(acc);
      return assigned.has(acc.id)
        ? { ...base, badge: '✓ Назначен', tone: 'emerald' }
        : base;
    });
  }

  toggleTodoHero(item: TaskTodoItem, accountId: string): void {
    if (!accountId) return;
    const current = item.assigneeAccountIds ?? [];
    const next = current.includes(accountId)
      ? current.filter((id) => id !== accountId)
      : [...current, accountId];
    this.todoAssigneesChanged.emit({ todoId: item.id, assigneeAccountIds: next });
  }

  ngOnDestroy(): void {
    this.dnd.destroy();
  }
}
