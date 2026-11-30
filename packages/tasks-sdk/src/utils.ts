import { TaskCommentThreadNode, TaskCommentView, TaskTodoItem } from './types';

export type CommentSortMode = 'TOP' | 'NEWEST';

/**
 * Organizes flat comments into a YouTube-style 2-level or nested reply forest.
 * Top-level comments are sorted by pinned first, then by likesCount (TOP) or createdAt (NEWEST).
 * Replies are sorted chronologically oldest-first for natural thread reading.
 */
export function buildCommentForest(
  comments: TaskCommentView[],
  sortMode: CommentSortMode = 'TOP',
): TaskCommentThreadNode[] {
  const byId = new Map<string, TaskCommentThreadNode>();
  for (const comment of comments) {
    byId.set(comment.id, { comment, replies: [] });
  }

  const roots: TaskCommentThreadNode[] = [];
  for (const comment of comments) {
    const node = byId.get(comment.id)!;
    const parent = comment.parentCommentId ? byId.get(comment.parentCommentId) : undefined;
    if (parent && parent !== node) {
      parent.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortReplies = (nodes: TaskCommentThreadNode[]) => {
    nodes.sort((a, b) => a.comment.createdAt.localeCompare(b.comment.createdAt));
    for (const n of nodes) {
      if (n.replies.length > 0) {
        sortReplies(n.replies);
      }
    }
  };

  for (const r of roots) {
    sortReplies(r.replies);
  }

  return roots.sort((a, b) => {
    if (a.comment.isPinned !== b.comment.isPinned) {
      return a.comment.isPinned ? -1 : 1;
    }
    if (sortMode === 'TOP') {
      if (b.comment.likesCount !== a.comment.likesCount) {
        return b.comment.likesCount - a.comment.likesCount;
      }
    }
    return b.comment.createdAt.localeCompare(a.comment.createdAt);
  });
}

export function computeTodoProgress(items: TaskTodoItem[]): {
  total: number;
  completed: number;
  percent: number;
} {
  const total = items.length;
  if (total === 0) {
    return { total: 0, completed: 0, percent: 0 };
  }
  const completed = items.filter((item) => item.completed).length;
  return {
    total,
    completed,
    percent: Math.round((completed / total) * 100),
  };
}
