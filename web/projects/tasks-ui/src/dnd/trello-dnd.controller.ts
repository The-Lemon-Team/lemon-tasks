import { NgZone, signal } from '@angular/core';
import {
  arrayMove,
  buildInitialDraftContainers,
  CachedContainerRect,
  CachedItemRect,
  computeCrossInsertIndexCached,
  computeEdgeScrollVelocity,
  computeIntraInsertIndex,
  computeIntraInsertIndexHorizontal,
  CrossInsertTarget,
  DEFAULT_CARD_GAP_PX,
  DEFAULT_CARD_HEIGHT,
  DND_EASING,
  DND_OVERLAY_TILT_DEG,
  DraftContainers,
  DROP_ANIMATION_MS,
  findTargetContainerCached,
  POINTER_ACTIVATION_DISTANCE_PX,
  TOUCH_ACTIVATION_DELAY_MS,
  TOUCH_ACTIVATION_TOLERANCE_PX,
} from './board-dnd.utils';

export type TrelloDndAxis = 'y' | 'x';

export interface TrelloDndConfig<T> {
  ngZone: NgZone;
  axis?: TrelloDndAxis;
  gapPx?: number;
  defaultWidthPx?: number;
  defaultHeightPx?: number;
  /** Optional tilt angle in degrees while dragging (default 3.2deg for Trello cards, 0 for flat lists). */
  tiltDeg?: number;
  /** CSS selector for drag handle elements (default '[data-dnd-handle]'). */
  handleSelector?: string;
  /** When true, drag only starts from an element matching handleSelector. */
  requireHandle?: boolean;
  /** Optional guard evaluated on pointerdown (e.g., block when another controller is dragging). */
  canStartDrag?: () => boolean;
  getContainerIds: () => string[];
  getItems: () => readonly T[];
  getItemId: (item: T) => string;
  getItemContainerId: (item: T) => string;
  onCommit: (
    finalDraft: DraftContainers,
    movedId: string,
    fromContainerId: string,
    toContainerId: string,
    targetIndex: number,
  ) => void;
}

const INTERACTIVE_SELECTOR = 'input, label, button, a, select, textarea, [data-dnd-ignore]';

export class TrelloDndController<T> {
  private readonly ngZone: NgZone;
  private readonly axis: TrelloDndAxis;
  private readonly gapPx: number;
  private readonly defaultWidthPx: number;
  private readonly defaultHeightPx: number;
  private readonly tiltDeg: number;
  private readonly handleSelector: string;
  private readonly requireHandle: boolean;

  // Reactive state signals (updated ONLY on dragStart / discrete slot change / dragEnd)
  readonly activeId = signal<string | null>(null);
  readonly activeItem = signal<T | null>(null);
  readonly activeWidth = signal<number>(260);
  readonly activeHeight = signal<number>(DEFAULT_CARD_HEIGHT);
  readonly settlingId = signal<string | null>(null);
  readonly suppressDropTransition = signal<boolean>(false);
  readonly originContainerId = signal<string | null>(null);
  readonly overContainerId = signal<string | null>(null);
  readonly crossInsertTarget = signal<CrossInsertTarget | null>(null);
  readonly intraInsertIndex = signal<number | null>(null);
  readonly crossSlotY = signal<number>(0);
  readonly crossSlotAnimateMove = signal<boolean>(false);

  // DOM registries
  private readonly containerNodes = new Map<string, HTMLElement>();
  private readonly itemNodes = new Map<string, HTMLElement>();
  private overlayEl: HTMLElement | null = null;
  private boardScrollEl: HTMLElement | null = null;

  // Non-reactive hot-path state (outside Angular zone — 0 layout reads during pointermove)
  private draft: DraftContainers | null = null;
  private originContainer: string | null = null;
  private originIndex = -1;
  private cachedRects = new Map<string, CachedItemRect>();
  private cachedContainers = new Map<string, CachedContainerRect>();
  private boardScrollRect: { left: number; right: number; top: number; bottom: number } | null = null;
  private boardInitialScrollLeft = 0;
  private originScrollTop = 0;
  private originScrollLeft = 0;
  private reducedMotion = false;

