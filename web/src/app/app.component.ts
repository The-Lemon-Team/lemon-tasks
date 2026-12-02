import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import {
  BoardBackgroundConfig,
  BoardBackgroundLayerComponent,
  TasksViewportSelectDirective,
  basicAccountToSelectOption,
} from '@lemon/tasks-ui/core';
import {
  applyThemeToDocument,
  getSystemThemeMode,
  loadThemeState,
  saveThemeState,
  type ThemeMode,
  type ThemePaletteId,
} from '@lemon/themes';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';
import { AccountBindModalComponent } from './components/account-bind-modal/account-bind-modal.component';
import { BoardPatternsModalComponent } from './components/board-patterns-modal/board-patterns-modal.component';
import { CreateBoardModalComponent } from './components/create-board-modal/create-board-modal.component';
import { TasksApiService } from './services/tasks-api.service';
import { ThemeBackgroundService } from './services/theme-background.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    FormsModule,
    RouterOutlet,
    RouterLink,
    CloudThemedSelectComponent,
    TasksViewportSelectDirective,
    BoardBackgroundLayerComponent,
    BoardPatternsModalComponent,
    CreateBoardModalComponent,
    AccountBindModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit, OnDestroy {
  protected readonly api = inject(TasksApiService);
  protected readonly themeBg = inject(ThemeBackgroundService);
  private readonly router = inject(Router);

  readonly themePalette = signal<ThemePaletteId>('atom');
  readonly themeModePref = signal<'system' | ThemeMode>('system');
  readonly heroAccountOptions = computed<CloudSelectOption<string>[]>(() =>
    this.api.accounts().map(basicAccountToSelectOption),
  );
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly isBoardWorkspace = computed(() => {
    const path = this.currentUrl().split('?')[0].split('#')[0];
    return /^\/(boards\/[^/]+(\/tasks\/[^/]+)?|tasks\/[^/]+)$/.test(path);
  });

  ngOnInit(): void {
    this.initTheme();
    void this.api.loadDirectory();
    this.api.connectStream();
  }

  ngOnDestroy(): void {
    this.api.disconnectStream();
  }

  private initTheme(): void {
    const initial = loadThemeState({ defaultPalette: 'atom', respectSystemMode: true });
    this.themePalette.set(initial.palette);
    const storedScheme = typeof window !== 'undefined' ? window.localStorage.getItem('color-scheme') : null;
    const pref: 'system' | ThemeMode = storedScheme === 'light' || storedScheme === 'dark' ? storedScheme : 'system';
    this.themeModePref.set(pref);
    this.applyActiveTheme(initial.palette, pref, false);
  }

  setThemePalette(palette: ThemePaletteId): void {
    this.themePalette.set(palette);
    this.applyActiveTheme(palette, this.themeModePref(), true);
  }

  setThemeMode(pref: 'system' | ThemeMode): void {
    this.themeModePref.set(pref);
    this.applyActiveTheme(this.themePalette(), pref, true);
  }

  private applyActiveTheme(palette: ThemePaletteId, pref: 'system' | ThemeMode, persist: boolean): void {
    const resolved: ThemeMode = pref === 'system' ? getSystemThemeMode() : pref;
    applyThemeToDocument({ palette, mode: resolved });
    if (typeof document !== 'undefined') {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute('content', pref === 'system' ? 'light dark' : resolved);
    }
    if (persist && typeof window !== 'undefined') {
      try {
        if (pref === 'system') window.localStorage.removeItem('color-scheme');
        else window.localStorage.setItem('color-scheme', pref);
        saveThemeState({ palette, mode: resolved });
      } catch {}
    }
  }

  onAccountChanged(accountId: string): void {
    this.api.activeAccountId.set(accountId);
  }

  async handleCreateBoard(payload: Record<string, unknown>): Promise<void> {
    const { backgroundConfig, ...boardPayload } = payload as Record<string, unknown> & {
      backgroundConfig?: BoardBackgroundConfig | null;
    };
    const board = await this.api.createBoard(boardPayload);
    if (backgroundConfig) {
      this.themeBg.setBoardBackground(board.id, backgroundConfig);
    }
    this.api.createBoardModalOpen.set(false);
    this.api.statusMessage.set(`Создана доска «${board.title}» (${board.keyPrefix})`);
    void this.router.navigate(['/boards', board.slug || board.id]);
  }

  async handleBindAccount(payload: Record<string, unknown>): Promise<void> {
    const acc = await this.api.bindAccount(payload);
    this.api.bindAccountModalOpen.set(false);
    this.api.statusMessage.set(`Аккаунт «${acc.displayName}» привязан к трекеру`);
  }
}
