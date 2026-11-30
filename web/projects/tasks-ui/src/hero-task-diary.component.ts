import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CharacterTaskDiaryView, TaskView } from '@lemon/tasks-sdk';

@Component({
  selector: 'lemon-hero-task-diary',
  standalone: true,
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-task-diary.component.html',
})
export class HeroTaskDiaryComponent {
  readonly diary = input.required<CharacterTaskDiaryView>();
  readonly taskClicked = output<TaskView>();
}
