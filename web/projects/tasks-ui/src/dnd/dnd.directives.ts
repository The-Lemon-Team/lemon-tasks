import { Directive, effect, ElementRef, inject, input, NgZone, OnDestroy } from '@angular/core';
import { TrelloDndController } from './trello-dnd.controller';

@Directive({
  selector: '[lemonDndContainer]',
  standalone: true,
})
export class LemonDndContainerDirective<T = unknown> implements OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);

  readonly dnd = input.required<TrelloDndController<T>>({ alias: 'lemonDndContainerController' });
  readonly containerId = input.required<string>({ alias: 'lemonDndContainer' });

  private registeredCtrl: TrelloDndController<T> | null = null;
  private registeredId: string | null = null;

  constructor() {
    effect(() => {
      const ctrl = this.dnd();
      const id = this.containerId();
      if (this.registeredCtrl && this.registeredId && (this.registeredCtrl !== ctrl || this.registeredId !== id)) {
        this.registeredCtrl.registerContainer(this.registeredId, null);
      }
      ctrl.registerContainer(id, this.el.nativeElement);
      this.registeredCtrl = ctrl;
      this.registeredId = id;
    });
  }

  ngOnDestroy(): void {
    if (this.registeredCtrl && this.registeredId) {
      this.registeredCtrl.registerContainer(this.registeredId, null);
    }
  }
}

@Directive({
  selector: '[lemonDndItem]',
  standalone: true,
})
export class LemonDndItemDirective<T = unknown> implements OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);

  readonly dnd = input.required<TrelloDndController<T>>({ alias: 'lemonDndItemController' });
  readonly itemId = input.required<string>({ alias: 'lemonDndItem' });
  readonly itemData = input<T | undefined>(undefined, { alias: 'lemonDndItemData' });

  private registeredCtrl: TrelloDndController<T> | null = null;
  private registeredId: string | null = null;
  private pointerDownCleanup: (() => void) | null = null;

  constructor() {
    effect(() => {
      const ctrl = this.dnd();
      const id = this.itemId();
      if (this.registeredCtrl && this.registeredId && (this.registeredCtrl !== ctrl || this.registeredId !== id)) {
        this.registeredCtrl.registerItem(this.registeredId, null);
      }
      ctrl.registerItem(id, this.el.nativeElement);
      this.registeredCtrl = ctrl;
      this.registeredId = id;
    });

    // Attach pointerdown OUTSIDE Angular zone so clicking/hovering cards triggers 0 CD cycles
    this.ngZone.runOutsideAngular(() => {
      const handler = (event: PointerEvent) => {
        const data = this.itemData();
        if (data !== undefined) {
          this.dnd().onPointerDown(event, data);
        }
      };
      this.el.nativeElement.addEventListener('pointerdown', handler);
      this.pointerDownCleanup = () => {
        this.el.nativeElement.removeEventListener('pointerdown', handler);
      };
    });
  }

  ngOnDestroy(): void {
    this.pointerDownCleanup?.();
    this.pointerDownCleanup = null;
    if (this.registeredCtrl && this.registeredId) {
      this.registeredCtrl.registerItem(this.registeredId, null);
    }
  }
}

@Directive({
  selector: '[lemonDndOverlay]',
  standalone: true,
})
export class LemonDndOverlayDirective<T = unknown> implements OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);

  readonly dnd = input.required<TrelloDndController<T>>({ alias: 'lemonDndOverlay' });

  constructor() {
    effect(() => {
      const ctrl = this.dnd();
      ctrl.registerOverlay(this.el.nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.dnd().registerOverlay(null);
  }
}

function hasScrollableVerticalDescendant(
  target: HTMLElement | null,
  boundary: HTMLElement,
): boolean {
  let cursor = target;
  while (cursor && cursor !== boundary) {
    if (cursor.tagName === 'TEXTAREA' || cursor.tagName === 'SELECT') {
      return true;
    }
    if (cursor.hasAttribute('data-no-board-wheel')) {
      return true;
    }
    if (cursor.scrollHeight > cursor.clientHeight + 2 && typeof getComputedStyle === 'function') {
      const overflowY = getComputedStyle(cursor).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') {
        return true;
      }
    }
    cursor = cursor.parentElement;
  }
  return false;
}

@Directive({
  selector: '[lemonDndBoardScroll]',
  standalone: true,
})
export class LemonDndBoardScrollDirective implements OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);

  readonly dnd = input.required<TrelloDndController<any> | readonly TrelloDndController<any>[]>({
    alias: 'lemonDndBoardScroll',
  });

  private registered: TrelloDndController<any>[] = [];
  private wheelCleanup: (() => void) | null = null;

  constructor() {
    effect(() => {
      const value = this.dnd();
      const next = Array.isArray(value) ? [...value] : [value];
      for (const prev of this.registered) {
        if (!next.includes(prev)) {
          prev.registerBoardScroll(null);
        }
      }
      for (const ctrl of next) {
        ctrl.registerBoardScroll(this.el.nativeElement);
      }
      this.registered = next;
    });

    // Attach wheel handler outside Angular zone with passive: false so horizontal wheel/Shift+wheel
    // over tasklists scrolls the board smoothly without triggering change detection.
    this.ngZone.runOutsideAngular(() => {
      const boardEl = this.el.nativeElement;
      const onWheel = (event: WheelEvent) => {
        if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        const maxScrollLeft = boardEl.scrollWidth - boardEl.clientWidth;
        if (maxScrollLeft <= 1) return;

        const lineMultiplier =
          event.deltaMode === 1 ? 28 : event.deltaMode === 2 ? boardEl.clientWidth * 0.8 : 1;

        if (event.shiftKey && event.deltaY !== 0 && Math.abs(event.deltaX) < 0.5) {
          const delta = event.deltaY * lineMultiplier;
          const next = Math.max(0, Math.min(maxScrollLeft, boardEl.scrollLeft + delta));
          if (Math.abs(next - boardEl.scrollLeft) >= 0.5) {
            boardEl.scrollLeft = next;
          }
          event.preventDefault();
          return;
        }

        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.deltaY === 0) {
          return;
        }

        const target = event.target as HTMLElement | null;
        if (hasScrollableVerticalDescendant(target, boardEl)) {
          return;
        }

        const delta = event.deltaY * lineMultiplier;
        const next = Math.max(0, Math.min(maxScrollLeft, boardEl.scrollLeft + delta));
        if (Math.abs(next - boardEl.scrollLeft) < 0.5) {
          return;
        }

        boardEl.scrollLeft = next;
        event.preventDefault();
      };

      boardEl.addEventListener('wheel', onWheel, { passive: false });
      this.wheelCleanup = () => {
        boardEl.removeEventListener('wheel', onWheel);
      };
    });
  }

  ngOnDestroy(): void {
    this.wheelCleanup?.();
    this.wheelCleanup = null;
    for (const ctrl of this.registered) {
      ctrl.registerBoardScroll(null);
    }
    this.registered = [];
  }
}
