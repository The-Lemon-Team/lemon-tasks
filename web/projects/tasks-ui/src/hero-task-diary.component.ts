import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CharacterTaskDiaryView, TaskView } from '@lemon/tasks-sdk';
import { ActorAvatarComponent } from '@lemon/universe-ui';
import { resolveHeroAvatarIcon, resolveHeroImageUrl } from './hero-ui.helpers';
import { TaskCardBadgeClickEvent } from './task-card.component';

@Component({
  selector: 'lemon-hero-task-diary',
  standalone: true,
  imports: [DatePipe, ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-task-diary.component.html',
  styles: [':host { display: block; }'],
})
export class HeroTaskDiaryComponent {
  readonly diary = input.required<CharacterTaskDiaryView>();
  readonly taskClicked = output<TaskView>();
  readonly commentsClicked = output<TaskCardBadgeClickEvent>();

  onCommentsClick(event: Event, task: TaskView): void {
    event.stopPropagation();
    this.commentsClicked.emit({
      task,
      anchorEl: (event.currentTarget as HTMLElement | null) ?? null,
    });
  }

  readonly avatarIcon = computed(() => {
    const acc = this.diary().account;
    return resolveHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle);
  });

  readonly avatarImageUrl = computed(() => {
    const acc = this.diary().account;
    return resolveHeroImageUrl(acc.avatarImageUrl, acc.actorId, acc.handle);
  });
}
