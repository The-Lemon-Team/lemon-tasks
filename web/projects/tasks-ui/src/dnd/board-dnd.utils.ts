import { TaskBoardColumn, TaskReorderItem, TaskView } from '@lemon/tasks-sdk';

export const DEFAULT_CARD_HEIGHT = 120;
export const DEFAULT_CARD_GAP_PX = 10; // matches Tailwind `gap-2.5`
export const SLOT_HYSTERESIS_PX = 6; // ±6px boundary hysteresis from lemon-feed
export const DROP_ANIMATION_MS = 165;
export const DND_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const DND_OVERLAY_TILT_DEG = 3.2;
export const POINTER_ACTIVATION_DISTANCE_PX = 5;
export const TOUCH_ACTIVATION_DELAY_MS = 180;
export const TOUCH_ACTIVATION_TOLERANCE_PX = 6;

export type DraftContainers = Record<string, string[]>;

export interface CrossInsertTarget {
  containerId: string;
  index: number;
}

export interface CachedItemRect {
  id: string;
  top: number;
  bottom: number;
  height: number;
  left?: number;
  right?: number;
  width?: number;
  offsetTop?: number;
  offsetLeft?: number;
}

export interface CachedContainerRect {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  initialScrollTop: number;
  initialScrollLeft?: number;
}

export function arrayMove<T>(array: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= array.length || to >= array.length) {
    return [...array];
  }
  const next = [...array];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Builds the containerId -> itemIds snapshot once at dragStart.
 * All visible items stay in their origin containers during drag so zero DOM nodes
 * are mounted or unmounted mid-drag (0.00px origin list size shift).
 */
export function buildInitialDraftContainers<T>(
  items: readonly T[],
  containerIds: readonly string[],
  getContainerId: (item: T) => string,
  getItemId: (item: T) => string,
): DraftContainers {
  const containers: DraftContainers = {};
  for (const cid of containerIds) {
    containers[cid] = [];
  }
  for (const item of items) {
    const cid = getContainerId(item);
    if (!containers[cid]) {
      containers[cid] = [];
    }
    containers[cid].push(getItemId(item));
  }
  return containers;
}

export function findContainerOfId(containers: DraftContainers, id: string): string | null {
  if (id in containers) return id;
  for (const containerId of Object.keys(containers)) {
    if (containers[containerId].includes(id)) {
      return containerId;
    }
  }
  return null;
}

export interface TargetContainerHitOptions {
  /** Dragged item's vertical bounds `[itemTop, itemBottom]` in viewport coordinates. */
  itemTop?: number;
  itemBottom?: number;
  /** Live pointer coordinates in viewport coordinates. */
  pointerX?: number;
  pointerY?: number;
  /** Scrollable board viewport bounds; enables matching anywhere in a column's vertical lane. */
  boardBounds?: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null;
}

interface CandidateScore {
  hDist: number;
  vDist: number;
}

function evaluateContainerCandidate(
  cx: number,
  cy: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
  options?: TargetContainerHitOptions,
): CandidateScore | null {
  const rawHDist = cx < left ? left - cx : cx > right ? cx - right : 0;
  let hDist = rawHDist;
  if (hDist > 32) {
    const px = options?.pointerX;
    if (px === undefined || px < left || px > right) {
      return null;
    }
    // Keep rawHDist (> 32) so any container within horizontal center tolerance still wins
    hDist = rawHDist;
  }

  const rawVDist = cy < top ? top - cy : cy > bottom ? cy - bottom : 0;
  const vDist = rawVDist <= 12 ? 0 : rawVDist;

  if (vDist <= 48) {
    return { hDist, vDist };
  }

  const itemTop = options?.itemTop;
  const itemBottom = options?.itemBottom;
  const overlapsItemY =
    itemTop !== undefined &&
    itemBottom !== undefined &&
    itemBottom >= top - 12 &&
    itemTop <= bottom + 12;

  const px = options?.pointerX;
  const py = options?.pointerY;
  const pointerOverColumn =
    px !== undefined &&
    py !== undefined &&
    px >= left - 24 &&
    px <= right + 24 &&
    py >= top - 40 &&
    py <= bottom + 40;

  const board = options?.boardBounds;
  const withinBoardY = Boolean(
    board &&
      ((cy >= board.top - 48 && cy <= board.bottom + 48) ||
        (py !== undefined && py >= board.top - 24 && py <= board.bottom + 24) ||
        (itemTop !== undefined &&
          itemBottom !== undefined &&
          itemBottom >= board.top &&
          itemTop <= board.bottom)),
  );

  if (overlapsItemY || pointerOverColumn || withinBoardY) {
    return { hDist, vDist };
  }

  return null;
}

