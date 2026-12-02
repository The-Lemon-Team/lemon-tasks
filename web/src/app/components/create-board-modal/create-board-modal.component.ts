import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BOARD_BACKGROUND_MOODS,
  BOARD_BACKGROUND_PATTERNS,
  BOARD_PATTERN_TEXTURES,
  BoardBackgroundConfig,
  BoardBackgroundLayerComponent,
  BoardBackgroundMoodId,
  BoardBackgroundPatternOption,
  BoardPatternId,
  BoardPatternTextureId,
  TasksNativeDialogDirective,
  getBoardBackgroundMood,
  getBoardBackgroundPattern,
} from '@lemon/tasks-ui/core';
import { ThemeBackgroundService } from '../../services/theme-background.service';

interface DraftBoardColumn {
  id: string;
  title: string;
  color: string;
}

const DEFAULT_DRAFT_COLUMNS: DraftBoardColumn[] = [
  { id: 'BACKLOG', title: 'Бэклог', color: 'slate' },
  { id: 'TODO', title: 'К выполнению', color: 'sky' },
  { id: 'IN_PROGRESS', title: 'В работе', color: 'amber' },
  { id: 'IN_REVIEW', title: 'На проверке', color: 'indigo' },
  { id: 'DONE', title: 'Готово', color: 'emerald' },
];

const QUICK_SWATCH_IDS: BoardPatternId[] = [
  'COZY_VALLEY',
  'URBAN_MINIMAL',
  'MOUNTAIN_PEAKS',
  'CYBER_METROPOLIS',
  'COASTAL_HARBOR',
];

@Component({
  selector: 'app-create-board-modal',
  standalone: true,
  imports: [FormsModule, TasksNativeDialogDirective, BoardBackgroundLayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './create-board-modal.component.html',
})
export class CreateBoardModalComponent {
  private readonly themeBg = inject(ThemeBackgroundService);

  readonly closed = output<void>();
  readonly submitted = output<Record<string, unknown>>();

  protected readonly allPatterns = BOARD_BACKGROUND_PATTERNS;
  protected readonly quickPatterns = QUICK_SWATCH_IDS.map((id) => getBoardBackgroundPattern(id));
  protected readonly textures = BOARD_PATTERN_TEXTURES;
  protected readonly moods = BOARD_BACKGROUND_MOODS;

  readonly title = signal<string>('');
  keyPrefix = '';
  description = '';
  timelineBoardId = 'board-global-day';
  towerElement = '';
  newColumnTitle = '';

  readonly columns = signal<DraftBoardColumn[]>(DEFAULT_DRAFT_COLUMNS.map((c) => ({ ...c })));
  readonly showMoreThemes = signal<boolean>(false);
  readonly useProjectTheme = signal<boolean>(false);
  readonly selectedBackground = signal<BoardBackgroundConfig>({
    ...this.themeBg.projectBackground(),
  });

  readonly activePattern = computed(() =>
    getBoardBackgroundPattern(this.selectedBackground().patternId),
  );
  readonly activeMood = computed(() =>
    getBoardBackgroundMood(this.selectedBackground().moodId),
  );

  swatchConfigFor(pattern: BoardBackgroundPatternOption): BoardBackgroundConfig {
    if (pattern.id === 'NONE') {
      return {
        enabled: false,
        patternId: 'NONE',
        texture: 'none',
        moodId: 'THEME_NATIVE',
        lightsEnabled: false,
      };
    }
    return {
      enabled: true,
      patternId: pattern.id,
      texture: pattern.defaultTexture,
      moodId: pattern.defaultMoodId,
      lightsEnabled: true,
    };
  }

  isPatternSelected(patternId: BoardPatternId): boolean {
    const cfg = this.selectedBackground();
    if (patternId === 'NONE') {
      return !cfg.enabled || cfg.patternId === 'NONE';
    }
    return cfg.enabled && cfg.patternId === patternId;
  }

  selectPattern(pattern: BoardBackgroundPatternOption): void {
    this.useProjectTheme.set(false);
    this.selectedBackground.set(this.swatchConfigFor(pattern));
  }

  selectTexture(texture: BoardPatternTextureId): void {
    this.useProjectTheme.set(false);
    this.selectedBackground.update((cur) => ({
      ...cur,
      enabled: texture !== 'none' || cur.patternId !== 'NONE',
      texture,
    }));
  }

  selectMood(moodId: BoardBackgroundMoodId): void {
    this.useProjectTheme.set(false);
    this.selectedBackground.update((cur) => ({
      ...cur,
      enabled: cur.patternId === 'NONE' && cur.texture === 'none' ? true : cur.enabled,
      patternId:
        cur.patternId === 'NONE' && cur.texture === 'none' ? 'COZY_VALLEY' : cur.patternId,
      moodId,
    }));
  }

  toggleLights(): void {
    this.useProjectTheme.set(false);
    this.selectedBackground.update((cur) => ({
      ...cur,
      lightsEnabled: !cur.lightsEnabled,
    }));
  }

  applyProjectTheme(): void {
    this.useProjectTheme.set(true);
    this.selectedBackground.set({ ...this.themeBg.projectBackground() });
  }

  addColumn(): void {
    const clean = this.newColumnTitle.trim();
    if (!clean) return;
    const existing = new Set(this.columns().map((c) => c.id));
    const base =
      clean
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'LIST';
    let id = base;
    let i = 2;
    while (existing.has(id)) id = `${base}_${i++}`;
    this.columns.update((list) => [...list, { id, title: clean, color: 'sky' }]);
    this.newColumnTitle = '';
  }

  removeColumn(index: number): void {
    this.columns.update((list) => (list.length > 1 ? list.filter((_, idx) => idx !== index) : list));
  }

  updateColumnTitle(index: number, title: string): void {
    this.columns.update((list) =>
      list.map((c, idx) => (idx === index ? { ...c, title } : c)),
    );
  }

  close(): void {
    this.reset();
    this.closed.emit();
  }

  submit(): void {
    const cleanTitle = this.title().trim();
    if (!cleanTitle) return;
    const validCols = this.columns()
      .filter((c) => c.title.trim().length > 0)
      .map((c, idx) => ({
        id: c.id,
        title: c.title.trim(),
        color: c.color,
        order: idx,
      }));
    this.submitted.emit({
      title: cleanTitle,
      keyPrefix: this.keyPrefix.trim().toUpperCase() || undefined,
      description: this.description.trim() || undefined,
      timelineBoardId: this.timelineBoardId.trim() || undefined,
      towerElement: this.towerElement.trim().toUpperCase() || undefined,
      columns: validCols.length > 0 ? validCols : undefined,
      backgroundConfig: this.useProjectTheme() ? null : { ...this.selectedBackground() },
    });
    this.reset();
  }

  private reset(): void {
    this.title.set('');
    this.keyPrefix = '';
    this.description = '';
    this.timelineBoardId = 'board-global-day';
    this.towerElement = '';
    this.newColumnTitle = '';
    this.showMoreThemes.set(false);
    this.useProjectTheme.set(false);
    this.selectedBackground.set({ ...this.themeBg.projectBackground() });
    this.columns.set(DEFAULT_DRAFT_COLUMNS.map((c) => ({ ...c })));
  }
}
