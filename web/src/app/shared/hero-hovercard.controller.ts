import { signal } from '@angular/core';
import { HeroProfileCardData, TaskCardHeroInterestEvent } from '@lemon/tasks-ui';

export interface HeroHovercardState {
  profile: HeroProfileCardData;
  anchorEl: HTMLElement | null;
}

/** Coordinates delayed show/hide timers and pointer hover lock for HeroProfileHovercardComponent. */
export class HeroHovercardController {
  readonly state = signal<HeroHovercardState | null>(null);

  private showTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private cardHovered = false;

  onInterest(ev: TaskCardHeroInterestEvent): void {
    this.clearHideTimer();
    this.clearShowTimer();
    // Immediate when keyboard-focused, clicked, or switching between adjacent hero avatars
    if (ev.immediate || this.state() !== null) {
      this.state.set({ profile: ev.profile, anchorEl: ev.anchorEl });
      return;
    }
    this.showTimer = setTimeout(() => {
      this.showTimer = null;
      this.state.set({ profile: ev.profile, anchorEl: ev.anchorEl });
    }, 150);
  }

  onBlur(): void {
    this.clearShowTimer();
    this.clearHideTimer();
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (!this.cardHovered) {
        this.state.set(null);
      }
    }, 180);
  }

  onCardHoveredChange(hovered: boolean): void {
    this.cardHovered = hovered;
    if (hovered) {
      this.clearHideTimer();
    } else {
      this.onBlur();
    }
  }

  clear(): void {
    this.clearShowTimer();
    this.clearHideTimer();
    this.cardHovered = false;
    this.state.set(null);
  }

  private clearShowTimer(): void {
    if (this.showTimer) {
      clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private clearHideTimer(): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }
}
