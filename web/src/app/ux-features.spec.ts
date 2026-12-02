import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { TaskBoardView, TaskDetailView, TaskTrackerAccountView, TaskView } from '@lemon/tasks-sdk';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { BOARD_BG_STORAGE_PREFIX, PROJECT_BG_STORAGE_KEY } from './services/theme-background.service';

const MOCK_BOARD: TaskBoardView = {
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
  tasksCount: 2,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const MOCK_ACCOUNTS: TaskTrackerAccountView[] = [
  {
    id: 'acc-task-alexey',
    handle: 'alexey_bathrobe',
    displayName: 'Алексей (в халате)',
    actorId: 'actor-alexey',
    profileId: null,
    towerElement: 'FIRE',
    avatarIcon: 'alexey',
    avatarImageUrl: null,
    roleLabel: 'Мастер',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-alexey',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'acc-task-zeus',
    handle: 'zeus_thunder',
    displayName: 'Зевс',
    actorId: 'actor-zeus',
    profileId: null,
    towerElement: 'EARTH',
    avatarIcon: 'zeus',
    avatarImageUrl: null,
    roleLabel: 'Владыка Олимпа',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-zeus',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const MOCK_TASK_2: TaskView = {
  id: 'task-lt-2',
  boardId: 'board-lemon-stack',
  key: 'LT-2',
  title: 'Связать аккаунты героев (/party/heroes) с дневником задач и очень длинным заголовком',
  description: 'Linked target',
  status: 'TODO',
  priority: 'MEDIUM',
  taskKind: 'STORY',
  reporterAccountId: 'acc-task-alexey',
  performers: [],
  todoItems: [],
  tags: [],
  mediaAttachments: [],
  links: [],
  commentsCount: 0,
  lemonCoreFlowId: null,
  lemonCoreFlowType: null,
  lemonCoreFlowStatus: null,
  seasonsNoteId: null,
  seasonsFeedSlug: null,
  timelineBoardId: null,
  timelineNoteId: null,
  towerElement: null,
  dueDate: null,
  position: 10,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  completedAt: null,
};

const MOCK_TASK_1: TaskView = {
  id: 'task-lt-1',
  boardId: 'board-lemon-stack',
  key: 'LT-1',
  title: 'Card With Checklist And Comments',
  description: 'Full description',
  status: 'TODO',
  priority: 'HIGH',
  taskKind: 'TASK',
  reporterAccountId: 'acc-task-alexey',
  performers: [
    {
      accountId: 'acc-task-alexey',
      actorId: 'actor-alexey',
      handle: 'alexey_bathrobe',
      displayName: 'Алексей (в халате)',
      avatarIcon: 'alexey',
      avatarImageUrl: null,
      towerElement: 'FIRE',
      role: 'LEAD',
      assignedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  todoItems: [{ id: 'todo-1', title: 'Check cursor consistency', completed: false }],
  tags: ['ux'],
  mediaAttachments: [],
  links: [
    {
      id: 'link-1',
      sourceTaskId: 'task-lt-1',
      targetTaskId: 'task-lt-2',
      linkType: 'RELATES_TO',
      direction: 'OUTGOING',
      note: null,
      peerTask: {
        id: 'task-lt-2',
        boardId: 'board-lemon-stack',
        key: 'LT-2',
        title: MOCK_TASK_2.title,
        status: 'TODO',
        priority: 'MEDIUM',
      },
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  commentsCount: 1,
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
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  completedAt: null,
};

const MOCK_TASK_1_DETAIL: TaskDetailView = {
  ...MOCK_TASK_1,
  comments: [
    {
      id: 'cmt-1',
      taskId: 'task-lt-1',
      parentCommentId: null,
      authorAccountId: 'acc-task-zeus',
      authorActorId: 'actor-zeus',
      authorName: 'Зевс',
      authorAvatar: 'zeus',
      body: 'Комментарий загружен в попапе!',
      mediaAttachments: [],
      likesCount: 2,
      likedByAccountIds: [],
      isPinned: false,
      isEdited: false,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  commentThreads: [],
};

describe('Lemon Tasks UX Improvements (DnD cursor, Popups, Routed Modal, Tasklists, Performers, Project Themes)', () => {
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    window.localStorage.removeItem(PROJECT_BG_STORAGE_KEY);
    window.localStorage.removeItem(`${BOARD_BG_STORAGE_PREFIX}board-lemon-stack`);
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
    window.localStorage.removeItem(PROJECT_BG_STORAGE_KEY);
    window.localStorage.removeItem(`${BOARD_BG_STORAGE_PREFIX}board-lemon-stack`);
  });

  function flushMatch(url: string, body: any): void {
    for (const req of httpMock.match(url)) {
      req.flush(body);
    }
  }

  it('uses a single uniform pointer cursor on cards with todolists and loads comments/links popups on click', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const firstCard = rootEl.querySelector('lemon-task-card article') as HTMLElement;
    const todoCheckbox = firstCard.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(firstCard.className).toContain('cursor-pointer');
    expect(firstCard.className).not.toContain('cursor-grab ');
    expect(todoCheckbox.className).toContain('cursor-pointer');

    // Clicking comments badge opens popup, fetches task detail, and renders comments
    const commentsBtn = firstCard.querySelector('[data-test-id="task-card-comments-btn"]') as HTMLButtonElement;
    expect(commentsBtn).toBeTruthy();
    commentsBtn.click();
    fixture.detectChanges();

    const detailReq = httpMock.expectOne('/api/tasks/task-lt-1');
    detailReq.flush(MOCK_TASK_1_DETAIL);
    await fixture.whenStable();
    fixture.detectChanges();

    const popup = rootEl.querySelector('[data-test-id="task-quick-popup"]') as HTMLDialogElement;
    expect(popup).toBeTruthy();
    expect(popup.getAttribute('popover')).toBe('auto');
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(popup.matches(':popover-open')).toBeTrue();
    }
    const headerKeyBadge = popup.querySelector('header span.font-mono') as HTMLElement;
    expect(headerKeyBadge).toBeTruthy();
    expect(headerKeyBadge.className).toContain('shrink-0');
    expect(headerKeyBadge.className).toContain('whitespace-nowrap');
    expect(getComputedStyle(headerKeyBadge).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(headerKeyBadge).flexShrink).toBe('0');
    expect(router.url).toBe('/boards/lemon-stack');
    expect(popup.textContent).toContain('Комментарий загружен в попапе!');

    // Switch to linked tasks tab in popup
    const linksTab = popup.querySelector('[data-test-id="quick-popup-tab-links"]') as HTMLButtonElement;
    linksTab.click();
    fixture.detectChanges();
    expect(popup.textContent).toContain('LT-2');

    // Clicking 💬 0 on second card opens its comments popover anchored to that badge
    const cards = Array.from(rootEl.querySelectorAll('lemon-task-card article')) as HTMLElement[];
    const secondCommentsBtn = cards[1].querySelector(
      '[data-test-id="task-card-comments-btn"]',
    ) as HTMLButtonElement;
    expect(secondCommentsBtn.textContent).toContain('0');
    secondCommentsBtn.click();
    fixture.detectChanges();

    const detailReq2 = httpMock.expectOne('/api/tasks/task-lt-2');
    detailReq2.flush({ ...MOCK_TASK_2, comments: [], commentThreads: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    const popup2 = rootEl.querySelector('[data-test-id="task-quick-popup"]') as HTMLDialogElement;
    expect(popup2.textContent).toContain('LT-2');
    expect(popup2.textContent).toContain('Пока нет комментариев');

    fixture.destroy();
  });

  it('opens direct /tasks/:taskId link in modal first and loads the board workspace in the background', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/tasks/LT-1');
    fixture.detectChanges();

    // Task detail request is issued immediately without waiting for board workspace
    const taskReq = httpMock.expectOne('/api/tasks/LT-1');
    await fixture.whenStable();
    fixture.detectChanges();
    const modalBeforeBoard = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-test-id="task-detail-modal"]',
    ) as HTMLDialogElement;
    expect(modalBeforeBoard).toBeTruthy();

    taskReq.flush(MOCK_TASK_1_DETAIL);
    await fixture.whenStable();
    fixture.detectChanges();

    // Modal renders full task immediately
    expect(modalBeforeBoard.textContent).toContain('Card With Checklist And Comments');
    expect(modalBeforeBoard.textContent).toContain('Комментарий загружен в попапе!');

    // Flush background directory + board requests
    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/board-lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    // Board is now mounted behind the modal
    expect((fixture.nativeElement as HTMLElement).querySelector('lemon-tasks-board')).toBeTruthy();

    fixture.destroy();
  });

  it('opens task modal from board with saved route, supports 1-click hero assignment, and keeps linked task select inside container', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const firstCard = rootEl.querySelector('lemon-task-card article') as HTMLElement;
    firstCard.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/boards/lemon-stack/tasks/LT-1');
    flushMatch('/api/tasks/LT-1', MOCK_TASK_1_DETAIL);
    await fixture.whenStable();
    fixture.detectChanges();

    const modal = rootEl.querySelector('[data-test-id="task-detail-modal"]') as HTMLDialogElement;
    expect(modal).toBeTruthy();

    // 1-click performer assignment via searchable select (no redundant +Герой button)
    const performerSection = modal.querySelector('[data-test-id="task-performers-section"]') as HTMLElement;
    expect(performerSection.textContent).not.toContain('+ Герой');
    const perfTrigger = performerSection.querySelector('lemon-themed-select .ls-trig') as HTMLButtonElement;
    perfTrigger.click();
    fixture.detectChanges();
    TestBed.flushEffects();
    const zeusOption = performerSection.querySelector('.ls-panel .ls-opt') as HTMLButtonElement;
    expect(zeusOption.textContent).toContain('Зевс');
    zeusOption.click();
    fixture.detectChanges();

    const assignReq = httpMock.expectOne('/api/tasks/task-lt-1/performers');
    expect(assignReq.request.method).toBe('POST');
    expect(assignReq.request.body.accountId).toBe('acc-task-zeus');
    assignReq.flush({
      ...MOCK_TASK_1_DETAIL,
      performers: [
        ...MOCK_TASK_1_DETAIL.performers,
        {
          accountId: 'acc-task-zeus',
          actorId: 'actor-zeus',
          handle: 'zeus_thunder',
          displayName: 'Зевс',
          avatarIcon: 'zeus',
          avatarImageUrl: null,
          towerElement: 'EARTH',
          role: 'PERFORMER',
          assignedAt: '2026-12-01T12:00:00.000Z',
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(performerSection.textContent).toContain('Зевс');

    // Linked tasks section select stays within section width (not clipped off edge)
    const linksSection = modal.querySelector('[data-test-id="task-links-section"]') as HTMLElement;
    const linksRect = linksSection.getBoundingClientRect();
    const linkSelectTrigger = linksSection.querySelector('lemon-themed-select .ls-trig') as HTMLElement | null;
    if (linkSelectTrigger) {
      expect(linkSelectTrigger.getBoundingClientRect().right).toBeLessThanOrEqual(linksRect.right + 1);
    }

    fixture.destroy();
  });

  it('adds and configures board tasklists via PATCH /api/boards/:id', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const addTrigger = rootEl.querySelector('[data-test-id="add-column-trigger-btn"]') as HTMLButtonElement;
    addTrigger.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const input = rootEl.querySelector('[data-test-id="add-column-title-input"]') as HTMLInputElement;
    input.value = 'QA Review';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();

    const submitBtn = rootEl.querySelector('[data-test-id="add-column-submit-btn"]') as HTMLButtonElement;
    expect(submitBtn.disabled).toBeFalse();
    submitBtn.click();
    fixture.detectChanges();

    const patchReq = httpMock.expectOne('/api/boards/board-lemon-stack');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.columns.length).toBe(3);
    expect(patchReq.request.body.columns[2].title).toBe('QA Review');
    patchReq.flush({
      ...MOCK_BOARD,
      columns: [
        ...MOCK_BOARD.columns,
        { id: 'QA_REVIEW', title: 'QA Review', color: 'sky', order: 2 },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(rootEl.textContent).toContain('QA Review');
    fixture.destroy();
  });

  it('closes the add-column form on outside click, focus leaving outside, or Escape from any control', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const getTrigger = () =>
      rootEl.querySelector('[data-test-id="add-column-trigger-btn"]') as HTMLButtonElement | null;
    const getInput = () =>
      rootEl.querySelector('[data-test-id="add-column-title-input"]') as HTMLInputElement | null;

    // 1. Open -> clicking a color button inside the form keeps it open -> Escape on that button closes & restores focus
    getTrigger()!.click();
    fixture.detectChanges();
    expect(getInput()).toBeTruthy();

    const colorBtn = rootEl.querySelector('button[aria-label="Изумрудный"]') as HTMLButtonElement;
    expect(colorBtn).toBeTruthy();
    colorBtn.focus();
    colorBtn.click();
    fixture.detectChanges();
    expect(getInput()).toBeTruthy();

    colorBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(getInput()).toBeNull();
    expect(getTrigger()).toBeTruthy();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(getTrigger());

    // 2. Open -> drag starting inside input and releasing outside must NOT close -> outside click DOES close
    getTrigger()!.click();
    fixture.detectChanges();
    const input = getInput()!;
    const outsideColumn = rootEl.querySelector('[data-column-id="TODO"]') as HTMLElement;
    expect(outsideColumn).toBeTruthy();

    input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    outsideColumn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    outsideColumn.click();
    fixture.detectChanges();
    expect(getInput()).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 10));
    outsideColumn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    outsideColumn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    outsideColumn.click();
    fixture.detectChanges();
    expect(getInput()).toBeNull();

    // 3. Open -> document-level Escape (even when focus is not inside the form) closes it
    getTrigger()!.click();
    fixture.detectChanges();
    expect(getInput()).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(getInput()).toBeNull();

    // 4. Open -> focus moving to an external control closes it
    getTrigger()!.click();
    fixture.detectChanges();
    const formEl = getInput()!.closest('form') as HTMLFormElement;
    const externalBtn = rootEl.querySelector('[data-test-id="board-column-settings-btn"]') as HTMLButtonElement;
    formEl.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: externalBtn }));
    fixture.detectChanges();
    expect(getInput()).toBeNull();

    fixture.destroy();
  });

  it('reuses landscape themes across the whole project while preserving individual board theme overrides', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    // Project theme background renders on /boards directory
    expect(rootEl.querySelector('[data-test-id="project-background-layer"]')).toBeTruthy();

    // Open global project theme picker and select Mountain Peaks
    const projectPickerBtn = rootEl.querySelector(
      '[data-test-id="project-patterns-picker-trigger"]',
    ) as HTMLButtonElement;
    projectPickerBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const mountainOpt = rootEl.querySelector(
      '[data-test-id="board-pattern-option-MOUNTAIN_PEAKS"]',
    ) as HTMLButtonElement;
    mountainOpt.click();
    fixture.detectChanges();

    expect(window.localStorage.getItem(PROJECT_BG_STORAGE_KEY)).toContain('MOUNTAIN_PEAKS');
    expect(rootEl.querySelector('[data-board-pattern="MOUNTAIN_PEAKS"]')).toBeTruthy();

    // Navigate to board without individual override -> inherits project theme (MOUNTAIN_PEAKS)
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(rootEl.querySelector('[data-board-pattern="MOUNTAIN_PEAKS"]')).toBeTruthy();

    // Override individual board theme to CYBER_METROPOLIS -> board changes, project stays MOUNTAIN_PEAKS
    const boardPickerBtn = rootEl.querySelector(
      '[data-test-id="board-patterns-picker-trigger"]',
    ) as HTMLButtonElement;
    boardPickerBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const cyberOpt = rootEl.querySelector(
      '[data-test-id="board-pattern-option-CYBER_METROPOLIS"]',
    ) as HTMLButtonElement;
    cyberOpt.click();
    fixture.detectChanges();

    expect(rootEl.querySelector('[data-board-pattern="CYBER_METROPOLIS"]')).toBeTruthy();
    expect(window.localStorage.getItem(PROJECT_BG_STORAGE_KEY)).toContain('MOUNTAIN_PEAKS');
    expect(window.localStorage.getItem(`${BOARD_BG_STORAGE_PREFIX}board-lemon-stack`)).toContain(
      'CYBER_METROPOLIS',
    );

    fixture.destroy();
  });

  it('previews and applies selected theme when creating a new board via CreateBoardModal', async () => {
    window.localStorage.removeItem(`${BOARD_BG_STORAGE_PREFIX}board-pixel-ops`);
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const createBtn = Array.from(rootEl.querySelectorAll('header button')).find((b) =>
      b.textContent?.includes('+ Доска'),
    ) as HTMLButtonElement;
    expect(createBtn).toBeTruthy();
    createBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();

    const modal = rootEl.querySelector('[data-test-id="create-board-modal"]') as HTMLDialogElement;
    expect(modal).toBeTruthy();
    expect(getComputedStyle(modal).maxWidth).toBe('420px');
    expect(modal.getBoundingClientRect().width).toBeLessThanOrEqual(420);

    // Quick swatch updates live mini preview
    const cyberSwatch = modal.querySelector(
      '[data-test-id="create-board-theme-swatch-CYBER_METROPOLIS"]',
    ) as HTMLButtonElement;
    expect(cyberSwatch).toBeTruthy();
    cyberSwatch.click();
    fixture.detectChanges();

    const preview = modal.querySelector('[data-test-id="create-board-theme-preview"]') as HTMLElement;
    expect(preview.querySelector('[data-board-pattern="CYBER_METROPOLIS"]')).toBeTruthy();

    // "..." expands full theme picker and selects Pixel City
    const moreBtn = modal.querySelector('[data-test-id="create-board-more-themes-btn"]') as HTMLButtonElement;
    moreBtn.click();
    fixture.detectChanges();

    const pixelOpt = modal.querySelector(
      '[data-test-id="create-board-theme-option-PIXELART_URBAN"]',
    ) as HTMLButtonElement;
    expect(pixelOpt).toBeTruthy();
    pixelOpt.click();
    fixture.detectChanges();
    expect(preview.querySelector('[data-board-pattern="PIXELART_URBAN"]')).toBeTruthy();

    // Fill title and submit
    const titleInput = modal.querySelector('[data-test-id="create-board-title-input"]') as HTMLInputElement;
    titleInput.value = 'Pixel Ops';
    titleInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const submitBtn = modal.querySelector('[data-test-id="create-board-submit-btn"]') as HTMLButtonElement;
    expect(submitBtn.disabled).toBeFalse();
    submitBtn.click();
    fixture.detectChanges();

    const postReq = httpMock.expectOne('/api/boards');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body.title).toBe('Pixel Ops');
    expect(postReq.request.body.backgroundConfig).toBeUndefined();

    const newBoard: TaskBoardView = {
      ...MOCK_BOARD,
      id: 'board-pixel-ops',
      slug: 'pixel-ops',
      title: 'Pixel Ops',
      keyPrefix: 'PO',
    };
    postReq.flush(newBoard);
    await fixture.whenStable();

    // Flush loadAll + loadBoardWorkspace triggered by createBoard
    flushMatch('/api/boards', [MOCK_BOARD, newBoard]);
    await fixture.whenStable();
    flushMatch('/api/boards/board-lemon-stack', {
      board: MOCK_BOARD,
      tasks: [],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    flushMatch('/api/boards/board-pixel-ops', {
      board: newBoard,
      tasks: [],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.flushEffects();
    await fixture.whenStable();
    fixture.detectChanges();
    flushMatch('/api/boards/pixel-ops', {
      board: newBoard,
      tasks: [],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const savedBg = window.localStorage.getItem(`${BOARD_BG_STORAGE_PREFIX}board-pixel-ops`);
    expect(savedBg).toContain('PIXELART_URBAN');
    expect(rootEl.querySelector('[data-board-pattern="PIXELART_URBAN"]')).toBeTruthy();
    window.localStorage.removeItem(`${BOARD_BG_STORAGE_PREFIX}board-pixel-ops`);
    fixture.destroy();
  });

  it('shows hero profile hovercard when focusing a character avatar on a task card and supports filtering', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const avatarBtn = rootEl.querySelector(
      'lemon-task-card lemon-hero-avatar-stack[data-hero-interactive] .lemon-stack-item-btn',
    ) as HTMLButtonElement;
    expect(avatarBtn).toBeTruthy();

    avatarBtn.focus();
    avatarBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    TestBed.flushEffects();

    const hovercard = rootEl.querySelector('[data-test-id="hero-profile-hovercard"]') as HTMLElement;
    expect(hovercard).toBeTruthy();
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(hovercard.matches(':popover-open')).toBeTrue();
    }
    expect(hovercard.textContent).toContain('Алексей (в халате)');
    expect(hovercard.textContent).toContain('LEAD');
    expect(hovercard.textContent).toContain('FIRE');
    // Must not steal focus away from trigger on focusin (WCAG 3.2.1)
    expect(document.activeElement).toBe(avatarBtn);
    expect(avatarBtn.getAttribute('aria-describedby')).toBe(hovercard.id);

    // Filter button inside profile card filters tasks by that hero
    const filterBtn = hovercard.querySelector('[data-test-id="hero-hovercard-filter-btn"]') as HTMLButtonElement;
    filterBtn.click();
    fixture.detectChanges();
    expect(rootEl.querySelectorAll('lemon-task-card').length).toBe(1);

    fixture.destroy();
  });

  it('shows hero profile hovercard when hovering a checklist character avatar on a task card', async () => {
    const taskWithTodoHero: TaskView = {
      ...MOCK_TASK_1,
      todoItems: [
        {
          id: 'todo-hero-1',
          title: 'Checklist item with assigned hero',
          completed: false,
          assigneeAccountIds: ['acc-task-zeus'],
        },
      ],
    };

    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [taskWithTodoHero, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const todoAvatarBtn = rootEl.querySelector(
      'lemon-task-card ul lemon-hero-avatar-stack[data-hero-interactive] .lemon-stack-item-btn',
    ) as HTMLButtonElement;
    expect(todoAvatarBtn).toBeTruthy();

    todoAvatarBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 180));
    fixture.detectChanges();
    TestBed.flushEffects();

    const hovercard = rootEl.querySelector('[data-test-id="hero-profile-hovercard"]') as HTMLElement;
    expect(hovercard).toBeTruthy();
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(hovercard.matches(':popover-open')).toBeTrue();
    }
    expect(hovercard.textContent).toContain('Зевс');
    expect(hovercard.textContent).toContain('EARTH');
    expect(todoAvatarBtn.getAttribute('aria-describedby')).toBe(hovercard.id);

    fixture.destroy();
  });

  it('optimistically reorders board columns via keyboard DnD and persists via PATCH /api/boards/:id', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/boards/lemon-stack');
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const grip = rootEl.querySelector('[data-column-id="TODO"] [data-test-id="board-column-drag-grip"]') as HTMLButtonElement;
    expect(grip).toBeTruthy();

    grip.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();

    const colsAfterCommit = Array.from(rootEl.querySelectorAll('.lemon-board-column')).map((el) =>
      el.getAttribute('data-column-id'),
    );
    expect(colsAfterCommit).toEqual(['DONE', 'TODO']);

    const patchReq = httpMock.expectOne('/api/boards/board-lemon-stack');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.columns.map((c: any) => c.id)).toEqual(['DONE', 'TODO']);
    expect(patchReq.request.body.columns.map((c: any) => c.order)).toEqual([0, 1]);
    patchReq.flush({
      ...MOCK_BOARD,
      columns: patchReq.request.body.columns,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.destroy();
  });

  it('moves status, key, priority, and taskKind from header to Jira-style collapsible sections beneath comments', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/tasks/LT-1');
    fixture.detectChanges();

    flushMatch('/api/tasks/LT-1', MOCK_TASK_1_DETAIL);
    await fixture.whenStable();
    fixture.detectChanges();

    flushMatch('/api/boards', [MOCK_BOARD]);
    flushMatch('/api/accounts', MOCK_ACCOUNTS);
    await fixture.whenStable();
    flushMatch('/api/boards/board-lemon-stack', {
      board: MOCK_BOARD,
      tasks: [MOCK_TASK_1, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const modal = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-test-id="task-detail-modal"]',
    ) as HTMLDialogElement;
    expect(modal).toBeTruthy();

    // Header no longer contains status/key/priority/kind controls
    const header = modal.querySelector('[data-test-id="task-modal-header"]') as HTMLElement;
    expect(header).toBeTruthy();
    expect(header.querySelector('[data-test-id="task-modal-status-select"]')).toBeNull();
    expect(header.querySelector('[data-test-id="task-modal-priority-select"]')).toBeNull();
    expect(header.querySelector('[data-test-id="task-modal-kind-select"]')).toBeNull();
    expect(header.querySelector('[data-test-id="task-modal-key"]')).toBeNull();

    // Right aside has comments above the Jira sidebar sections
    const aside = modal.querySelector('aside') as HTMLElement;
    const commentsEl = aside.querySelector('lemon-task-comments') as HTMLElement;
    const jiraSidebar = aside.querySelector('[data-test-id="task-jira-sidebar"]') as HTMLElement;
    expect(aside).toBeTruthy();
    expect(commentsEl).toBeTruthy();
    expect(jiraSidebar).toBeTruthy();
    expect(
      commentsEl.compareDocumentPosition(jiraSidebar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Collapsible <details open> sections for Details, People, and Dates (without headings inside <summary>)
    const detailsSection = jiraSidebar.querySelector('[data-test-id="task-section-details"]') as HTMLDetailsElement;
    const peopleSection = jiraSidebar.querySelector('[data-test-id="task-section-people"]') as HTMLDetailsElement;
    const datesSection = jiraSidebar.querySelector('[data-test-id="task-section-dates"]') as HTMLDetailsElement;
    expect(detailsSection.open).toBeTrue();
    expect(peopleSection.open).toBeTrue();
    expect(datesSection.open).toBeTrue();
    for (const sec of [detailsSection, peopleSection, datesSection]) {
      const summary = sec.querySelector('summary') as HTMLElement;
      expect(summary.querySelector('h1,h2,h3,h4,h5,h6')).toBeNull();
    }

    // Details displays key, status, priority, kind, and tags
    expect(detailsSection.querySelector('[data-test-id="task-modal-key"]')?.textContent).toContain('LT-1');
    expect(detailsSection.textContent).toContain('#ux');
    const kindSelect = detailsSection.querySelector('[data-test-id="task-modal-kind-select"]') as HTMLSelectElement;
    expect(kindSelect.value).toBe('TASK');
    kindSelect.value = 'EPIC';
    kindSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const patchReq = httpMock.expectOne('/api/tasks/task-lt-1');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.taskKind).toBe('EPIC');
    patchReq.flush({ ...MOCK_TASK_1_DETAIL, taskKind: 'EPIC' });
    await fixture.whenStable();
    flushMatch('/api/boards/board-lemon-stack', {
      board: MOCK_BOARD,
      tasks: [{ ...MOCK_TASK_1, taskKind: 'EPIC' }, MOCK_TASK_2],
      accounts: MOCK_ACCOUNTS,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    // People displays performers and reporter; Dates displays <time> elements
    expect(peopleSection.textContent).toContain('Алексей (в халате)');
    expect(datesSection.querySelectorAll('time').length).toBeGreaterThanOrEqual(2);

    fixture.destroy();
  });
});