function isBetterContainerScore(next: CandidateScore, best: CandidateScore | null): boolean {
  if (!best) return true;
  if (next.hDist !== best.hDist) return next.hDist < best.hDist;
  return next.vDist < best.vDist;
}

/**
 * Resolves the hovered container using the floating card's visual center `(cx, cy)`,
 * item vertical overlap, pointer position, and optional board viewport bounds so tall
 * cards and drags into short/empty column lanes activate reliably.
 */
export function findTargetContainer(
  cx: number,
  cy: number,
  containerNodes: ReadonlyMap<string, HTMLElement>,
  containerIds: readonly string[],
  options?: TargetContainerHitOptions,
): string | null {
  let bestId: string | null = null;
  let bestScore: CandidateScore | null = null;

  for (const cid of containerIds) {
    const el = containerNodes.get(cid);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    const score = evaluateContainerCandidate(
      cx,
      cy,
      rect.left,
      rect.right,
      rect.top,
      rect.bottom,
      options,
    );
    if (score && isBetterContainerScore(score, bestScore)) {
      bestScore = score;
      bestId = cid;
    }
  }

  return bestId;
}

/**
 * Zero-layout-read container hit-test using pre-drag cached rects adjusted by live
 * horizontal board scroll delta.
 */
export function findTargetContainerCached(
  cx: number,
  cy: number,
  cachedContainers: ReadonlyMap<string, CachedContainerRect>,
  containerIds: readonly string[],
  boardScrollDeltaX: number,
  options?: TargetContainerHitOptions,
): string | null {
  let bestId: string | null = null;
  let bestScore: CandidateScore | null = null;

  for (const cid of containerIds) {
    const rect = cachedContainers.get(cid);
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;

    const left = rect.left - boardScrollDeltaX;
    const right = rect.right - boardScrollDeltaX;

    const score = evaluateContainerCandidate(
      cx,
      cy,
      left,
      right,
      rect.top,
      rect.bottom,
      options,
    );
    if (score && isBetterContainerScore(score, bestScore)) {
      bestScore = score;
      bestId = cid;
    }
  }

  return bestId;
}

/**
 * Zero-layout-read cross-container insertion index using pre-drag cached item rects
 * adjusted by live container scroll delta (`±6px` hysteresis).
 */
export function computeCrossInsertIndexCached(
  cardCenterY: number,
  dstItems: readonly string[],
  cachedItems: ReadonlyMap<string, CachedItemRect>,
  scrollDeltaY: number,
  activeHeight: number,
  gapPx: number,
  prevIdx: number | null,
  containerRect?: CachedContainerRect | null,
): number {
  if (dstItems.length === 0) return 0;

  let nextIndex = 0;
  let measuredAny = false;

  for (let i = 0; i < dstItems.length; i++) {
    const rect = cachedItems.get(dstItems[i]);
    if (!rect || rect.height <= 0) continue;
    measuredAny = true;

    const liveTop = rect.top - scrollDeltaY;
    const baseBoundaryY = liveTop + (rect.height + activeHeight + gapPx) / 2;
    const thresholdY =
      prevIdx === null
        ? baseBoundaryY
        : prevIdx <= i
          ? baseBoundaryY + SLOT_HYSTERESIS_PX
          : baseBoundaryY - SLOT_HYSTERESIS_PX;

    if (cardCenterY > thresholdY) {
      nextIndex = i + 1;
    } else {
      break;
    }
  }

  if (!measuredAny && containerRect) {
    const midContainerY = containerRect.top + containerRect.height / 2;
    nextIndex = cardCenterY <= midContainerY ? 0 : dstItems.length;
  }

  return nextIndex;
}

