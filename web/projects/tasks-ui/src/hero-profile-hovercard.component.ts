import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  OnDestroy,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { ActorAvatarComponent } from '@lemon/universe-ui';
import { HeroProfileCardData } from './hero-ui.helpers';

type PopoverDivElement = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

const HOVERCARD_GAP_PX = 8;
const HOVERCARD_EDGE_PAD_PX = 10;
let nextHovercardAnchorId = 0;

const TOWER_BADGE_MAP: Record<string, { label: string; icon: string; badgeClass: string }> = {
  FIRE: {
    label: 'FIRE',
    icon: '🔥',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300',
  },
  EARTH: {
    label: 'EARTH',
    icon: '🌿',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
  },
  WATER: {
    label: 'WATER',
    icon: '💧',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300',
  },
  AIR: {
    label: 'AIR',
    icon: '💨',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
  },
  GENESIS: {
    label: 'GENESIS',
    icon: '✦',
    badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-600 dark:text-violet-300',
  },
};

@Component({
  selector: 'lemon-hero-profile-hovercard',
  standalone: true,
  imports: [ActorAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-profile-hovercard.component.html',
})
export class HeroProfileHovercardComponent implements AfterViewInit, OnDestroy {
  readonly profile = input<HeroProfileCardData | null>(null);
  readonly anchorEl = input<HTMLElement | null>(null);
  readonly cardId = input<string>('lemon-hero-profile-hovercard');

  readonly hoveredChange = output<boolean>();
  readonly filterByHero = output<HeroProfileCardData>();
  readonly openHeroDiary = output<HeroProfileCardData>();
  readonly closed = output<void>();

  readonly popoverRef = viewChild<ElementRef<PopoverDivElement>>('popoverEl');

  readonly supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  readonly towerMeta = computed(() => {
    const key = this.profile()?.towerElement?.toUpperCase() || '';
    return key ? (TOWER_BADGE_MAP[key] ?? null) : null;
  });

  private readonly anchorName = `--lemon-hero-card-${++nextHovercardAnchorId}`;
  private boundAnchorEl: HTMLElement | null = null;
  private viewReady = false;
  private positionRaf: number | null = null;
  private listenersAttached = false;

  private readonly onViewportChange = (): void => {
    if (!this.profile()) return;
    if (this.positionRaf !== null) return;
    this.positionRaf = requestAnimationFrame(() => {
      this.positionRaf = null;
      if (this.profile()) {
        this.syncPosition();
      }
    });
  };

  constructor() {
    effect(() => {
      const prof = this.profile();
      const anchor = this.anchorEl();
      untracked(() => {
        if (!this.viewReady) return;
        if (prof) {
          this.bindAnchor(anchor);
          this.showPopover();
          this.syncPosition();
          this.attachListeners();
        } else {
          this.hidePopover();
          this.clearAnchor();
          this.detachListeners();
        }
      });
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    const el = this.popoverRef()?.nativeElement;
    if (el && this.supportsPopover) {
      // Prefer popover="hint" where supported so it never closes unrelated menus/popovers;
      // fall back cleanly to popover="manual" when "hint" is not recognized.
      try {
        el.setAttribute('popover', 'hint');
        if (el.getAttribute('popover') !== 'hint') {
          el.setAttribute('popover', 'manual');
        }
      } catch {
        el.setAttribute('popover', 'manual');
      }
    }
    if (this.profile()) {
      this.bindAnchor(this.anchorEl());
      this.showPopover();
      this.syncPosition();
      this.attachListeners();
    }
  }

  ngOnDestroy(): void {
    this.detachListeners();
    this.hidePopover();
    this.clearAnchor();
  }

  onCardPointerEnter(): void {
    this.hoveredChange.emit(true);
  }

  onCardPointerLeave(): void {
    this.hoveredChange.emit(false);
  }

  onCardFocusIn(): void {
    this.hoveredChange.emit(true);
  }

  onCardFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    const host = this.popoverRef()?.nativeElement;
    if (host && nextTarget && host.contains(nextTarget)) return;
    this.hoveredChange.emit(false);
  }

  private showPopover(): void {
    const el = this.popoverRef()?.nativeElement;
    if (!el) return;
    if (this.supportsPopover && typeof el.showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } catch {
        el.classList.add('is-hero-hovercard-open');
      }
    } else {
      el.classList.add('is-hero-hovercard-open');
    }
  }

  private hidePopover(): void {
    const el = this.popoverRef()?.nativeElement;
    if (!el) return;
    el.classList.remove('is-hero-hovercard-open');
    if (this.supportsPopover && typeof el.hidePopover === 'function') {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore transient detached state
      }
    }
  }

  private bindAnchor(nextEl: HTMLElement | null): void {
    if (this.boundAnchorEl === nextEl) return;
    this.clearAnchor();
    this.boundAnchorEl = nextEl;
    if (nextEl) {
      if (!nextEl.hasAttribute('aria-describedby')) {
        nextEl.setAttribute('aria-describedby', this.cardId());
        nextEl.setAttribute('data-hero-hc-desc', '1');
      }
      if (this.supportsAnchorPositioning()) {
        nextEl.style.setProperty('anchor-name', this.anchorName);
      }
    }
  }

  private clearAnchor(): void {
    if (this.boundAnchorEl) {
      this.boundAnchorEl.style.removeProperty('anchor-name');
      if (this.boundAnchorEl.getAttribute('data-hero-hc-desc') === '1') {
        this.boundAnchorEl.removeAttribute('aria-describedby');
        this.boundAnchorEl.removeAttribute('data-hero-hc-desc');
      }
      this.boundAnchorEl = null;
    }
  }

  private syncPosition(): void {
    const el = this.popoverRef()?.nativeElement;
    const anchor = this.anchorEl();
    if (!el || !anchor || typeof window === 'undefined') return;

    if (this.supportsAnchorPositioning()) {
      anchor.style.setProperty('anchor-name', this.anchorName);
      el.style.setProperty('position-anchor', this.anchorName);
      el.removeAttribute('data-hc-fixed');
      el.setAttribute('data-hc-anchored', '');
      el.style.top = '';
      el.style.bottom = '';
      el.style.left = '';
      el.style.right = '';
      return;
    }

    el.removeAttribute('data-hc-anchored');
    el.setAttribute('data-hc-fixed', '');

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const aRect = anchor.getBoundingClientRect();
    const cRect = el.getBoundingClientRect();
    const cardWidth = Math.min(cRect.width || 288, vw - HOVERCARD_EDGE_PAD_PX * 2);
    const cardHeight = Math.min(cRect.height || 220, vh - HOVERCARD_EDGE_PAD_PX * 2);

    const spaceBelow = vh - aRect.bottom - HOVERCARD_GAP_PX - HOVERCARD_EDGE_PAD_PX;
    const spaceAbove = aRect.top - HOVERCARD_GAP_PX - HOVERCARD_EDGE_PAD_PX;
    const openUp = spaceBelow < cardHeight && spaceAbove > spaceBelow;

    if (openUp) {
      el.style.top = 'auto';
      el.style.bottom = `${Math.max(HOVERCARD_EDGE_PAD_PX, vh - aRect.top + HOVERCARD_GAP_PX)}px`;
    } else {
      el.style.bottom = 'auto';
      el.style.top = `${Math.max(HOVERCARD_EDGE_PAD_PX, aRect.bottom + HOVERCARD_GAP_PX)}px`;
    }

    const maxLeft = Math.max(HOVERCARD_EDGE_PAD_PX, vw - cardWidth - HOVERCARD_EDGE_PAD_PX);
    const clampedLeft = Math.min(Math.max(HOVERCARD_EDGE_PAD_PX, aRect.left), maxLeft);
    el.style.left = `${clampedLeft}px`;
    el.style.right = 'auto';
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
    if (this.positionRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.positionRaf);
      this.positionRaf = null;
    }
    if (!this.listenersAttached || typeof window === 'undefined') return;
    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('scroll', this.onViewportChange, { capture: true });
    this.listenersAttached = false;
  }
}
