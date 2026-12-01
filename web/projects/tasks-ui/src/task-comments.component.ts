import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  buildCommentForest,
  CommentSortMode,
  TaskCommentView,
  TaskTrackerAccountView,
} from '@lemon/tasks-sdk';
import { ActorAvatarComponent } from '@lemon/universe-ui';
import { resolveHeroAvatarIcon, resolveHeroImageUrl } from './hero-ui.helpers';

@Component({
  selector: 'lemon-task-comments',
  standalone: true,
  imports: [FormsModule, DatePipe, ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-comments.component.html',
  styles: [':host { display: block; }'],
})
export class TaskCommentsComponent {
  readonly comments = input.required<TaskCommentView[]>();
  readonly activeAccount = input<TaskTrackerAccountView | null>(null);

  readonly commentSubmitted = output<{ body: string; parentCommentId?: string }>();
  readonly likeToggled = output<string>();
  readonly pinToggled = output<{ commentId: string; isPinned: boolean }>();
  readonly commentDeleted = output<string>();

  readonly sortMode = signal<CommentSortMode>('TOP');
  readonly replyingToId = signal<string | null>(null);
  readonly expandedThreads = signal<ReadonlySet<string>>(new Set());

  newCommentBody = '';
  replyBody = '';

  readonly threads = computed(() => buildCommentForest(this.comments(), this.sortMode()));

  submitTopLevel(): void {
    const clean = this.newCommentBody.trim();
    if (!clean) return;
    this.commentSubmitted.emit({ body: clean });
    this.newCommentBody = '';
  }

  openReply(commentId: string): void {
    this.replyingToId.set(this.replyingToId() === commentId ? null : commentId);
    this.replyBody = '';
  }

  submitReply(parentCommentId: string): void {
    const clean = this.replyBody.trim();
    if (!clean) return;
    this.commentSubmitted.emit({ body: clean, parentCommentId });
    this.replyBody = '';
    this.replyingToId.set(null);
    this.expandedThreads.update((prev) => new Set([...prev, parentCommentId]));
  }

  toggleThread(commentId: string): void {
    this.expandedThreads.update((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  }

  isExpanded(commentId: string): boolean {
    return this.expandedThreads().has(commentId);
  }

  hasLiked(comment: TaskCommentView): boolean {
    const accId = this.activeAccount()?.id;
    return Boolean(accId && comment.likedByAccountIds.includes(accId));
  }

  commentAvatarIcon(comment: TaskCommentView): string {
    return resolveHeroAvatarIcon(comment.authorAvatar, comment.authorActorId);
  }

  commentAvatarImageUrl(comment: TaskCommentView): string | null {
    return resolveHeroImageUrl(comment.authorAvatar, comment.authorActorId);
  }

  accountAvatarIcon(acc: TaskTrackerAccountView): string {
    return resolveHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle);
  }

  accountAvatarImageUrl(acc: TaskTrackerAccountView): string | null {
    return resolveHeroImageUrl(acc.avatarImageUrl, acc.actorId, acc.handle);
  }
}