/**
 * Computes proximity-scaled auto-scroll velocity (px/sec) when a pointer enters
 * or passes beyond a scrollable container's start/end edge zone.
 */
export function computeEdgeScrollVelocity(
  pointerPos: number,
  rectStart: number,
  rectEnd: number,
  edgeZonePx: number,
  maxSpeedPxPerSec: number,
): number {
  const span = rectEnd - rectStart;
  if (span <= 0) return 0;
  const zone = Math.min(edgeZonePx, span / 3);
  if (zone <= 0) return 0;

  if (pointerPos < rectStart + zone) {
    const depth = Math.min(1.5, (rectStart + zone - pointerPos) / zone);
    return -maxSpeedPxPerSec * Math.min(1, depth * depth * 0.75 + depth * 0.25);
  }
  if (pointerPos > rectEnd - zone) {
    const depth = Math.min(1.5, (pointerPos - (rectEnd - zone)) / zone);
    return maxSpeedPxPerSec * Math.min(1, depth * depth * 0.75 + depth * 0.25);
  }
  return 0;
}

/**
 * Evaluates cross-container insertion index using the floating card's visual center
 * (`cardCenterY`) against symmetric slot-to-card midpoints with `±6px` hysteresis.
 */
export function computeCrossInsertIndex(
  cardCenterY: number,
  dstItems: readonly string[],
  itemNodes: ReadonlyMap<string, HTMLElement>,
  activeHeight: number,
  gapPx: number,
  prevIdx: number | null,
  containerEl?: HTMLElement | null,
): number {
  if (dstItems.length === 0) return 0;

  let nextIndex = 0;
  let measuredAny = false;

  for (let i = 0; i < dstItems.length; i++) {
    const node = itemNodes.get(dstItems[i]);
    const rect = node ? node.getBoundingClientRect() : null;
    if (!rect || rect.height <= 0) continue;
    measuredAny = true;

    const baseBoundaryY = rect.top + (rect.height + activeHeight + gapPx) / 2;
    const thresholdY =
      prevIdx === null
        ? baseBoundaryY
        : prevIdx <= i
          ? baseBoundaryY + SLOT_HYSTERESIS_PX
          : baseBoundaryY - SLOT_HYSTERESIS_PX;

    if (cardCenterY > thresholdY) {
      nextIndex = i + 1;
    } else {
      break;
    }
  }

  if (!measuredAny && containerEl) {
    const cRect = containerEl.getBoundingClientRect();
    const midContainerY = cRect.top + cRect.height / 2;
    nextIndex = cardCenterY <= midContainerY ? 0 : dstItems.length;
  }

  return nextIndex;
}

