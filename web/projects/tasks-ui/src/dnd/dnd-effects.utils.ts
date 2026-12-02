import {
  CachedContainerRect,
  computeEdgeScrollVelocity,
  DND_EASING,
  DROP_ANIMATION_MS,
} from './board-dnd.utils';

export interface EdgeAutoScrollContext {
  boardScrollEl: HTMLElement | null;
  boardScrollRect: { left: number; right: number; top: number; bottom: number } | null;
  axis: 'x' | 'y';
  overContainerId: string | null;
  containerNodes: ReadonlyMap<string, HTMLElement>;
  cachedContainers: ReadonlyMap<string, CachedContainerRect>;
  clientX: number;
  clientY: number;
  dtSec: number;
}

/** Performs proximity-scaled edge auto-scrolling on the board and active column container. */
export function performBoardEdgeAutoScroll(ctx: EdgeAutoScrollContext): boolean {
  let scrolled = false;

  if (
    ctx.boardScrollEl &&
    ctx.boardScrollRect &&
    ctx.boardScrollEl.scrollWidth > ctx.boardScrollEl.clientWidth
  ) {
    const vx = computeEdgeScrollVelocity(
      ctx.clientX,
      ctx.boardScrollRect.left,
      ctx.boardScrollRect.right,
      64,
      560,
    );
    if (vx !== 0) {
      const prevLeft = ctx.boardScrollEl.scrollLeft;
      ctx.boardScrollEl.scrollLeft = prevLeft + vx * ctx.dtSec;
      if (ctx.boardScrollEl.scrollLeft !== prevLeft) {
        scrolled = true;
      }
    }
  }

  if (ctx.axis !== 'y' || !ctx.overContainerId) {
    return scrolled;
  }

  const cEl = ctx.containerNodes.get(ctx.overContainerId);
  const cRect = ctx.cachedContainers.get(ctx.overContainerId);
  if (cEl && cRect && cEl.scrollHeight > cEl.clientHeight) {
    const vy = computeEdgeScrollVelocity(ctx.clientY, cRect.top, cRect.bottom, 52, 440);
    if (vy !== 0) {
      const prevTop = cEl.scrollTop;
      cEl.scrollTop = prevTop + vy * ctx.dtSec;
      if (cEl.scrollTop !== prevTop) {
        scrolled = true;
      }
    }
  }

  return scrolled;
}

/** Clones the floating drag overlay at its release coordinates for GPU drop-flight animation. */
export function createFloatingDropClone(
  overlayEl: HTMLElement | null,
  width: number,
  initialTransform: string,
): HTMLElement | null {
  if (!overlayEl || typeof document === 'undefined') return null;
  const clone = overlayEl.cloneNode(true) as HTMLElement;
  clone.style.position = 'fixed';
  clone.style.top = '0px';
  clone.style.left = '0px';
  clone.style.width = `${width}px`;
  clone.style.margin = '0';
  clone.style.zIndex = '120';
  clone.style.pointerEvents = 'none';
  clone.style.willChange = 'transform';
  clone.style.transform = initialTransform;
  clone.classList.add('dnd-dropping');
  document.body.appendChild(clone);
  return clone;
}

/** Animates a drop clone via Web Animations API onto a settled DOM element's rect. */
export function animateDropCloneToTarget(params: {
  clone: HTMLElement;
  targetNode: HTMLElement;
  initialTransform: string;
  fromWidth: number;
  onFinish: () => void;
}): Animation {
  const { clone, targetNode, initialTransform, fromWidth, onFinish } = params;
  const toRect = targetNode.getBoundingClientRect();
  const finalTransform = `translate3d(${toRect.left}px, ${toRect.top}px, 0) rotate(0deg)`;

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
  anim.onfinish = onFinish;
  anim.oncancel = onFinish;
  return anim;
}
