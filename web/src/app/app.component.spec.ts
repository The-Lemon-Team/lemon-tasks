import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

describe('AppComponent (Lemon Tasks)', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('renders Lemon Tasks header and loads board workspace', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const boardsReq = httpMock.expectOne('/api/boards');
    boardsReq.flush([
      {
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
      },
    ]);

    await fixture.whenStable();
    const wsReq = httpMock.expectOne('/api/boards/board-lemon-stack');
    wsReq.flush({
      board: {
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
      },
      tasks: [
        {
          id: 'task-lt-1',
          boardId: 'board-lemon-stack',
          key: 'LT-1',
          title: 'Smoke Test Task',
          description: 'Verify Kanban card rendering',
          status: 'TODO',
          priority: 'HIGH',
          taskKind: 'TASK',
          reporterAccountId: 'acc-task-alexey',
          performers: [],
          todoItems: [],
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
        },
      ],
      accounts: [
        {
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
        },
      ],
    });

    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Lemon Tasks');
    expect(compiled.textContent).toContain('LT-1');
    expect(compiled.textContent).toContain('Smoke Test Task');
    fixture.destroy();
  });
});