function computeIntraInsertIndexAlongAxis(
  centerPos: number,
  items: readonly string[],
  activeId: string,
  cachedRects: ReadonlyMap<string, CachedItemRect>,
  scrollDelta: number,
  prevIdx: number | null,
  axis: 'x' | 'y',
): number {
  const originIndex = items.indexOf(activeId);
  if (originIndex === -1 || items.length <= 1) return Math.max(0, originIndex);

  const effectivePrev = prevIdx ?? originIndex;
  let target = originIndex;

  const getMidpoint = (r: CachedItemRect): number | null => {
    if (axis === 'x') {
      if (r.left === undefined || r.width === undefined) return null;
      return r.left - scrollDelta + r.width / 2;
    }
    return r.top - scrollDelta + r.height / 2;
  };

  for (let i = originIndex + 1; i < items.length; i++) {
    const r = cachedRects.get(items[i]);
    if (!r) continue;
    const midpoint = getMidpoint(r);
    if (midpoint === null) continue;
    const threshold =
      effectivePrev < i ? midpoint + SLOT_HYSTERESIS_PX : midpoint - SLOT_HYSTERESIS_PX;
    if (centerPos > threshold) {
      target = i;
    } else {
      break;
    }
  }

  if (target === originIndex) {
    for (let i = originIndex - 1; i >= 0; i--) {
      const r = cachedRects.get(items[i]);
      if (!r) continue;
      const midpoint = getMidpoint(r);
      if (midpoint === null) continue;
      const threshold =
        effectivePrev <= i ? midpoint + SLOT_HYSTERESIS_PX : midpoint - SLOT_HYSTERESIS_PX;
      if (centerPos < threshold) {
        target = i;
      } else {
        break;
      }
    }
  }

  return Math.max(0, Math.min(items.length - 1, target));
}

/**
 * Evaluates intra-container target index using pre-drag cached rects (adjusted by live
 * container scroll delta) and `±6px` hysteresis, avoiding layout reads and transform feedback loops.
 */
export function computeIntraInsertIndex(
  cardCenterY: number,
  items: readonly string[],
  activeId: string,
  cachedRects: ReadonlyMap<string, CachedItemRect>,
  scrollDeltaY: number,
  prevIdx: number | null,
): number {
  return computeIntraInsertIndexAlongAxis(
    cardCenterY,
    items,
    activeId,
    cachedRects,
    scrollDeltaY,
    prevIdx,
    'y',
  );
}

/**
 * Evaluates horizontal intra-container target index (e.g. board columns) using pre-drag
 * cached rects adjusted by live horizontal scroll delta and `±6px` hysteresis.
 */
export function computeIntraInsertIndexHorizontal(
  centerX: number,
  items: readonly string[],
  activeId: string,
  cachedRects: ReadonlyMap<string, CachedItemRect>,
  scrollDeltaX: number,
  prevIdx: number | null,
): number {
  return computeIntraInsertIndexAlongAxis(
    centerX,
    items,
    activeId,
    cachedRects,
    scrollDeltaX,
    prevIdx,
    'x',
  );
}

/**
 * Rebuilds `TaskBoardColumn[]` in the finalized drag order with normalized `order` indices.
 */
export function computeColumnReorderUpdates(
  orderedColumnIds: readonly string[],
  columns: readonly TaskBoardColumn[],
): TaskBoardColumn[] {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const next: TaskBoardColumn[] = [];

  for (const id of orderedColumnIds) {
    const match = byId.get(id);
    if (!match || seen.has(id)) continue;
    seen.add(id);
    next.push({ ...match, order: next.length });
  }
  for (const col of columns) {
    if (seen.has(col.id)) continue;
    seen.add(col.id);
    next.push({ ...col, order: next.length });
  }
  return next;
}

/**
 * Computes atomic `TaskReorderItem[]` updates from finalized column drafts,
 * preserving any tasks currently hidden by search or performer filters.
 */
export function computeBoardReorderUpdates(
  finalDraft: DraftContainers,
  columns: readonly TaskBoardColumn[],
  allBoardTasks: readonly TaskView[],
  visibleManagedIds: ReadonlySet<string>,
): TaskReorderItem[] {
  const updates: TaskReorderItem[] = [];
  const columnIds = new Set(columns.map((c) => c.id));

  for (const [status, visibleIds] of Object.entries(finalDraft)) {
    if (!columnIds.has(status)) continue;

    const hiddenInColumn = allBoardTasks.filter(
      (t) => t.status === status && !visibleManagedIds.has(t.id),
    );

    const fullIds = [...visibleIds, ...hiddenInColumn.map((t) => t.id)];
    fullIds.forEach((id, idx) => {
      updates.push({
        id,
        status,
        position: idx * 10,
      });
    });
  }

  return updates;
}
