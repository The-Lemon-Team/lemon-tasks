import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  BoardBackgroundConfig,
  getBoardBackgroundMood,
  getBoardBackgroundPattern,
  getBoardPatternTexture,
  isBoardBackgroundActive,
} from './board-background.utils';

@Component({
  selector: 'lemon-board-background-layer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-background-layer.component.html',
  styles: [
    `
      :host {
        display: block;
        position: absolute;
        inset: 0;
        pointer-events: none;
        contain: strict;
        transform: translateZ(0);
        --board-dot-color: rgba(71, 85, 105, 0.22);
        --board-grid-color: rgba(71, 85, 105, 0.12);
        --board-diag-color: rgba(71, 85, 105, 0.11);
        --board-wash-bottom: rgba(255, 255, 255, 0.32);

        --mood-chrono-1: rgba(254, 243, 199, 0.68);
        --mood-chrono-2: rgba(224, 242, 254, 0.56);
        --mood-chrono-3: rgba(243, 232, 255, 0.56);
        --mood-chrono-4: rgba(199, 210, 254, 0.58);

        --mood-cozy-1: rgba(255, 237, 213, 0.72);
        --mood-cozy-2: rgba(255, 228, 230, 0.58);
        --mood-cozy-3: rgba(254, 243, 199, 0.62);
        --mood-cozy-4: rgba(233, 213, 255, 0.45);

        --mood-nature-1: rgba(209, 250, 229, 0.66);
        --mood-nature-2: rgba(204, 251, 241, 0.56);
        --mood-nature-3: rgba(207, 250, 254, 0.54);
        --mood-nature-4: rgba(186, 230, 253, 0.56);

        --mood-synth-1: rgba(224, 231, 255, 0.64);
        --mood-synth-2: rgba(243, 232, 255, 0.66);
        --mood-synth-3: rgba(251, 207, 232, 0.48);
        --mood-synth-4: rgba(165, 180, 252, 0.52);
      }

      :host-context(.dark) {
        --board-dot-color: rgba(192, 132, 252, 0.24);
        --board-grid-color: rgba(148, 163, 184, 0.14);
        --board-diag-color: rgba(148, 163, 184, 0.12);
        --board-wash-bottom: rgba(10, 14, 24, 0.48);

        --mood-chrono-1: rgba(69, 26, 3, 0.36);
        --mood-chrono-2: rgba(12, 74, 110, 0.28);
        --mood-chrono-3: rgba(59, 7, 100, 0.38);
        --mood-chrono-4: rgba(15, 23, 42, 0.78);

        --mood-cozy-1: rgba(69, 26, 3, 0.42);
        --mood-cozy-2: rgba(76, 5, 25, 0.34);
        --mood-cozy-3: rgba(59, 7, 100, 0.38);
        --mood-cozy-4: rgba(30, 27, 75, 0.58);

        --mood-nature-1: rgba(2, 44, 34, 0.46);
        --mood-nature-2: rgba(4, 47, 46, 0.38);
        --mood-nature-3: rgba(8, 51, 68, 0.42);
        --mood-nature-4: rgba(15, 23, 42, 0.64);

        --mood-synth-1: rgba(15, 17, 35, 0.84);
        --mood-synth-2: rgba(28, 18, 54, 0.82);
        --mood-synth-3: rgba(43, 16, 64, 0.78);
        --mood-synth-4: rgba(10, 12, 26, 0.9);
      }

      .lemon-board-mood-theme {
        background: linear-gradient(
          135deg var(--in-oklab, ),
          rgb(var(--lemon-canvas-rgb) / 0.85) 0%,
          rgb(var(--lemon-primary-rgb) / 0.08) 52%,
          rgb(var(--lemon-platform-rgb) / 0.92) 100%
        );
      }

      .lemon-board-mood-chrono {
        background: linear-gradient(
          to right var(--in-oklab, ),
          var(--mood-chrono-1) 0%,
          var(--mood-chrono-2) 34%,
          var(--mood-chrono-3) 68%,
          var(--mood-chrono-4) 100%
        );
      }

      .lemon-board-mood-cozy {
        background: linear-gradient(
          to right var(--in-oklab, ),
          var(--mood-cozy-1) 0%,
          var(--mood-cozy-2) 35%,
          var(--mood-cozy-3) 68%,
          var(--mood-cozy-4) 100%
        );
      }

      .lemon-board-mood-nature {
        background: linear-gradient(
          to right var(--in-oklab, ),
          var(--mood-nature-1) 0%,
          var(--mood-nature-2) 35%,
          var(--mood-nature-3) 68%,
          var(--mood-nature-4) 100%
        );
      }

      .lemon-board-mood-synthwave {
        background: linear-gradient(
          to right var(--in-oklab, ),
          var(--mood-synth-1) 0%,
          var(--mood-synth-2) 35%,
          var(--mood-synth-3) 68%,
          var(--mood-synth-4) 100%
        );
      }

      .lemon-board-horizon-wash {
        background: linear-gradient(
          to bottom,
          transparent 0%,
          transparent 58%,
          var(--board-wash-bottom) 100%
        );
      }

      .lemon-board-pattern-dots {
        background-image: radial-gradient(
          circle,
          var(--board-dot-color) 1.2px,
          transparent 1.8px
        );
        background-size: 16px 16px;
      }

      .lemon-board-pattern-dots.lemon-board-pattern-pixel {
        background-size: 10px 10px;
        image-rendering: pixelated;
      }

      .lemon-board-pattern-grid {
        background-image:
          linear-gradient(to right, var(--board-grid-color) 1px, transparent 1px),
          linear-gradient(to bottom, var(--board-grid-color) 1px, transparent 1px);
        background-size: 24px 24px;
      }

      .lemon-board-pattern-diagonal {
        background-image: repeating-linear-gradient(
          -45deg,
          var(--board-diag-color) 0 1px,
          transparent 1px 14px
        );
      }
    `,
  ],
})
export class BoardBackgroundLayerComponent {
  private static nextUid = 0;

  readonly config = input.required<BoardBackgroundConfig>();
  readonly compact = input<boolean>(false);

  private readonly uid = ++BoardBackgroundLayerComponent.nextUid;
  protected readonly backGradId = `board-bg-back-${this.uid}`;
  protected readonly midGradId = `board-bg-mid-${this.uid}`;
  protected readonly frontGradId = `board-bg-front-${this.uid}`;
  protected readonly strokeGradId = `board-bg-stroke-${this.uid}`;

  readonly active = computed(() => isBoardBackgroundActive(this.config()));
  readonly pattern = computed(() => getBoardBackgroundPattern(this.config().patternId));
  readonly mood = computed(() => getBoardBackgroundMood(this.config().moodId));
  readonly texture = computed(() => getBoardPatternTexture(this.config().texture));
}
