import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TaskBoardColumn,
  TaskDetailView,
  TaskKind,
  TaskPerformerView,
  TaskPriority,
  TaskTrackerAccountView,
} from '@lemon/tasks-sdk';
import {
  TaskCardHeroInterestEvent,
  resolveHeroAvatarIcon,
  resolveHeroImageUrl,
  resolveHeroProfile,
} from '@lemon/tasks-ui';
import { ActorAvatarComponent } from '@lemon/universe-ui';
import {
  formatAbsoluteDate,
  formatRelativeDate,
  toDateInputValue,
} from '../../../shared/date-format.utils';

const TASK_KIND_OPTIONS: TaskKind[] = ['TASK', 'STORY', 'BUG', 'EPIC', 'FLOW_TASK'];

@Component({
  selector: 'app-task-jira-sidebar',
  standalone: true,
  imports: [FormsModule, ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-jira-sidebar.component.html',
})
export class TaskJiraSidebarComponent {
  readonly task = input.required<TaskDetailView>();
  readonly columns = input<TaskBoardColumn[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeAccount = input<TaskTrackerAccountView | null>(null);
  readonly assigningPerformer = input<boolean>(false);
  readonly hasTopDivider = input<boolean>(true);

  readonly taskSaved = output<{ taskId: string; patch: Record<string, unknown> }>();
  readonly performerAssigned = output<{ taskId: string; accountId: string }>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();

  protected readonly taskKindOptions = TASK_KIND_OPTIONS;
  protected readonly toDateInputValue = toDateInputValue;
  protected readonly formatAbsoluteDate = formatAbsoluteDate;
  protected readonly formatRelativeDate = formatRelativeDate;

  readonly addingTag = signal<boolean>(false);
  newTag = '';

  private readonly accountsById = computed(
    () => new Map(this.accounts().map((a) => [a.id, a])),
  );

  readonly reporterAccount = computed<TaskTrackerAccountView | null>(() => {
    const reporterId = this.task().reporterAccountId;
    if (!reporterId) return null;
    return this.accountsById().get(reporterId) ?? null;
  });

  readonly canAssignToMe = computed<boolean>(() => {
    const active = this.activeAccount();
    if (!active) return false;
    return !this.task().performers.some((p) => p.accountId === active.id);
  });

  quickMoveStatus(nextStatus: string): void {
    const t = this.task();
    if (!nextStatus || nextStatus === t.status) return;
    this.taskSaved.emit({ taskId: t.id, patch: { status: nextStatus } });
  }

  quickChangePriority(nextPriority: TaskPriority): void {
    const t = this.task();
    if (!nextPriority || nextPriority === t.priority) return;
    this.taskSaved.emit({ taskId: t.id, patch: { priority: nextPriority } });
  }

  quickChangeTaskKind(nextKind: TaskKind): void {
    const t = this.task();
    if (!nextKind || nextKind === t.taskKind) return;
    this.taskSaved.emit({ taskId: t.id, patch: { taskKind: nextKind } });
  }

  assignToMe(): void {
    const active = this.activeAccount();
    if (!active || !this.canAssignToMe() || this.assigningPerformer()) return;
    this.performerAssigned.emit({ taskId: this.task().id, accountId: active.id });
  }

  addTag(): void {
    const t = this.task();
    const normalized = this.newTag.trim().replace(/^#+/, '');
    if (!normalized) return;
    if (!t.tags.includes(normalized)) {
      this.taskSaved.emit({ taskId: t.id, patch: { tags: [...t.tags, normalized] } });
    }
    this.newTag = '';
    this.addingTag.set(false);
  }

  removeTag(tag: string): void {
    const t = this.task();
    this.taskSaved.emit({
      taskId: t.id,
      patch: { tags: t.tags.filter((item) => item !== tag) },
    });
  }

  quickChangeDueDate(dateStr: string): void {
    const t = this.task();
    if (!dateStr || dateStr === toDateInputValue(t.dueDate)) return;
    const parsed = new Date(`${dateStr}T12:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) return;
    this.taskSaved.emit({ taskId: t.id, patch: { dueDate: parsed.toISOString() } });
  }

  performerAvatarIcon(p: TaskPerformerView): string {
    return resolveHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle);
  }

  performerAvatarImage(p: TaskPerformerView): string | null {
    return resolveHeroImageUrl(p.avatarImageUrl, p.actorId, p.handle);
  }

  accountAvatarIcon(acc: TaskTrackerAccountView): string {
    return resolveHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle);
  }

  accountAvatarImage(acc: TaskTrackerAccountView): string | null {
    return resolveHeroImageUrl(acc.avatarImageUrl, acc.actorId, acc.handle);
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
}