  private pendingDrag: {
    item: T;
    id: string;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    touchTimer: ReturnType<typeof setTimeout> | null;
    fromHandle: boolean;
  } | null = null;

  private dragStarted = false;
  private initialWidth = 260;
  private initialHeight = DEFAULT_CARD_HEIGHT;
  private grabOffsetX = 0;
  private grabOffsetY = 0;
  private currentOverlayX = 0;
  private currentOverlayY = 0;
  private latestClientX = 0;
  private latestClientY = 0;
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private suppressFreezeRaf1: number | null = null;
  private suppressFreezeRaf2: number | null = null;
  private dropCloneRaf: number | null = null;
  private activeDropClone: HTMLElement | null = null;
  private activeDropAnimation: Animation | null = null;
  private suppressClickUntil = 0;

  private boundMoveListener: ((e: PointerEvent) => void) | null = null;
  private boundUpListener: ((e: PointerEvent) => void) | null = null;
  private boundKeyListener: ((e: KeyboardEvent) => void) | null = null;
  private boundBlurListener: (() => void) | null = null;

  constructor(private readonly config: TrelloDndConfig<T>) {
    this.ngZone = config.ngZone;
    this.axis = config.axis ?? 'y';
    this.gapPx = config.gapPx ?? DEFAULT_CARD_GAP_PX;
    this.defaultWidthPx = config.defaultWidthPx ?? 260;
    this.defaultHeightPx = config.defaultHeightPx ?? DEFAULT_CARD_HEIGHT;
    this.tiltDeg = config.tiltDeg ?? DND_OVERLAY_TILT_DEG;
    this.handleSelector = config.handleSelector ?? '[data-dnd-handle]';
    this.requireHandle = config.requireHandle ?? false;
    this.activeWidth.set(this.defaultWidthPx);
    this.activeHeight.set(this.defaultHeightPx);
  }

  registerContainer(containerId: string, el: HTMLElement | null): void {
    if (el) this.containerNodes.set(containerId, el);
    else this.containerNodes.delete(containerId);
  }

  registerItem(itemId: string, el: HTMLElement | null): void {
    if (el) this.itemNodes.set(itemId, el);
    else this.itemNodes.delete(itemId);
  }

  getItemElement(itemId: string): HTMLElement | null {
    return this.itemNodes.get(itemId) ?? null;
  }

  registerOverlay(el: HTMLElement | null): void {
    this.overlayEl = el;
    if (el && this.dragStarted) {
      el.style.transform = this.buildOverlayTransform(this.currentOverlayX, this.currentOverlayY);
    }
  }

  registerBoardScroll(el: HTMLElement | null): void {
    this.boardScrollEl = el;
  }

  /** Prevents click navigation right after a completed drag. */
  shouldIgnoreClick(): boolean {
    return typeof performance !== 'undefined' ? performance.now() < this.suppressClickUntil : false;
  }

  /**
   * Computes pure GPU `translate3d` Y-displacement (`nudgeY`) for a card inside a column.
   * Zero layout shifts — works for both cross-column insertion and intra-column sorting.
   */
  getCardNudgeY(containerId: string, itemId: string, indexInContainer: number): number {
    return this.getItemNudge(containerId, itemId, indexInContainer);
  }

  /**
   * Computes pure GPU `translate3d` X-displacement (`nudgeX`) for horizontal row items (e.g. columns).
   */
  getItemNudgeX(containerId: string, itemId: string, indexInContainer: number): number {
    return this.getItemNudge(containerId, itemId, indexInContainer);
  }

  /**
   * Computes pure GPU `translate3d` X-offset for the dragged item's placeholder slot in horizontal mode
   * so the recessed Trello landing slot glides along to the target column position.
   */
  getActiveItemShiftX(): number {
    if (this.axis !== 'x' || !this.activeId()) return 0;
    const targetIdx = this.intraInsertIndex();
    if (targetIdx === null || this.originIndex < 0 || targetIdx === this.originIndex) {
      return 0;
    }
    const step = this.activeWidth() + this.gapPx;
    return (targetIdx - this.originIndex) * step;
  }

