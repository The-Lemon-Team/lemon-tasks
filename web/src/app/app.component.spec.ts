import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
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
  tasksCount: 1,
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
};

const MOCK_TASK = {
  id: 'task-lt-1',
  boardId: 'board-lemon-stack',
  key: 'LT-1',
  title: 'Smoke Test Task',
  description: 'Verify routed board todolists and task detail',
  status: 'TODO',
  priority: 'HIGH',
  taskKind: 'TASK',
  reporterAccountId: 'acc-task-alexey',
  performers: [],
  todoItems: [
    { id: 'todo-1', title: 'Checklist Preview Item', completed: false, isReactive: false },
  ],
  tags: ['smoke'],
  mediaAttachments: [],
  links: [],
  commentsCount: 2,
  lemonCoreFlowId: null,
  lemonCoreFlowType: null,
  lemonCoreFlowStatus: null,
  seasonsNoteId: null,
  seasonsFeedSlug: null,
  timelineBoardId: null,
  timelineNoteId: null,
  towerElement: null,
  dueDate: null,
  position: 0,
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
  completedAt: null,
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
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
};

describe('AppComponent (Lemon Tasks Routing)', () => {
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function flushMatch(url: string, body: any): void {
    for (const req of httpMock.match(url)) {
      req.flush(body);
    }
  }

  it('routes across boards directory, concrete board with todolists, and concrete task page', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    fixture.detectChanges();

    const dirEl = fixture.nativeElement as HTMLElement;
    expect(dirEl.textContent).toContain('Недавно просмотренное');
    expect(dirEl.textContent).toContain('Lemon Stack Core Board');

    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK],
      accounts: [MOCK_ACCOUNT],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dirEl.textContent).toContain('LT-1');
    expect(dirEl.textContent).toContain('Checklist Preview Item');

    await router.navigateByUrl('/tasks/LT-1');
    fixture.detectChanges();
    flushMatch('/api/tasks/LT-1', { ...MOCK_TASK, comments: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dirEl.textContent).toContain('Назад к доске');
    expect(dirEl.textContent).toContain('Smoke Test Task');
    fixture.destroy();
  });

  it('renders custom UI host elements as block with vertical spacing below search and media containers', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK],
      accounts: [MOCK_ACCOUNT],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const searchInput = rootEl.querySelector('input[placeholder*="Поиск"]') as HTMLElement | null;
    const searchContainer = searchInput?.parentElement ?? null;
    const boardHost = rootEl.querySelector('lemon-tasks-board') as HTMLElement | null;

    expect(searchContainer).not.toBeNull();
    expect(boardHost).not.toBeNull();
    expect(getComputedStyle(boardHost!).display).toBe('block');
    expect(parseFloat(getComputedStyle(boardHost!).marginTop)).toBeGreaterThanOrEqual(16);
    expect(
      boardHost!.getBoundingClientRect().top - searchContainer!.getBoundingClientRect().bottom,
    ).toBeGreaterThanOrEqual(15);

    await router.navigateByUrl('/tasks/LT-1');
    fixture.detectChanges();
    flushMatch('/api/tasks/LT-1', { ...MOCK_TASK, comments: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    const mediaHeading = Array.from(rootEl.querySelectorAll('h3')).find((el) =>
      el.textContent?.includes('Медиа (Media Hub Neurons)'),
    );
    const mediaSection = mediaHeading?.closest('section') ?? null;
    const commentsHost = rootEl.querySelector('lemon-task-comments') as HTMLElement | null;

    expect(mediaSection).not.toBeNull();
    expect(commentsHost).not.toBeNull();
    expect(getComputedStyle(commentsHost!).display).toBe('block');
    expect(parseFloat(getComputedStyle(commentsHost!).marginTop)).toBeGreaterThanOrEqual(16);
    expect(
      commentsHost!.getBoundingClientRect().top - mediaSection!.getBoundingClientRect().bottom,
    ).toBeGreaterThanOrEqual(15);

    fixture.destroy();
  });

  it('persists Trello board task reorder optimistically via POST /api/boards/:id/tasks/reorder', async () => {
    const secondTask = {
      ...MOCK_TASK,
      id: 'task-lt-2',
      key: 'LT-2',
      title: 'Second Card',
      status: 'TODO',
      position: 10,
      todoItems: [],
    };
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK, secondTask],
      accounts: [MOCK_ACCOUNT],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const api = fixture.componentInstance['api'];
    const reorderPromise = api.reorderTasks(MOCK_BOARD.id, [
      { id: secondTask.id, status: 'TODO', position: 0 },
      { id: MOCK_TASK.id, status: 'DONE', position: 0 },
    ]);

    // Optimistic state is already updated before HTTP response arrives
    expect(api.tasks().find((t) => t.id === MOCK_TASK.id)?.status).toBe('DONE');
    expect(api.tasks().find((t) => t.id === secondTask.id)?.position).toBe(0);

    const req = httpMock.expectOne('/api/boards/board-lemon-stack/tasks/reorder');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.items.length).toBe(2);
    req.flush({ updatedCount: 2 });

    await reorderPromise;
    fixture.destroy();
  });

  it('uses compact directory container on /boards and full-screen Trello board layout on /boards/:boardId', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.isBoardWorkspace()).toBeFalse();
    const rootEl = fixture.nativeElement as HTMLElement;
    const shellOnDirectory = rootEl.firstElementChild as HTMLElement;
    expect(shellOnDirectory.className).toContain('min-h-dvh');

    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK],
      accounts: [MOCK_ACCOUNT],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.isBoardWorkspace()).toBeTrue();
    const shellOnBoard = rootEl.firstElementChild as HTMLElement;
    expect(shellOnBoard.className).toContain('h-dvh');

    const boardHost = rootEl.querySelector('lemon-tasks-board') as HTMLElement | null;
    expect(boardHost).not.toBeNull();
    expect(boardHost!.className).toContain('flex-1');

    const firstColumn = boardHost!.querySelector('section > div') as HTMLElement | null;
    expect(firstColumn).not.toBeNull();
    expect(firstColumn!.className).toContain('w-[272px]');
    expect(firstColumn!.getBoundingClientRect().width).toBeCloseTo(272, 0);

    fixture.destroy();
  });

  it('avoids backdrop-blur on board columns and box-shadow/opacity-churn transitions on task cards', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK],
      accounts: [MOCK_ACCOUNT],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const firstColumn = rootEl.querySelector('lemon-tasks-board section > div') as HTMLElement;
    const cardHost = rootEl.querySelector('lemon-task-card') as HTMLElement;
    const cardArticle = cardHost.querySelector('article') as HTMLElement;

    expect(firstColumn.className).toContain('lemon-board-column');
    expect(firstColumn.className).not.toContain('backdrop-blur');
    expect(getComputedStyle(cardHost).contain).toContain('layout');
    expect(cardArticle.className).not.toContain('hover:shadow-tile-hover');
    expect(cardArticle.className).not.toContain('box-shadow');

    fixture.destroy();
  });

  it('renders aligned custom-styled theme palette and mode selects without native dropdown arrows or text pipe divider', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', [MOCK_ACCOUNT]);
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const switcher = rootEl.querySelector('.lemon-theme-switcher') as HTMLElement | null;
    const paletteSelect = rootEl.querySelector('#lemon-theme-palette') as HTMLSelectElement | null;
    const modeSelect = rootEl.querySelector('#lemon-theme-mode') as HTMLSelectElement | null;
    const divider = switcher?.querySelector('.lemon-theme-switcher-divider') as HTMLElement | null;

    expect(switcher).not.toBeNull();
    expect(paletteSelect).not.toBeNull();
    expect(modeSelect).not.toBeNull();
    expect(divider).not.toBeNull();
    expect(switcher!.textContent).not.toContain('|');

    expect(rootEl.querySelector('label[for="lemon-theme-palette"]')).not.toBeNull();
    expect(rootEl.querySelector('label[for="lemon-theme-mode"]')).not.toBeNull();
    expect(switcher!.querySelectorAll('.lemon-theme-select-chev').length).toBe(2);

    const paletteAppearance = getComputedStyle(paletteSelect!).appearance;
    const modeAppearance = getComputedStyle(modeSelect!).appearance;
    expect(['none', 'base-select']).toContain(paletteAppearance);
    expect(['none', 'base-select']).toContain(modeAppearance);

    const switcherRect = switcher!.getBoundingClientRect();
    const paletteRect = paletteSelect!.getBoundingClientRect();
    const modeRect = modeSelect!.getBoundingClientRect();
    const dividerRect = divider!.getBoundingClientRect();

    expect(paletteRect.height).toBeGreaterThanOrEqual(24);
    expect(modeRect.height).toBeGreaterThanOrEqual(24);
    expect(dividerRect.width).toBeCloseTo(1, 0);

    const switcherCenterY = switcherRect.top + switcherRect.height / 2;
    const paletteCenterY = paletteRect.top + paletteRect.height / 2;
    const modeCenterY = modeRect.top + modeRect.height / 2;
    const dividerCenterY = dividerRect.top + dividerRect.height / 2;
    expect(Math.abs(paletteCenterY - switcherCenterY)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(modeCenterY - switcherCenterY)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(dividerCenterY - switcherCenterY)).toBeLessThanOrEqual(1.5);

    paletteSelect!.value = 'slate';
    paletteSelect!.dispatchEvent(new Event('change'));
    modeSelect!.value = 'dark';
    modeSelect!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe('slate');
    expect(document.documentElement.getAttribute('data-theme-mode')).toBe('dark');

    fixture.destroy();
  });
});
