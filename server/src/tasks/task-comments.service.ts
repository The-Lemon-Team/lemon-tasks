import { Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { TaskCommentView } from '@lemon/tasks-sdk';
import { TaskAccountsService } from './task-accounts.service';
import { AddCommentDto, UpdateCommentDto } from './tasks.dto';
import { mapCommentRow, normalizeMediaAttachments } from './tasks.store-helpers';
import { TasksStoreContext } from './tasks-store.context';

/** Manages YouTube-style threaded comments, replies, likes, and pin ordering on tasks. */
@Injectable()
export class TaskCommentsService {
  constructor(
    private readonly ctx: TasksStoreContext,
    private readonly accounts: TaskAccountsService,
  ) {}

  async listCommentsForTask(taskId: string): Promise<TaskCommentView[]> {
    if (!this.ctx.db.isAvailable) {
      return Array.from(this.ctx.mem.comments.values())
        .filter((c) => c.taskId === taskId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    const res = await this.ctx.db.query(
      `SELECT * FROM task_comments WHERE task_id = $1 ORDER BY created_at ASC`,
      [taskId],
    );
    return res.rows.map(mapCommentRow);
  }

  async listCommentsByAccount(accountId: string): Promise<TaskCommentView[]> {
    if (!this.ctx.db.isAvailable) {
      return Array.from(this.ctx.mem.comments.values())
        .filter((c) => c.authorAccountId === accountId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30);
    }
    const res = await this.ctx.db.query(
      `SELECT * FROM task_comments WHERE author_account_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [accountId],
    );
    return res.rows.map(mapCommentRow);
  }

  async addComment(taskId: string, dto: AddCommentDto): Promise<TaskCommentView> {
    const task = await this.ctx.requireTaskMeta(taskId);
    const author = await this.accounts.resolveAccount(dto.authorAccountId);
    if (dto.parentCommentId) {
      const existingComments = await this.listCommentsForTask(task.id);
      if (!existingComments.some((c) => c.id === dto.parentCommentId)) {
        throw new NotFoundException(`Parent comment '${dto.parentCommentId}' not found`);
      }
    }

    const id = `cmt-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const mediaAttachments = normalizeMediaAttachments(dto.mediaAttachments);

    let saved: TaskCommentView;
    if (!this.ctx.db.isAvailable) {
      saved = {
        id,
        taskId: task.id,
        parentCommentId: dto.parentCommentId ?? null,
        authorAccountId: author.id,
        authorActorId: author.actorId,
        authorName: author.displayName,
        authorAvatar: author.avatarImageUrl || author.avatarIcon,
        body: dto.body.trim(),
        mediaAttachments,
        likesCount: 0,
        likedByAccountIds: [],
        isPinned: false,
        isEdited: false,
        createdAt: now,
        updatedAt: now,
      };
      this.ctx.mem.comments.set(id, saved);
    } else {
      const res = await this.ctx.db.query(
        `INSERT INTO task_comments
         (id, task_id, parent_comment_id, author_account_id, author_actor_id, author_name, author_avatar, body, media_attachments)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
         RETURNING *`,
        [
          id,
          task.id,
          dto.parentCommentId ?? null,
          author.id,
          author.actorId,
          author.displayName,
          author.avatarImageUrl || author.avatarIcon,
          dto.body.trim(),
          JSON.stringify(mediaAttachments),
        ],
      );
      saved = mapCommentRow(res.rows[0]);
    }

    await this.ctx.recordActivity({
      taskId: task.id,
      boardId: task.boardId,
      actorAccountId: author.id,
      eventType: dto.parentCommentId ? 'COMMENT_REPLY' : 'COMMENT_ADDED',
      summary: `${author.displayName} прокомментировал(а) ${task.key}: "${dto.body.trim().slice(0, 80)}"`,
      payload: { commentId: saved.id, parentCommentId: saved.parentCommentId },
    });

    this.ctx.bus.emit(
      'comments',
      'comment_added',
      { comment: saved, taskKey: task.key },
      { boardId: task.boardId, taskId: task.id, actorId: author.actorId },
    );
    return saved;
  }

  async updateComment(commentId: string, dto: UpdateCommentDto): Promise<TaskCommentView> {
    const existing = await this.requireComment(commentId);
    const now = new Date().toISOString();
    let updated: TaskCommentView;

    if (!this.ctx.db.isAvailable) {
      updated = {
        ...existing,
        body: dto.body !== undefined ? dto.body.trim() : existing.body,
        isPinned: dto.isPinned !== undefined ? dto.isPinned : existing.isPinned,
        isEdited: dto.body !== undefined ? true : existing.isEdited,
        updatedAt: now,
      };
      this.ctx.mem.comments.set(commentId, updated);
    } else {
      const res = await this.ctx.db.query(
        `UPDATE task_comments SET
           body = COALESCE($2, body),
           is_pinned = COALESCE($3, is_pinned),
           is_edited = CASE WHEN $2 IS NOT NULL THEN TRUE ELSE is_edited END,
           updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [commentId, dto.body !== undefined ? dto.body.trim() : null, dto.isPinned ?? null],
      );
      updated = mapCommentRow(res.rows[0]);
    }

    this.ctx.bus.emit('comments', 'comment_updated', { comment: updated }, { taskId: updated.taskId });
    return updated;
  }

  async toggleCommentLike(commentId: string, accountOrActorId: string): Promise<TaskCommentView> {
    const existing = await this.requireComment(commentId);
    const account = await this.accounts.resolveAccount(accountOrActorId);
    const likedSet = new Set(existing.likedByAccountIds);
    if (likedSet.has(account.id)) {
      likedSet.delete(account.id);
    } else {
      likedSet.add(account.id);
    }
    const likedBy = Array.from(likedSet);
    const likesCount = likedBy.length;
    const now = new Date().toISOString();

    let updated: TaskCommentView;
    if (!this.ctx.db.isAvailable) {
      updated = { ...existing, likedByAccountIds: likedBy, likesCount, updatedAt: now };
      this.ctx.mem.comments.set(commentId, updated);
    } else {
      const res = await this.ctx.db.query(
        `UPDATE task_comments SET liked_by_account_ids = $2::jsonb, likes_count = $3, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [commentId, JSON.stringify(likedBy), likesCount],
      );
      updated = mapCommentRow(res.rows[0]);
    }

    this.ctx.bus.emit('comments', 'comment_liked', { comment: updated }, { taskId: updated.taskId });
    return updated;
  }

  async deleteComment(commentId: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.requireComment(commentId);
    if (!this.ctx.db.isAvailable) {
      const toDelete = new Set<string>([commentId]);
      for (const c of this.ctx.mem.comments.values()) {
        if (c.parentCommentId === commentId) toDelete.add(c.id);
      }
      for (const id of toDelete) this.ctx.mem.comments.delete(id);
    } else {
      await this.ctx.db.query(`DELETE FROM task_comments WHERE id = $1`, [commentId]);
    }
    this.ctx.bus.emit('comments', 'comment_deleted', { id: commentId }, { taskId: existing.taskId });
    return { deleted: true, id: commentId };
  }

  private async requireComment(commentId: string): Promise<TaskCommentView> {
    if (!this.ctx.db.isAvailable) {
      const c = this.ctx.mem.comments.get(commentId);
      if (!c) throw new NotFoundException(`Comment '${commentId}' not found`);
      return c;
    }
    const res = await this.ctx.db.query(`SELECT * FROM task_comments WHERE id = $1`, [commentId]);
    if (res.rows.length === 0) throw new NotFoundException(`Comment '${commentId}' not found`);
    return mapCommentRow(res.rows[0]);
  }
}
