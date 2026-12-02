import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  BOARD_BACKGROUND_MOODS,
  BOARD_BACKGROUND_PATTERNS,
  BOARD_PATTERN_TEXTURES,
  BoardBackgroundConfig,
  BoardBackgroundMoodId,
  BoardBackgroundPatternOption,
  BoardPatternTextureId,
  TasksModalOverlayDirective,
  BoardBackgroundLayerComponent,
  getBoardBackgroundMood,
  getBoardBackgroundPattern,
  isBoardBackgroundActive,
} from '@lemon/tasks-ui/core';

@Component({
  selector: 'app-board-patterns-modal',
  standalone: true,
  imports: [TasksModalOverlayDirective, BoardBackgroundLayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-patterns-modal.component.html',
})
export class BoardPatternsModalComponent {
  readonly boardTitle = input<string>('Доска');
  readonly scope = input<'board' | 'project'>('board');
  readonly hasIndividualOverride = input<boolean>(false);
  readonly config = input.required<BoardBackgroundConfig>();

  readonly configChange = output<BoardBackgroundConfig>();
  readonly applyToProject = output<BoardBackgroundConfig>();
  readonly resetDefault = output<void>();
  readonly closed = output<void>();

  protected readonly patterns = BOARD_BACKGROUND_PATTERNS;
  protected readonly textures = BOARD_PATTERN_TEXTURES;
  protected readonly moods = BOARD_BACKGROUND_MOODS;

  readonly activePattern = computed(() => getBoardBackgroundPattern(this.config().patternId));
  readonly activeMood = computed(() => getBoardBackgroundMood(this.config().moodId));
  readonly isActive = computed(() => isBoardBackgroundActive(this.config()));

  previewConfigFor(pattern: BoardBackgroundPatternOption): BoardBackgroundConfig {
    const current = this.config();
    return {
      enabled: pattern.id !== 'NONE',
      patternId: pattern.id,
      texture: pattern.id === 'NONE' ? 'none' : pattern.defaultTexture,
      moodId: pattern.id === 'NONE' ? 'THEME_NATIVE' : current.moodId,
      lightsEnabled: current.lightsEnabled,
    };
  }

  toggleEnabled(): void {
    const current = this.config();
    if (current.enabled) {
      this.configChange.emit({ ...current, enabled: false });
      return;
    }
    const nextPattern = current.patternId === 'NONE' ? 'COZY_VALLEY' : current.patternId;
    const preset = getBoardBackgroundPattern(nextPattern);
    this.configChange.emit({
      ...current,
      enabled: true,
      patternId: nextPattern,
      texture:
        current.texture === 'none' && nextPattern === 'GEOMETRIC_GRID'
          ? preset.defaultTexture
          : current.texture,
    });
  }

  selectPattern(pattern: BoardBackgroundPatternOption): void {
    const current = this.config();
    if (pattern.id === 'NONE') {
      this.configChange.emit({
        ...current,
        enabled: false,
        patternId: 'NONE',
        texture: 'none',
      });
      return;
    }
    this.configChange.emit({
      ...current,
      enabled: true,
      patternId: pattern.id,
      texture: pattern.defaultTexture,
      moodId: pattern.defaultMoodId,
    });
  }

  selectTexture(texture: BoardPatternTextureId): void {
    const current = this.config();
    const shouldEnable = texture !== 'none' || current.patternId !== 'NONE';
    this.configChange.emit({
      ...current,
      enabled: shouldEnable ? true : current.enabled,
      texture,
    });
  }

  selectMood(moodId: BoardBackgroundMoodId): void {
    const current = this.config();
    this.configChange.emit({
      ...current,
      enabled: current.patternId === 'NONE' && current.texture === 'none' ? true : current.enabled,
      patternId:
        current.patternId === 'NONE' && current.texture === 'none'
          ? 'COZY_VALLEY'
          : current.patternId,
      moodId,
    });
  }

  toggleLights(): void {
    const current = this.config();
    this.configChange.emit({
      ...current,
      lightsEnabled: !current.lightsEnabled,
    });
  }

  close(): void {
    this.closed.emit();
  }
}
