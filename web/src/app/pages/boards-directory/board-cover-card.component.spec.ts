import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TaskBoardView } from '@lemon/tasks-sdk';
import { BoardCoverCardComponent } from './board-cover-card.component';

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
  tasksCount: 3,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('BoardCoverCardComponent', () => {
  it('uses a dark opacity overlay on top of the card without hover movement or shadow transitions', async () => {
    await TestBed.configureTestingModule({
      imports: [BoardCoverCardComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(BoardCoverCardComponent);
    fixture.componentRef.setInput('board', MOCK_BOARD);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const linkEl = hostEl.querySelector('a') as HTMLAnchorElement;
    const overlayEl = hostEl.querySelector('[data-test-id="board-cover-card-overlay"]') as HTMLElement;

    expect(linkEl).toBeTruthy();
    expect(linkEl.className).not.toContain('translate-y');
    expect(linkEl.className).not.toContain('hover:shadow-tile-hover');
    expect(linkEl.className).toContain('relative');
    expect(linkEl.className).toContain('transition-colors');

    expect(overlayEl).toBeTruthy();
    expect(overlayEl.className).toContain('inset-0');
    expect(overlayEl.className).toContain('bg-black/20');
    expect(overlayEl.className).toContain('opacity-0');
    expect(overlayEl.className).toContain('group-hover:opacity-100');
    expect(overlayEl.className).toContain('group-focus-visible:opacity-100');
    expect(overlayEl.className).toContain('transition-opacity');

    const overlayStyle = getComputedStyle(overlayEl);
    expect(overlayStyle.position).toBe('absolute');
    expect(overlayStyle.pointerEvents).toBe('none');
    expect(overlayStyle.opacity).toBe('0');

    const coverEl = linkEl.querySelector(':scope > div') as HTMLElement;
    expect(coverEl.getBoundingClientRect().height).toBeLessThanOrEqual(68);
    expect(linkEl.getBoundingClientRect().height).toBeLessThanOrEqual(112);

    fixture.destroy();
  });
});