  private getItemNudge(containerId: string, itemId: string, indexInContainer: number): number {
    const active = this.activeId();
    if (!active) return 0;

    const step = (this.axis === 'x' ? this.activeWidth() : this.activeHeight()) + this.gapPx;

    // 1. Foreign container hovered with an open cross-insert slot
    const cross = this.crossInsertTarget();
    if (cross && cross.containerId === containerId) {
      return indexInContainer >= cross.index ? step : 0;
    }

    // 2. Origin container intra-container reorder (only when hovering own container)
    if (
      this.originContainerId() === containerId &&
      this.overContainerId() === containerId &&
      this.intraInsertIndex() !== null &&
      this.originIndex >= 0
    ) {
      const targetIdx = this.intraInsertIndex()!;
      if (itemId === active || targetIdx === this.originIndex) return 0;
      if (
        this.originIndex < targetIdx &&
        indexInContainer > this.originIndex &&
        indexInContainer <= targetIdx
      ) {
        return -step;
      }
      if (
        this.originIndex > targetIdx &&
        indexInContainer >= targetIdx &&
        indexInContainer < this.originIndex
      ) {
        return step;
      }
    }

    return 0;
  }

  isCrossSlotOpen(containerId: string): boolean {
    const cross = this.crossInsertTarget();
    return Boolean(cross && cross.containerId === containerId);
  }

  getSpacerHeight(containerId: string): number {
    if (!this.isCrossSlotOpen(containerId)) return 0;
    return this.activeHeight() + this.gapPx;
  }

  isColumnActiveOrHovered(containerId: string): boolean {
    if (!this.activeId()) return false;
    return this.originContainerId() === containerId || this.overContainerId() === containerId;
  }

  onPointerDown(event: PointerEvent, item: T): void {
    if (typeof window === 'undefined') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.config.canStartDrag && !this.config.canStartDrag()) return;

    const targetEl = event.target as HTMLElement | null;
    const handleEl = targetEl?.closest(this.handleSelector) as HTMLElement | null;
    const interactiveEl = targetEl?.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
    if (interactiveEl) {
      if (interactiveEl.matches('[data-dnd-ignore]')) return;
      if (!handleEl || (handleEl !== interactiveEl && handleEl.contains(interactiveEl))) {
        return;
      }
    }
    if (this.requireHandle && !handleEl) {
      return;
    }
    const fromHandle = Boolean(handleEl);

    // Ignore secondary pointers while a drag is already active
    if (this.pendingDrag && this.dragStarted && event.pointerId !== this.pendingDrag.pointerId) {
      return;
    }

    this.cancelPendingOrActive(false);

    const id = this.config.getItemId(item);
    this.pendingDrag = {
      item,
      id,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      touchTimer: null,
      fromHandle,
    };
    this.latestClientX = event.clientX;
    this.latestClientY = event.clientY;

    if (event.pointerType === 'touch' && !fromHandle) {
      this.pendingDrag.touchTimer = setTimeout(() => {
        if (this.pendingDrag && !this.dragStarted) {
          this.activateDrag();
        }
      }, TOUCH_ACTIVATION_DELAY_MS);
    }

