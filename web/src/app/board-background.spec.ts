import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import {
  BoardBackgroundConfig,
  BoardBackgroundLayerComponent,
  isBoardBackgroundActive,
  resolveDefaultBoardBackground,
} from '@lemon/tasks-ui';
import { AppComponent } from './app.component';
import { routes } from './app.routes';

const MOCK_BOARD = {
  id: 'board-lemon-stack',
  slug: 'lemon-stack',
  title: 'Lemon Stack Core Board',
  description: 'Core board',
  keyPrefix: 'LT',
  columns: [
    { id: 'TODO', title: 'К выполнению', color: 'sky', order: 0 },
    { id: 'DONE', title: 'Готово', color: 'emerald', order: 1 },
  ],
  towerElement: null,
  seasonsStreamSlug: 'lemon-tasks',
  seasonsFeedSlug: 'tasks-board-lemon-stack',
  defaultFlowId: null,
  timelineBoardId: 'board-global-day',
  tasksCount: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const MOCK_ACCOUNT = {
  id: 'acc-task-alexey',
  handle: 'alexey_bathrobe',
  displayName: 'Алексей (в халате)',
  actorId: 'actor-alexey',
  profileId: null,
  towerElement: null,
  avatarIcon: 'alexey',
  avatarImageUrl: null,
  roleLabel: 'Мастер',
  seasonsStreamSlug: 'lemon-tasks',
  seasonsFeedSlug: 'tasks-diary-actor-alexey',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('Board Background Patterns Mode', () => {
  beforeEach(() => {
    window.localStorage.removeItem('lemon.tasks.boardBackground.board-lemon-stack');
  });

  afterEach(() => {
    window.localStorage.removeItem('lemon.tasks.boardBackground.board-lemon-stack');
  });

  it('resolves smart default patterns by board theme and checks active state', () => {
    const lemonDefault = resolveDefaultBoardBackground({
      id: 'b1',
      slug: 'lemon-stack',
      keyPrefix: 'LT',
      towerElement: null,
    });
    expect(lemonDefault.enabled).toBeTrue();
    expect(lemonDefault.patternId).toBe('COZY_VALLEY');

    const cyberDefault = resolveDefaultBoardBackground({
      id: 'b2',
      slug: 'vibe-radar',
      keyPrefix: 'VR',
      towerElement: 'air',
    });
    expect(cyberDefault.patternId).toBe('CYBER_METROPOLIS');

    const mountainDefault = resolveDefaultBoardBackground({
      id: 'b3',
      slug: 'earth-ops',
      keyPrefix: 'EO',
      towerElement: 'earth',
    });
    expect(mountainDefault.patternId).toBe('MOUNTAIN_PEAKS');

    expect(
      isBoardBackgroundActive({
        enabled: false,
        patternId: 'COZY_VALLEY',
        texture: 'dots',
        moodId: 'COZY_CHILL',
        lightsEnabled: true,
      }),
    ).toBeFalse();

    expect(
      isBoardBackgroundActive({
        enabled: true,
        patternId: 'NONE',
        texture: 'none',
        moodId: 'THEME_NATIVE',
        lightsEnabled: true,
      }),
    ).toBeFalse();

    expect(
      isBoardBackgroundActive({
        enabled: true,
        patternId: 'GEOMETRIC_GRID',
        texture: 'grid',
        moodId: 'THEME_NATIVE',
        lightsEnabled: false,
      }),
    ).toBeTrue();
  });

  it('renders hills, cities, pixelart crispEdges, and lights in BoardBackgroundLayerComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [BoardBackgroundLayerComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(BoardBackgroundLayerComponent);
    const cityConfig: BoardBackgroundConfig = {
      enabled: true,
      patternId: 'URBAN_MINIMAL',
      texture: 'grid',
      moodId: 'CHRONO_DAYFLOW',
      lightsEnabled: true,
    };
    fixture.componentRef.setInput('config', cityConfig);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('[data-board-pattern="URBAN_MINIMAL"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-test-id="board-background-landscape"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-test-id="board-background-lights"]')).toBeTruthy();

    fixture.componentRef.setInput('config', {
      ...cityConfig,
      patternId: 'PIXELART_URBAN',
      lightsEnabled: false,
    });
    fixture.detectChanges();

    const svg = hostEl.querySelector('[data-test-id="board-background-landscape"] svg');
    expect(svg?.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(hostEl.querySelector('[data-test-id="board-background-lights"]')).toBeNull();
    fixture.destroy();
  });

  it('toggles patterns mode and selects cities/hills inside the board workspace page', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    }).compileComponents();

    const httpMock = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);

    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    for (const req of httpMock.match('/api/boards')) req.flush([MOCK_BOARD]);
    for (const req of httpMock.match('/api/accounts')) req.flush([MOCK_ACCOUNT]);
    await fixture.whenStable();
    for (const req of httpMock.match('/api/boards/lemon-stack')) {
      req.flush({ board: MOCK_BOARD, tasks: [], accounts: [MOCK_ACCOUNT] });
    }
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const toggleBtn = rootEl.querySelector('[data-test-id="board-patterns-toggle"]') as HTMLButtonElement;
    const pickerBtn = rootEl.querySelector('[data-test-id="board-patterns-picker-trigger"]') as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();
    expect(pickerBtn).toBeTruthy();
    expect(rootEl.querySelector('[data-board-pattern="COZY_VALLEY"]')).toBeTruthy();

    const initialRect = toggleBtn.getBoundingClientRect();

    // Toggle patterns mode off
    toggleBtn.click();
    fixture.detectChanges();
    expect(rootEl.querySelector('[data-test-id="board-background-landscape"]')).toBeNull();
    expect(toggleBtn.textContent).toContain('Паттерны: Выкл');

    const offRect = toggleBtn.getBoundingClientRect();
    expect(offRect.width).toBeCloseTo(initialRect.width, 1);
    expect(offRect.height).toBeCloseTo(initialRect.height, 1);

    // Open picker modal and switch to City Skyline (URBAN_MINIMAL)
    pickerBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const cityOption = rootEl.querySelector('[data-test-id="board-pattern-option-URBAN_MINIMAL"]') as HTMLButtonElement;
    expect(cityOption).toBeTruthy();
    cityOption.click();
    fixture.detectChanges();

    const savedRaw = window.localStorage.getItem('lemon.tasks.boardBackground.board-lemon-stack');
    expect(savedRaw).toBeTruthy();
    const saved = JSON.parse(savedRaw!) as BoardBackgroundConfig;
    expect(saved.enabled).toBeTrue();
    expect(saved.patternId).toBe('URBAN_MINIMAL');
    expect(rootEl.querySelector('[data-board-pattern="URBAN_MINIMAL"]')).toBeTruthy();

    httpMock.verify();
    fixture.destroy();
  });
});
