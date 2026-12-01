import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TaskBoardView, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import { TasksApiService } from '../../services/tasks-api.service';
import { BoardsDirectoryComponent } from './boards-directory.component';

function buildAccounts(count: number): TaskTrackerAccountView[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `acc-${idx}`,
    handle: `hero_${idx}`,
    displayName: `Герой ${idx}`,
    actorId: `actor-${idx}`,
    profileId: null,
    towerElement: null,
    avatarIcon: 'alexey',
    avatarImageUrl: null,
    roleLabel: `Роль ${idx}`,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: `tasks-diary-actor-${idx}`,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  }));
}

function buildBoard(id: string, towerElement: string | null = null): TaskBoardView {
  return {
    id,
    slug: id,
    title: `Board ${id}`,
    description: 'Description',
    keyPrefix: 'LT',
    columns: [{ id: 'TODO', title: 'К выполнению', color: 'sky', order: 0 }],
    towerElement,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: `tasks-board-${id}`,
    defaultFlowId: null,
    timelineBoardId: null,
    tasksCount: 0,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
}

describe('BoardsDirectoryComponent (Members Popover)', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardsDirectoryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('opens workspace members in a top-layer popover without changing container size and restores focus on close', async () => {
    const fixture = TestBed.createComponent(BoardsDirectoryComponent);
    fixture.detectChanges();

    for (const req of httpMock.match('/api/boards')) {
      req.flush([buildBoard('core-1', null), buildBoard('tower-1', 'FIRE')]);
    }
    for (const req of httpMock.match('/api/accounts')) {
      req.flush(buildAccounts(24));
    }

    await fixture.whenStable();
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const directoryRoot = hostEl.firstElementChild as HTMLElement;
    const workspaceSection = directoryRoot.querySelector('section:nth-of-type(2) > div') as HTMLElement;
    const boardGrid = workspaceSection.querySelector('.grid') as HTMLElement;
    const triggerBtn = workspaceSection.querySelector('button[aria-controls]') as HTMLButtonElement;
    const popoverId = triggerBtn.getAttribute('aria-controls')!;
    const popoverEl = workspaceSection.querySelector(`#${popoverId}`) as HTMLElement;

    expect(triggerBtn.textContent).toContain('Участники (24)');
    expect(popoverEl.getAttribute('popover')).toBe('auto');

    const rootHeightBefore = directoryRoot.getBoundingClientRect().height;
    const gridTopBefore = boardGrid.getBoundingClientRect().top;

    triggerBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();
    await fixture.whenStable();

    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(popoverEl.matches(':popover-open')).toBeTrue();
    }
    expect(triggerBtn.getAttribute('aria-expanded')).toBe('true');
    expect(popoverEl.textContent).toContain('Герой 0');
    expect(popoverEl.textContent).toContain('Герой 23');

    expect(directoryRoot.getBoundingClientRect().height).toBeCloseTo(rootHeightBefore, 0.5);
    expect(boardGrid.getBoundingClientRect().top).toBeCloseTo(gridTopBefore, 0.5);

    const otherPopover = hostEl.querySelector('#workspace-members-popover-workspace-towers') as HTMLElement;
    expect(otherPopover).not.toBeNull();
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(otherPopover.matches(':popover-open')).toBeFalse();
    }

    const closeBtn = popoverEl.querySelector('button[aria-label="Закрыть список участников"]') as HTMLButtonElement;
    closeBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();
    await fixture.whenStable();

    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(popoverEl.matches(':popover-open')).toBeFalse();
    }
    expect(triggerBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(triggerBtn);

    fixture.destroy();
  });

  it('shows board card and workspace skeletons while loading boards and replaces them once loaded', async () => {
    const fixture = TestBed.createComponent(BoardsDirectoryComponent);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const directoryRoot = hostEl.firstElementChild as HTMLElement;

    expect(directoryRoot.getAttribute('aria-busy')).toBe('true');
    const progressEl = hostEl.querySelector('progress[aria-label="Загрузка досок"]') as HTMLProgressElement;
    expect(progressEl).toBeTruthy();
    expect(progressEl.hasAttribute('value')).toBeFalse();

    const skeletonCards = hostEl.querySelectorAll('[data-test-id="board-card-skeleton"]');
    expect(skeletonCards.length).toBe(7);
    expect(hostEl.querySelector('[data-test-id="boards-count-skeleton"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-test-id="workspace-skeleton"]')).toBeTruthy();
    expect(hostEl.querySelectorAll('app-board-cover-card').length).toBe(0);
    expect(hostEl.textContent).not.toContain('Всего досок: 0');
    expect(hostEl.textContent).not.toContain('Lemon Stack: рабочее пространство');

    for (const req of httpMock.match('/api/boards')) {
      req.flush([buildBoard('core-1', null), buildBoard('tower-1', 'FIRE')]);
    }
    for (const req of httpMock.match('/api/accounts')) {
      req.flush(buildAccounts(2));
    }

    await fixture.whenStable();
    fixture.detectChanges();

    expect(directoryRoot.getAttribute('aria-busy')).toBeNull();
    expect(hostEl.querySelector('progress')).toBeNull();
    expect(hostEl.querySelectorAll('[data-test-id="board-card-skeleton"]').length).toBe(0);
    expect(hostEl.querySelector('[data-test-id="workspace-skeleton"]')).toBeNull();
    expect(hostEl.querySelectorAll('app-board-cover-card').length).toBeGreaterThan(0);
    expect(hostEl.textContent).toContain('Всего досок: 2');

    const recentSection = hostEl.querySelector('[data-test-id="recent-boards-section"]') as HTMLElement;
    const workspacesSection = hostEl.querySelector('[data-test-id="workspaces-section"]') as HTMLElement;
    expect(recentSection.className).toContain('lemon-glass-section');
    expect(recentSection.className).toContain('rounded-2xl');
    expect(workspacesSection.className).toContain('lemon-glass-section');
    expect(workspacesSection.className).toContain('rounded-2xl');
    expect(getComputedStyle(recentSection).backdropFilter).toContain('blur(');

    fixture.destroy();
  });

  it('hides skeletons if loading fails and avoids flashing skeletons when boards are already cached', async () => {
    const fixture = TestBed.createComponent(BoardsDirectoryComponent);
    fixture.detectChanges();

    for (const req of httpMock.match('/api/boards')) {
      req.flush('Server Error', { status: 500, statusText: 'Server Error' });
    }
    for (const req of httpMock.match('/api/accounts')) {
      req.flush([]);
    }

    await fixture.whenStable();
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelectorAll('[data-test-id="board-card-skeleton"]').length).toBe(0);
    expect(hostEl.firstElementChild?.getAttribute('aria-busy')).toBeNull();
    fixture.destroy();

    const api = TestBed.inject(TasksApiService);
    api.boards.set([buildBoard('cached-1', null)]);

    const cachedFixture = TestBed.createComponent(BoardsDirectoryComponent);
    cachedFixture.detectChanges();

    const cachedHost = cachedFixture.nativeElement as HTMLElement;
    expect(cachedHost.querySelectorAll('[data-test-id="board-card-skeleton"]').length).toBe(0);
    expect(cachedHost.querySelectorAll('app-board-cover-card').length).toBeGreaterThan(0);

    for (const req of httpMock.match('/api/boards')) {
      req.flush([buildBoard('cached-1', null)]);
    }
    for (const req of httpMock.match('/api/accounts')) {
      req.flush(buildAccounts(1));
    }
    await cachedFixture.whenStable();
    cachedFixture.destroy();
  });
});