    this.attachWindowListeners();
  }

  destroy(): void {
    this.cancelPendingOrActive(false);
    this.cleanupDropArtifacts();
    if (this.suppressFreezeRaf1 !== null) cancelAnimationFrame(this.suppressFreezeRaf1);
    if (this.suppressFreezeRaf2 !== null) cancelAnimationFrame(this.suppressFreezeRaf2);
  }

  private buildOverlayTransform(x: number, y: number): string {
    const angle = this.reducedMotion ? 0 : this.tiltDeg;
    return angle !== 0
      ? `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg)`
      : `translate3d(${x}px, ${y}px, 0)`;
  }

  private attachWindowListeners(): void {
    this.detachWindowListeners();
    this.ngZone.runOutsideAngular(() => {
      this.boundMoveListener = (e: PointerEvent) => this.handleWindowPointerMove(e);
      this.boundUpListener = (e: PointerEvent) => this.handleWindowPointerUp(e);
      this.boundKeyListener = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && this.dragStarted) {
          e.preventDefault();
          e.stopPropagation();
          this.ngZone.run(() => this.cancelPendingOrActive(true));
        }
      };
      this.boundBlurListener = () => {
        if (this.dragStarted || this.pendingDrag) {
          this.ngZone.run(() => this.cancelPendingOrActive(true));
        }
      };

      window.addEventListener('pointermove', this.boundMoveListener, { passive: true });
      window.addEventListener('pointerup', this.boundUpListener, { passive: true });
      window.addEventListener('pointercancel', this.boundUpListener, { passive: true });
      window.addEventListener('keydown', this.boundKeyListener, true);
      window.addEventListener('blur', this.boundBlurListener);
    });
  }

  private detachWindowListeners(): void {
    if (this.boundMoveListener) {
      window.removeEventListener('pointermove', this.boundMoveListener);
      this.boundMoveListener = null;
    }
    if (this.boundUpListener) {
      window.removeEventListener('pointerup', this.boundUpListener);
      window.removeEventListener('pointercancel', this.boundUpListener);
      this.boundUpListener = null;
    }
    if (this.boundKeyListener) {
      window.removeEventListener('keydown', this.boundKeyListener, true);
      this.boundKeyListener = null;
    }
    if (this.boundBlurListener) {
      window.removeEventListener('blur', this.boundBlurListener);
      this.boundBlurListener = null;
    }
  }

  private handleWindowPointerMove(event: PointerEvent): void {
    if (!this.pendingDrag || event.pointerId !== this.pendingDrag.pointerId) return;
    this.latestClientX = event.clientX;
    this.latestClientY = event.clientY;

    if (!this.dragStarted) {
      const dx = event.clientX - this.pendingDrag.startX;
      const dy = event.clientY - this.pendingDrag.startY;
      const dist = Math.hypot(dx, dy);

      if (this.pendingDrag.pointerType === 'touch' && !this.pendingDrag.fromHandle) {
        if (dist > TOUCH_ACTIVATION_TOLERANCE_PX) {
          this.cancelPendingOrActive(false);
        }
        return;
      }

      if (dist < POINTER_ACTIVATION_DISTANCE_PX) return;
      this.activateDrag();
      return;
    }

    this.scheduleFrame();
  }

  private scheduleFrame(): void {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame((ts) => {
      this.rafId = null;
      this.flushDragFrame(ts);
    });
  }

  private handleWindowPointerUp(event: PointerEvent): void {
    if (!this.pendingDrag || event.pointerId !== this.pendingDrag.pointerId) return;
    if (!this.dragStarted) {
      this.cancelPendingOrActive(false);
      return;
    }
    this.latestClientX = event.clientX;
    this.latestClientY = event.clientY;
    this.ngZone.run(() => this.finishDrag());
  }

  private activateDrag(): void {
    const pending = this.pendingDrag;
    if (!pending) return;

    if (pending.touchTimer) {
      clearTimeout(pending.touchTimer);
      pending.touchTimer = null;
    }

    const activeNode = this.itemNodes.get(pending.id);
    if (!activeNode) {
      this.cancelPendingOrActive(false);
      return;
    }

    this.cleanupDropArtifacts();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const rect = activeNode.getBoundingClientRect();
    this.initialWidth = Math.max(120, rect.width);
    this.initialHeight = Math.max(36, Math.round(rect.height) || this.defaultHeightPx);
    this.grabOffsetX = pending.startX - rect.left;
    this.grabOffsetY = pending.startY - rect.top;
    this.currentOverlayX = this.latestClientX - this.grabOffsetX;
    this.currentOverlayY = this.latestClientY - this.grabOffsetY;

    const containerIds = this.config.getContainerIds();
    const items = this.config.getItems();
    const draft = buildInitialDraftContainers(
      items,
      containerIds,
      this.config.getItemContainerId,
      this.config.getItemId,
    );
    const originContainer = this.config.getItemContainerId(pending.item);
    const originItems = draft[originContainer] || [];
    const originIndex = originItems.indexOf(pending.id);

    this.draft = draft;
    this.originContainer = originContainer;
    this.originIndex = originIndex;

    // Single batched read phase at dragStart: cache ALL container rects + ALL item rects
    // so pointermove/rAF hot path has ZERO getBoundingClientRect() / offsetTop reads!
    this.cachedContainers.clear();
    this.cachedRects.clear();

    if (this.boardScrollEl) {
      const bRect = this.boardScrollEl.getBoundingClientRect();
      this.boardScrollRect = {
        left: bRect.left,
        right: bRect.right,
        top: bRect.top,
        bottom: bRect.bottom,
      };
      this.boardInitialScrollLeft = this.boardScrollEl.scrollLeft;
    } else {
      this.boardScrollRect = null;
      this.boardInitialScrollLeft = 0;
    }

    for (const cid of containerIds) {
      const cEl = this.containerNodes.get(cid);
      if (cEl) {
        const cr = cEl.getBoundingClientRect();
        this.cachedContainers.set(cid, {
          id: cid,
          left: cr.left,
          right: cr.right,
          top: cr.top,
          bottom: cr.bottom,
          width: cr.width,
          height: cr.height,
          initialScrollTop: cEl.scrollTop,
          initialScrollLeft: cEl.scrollLeft,
        });
      }
      const cItems = draft[cid] || [];
      for (const id of cItems) {
        const el = this.itemNodes.get(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        this.cachedRects.set(id, {
          id,
          top: r.top,
          bottom: r.bottom,
          height: r.height,
          left: r.left,
          right: r.right,
          width: r.width,
          offsetTop: el.offsetTop,
          offsetLeft: el.offsetLeft,
        });
      }
    }
    const originCachedContainer = this.cachedContainers.get(originContainer);
    this.originScrollTop = originCachedContainer?.initialScrollTop ?? 0;
    this.originScrollLeft =
      originCachedContainer?.initialScrollLeft ?? (this.boardScrollEl?.scrollLeft ?? 0);

    this.dragStarted = true;
    this.lastFrameTs = typeof performance !== 'undefined' ? performance.now() : 0;
    this.suppressClickUntil = this.lastFrameTs + 60000;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('lemon-dnd-dragging');
    }

    this.ngZone.run(() => {
      this.settlingId.set(null);
      this.suppressDropTransition.set(false);
      this.activeId.set(pending.id);
      this.activeItem.set(pending.item);
      this.activeWidth.set(this.initialWidth);
      this.activeHeight.set(this.initialHeight);
      this.originContainerId.set(originContainer);
      this.overContainerId.set(originContainer);
      this.crossInsertTarget.set(null);
      this.intraInsertIndex.set(originIndex);
      this.crossSlotY.set(0);
      this.crossSlotAnimateMove.set(false);
    });
  }

  private flushDragFrame(ts: number): void {
    if (!this.dragStarted || !this.draft || !this.pendingDrag) return;

    const dtSec =
      this.lastFrameTs > 0 ? Math.min(0.05, Math.max(0.004, (ts - this.lastFrameTs) / 1000)) : 0.016;
    this.lastFrameTs = ts;

    this.currentOverlayX = this.latestClientX - this.grabOffsetX;
    this.currentOverlayY = this.latestClientY - this.grabOffsetY;

    // 1. Direct GPU compositor transform update (0 Angular CD cycles, 0 layout reads)
    if (this.overlayEl) {
      this.overlayEl.style.transform = this.buildOverlayTransform(
        this.currentOverlayX,
        this.currentOverlayY,
      );
    }

    // 2. Delta-time proximity-scaled edge auto-scroll (pure arithmetic on cached bounds)
    const didAutoScroll = this.performEdgeAutoScroll(dtSec);

    // 3. Pure arithmetic collision detection using cached rects + live scroll deltas
    const boardScrollDeltaX = this.boardScrollEl
      ? this.boardScrollEl.scrollLeft - this.boardInitialScrollLeft
      : 0;
    const cx = this.currentOverlayX + this.initialWidth / 2;
    const cy = this.currentOverlayY + this.initialHeight / 2;
    const containerIds = this.config.getContainerIds();
    const targetContainerId =
      containerIds.length === 1
        ? containerIds[0]
        : findTargetContainerCached(
            cx,
            cy,
            this.cachedContainers,
            containerIds,
            boardScrollDeltaX,
            {
              itemTop: this.currentOverlayY,
              itemBottom: this.currentOverlayY + this.initialHeight,
              pointerX: this.latestClientX,
              pointerY: this.latestClientY,
              boardBounds: this.boardScrollRect,
            },
          );
    const activeId = this.pendingDrag.id;

    let nextOver = this.overContainerId();
    let nextCross: CrossInsertTarget | null = null;
    let nextIntra: number | null = this.intraInsertIndex();
    let nextSlotY = this.crossSlotY();
    let nextSlotAnimate = false;

    if (targetContainerId) {
      nextOver = targetContainerId;

      if (targetContainerId === this.originContainer) {
        const originItems = this.draft[targetContainerId] || [];
        const containerEl = this.containerNodes.get(targetContainerId);
        if (this.axis === 'x') {
          const scrollDeltaX = containerEl
            ? containerEl.scrollLeft - this.originScrollLeft
            : boardScrollDeltaX;
          nextIntra = computeIntraInsertIndexHorizontal(
            cx,
            originItems,
            activeId,
            this.cachedRects,
            scrollDeltaX,
            this.intraInsertIndex(),
          );
        } else {
          const scrollDeltaY = (containerEl?.scrollTop ?? 0) - this.originScrollTop;
          nextIntra = computeIntraInsertIndex(
            cy,
            originItems,
            activeId,
            this.cachedRects,
            scrollDeltaY,
            this.intraInsertIndex(),
          );
        }
        nextCross = null;
      } else {
        nextIntra = this.originIndex;
        const dstItems = this.draft[targetContainerId] || [];
        const prevCross = this.crossInsertTarget();
        const prevIdx = prevCross?.containerId === targetContainerId ? prevCross.index : null;
        const containerEl = this.containerNodes.get(targetContainerId);
        const cachedContainer = this.cachedContainers.get(targetContainerId) ?? null;
        const scrollDeltaY =
          (containerEl?.scrollTop ?? 0) - (cachedContainer?.initialScrollTop ?? 0);

        const idx = computeCrossInsertIndexCached(
          cy,
          dstItems,
          this.cachedRects,
          scrollDeltaY,
          this.initialHeight,
          this.gapPx,
          prevIdx,
          cachedContainer,
        );
        nextCross = { containerId: targetContainerId, index: idx };

        // Compute target landing Y purely from cached item geometry (0 DOM reads)
        nextSlotY = this.measureCrossSlotYCached(dstItems, idx);
        nextSlotAnimate = prevIdx !== null && prevIdx !== idx;
      }
    }

    const prevCross = this.crossInsertTarget();
    const crossChanged =
      (prevCross?.containerId ?? null) !== (nextCross?.containerId ?? null) ||
      (prevCross?.index ?? null) !== (nextCross?.index ?? null) ||
      nextSlotY !== this.crossSlotY();

    if (
      nextOver !== this.overContainerId() ||
      nextIntra !== this.intraInsertIndex() ||
      crossChanged
    ) {
      this.ngZone.run(() => {
        this.overContainerId.set(nextOver);
        this.intraInsertIndex.set(nextIntra);
        this.crossInsertTarget.set(nextCross);
        this.crossSlotY.set(nextSlotY);
        this.crossSlotAnimateMove.set(nextSlotAnimate);
      });
    }

    // Keep scrolling smoothly while pointer stays in an edge zone even without further pointermove
    if (didAutoScroll) {
      this.scheduleFrame();
    }
  }

  private measureCrossSlotYCached(dstItems: readonly string[], insertIndex: number): number {
    if (dstItems.length === 0) return 0;
    const clampedIdx = Math.max(0, Math.min(insertIndex, dstItems.length));

    if (clampedIdx >= dstItems.length) {
      const lastRect = this.cachedRects.get(dstItems[dstItems.length - 1]);
      if (!lastRect) return 0;
      const baseTop = lastRect.offsetTop ?? 0;
      return baseTop + lastRect.height + this.gapPx;
    }

    const targetRect = this.cachedRects.get(dstItems[clampedIdx]);
    return targetRect?.offsetTop ?? 0;
  }

  private performEdgeAutoScroll(dtSec: number): boolean {
    let scrolled = false;

    if (
      this.boardScrollEl &&
      this.boardScrollRect &&
      this.boardScrollEl.scrollWidth > this.boardScrollEl.clientWidth
    ) {
      const vx = computeEdgeScrollVelocity(
        this.latestClientX,
        this.boardScrollRect.left,
        this.boardScrollRect.right,
        64,
        560,
      );
      if (vx !== 0) {
        const prevLeft = this.boardScrollEl.scrollLeft;
        this.boardScrollEl.scrollLeft = prevLeft + vx * dtSec;
        if (this.boardScrollEl.scrollLeft !== prevLeft) {
          scrolled = true;
        }
      }
    }

    if (this.axis !== 'y') {
      return scrolled;
    }

    const over = this.overContainerId();
    if (over) {
      const cEl = this.containerNodes.get(over);
      const cRect = this.cachedContainers.get(over);
      if (cEl && cRect && cEl.scrollHeight > cEl.clientHeight) {
        const vy = computeEdgeScrollVelocity(
          this.latestClientY,
          cRect.top,
          cRect.bottom,
          52,
          440,
        );
        if (vy !== 0) {
          const prevTop = cEl.scrollTop;
          cEl.scrollTop = prevTop + vy * dtSec;
          if (cEl.scrollTop !== prevTop) {
            scrolled = true;
          }
        }
      }
    }

    return scrolled;
  }

  private finishDrag(): void {
    const activeId = this.activeId();
    const draft = this.draft;
    const origin = this.originContainer;

    if (!activeId || !draft || !origin) {
      this.cancelPendingOrActive(false);
      return;
    }

    const fromX = this.currentOverlayX;
    const fromY = this.currentOverlayY;
    const fromWidth = this.initialWidth;
    const overlayClone = this.createDropClone(fromX, fromY, fromWidth);

    const over = this.overContainerId() ?? origin;
    const cross = this.crossInsertTarget();
    const intra = this.intraInsertIndex();

    let finalDraft: DraftContainers = draft;
    let toContainer = origin;
    let targetIndex = this.originIndex;
    let changed = false;

    if (cross && cross.containerId !== origin) {
      toContainer = cross.containerId;
      const srcItems = (draft[origin] || []).filter((id) => id !== activeId);
      const dstItems = (draft[toContainer] || []).filter((id) => id !== activeId);
      targetIndex = Math.max(0, Math.min(cross.index, dstItems.length));
      finalDraft = {
        ...draft,
        [origin]: srcItems,
        [toContainer]: [
          ...dstItems.slice(0, targetIndex),
          activeId,
          ...dstItems.slice(targetIndex),
        ],
      };
      changed = true;
    } else if (over === origin && intra !== null && intra !== this.originIndex) {
      const items = draft[origin] || [];
      targetIndex = Math.max(0, Math.min(intra, items.length - 1));
      if (this.originIndex !== -1 && targetIndex !== this.originIndex) {
        finalDraft = {
          ...draft,
          [origin]: arrayMove(items, this.originIndex, targetIndex),
        };
        changed = true;
      }
    }

    // Latch transition suppression & settling opacity BEFORE committing layout so Frame 1
    // drops into place with zero double-jump and zero opacity flash.
    if (changed || cross !== null) {
      this.suppressDropTransition.set(true);
      this.scheduleSuppressRelease();
    }
    this.settlingId.set(activeId);

    this.resetDragInternals(true);

    if (changed) {
      this.config.onCommit(finalDraft, activeId, origin, toContainer, targetIndex);
    }

    // Fly the clone from tilted (fromX, fromY) to the settled card's exact upright DOMRect (165ms GPU-only)
    this.runDropFlightAnimation(activeId, overlayClone, fromX, fromY, fromWidth);
  }

  private createDropClone(x: number, y: number, width: number): HTMLElement | null {
    if (!this.overlayEl || typeof document === 'undefined') return null;
    const clone = this.overlayEl.cloneNode(true) as HTMLElement;
    clone.style.position = 'fixed';
    clone.style.top = '0px';
    clone.style.left = '0px';
    clone.style.width = `${width}px`;
    clone.style.margin = '0';
    clone.style.zIndex = '120';
    clone.style.pointerEvents = 'none';
    clone.style.willChange = 'transform';
    clone.style.transform = this.buildOverlayTransform(x, y);
    clone.classList.add('dnd-dropping');
    document.body.appendChild(clone);
    this.activeDropClone = clone;
    return clone;
  }

  private runDropFlightAnimation(
    targetId: string,
    clone: HTMLElement | null,
    fromX: number,
    fromY: number,
    fromWidth: number,
  ): void {
    const finishSettle = () => {
      this.ngZone.run(() => {
        if (this.settlingId() === targetId) {
          this.settlingId.set(null);
        }
      });
      this.cleanupDropArtifacts();
    };

    if (!clone || typeof window === 'undefined') {
      finishSettle();
      return;
    }

    if (this.reducedMotion || typeof clone.animate !== 'function') {
      finishSettle();
      return;
    }

    this.dropCloneRaf = requestAnimationFrame(() => {
      this.dropCloneRaf = null;
      const targetNode = this.itemNodes.get(targetId);
      if (!targetNode) {
        finishSettle();
        return;
      }

      const toRect = targetNode.getBoundingClientRect();
      const initialTransform = this.buildOverlayTransform(fromX, fromY);
      const finalTransform = `translate3d(${toRect.left}px, ${toRect.top}px, 0) rotate(0deg)`;

      // Pure GPU compositor `transform`-only keyframes whenever widths match (0 layout recalcs!)
      const keyframes: Keyframe[] =
        Math.abs(fromWidth - toRect.width) <= 1
          ? [{ transform: initialTransform }, { transform: finalTransform }]
          : [
              { transform: initialTransform, width: `${fromWidth}px` },
              { transform: finalTransform, width: `${toRect.width}px` },
            ];

      const anim = clone.animate(keyframes, {
        duration: DROP_ANIMATION_MS,
        easing: DND_EASING,
        fill: 'forwards',
      });
      this.activeDropAnimation = anim;
      anim.onfinish = finishSettle;
      anim.oncancel = finishSettle;
    });
  }

  private scheduleSuppressRelease(): void {
    if (this.suppressFreezeRaf1 !== null) cancelAnimationFrame(this.suppressFreezeRaf1);
    if (this.suppressFreezeRaf2 !== null) cancelAnimationFrame(this.suppressFreezeRaf2);

    this.suppressFreezeRaf1 = requestAnimationFrame(() => {
      this.suppressFreezeRaf1 = null;
      this.suppressFreezeRaf2 = requestAnimationFrame(() => {
        this.suppressFreezeRaf2 = null;
        this.ngZone.run(() => {
          this.suppressDropTransition.set(false);
        });
      });
    });
  }

  private cleanupDropArtifacts(): void {
    if (this.dropCloneRaf !== null) {
      cancelAnimationFrame(this.dropCloneRaf);
      this.dropCloneRaf = null;
    }
    if (this.activeDropAnimation) {
      this.activeDropAnimation.onfinish = null;
      this.activeDropAnimation.oncancel = null;
      this.activeDropAnimation.cancel();
      this.activeDropAnimation = null;
    }
    if (this.activeDropClone) {
      this.activeDropClone.remove();
      this.activeDropClone = null;
    }
  }

  private cancelPendingOrActive(clearSettling: boolean): void {
    if (this.pendingDrag?.touchTimer) {
      clearTimeout(this.pendingDrag.touchTimer);
    }
    this.resetDragInternals(false);
    if (clearSettling) {
      this.settlingId.set(null);
      this.suppressDropTransition.set(false);
    }
  }

  private resetDragInternals(keepClickGuard: boolean): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachWindowListeners();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('lemon-dnd-dragging');
    }
    this.pendingDrag = null;
    this.dragStarted = false;
    this.draft = null;
    this.originContainer = null;
    this.originIndex = -1;
    this.cachedRects.clear();
    this.cachedContainers.clear();
    this.boardScrollRect = null;
    this.originScrollTop = 0;
    this.originScrollLeft = 0;
    this.overlayEl = null;

    if (keepClickGuard && typeof performance !== 'undefined') {
      this.suppressClickUntil = performance.now() + 180;
    } else {
      this.suppressClickUntil = 0;
    }

    this.activeId.set(null);
    this.activeItem.set(null);
    this.activeWidth.set(this.defaultWidthPx);
    this.activeHeight.set(this.defaultHeightPx);
    this.originContainerId.set(null);
    this.overContainerId.set(null);
    this.crossInsertTarget.set(null);
    this.intraInsertIndex.set(null);
    this.crossSlotY.set(0);
    this.crossSlotAnimateMove.set(false);
  }
}
