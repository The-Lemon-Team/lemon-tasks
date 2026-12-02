import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskDetailView, TaskLinkType, TaskView } from '@lemon/tasks-sdk';
import { TasksViewportSelectDirective } from '@lemon/tasks-ui';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';

const LINK_TYPE_OPTIONS: Array<{ value: TaskLinkType; label: string }> = [
  { value: 'RELATES_TO', label: 'Связана с' },
  { value: 'SUBTASK', label: 'Подзадача' },
  { value: 'BLOCKS', label: 'Блокирует' },
  { value: 'BLOCKED_BY', label: 'Заблокирована' },
  { value: 'DUPLICATES', label: 'Дублирует' },
];

@Component({
  selector: 'app-task-links-section',
  standalone: true,
  imports: [FormsModule, CloudThemedSelectComponent, TasksViewportSelectDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-links-section.component.html',
})
export class TaskLinksSectionComponent {
  readonly task = input.required<TaskDetailView>();
  readonly allTasks = input<TaskView[]>([]);

  readonly linkAdded = output<{ taskId: string; targetTaskId: string; linkType: TaskLinkType }>();
  readonly linkRemoved = output<{ taskId: string; linkId: string }>();
  readonly linkedTaskSelected = output<string>();

  protected readonly linkTypeOptions = LINK_TYPE_OPTIONS;
  linkType: TaskLinkType = 'RELATES_TO';

  readonly linkableTaskOptions = computed<CloudSelectOption<string>[]>(() => {
    const t = this.task();
    const linkedIds = new Set(t.links.map((l) => l.peerTask?.id || l.targetTaskId));
    return this.allTasks()
      .filter((other) => other.id !== t.id && !linkedIds.has(other.id))
      .map((other) => ({
        value: other.id,
        label: `${other.key} · ${other.title}`,
        badge: other.status,
      }));
  });

  onLinkTargetSelected(targetTaskId: string | null): void {
    if (!targetTaskId) return;
    this.linkAdded.emit({
      taskId: this.task().id,
      targetTaskId,
      linkType: this.linkType,
    });
  }
}
