import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TaskTrackerAccountView, TaskView } from '@lemon/tasks-sdk';
import {
  TaskCardComponent,
  TaskCardHeroInterestEvent,
  TaskCommentsComponent,
  TaskTodoChecklistComponent,
} from '@lemon/tasks-ui';
import {
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  registerRealActorAvatar,
  registerRealActorAvatars,
} from '@lemon/universe-ui';

const MOCK_ACCOUNTS: TaskTrackerAccountView[] = [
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
  {
    id: 'acc-task-yuka',
    handle: 'yuka_earth_mage',
    displayName: 'Юка',
    actorId: 'actor-yuka',
    profileId: null,
    towerElement: 'EARTH',
    avatarIcon: 'yuka',
    avatarImageUrl: null,
    roleLabel: 'Тёмный Маг Земли',
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: 'tasks-diary-actor-yuka',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('Hero Avatars Stack & Interactive Select Integration', () => {
  it('renders stacked hero avatars with overflow badge in HeroAvatarStackComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [HeroAvatarStackComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HeroAvatarStackComponent);
    fixture.componentRef.setInput('maxVisible', 2);
    fixture.componentRef.setInput('heroes', [
      { id: '1', displayName: 'Зевс', avatarIcon: 'zeus', towerElement: 'EARTH' },
      { id: '2', displayName: 'Юка', avatarIcon: 'yuka', towerElement: 'EARTH' },
      { id: '3', displayName: 'Аид', avatarIcon: 'hades', towerElement: 'FIRE' },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('lemon-actor-avatar').length).toBe(2);
    expect(el.querySelector('.lemon-stack-overflow')?.textContent?.trim()).toBe('+1');
    expect(el.querySelector('svg')).toBeTruthy();
    fixture.destroy();
  });

  it('displays stacked hero avatars on TaskCardComponent performers and inline todos', async () => {
    await TestBed.configureTestingModule({
      imports: [TaskCardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TaskCardComponent> = TestBed.createComponent(TaskCardComponent);
    const task: TaskView = {
      id: 't-hero-1',
      boardId: 'board-1',
      key: 'LT-99',
      title: 'Hero Stack Card',
      description: null,
      status: 'TODO',
      priority: 'HIGH',
      taskKind: 'STORY',
      reporterAccountId: 'acc-task-zeus',
      performers: [
        {
          accountId: 'acc-task-zeus',
          actorId: 'actor-zeus',
          handle: 'zeus_thunder',
          displayName: 'Зевс',
          avatarIcon: 'zeus',
          avatarImageUrl: null,
          towerElement: 'EARTH',
          role: 'LEAD',
          assignedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      todoItems: [
        {
          id: 'todo-h1',
          title: 'Checklist item with hero',
          completed: false,
          assigneeAccountIds: ['acc-task-yuka'],
        },
      ],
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
      position: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      completedAt: null,
    };

    fixture.componentRef.setInput('task', task);
    fixture.componentRef.setInput('accounts', MOCK_ACCOUNTS);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const stacks = el.querySelectorAll('lemon-hero-avatar-stack');
    expect(stacks.length).toBe(2);
    expect(el.querySelectorAll('lemon-actor-avatar').length).toBe(2);

    const interestEvents: TaskCardHeroInterestEvent[] = [];
    let blurCount = 0;
    fixture.componentInstance.heroInterested.subscribe((e) => interestEvents.push(e));
    fixture.componentInstance.heroBlur.subscribe(() => blurCount++);

    const todoAvatarBtn = el.querySelector(
      'ul lemon-hero-avatar-stack[data-hero-interactive] .lemon-stack-item-btn',
    ) as HTMLButtonElement;
    expect(todoAvatarBtn).toBeTruthy();

    todoAvatarBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    expect(interestEvents.length).toBe(1);
    expect(interestEvents[0].profile.displayName).toBe('Юка');
    expect(interestEvents[0].anchorEl).toBe(todoAvatarBtn);
    expect(interestEvents[0].immediate).toBeFalse();

    todoAvatarBtn.click();
    expect(interestEvents.length).toBe(2);
    expect(interestEvents[1].immediate).toBeTrue();

    todoAvatarBtn.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
    expect(blurCount).toBe(1);
    fixture.destroy();
  });

  it('toggles hero assignees on individual checklist items in TaskTodoChecklistComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [TaskTodoChecklistComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TaskTodoChecklistComponent);
    fixture.componentRef.setInput('accounts', MOCK_ACCOUNTS);
    fixture.componentRef.setInput('items', [
      { id: 'todo-1', title: 'Assign me', completed: false, assigneeAccountIds: ['acc-task-zeus'] },
    ]);
    fixture.detectChanges();

    const emitted: Array<{ todoId: string; assigneeAccountIds: string[] }> = [];
    fixture.componentInstance.todoAssigneesChanged.subscribe((e) => emitted.push(e));

    const interestEvents: TaskCardHeroInterestEvent[] = [];
    let blurCount = 0;
    fixture.componentInstance.heroInterested.subscribe((e) => interestEvents.push(e));
    fixture.componentInstance.heroBlur.subscribe(() => blurCount++);

    const avatarBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'lemon-hero-avatar-stack[data-hero-interactive] .lemon-stack-item-btn',
    ) as HTMLButtonElement;
    expect(avatarBtn).toBeTruthy();

    avatarBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    expect(interestEvents.length).toBe(1);
    expect(interestEvents[0].profile.displayName).toBe('Зевс');
    expect(interestEvents[0].anchorEl).toBe(avatarBtn);

    avatarBtn.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
    expect(blurCount).toBe(1);

    fixture.componentInstance.toggleTodoHero(
      { id: 'todo-1', title: 'Assign me', completed: false, assigneeAccountIds: ['acc-task-zeus'] },
      'acc-task-yuka',
    );
    expect(emitted).toEqual([
      { todoId: 'todo-1', assigneeAccountIds: ['acc-task-zeus', 'acc-task-yuka'] },
    ]);
    fixture.destroy();
  });

  it('supports searchable hero selection in CloudThemedSelectComponent', async () => {
    await TestBed.configureTestingModule({
      imports: [CloudThemedSelectComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(CloudThemedSelectComponent<string>);
    fixture.componentRef.setInput('searchable', true);
    fixture.componentRef.setInput('options', [
      { value: 'acc-task-zeus', label: 'Зевс', subtitle: 'Владыка Олимпа', avatarIcon: 'zeus' },
      { value: 'acc-task-yuka', label: 'Юка', subtitle: 'Тёмный Маг Земли', avatarIcon: 'yuka' },
    ]);
    fixture.componentRef.setInput('value', 'acc-task-zeus');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain('Зевс');
    trigger.click();
    fixture.detectChanges();

    const search = el.querySelector('input[type="text"]') as HTMLInputElement;
    search.value = 'Юка';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const opts = el.querySelectorAll('[role="option"]');
    expect(opts.length).toBe(1);
    expect(opts[0].textContent).toContain('Юка');
    fixture.destroy();
  });

  it('resolves live registered hero avatar in TaskCommentsComponent even when authorAvatar stores icon key', async () => {
    await TestBed.configureTestingModule({
      imports: [TaskCommentsComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TaskCommentsComponent);
    fixture.componentRef.setInput('comments', [
      {
        id: 'cmt-ansy-1',
        taskId: 't-1',
        parentCommentId: null,
        authorAccountId: 'acc-task-ansy',
        authorActorId: 'actor-ansy',
        authorName: 'Анси (Ansy)',
        authorAvatar: 'ansy',
        body: 'Проверяем аватар',
        mediaAttachments: [],
        likesCount: 0,
        likedByAccountIds: [],
        isPinned: false,
        isEdited: false,
        createdAt: '2026-12-07T00:00:00.000Z',
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('lemon-actor-avatar svg')).toBeTruthy();

    try {
      registerRealActorAvatars([
        { id: 'actor-ansy', avatarIcon: 'ansy', avatarImageUrl: '/api/media/ansy-live/file/full' },
      ]);
      fixture.detectChanges();

      const img = el.querySelector('lemon-actor-avatar img') as HTMLImageElement | null;
      expect(img).toBeTruthy();
      expect(img?.getAttribute('src')).toBe('/api/media/ansy-live/file/full');
    } finally {
      registerRealActorAvatar('actor-ansy', null);
      registerRealActorAvatar('ansy', null);
      fixture.destroy();
    }
  });
});
