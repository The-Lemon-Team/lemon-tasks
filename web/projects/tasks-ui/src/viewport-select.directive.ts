import {
  AfterRenderRef,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
} from '@angular/core';
import { CloudThemedSelectComponent } from '@lemon/universe-ui';

const VIEWPORT_GAP_PX = 6;
const VIEWPORT_EDGE_PAD_PX = 8;
const MIN_PANEL_HEIGHT_PX = 120;

let nextSelectAnchorId = 0;

/**
 * Promotes `<lemon-themed-select>` dropdown panels into the top layer (Popover API)
 * and keeps them inside viewport bounds via CSS Anchor Positioning (`position-area`
 * + `position-try-fallbacks`) with a fixed-position viewport-clamping fallback.
 */
@Directive({
  selector: 'lemon-themed-select, app-cloud-themed-select',
  standalone: true,
})
export class TasksViewportSelectDirective {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly select = inject(CloudThemedSelectComponent, { self: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly anchorName = `--lemon-select-${++nextSelectAnchorId}`;

  private listenersAttached = false;
  private rafId: number | null = null;
  private pendingAfterRender: AfterRenderRef | null = null;
  private panelObserver: MutationObserver | null = null;

  private readonly onViewportChange = (): void => {
    if (!this.select.isOpen()) return;
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.select.isOpen()) {
        this.syncPanelPosition(this.select.placement(), this.select.align());
      }
    });
  };

  constructor() {
    effect(() => {
      const open = this.select.isOpen();
      this.select.filteredOptions();
      const placement = this.select.placement();
      const align = this.select.align();

      if (!open) {
        this.cancelPendingRenderSync();
        this.disconnectPanelObserver();
        this.detachListeners();
        return;
      }

      if (typeof window === 'undefined') return;

      // Sync immediately if the panel is already mounted (e.g. TestBed or open filter update),
      // and observe DOM render via both afterNextRender (ApplicationRef.tick) and MutationObserver
      // (Zone ticks / ComponentFixture.detectChanges) so promotion always happens right after mount.
      this.syncPanelPosition(placement, align);
      this.scheduleAfterRenderSync();
      this.ensurePanelObserver();
      this.attachListeners();
    });

    this.destroyRef.onDestroy(() => {
      this.cancelPendingRenderSync();
      this.disconnectPanelObserver();
      this.detachListeners();
    });
  }

  private scheduleAfterRenderSync(): void {
    this.cancelPendingRenderSync();
    this.pendingAfterRender = afterNextRender(
      () => {
        this.pendingAfterRender = null;
        if (this.select.isOpen()) {
          this.syncPanelPosition(this.select.placement(), this.select.align());
        }
      },
      { injector: this.injector },
    );
  }

  private cancelPendingRenderSync(): void {
    this.pendingAfterRender?.destroy();
    this.pendingAfterRender = null;
  }

  private ensurePanelObserver(): void {
    if (this.panelObserver || typeof MutationObserver === 'undefined') return;
    this.panelObserver = new MutationObserver(() => {
      if (this.select.isOpen()) {
        this.syncPanelPosition(this.select.placement(), this.select.align());
      }
    });
    this.panelObserver.observe(this.host.nativeElement, { childList: true, subtree: true });
  }

  private disconnectPanelObserver(): void {
    this.panelObserver?.disconnect();
    this.panelObserver = null;
  }

  private syncPanelPosition(placement: 'down' | 'up', align: 'left' | 'right'): boolean {
    const hostEl = this.host.nativeElement;
    const trigger = hostEl.querySelector('.ls-trig') as HTMLElement | null;
    const panel = hostEl.querySelector('.ls-panel') as HTMLElement | null;
    if (!trigger || !panel) return false;

    this.promoteToTopLayer(panel);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = Math.max(0, vh - rect.bottom - VIEWPORT_GAP_PX - VIEWPORT_EDGE_PAD_PX);
    const spaceAbove = Math.max(0, rect.top - VIEWPORT_GAP_PX - VIEWPORT_EDGE_PAD_PX);
    const maxBlockSize = Math.max(MIN_PANEL_HEIGHT_PX, Math.min(vh - VIEWPORT_EDGE_PAD_PX * 2, Math.max(spaceBelow, spaceAbove)));

    if (this.supportsAnchorPositioning()) {
      trigger.style.setProperty('anchor-name', this.anchorName);
      panel.style.setProperty('position-anchor', this.anchorName);
      panel.removeAttribute('data-vs-fixed');
      panel.setAttribute('data-vs-anchored', '');
      panel.setAttribute('data-vs-placement', placement);
      panel.setAttribute('data-vs-align', align);
      panel.style.top = '';
      panel.style.bottom = '';
      panel.style.left = '';
      panel.style.right = '';
      panel.style.maxHeight = '';
      panel.style.maxBlockSize = `${maxBlockSize}px`;
      return true;
    }

    panel.removeAttribute('data-vs-anchored');
    panel.removeAttribute('data-vs-placement');
    panel.removeAttribute('data-vs-align');
    panel.setAttribute('data-vs-fixed', '');
    panel.style.maxBlockSize = '';
    panel.style.maxHeight = '';

    const panelRect = panel.getBoundingClientRect();
    const naturalHeight = Math.max(panelRect.height, panel.scrollHeight) || 300;
    const panelWidth = panelRect.width || 256;

    const openUp =
      placement === 'up'
        ? spaceAbove >= naturalHeight || spaceAbove >= spaceBelow
        : spaceBelow < naturalHeight && spaceAbove > spaceBelow;

    if (openUp) {
      panel.style.top = 'auto';
      panel.style.bottom = `${Math.max(VIEWPORT_EDGE_PAD_PX, vh - rect.top + VIEWPORT_GAP_PX)}px`;
      panel.style.maxHeight = `${Math.max(MIN_PANEL_HEIGHT_PX, spaceAbove)}px`;
    } else {
      panel.style.bottom = 'auto';
      panel.style.top = `${Math.max(VIEWPORT_EDGE_PAD_PX, rect.bottom + VIEWPORT_GAP_PX)}px`;
      panel.style.maxHeight = `${Math.max(MIN_PANEL_HEIGHT_PX, spaceBelow)}px`;
    }

    const preferredLeft = align === 'right' ? rect.right - panelWidth : rect.left;
    const maxLeft = Math.max(VIEWPORT_EDGE_PAD_PX, vw - panelWidth - VIEWPORT_EDGE_PAD_PX);
    const clampedLeft = Math.min(Math.max(VIEWPORT_EDGE_PAD_PX, preferredLeft), maxLeft);
    panel.style.left = `${clampedLeft}px`;
    panel.style.right = 'auto';
    return true;
  }

  private promoteToTopLayer(panel: HTMLElement): void {
    if (
      typeof HTMLElement === 'undefined' ||
      !Object.hasOwn(HTMLElement.prototype, 'popover')
    ) {
      return;
    }
    const popoverEl = panel as HTMLElement & { showPopover?: () => void };
    if (typeof popoverEl.showPopover !== 'function') return;

    if (panel.getAttribute('popover') !== 'manual') {
      panel.setAttribute('popover', 'manual');
    }
    try {
      if (!panel.matches(':popover-open')) {
        popoverEl.showPopover();
      }
    } catch {
      // Ignore transient disconnected state
    }
  }

  private supportsAnchorPositioning(): boolean {
    return (
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('position-area: block-end') &&
      CSS.supports('position-try-fallbacks: flip-block')
    );
  }

  private attachListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    window.addEventListener('resize', this.onViewportChange, { passive: true });
    window.addEventListener('scroll', this.onViewportChange, { passive: true, capture: true });
    this.listenersAttached = true;
  }

  private detachListeners(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (!this.listenersAttached || typeof window === 'undefined') return;
    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('scroll', this.onViewportChange, { capture: true });
    this.listenersAttached = false;
  }
}
