import { Injectable, computed, signal } from '@angular/core';
import { TaskBoardView } from '@lemon/tasks-sdk';
import {
  BOARD_BACKGROUND_MOODS,
  BOARD_BACKGROUND_PATTERNS,
  BOARD_PATTERN_TEXTURES,
  BoardBackgroundConfig,
  getBoardBackgroundPattern,
  isBoardBackgroundActive,
  resolveDefaultBoardBackground,
} from '@lemon/tasks-ui/core';

export const PROJECT_BG_STORAGE_KEY = 'lemon.tasks.projectBackground';
export const BOARD_BG_STORAGE_PREFIX = 'lemon.tasks.boardBackground.';

const DEFAULT_PROJECT_BACKGROUND: BoardBackgroundConfig = {
  enabled: true,
  patternId: 'COZY_VALLEY',
  texture: 'dots',
  moodId: 'COZY_CHILL',
  lightsEnabled: true,
};

function parseStoredConfig(raw: string | null): BoardBackgroundConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<BoardBackgroundConfig> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const validPattern = BOARD_BACKGROUND_PATTERNS.some((p) => p.id === parsed.patternId);
    const validTexture = BOARD_PATTERN_TEXTURES.some((t) => t.id === parsed.texture);
    const validMood = BOARD_BACKGROUND_MOODS.some((m) => m.id === parsed.moodId);
    if (!validPattern || !validTexture || !validMood || typeof parsed.enabled !== 'boolean') {
      return null;
    }
    return {
      enabled: parsed.enabled,
      patternId: parsed.patternId!,
      texture: parsed.texture!,
      moodId: parsed.moodId!,
      lightsEnabled: typeof parsed.lightsEnabled === 'boolean' ? parsed.lightsEnabled : true,
    };
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeBackgroundService {
  private readonly initialStoredProject = this.readStorage(PROJECT_BG_STORAGE_KEY);

  readonly projectBackground = signal<BoardBackgroundConfig>(
    this.initialStoredProject ?? DEFAULT_PROJECT_BACKGROUND,
  );
  readonly hasCustomProjectBackground = signal<boolean>(this.initialStoredProject !== null);
  readonly projectModalOpen = signal<boolean>(false);

  private readonly boardOverrides = signal<Record<string, BoardBackgroundConfig>>({});
  private readonly boardCleared = signal<Record<string, boolean>>({});

  readonly activeProjectPattern = computed(() =>
    getBoardBackgroundPattern(this.projectBackground().patternId),
  );
  readonly isProjectBackgroundActive = computed(() =>
    isBoardBackgroundActive(this.projectBackground()),
  );

  getBoardBackground(
    board: Pick<TaskBoardView, 'id' | 'slug' | 'keyPrefix' | 'towerElement'>,
  ): BoardBackgroundConfig {
    const override = this.boardOverrides()[board.id];
    if (override) return override;

    if (!this.boardCleared()[board.id]) {
      const stored = this.readStorage(`${BOARD_BG_STORAGE_PREFIX}${board.id}`);
      if (stored) return stored;
    }

    if (this.hasCustomProjectBackground()) {
      return this.projectBackground();
    }

    return resolveDefaultBoardBackground(board);
  }

  hasBoardOverride(boardId: string): boolean {
    if (this.boardOverrides()[boardId]) return true;
    if (this.boardCleared()[boardId]) return false;
    return this.readStorage(`${BOARD_BG_STORAGE_PREFIX}${boardId}`) !== null;
  }

  setProjectBackground(config: BoardBackgroundConfig): void {
    this.projectBackground.set(config);
    this.hasCustomProjectBackground.set(true);
    this.writeStorage(PROJECT_BG_STORAGE_KEY, config);
  }

  toggleProjectBackground(): void {
    const current = this.projectBackground();
    if (isBoardBackgroundActive(current)) {
      this.setProjectBackground({ ...current, enabled: false });
      return;
    }
    const nextPattern = current.patternId === 'NONE' ? 'COZY_VALLEY' : current.patternId;
    const preset = getBoardBackgroundPattern(nextPattern);
    this.setProjectBackground({
      ...current,
      enabled: true,
      patternId: nextPattern,
      texture: current.texture === 'none' ? preset.defaultTexture : current.texture,
    });
  }

  resetProjectBackground(): void {
    this.removeStorage(PROJECT_BG_STORAGE_KEY);
    this.hasCustomProjectBackground.set(false);
    this.projectBackground.set({ ...DEFAULT_PROJECT_BACKGROUND });
  }

  setBoardBackground(boardId: string, config: BoardBackgroundConfig): void {
    this.boardCleared.update((prev) => {
      if (!prev[boardId]) return prev;
      const next = { ...prev };
      delete next[boardId];
      return next;
    });
    this.boardOverrides.update((prev) => ({ ...prev, [boardId]: config }));
    this.writeStorage(`${BOARD_BG_STORAGE_PREFIX}${boardId}`, config);
  }

  resetBoardBackground(boardId: string): void {
    this.removeStorage(`${BOARD_BG_STORAGE_PREFIX}${boardId}`);
    this.boardOverrides.update((prev) => {
      const next = { ...prev };
      delete next[boardId];
      return next;
    });
    this.boardCleared.update((prev) => ({ ...prev, [boardId]: true }));
  }

  private readStorage(key: string): BoardBackgroundConfig | null {
    if (typeof window === 'undefined') return null;
    try {
      return parseStoredConfig(window.localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, config: BoardBackgroundConfig): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, JSON.stringify(config));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  private removeStorage(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}
