import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TaskBoardView } from '@lemon/tasks-sdk';
import { resolveBoardCover } from './board-cover.helper';

@Component({
  selector: 'app-board-cover-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-cover-card.component.html',
  styles: [':host { display: block; contain: layout style; }'],
})
export class BoardCoverCardComponent {
  readonly board = input.required<TaskBoardView>();
  readonly showDescription = input<boolean>(false);

  readonly cover = computed(() => resolveBoardCover(this.board()));
}
