import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TaskBoardView, TaskTrackerAccountView } from '@lemon/tasks-sdk';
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
});
