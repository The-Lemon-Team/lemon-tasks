import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TaskBoardView, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import {
  BoardBackgroundPatternOption,
  TasksViewportSelectDirective,
  basicAccountToSelectOption,
} from '@lemon/tasks-ui/core';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';

export type BoardViewMode = 'BOARD' | 'LIST' | 'SEASONS' | 'DIARY';

@Component({
  selector: 'app-board-workspace-toolbar',
  standalone: true,
  imports: [FormsModule, RouterLink, CloudThemedSelectComponent, TasksViewportSelectDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-workspace-toolbar.component.html',
  styles: [
    `
      /* Reserve the widest label track across states so toggling never resizes the button */
      .patterns-toggle-label {
        display: inline-grid;
        place-items: center;
      }

      .patterns-toggle-label > span,
      .patterns-toggle-label::before,
      .patterns-toggle-label::after {
        grid-area: 1 / 1;
      }

      .patterns-toggle-label::before,
      .patterns-toggle-label::after {
        visibility: hidden;
        pointer-events: none;
        user-select: none;
      }

      .patterns-toggle-label::before {
        content: '✦ Паттерны: Вкл';
        content: '✦ Паттерны: Вкл' / '';
      }

      .patterns-toggle-label::after {
        content: 'Паттерны: Выкл';
        content: 'Паттерны: Выкл' / '';
      }
    `,
  ],
})
export class BoardWorkspaceToolbarComponent {
  readonly boards = input<TaskBoardView[]>([]);
  readonly activeBoard = input<TaskBoardView | null>(null);
  readonly activeBoardRouteKey = input.required<string>();
  readonly viewMode = input<BoardViewMode>('BOARD');
  readonly filteredCount = input<number>(0);
  readonly searchQuery = input<string>('');
  readonly performerFilter = input<string>('');
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly isPatternsModeActive = input<boolean>(false);
  readonly activePatternMeta = input.required<BoardBackgroundPatternOption>();

  readonly boardSwitch = output<string | null>();
  readonly viewModeChange = output<BoardViewMode>();
  readonly diaryOpened = output<void>();
  readonly seasonsOpened = output<void>();
  readonly searchQueryChange = output<string>();
  readonly performerFilterChange = output<string>();
  readonly columnsConfigOpened = output<void>();
  readonly patternsToggled = output<void>();
  readonly patternsModalOpened = output<void>();
  readonly createTaskClicked = output<void>();

  readonly performerFilterOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Все исполнители', emoji: '👥' },
    ...this.accounts().map(basicAccountToSelectOption),
  ]);

  readonly boardSwitchOptions = computed<CloudSelectOption<string>[]>(() =>
    this.boards().map((b) => ({
      value: b.slug || b.id,
      label: `${b.keyPrefix} · ${b.title}`,
      badge: String(b.tasksCount),
      emoji: '🗂',
    })),
  );
}
