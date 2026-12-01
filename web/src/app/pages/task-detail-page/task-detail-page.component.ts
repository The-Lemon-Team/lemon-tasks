import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TaskLinkType, TaskPerformerView, TaskPriority, TaskTodoItem } from '@lemon/tasks-sdk';
import {
  TaskCommentsComponent,
  TaskTodoChecklistComponent,
  TasksViewportSelectDirective,
  accountToSelectOption,
  performerToStackItem,
  resolveHeroAvatarIcon,
  resolveHeroImageUrl,
} from '@lemon/tasks-ui';
import {
  ActorAvatarComponent,
  CloudSelectOption,
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';
import { TasksApiService } from '../../services/tasks-api.service';

@Component({
  selector: 'app-task-detail-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TaskCommentsComponent,
    TaskTodoChecklistComponent,
    TasksViewportSelectDirective,
    ActorAvatarComponent,
    HeroAvatarStackComponent,
    CloudThemedSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-detail-page.component.html',
})
export class TaskDetailPageComponent {
  protected readonly api = inject(TasksApiService);
  private readonly router = inject(Router);

  readonly taskId = input.required<string>();
  readonly boardId = input<string | undefined>(undefined);

  readonly editing = signal<boolean>(false);
  editTitle = '';
  editDescription = '';
  editStatus = 'TODO';
  editPriority: TaskPriority = 'MEDIUM';

  newTodoTitle = '';
  newTodoAssigneeId = '';
  newTodoReactive = false;
  newTodoTrigger = 'FLOW_EVENT';
  linkTargetId = '';
  linkType: TaskLinkType = 'RELATES_TO';
  selectedPerformerId = '';
  timelineBoardId = 'board-global-day';

  readonly task = computed(() => this.api.selectedTask());

  readonly taskBoard = computed(() => {
    const t = this.task();
    if (!t) return null;
    return this.api.boards().find((b) => b.id === t.boardId) ?? null;
  });

  readonly unassignedAccounts = computed(() => {
    const t = this.task();
    if (!t) return [];
    const assigned = new Set(t.performers.map((p) => p.accountId));
    return this.api.accounts().filter((a) => !assigned.has(a.id));
  });

  readonly unassignedHeroOptions = computed<CloudSelectOption<string>[]>(() =>
    this.unassignedAccounts().map(accountToSelectOption),
  );

  readonly todoAssigneeOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Без героя', emoji: '👤' },
    ...this.api.accounts().map(accountToSelectOption),
  ]);

  readonly performerStack = computed<HeroAvatarStackItem[]>(() =>
    (this.task()?.performers ?? []).map(performerToStackItem),
  );

  performerAvatarIcon(p: TaskPerformerView): string {
    return resolveHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle);
  }

  performerAvatarImage(p: TaskPerformerView): string | null {
    return resolveHeroImageUrl(p.avatarImageUrl, p.actorId, p.handle);
  }

  readonly linkableTasks = computed(() => {
    const selfId = this.task()?.id;
    return this.api.tasks().filter((t) => t.id !== selfId);
  });

  constructor() {
    effect(
      () => {
        const id = this.taskId();
        if (id) {
          untracked(() => {
            void this.loadTask(id);
          });
        }
      },
      { allowSignalWrites: true },
    );
  }

  private async loadTask(idOrKey: string): Promise<void> {
    const t = await this.api.openTask(idOrKey);
    this.editTitle = t.title;
    this.editDescription = t.description || '';
    this.editStatus = t.status;
    this.editPriority = t.priority;
    if (t.timelineBoardId) this.timelineBoardId = t.timelineBoardId;
  }

  async saveEdits(): Promise<void> {
    const t = this.task();
    if (!t || !this.editTitle.trim()) return;
    await this.api.updateTask(t.id, {
      title: this.editTitle.trim(),
      description: this.editDescription.trim(),
      status: this.editStatus,
      priority: this.editPriority,
    });
    this.editing.set(false);
    this.api.statusMessage.set(`Сохранено (${t.key})`);
  }

  async deleteCurrentTask(): Promise<void> {
    const t = this.task();
    if (!t) return;
    const backBoard = this.taskBoard()?.slug || t.boardId;
    await this.api.deleteTask(t.id);
    this.api.statusMessage.set(`Задача ${t.key} удалена`);
    void this.router.navigate(['/boards', backBoard]);
  }

  async addTodo(): Promise<void> {
    const t = this.task();
    const title = this.newTodoTitle.trim();
    if (!t || !title) return;
    await this.api.updateTask(t.id, {
      todoItems: [
        ...t.todoItems,
        {
          title,
          completed: false,
          ...(this.newTodoAssigneeId ? { assigneeAccountIds: [this.newTodoAssigneeId] } : {}),
          isReactive: this.newTodoReactive,
          triggerType: this.newTodoTrigger,
        },
      ],
    });
    this.newTodoTitle = '';
    this.newTodoAssigneeId = '';
    this.newTodoReactive = false;
  }

  async reorderTodos(todoItems: TaskTodoItem[]): Promise<void> {
    const t = this.task();
    if (!t) return;
    await this.api.reorderTodos(t.id, todoItems);
  }

  async updateTodoAssignees(ev: { todoId: string; assigneeAccountIds: string[] }): Promise<void> {
    const t = this.task();
    if (!t) return;
    const nextTodos = t.todoItems.map((item) =>
      item.id === ev.todoId ? { ...item, assigneeAccountIds: ev.assigneeAccountIds } : item,
    );
    await this.api.updateTodoItems(t.id, nextTodos);
  }

  async addPerformer(): Promise<void> {
    const t = this.task();
    if (!t || !this.selectedPerformerId) return;
    await this.api.assignPerformer(t.id, this.selectedPerformerId);
    this.selectedPerformerId = '';
  }

  async addLink(): Promise<void> {
    const t = this.task();
    if (!t || !this.linkTargetId) return;
    await this.api.linkTask(t.id, this.linkTargetId, this.linkType);
    this.linkTargetId = '';
  }

  async onFileSelected(event: Event): Promise<void> {
    const t = this.task();
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (!t || !file) return;
    const uploaded = await this.api.uploadMedia(file);
    await this.api.updateTask(t.id, {
      mediaAttachments: [...t.mediaAttachments, uploaded],
    });
    this.api.statusMessage.set(`Файл ${uploaded.filename} прикреплён`);
    inputEl.value = '';
  }

  async syncSeasons(): Promise<void> {
    const t = this.task();
    if (!t) return;
    const res = await this.api.syncTaskSeasons(t.id);
    this.api.statusMessage.set(
      res.synced ? `Синхронизировано в Seasons (${res.feedSlug})` : `Seasons offline: ${res.error || 'fallback'}`,
    );
  }

  async triggerImpulse(): Promise<void> {
    const t = this.task();
    if (!t) return;
    const res = await this.api.triggerImpulse('FLOW_EVENT', t.id);
    this.api.statusMessage.set(`Импульс FLOW_EVENT: обновлено задач — ${res.matchedCount}`);
  }

  async shareTimeline(): Promise<void> {
    const t = this.task();
    if (!t) return;
    const res = await this.api.shareToTimeline(t.id, this.timelineBoardId);
    this.api.statusMessage.set(
      res.shared ? `Задача опубликована в TimeLines (${res.timelineBoardId})` : `TimeLines offline: ${res.error || 'unavailable'}`,
    );
  }
}
