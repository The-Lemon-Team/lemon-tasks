import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TaskBoardColumn, TaskBoardView, TaskReorderItem, TaskTodoItem, TaskView } from '@lemon/tasks-sdk';
import { TasksBoardComponent, TaskTodoChecklistComponent } from '@lemon/tasks-ui';
import {
  arrayMove,
  buildInitialDraftContainers,
  CachedContainerRect,
  CachedItemRect,
  computeBoardReorderUpdates,
  computeCrossInsertIndex,
  computeCrossInsertIndexCached,
  computeEdgeScrollVelocity,
  computeIntraInsertIndex,
  findTargetContainer,
  findTargetContainerCached,
} from '../../projects/tasks-ui/src/dnd/board-dnd.utils';

function makeTask(id: string, status: string, position: number): TaskView {
  return {
    id,
    boardId: 'board-1',
    key: id.toUpperCase(),
    title: `Task ${id}`,
    description: null,
    status,
    priority: 'MEDIUM',
    taskKind: 'TASK',
    reporterAccountId: null,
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
    position,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    completedAt: null,
  };
}

function mockEl(rect: { left: number; top: number; width: number; height: number }): HTMLElement {
  return {
    getBoundingClientRect: () => ({
      left: rect.left,
      top: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      width: rect.width,
      height: rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }),
  } as unknown as HTMLElement;
}

describe('Board DnD Utils (lemon-feed port)', () => {
  it('builds initial draft containers and moves items cleanly', () => {
    const tasks = [
      makeTask('t1', 'TODO', 0),
      makeTask('t2', 'TODO', 10),
      makeTask('t3', 'DONE', 0),
    ];
    const draft = buildInitialDraftContainers(
      tasks,
      ['TODO', 'IN_PROGRESS', 'DONE'],
      (t) => t.status,
      (t) => t.id,
    );
    expect(draft).toEqual({
      TODO: ['t1', 't2'],
      IN_PROGRESS: [],
      DONE: ['t3'],
    });
    expect(arrayMove(['t1', 't2', 't3'], 0, 2)).toEqual(['t2', 't3', 't1']);
  });

  it('finds target column using visual center and edge tolerance', () => {
    const containers = new Map<string, HTMLElement>([
      ['TODO', mockEl({ left: 0, top: 0, width: 280, height: 400 })],
      ['DONE', mockEl({ left: 300, top: 0, width: 280, height: 400 })],
    ]);

    expect(findTargetContainer(140, 100, containers, ['TODO', 'DONE'])).toBe('TODO');
    expect(findTargetContainer(440, 200, containers, ['TODO', 'DONE'])).toBe('DONE');
    // Edge tolerance near bottom of DONE column
    expect(findTargetContainer(440, 425, containers, ['TODO', 'DONE'])).toBe('DONE');
  });

  it('applies ±6px hysteresis on cross-column insertion index', () => {
    // Card A at top=0..100, activeHeight=100, gap=10 => baseBoundaryY = 0 + (100+100+10)/2 = 105
    const nodes = new Map<string, HTMLElement>([
      ['a', mockEl({ left: 0, top: 0, width: 260, height: 100 })],
      ['b', mockEl({ left: 0, top: 110, width: 260, height: 100 })],
    ]);

    expect(computeCrossInsertIndex(90, ['a', 'b'], nodes, 100, 10, null)).toBe(0);
    // When prevIdx=0, boundary resists switching to 1 until past 105 + 6 = 111
    expect(computeCrossInsertIndex(108, ['a', 'b'], nodes, 100, 10, 0)).toBe(0);
    expect(computeCrossInsertIndex(113, ['a', 'b'], nodes, 100, 10, 0)).toBe(1);
  });

  it('computes intra-column reorder index with ±6px hysteresis', () => {
    const rects = new Map<string, CachedItemRect>([
      ['a', { id: 'a', top: 0, bottom: 100, height: 100 }],
      ['b', { id: 'b', top: 110, bottom: 210, height: 100 }],
      ['c', { id: 'c', top: 220, bottom: 320, height: 100 }],
    ]);
    // Dragging 'a' down past 'b' midpoint (160)
    expect(computeIntraInsertIndex(170, ['a', 'b', 'c'], 'a', rects, 0, 0)).toBe(1);
    // Dragging 'c' up past 'a' midpoint (50)
    expect(computeIntraInsertIndex(40, ['a', 'b', 'c'], 'c', rects, 0, 2)).toBe(0);
  });

  it('preserves hidden/filtered tasks when computing board reorder updates', () => {
    const columns: TaskBoardColumn[] = [
      { id: 'TODO', title: 'To Do', color: 'sky', order: 0 },
      { id: 'DONE', title: 'Done', color: 'emerald', order: 1 },
    ];
    const allTasks = [
      makeTask('t1', 'TODO', 0),
      makeTask('t2-hidden', 'TODO', 10),
      makeTask('t3', 'DONE', 0),
    ];
    const finalDraft = {
      TODO: [],
      DONE: ['t1', 't3'],
    };
    const updates = computeBoardReorderUpdates(
      finalDraft,
      columns,
      allTasks,
      new Set(['t1', 't3']),
    );
    expect(updates).toEqual([
      { id: 't2-hidden', status: 'TODO', position: 0 },
      { id: 't1', status: 'DONE', position: 0 },
      { id: 't3', status: 'DONE', position: 10 },
    ]);
  });

  it('ignores pointerdown on inline todolist checkboxes while still toggling todos', async () => {
    await TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TasksBoardComponent> = TestBed.createComponent(TasksBoardComponent);
    const board: TaskBoardView = {
      id: 'b1',
      slug: 'b1',
      title: 'Board',
      description: null,
      keyPrefix: 'TST',
      columns: [
        { id: 'TODO', title: 'To Do', color: 'sky', order: 0 },
        { id: 'DONE', title: 'Done', color: 'emerald', order: 1 },
      ],
      towerElement: null,
      seasonsStreamSlug: 's',
      seasonsFeedSlug: 'f',
      defaultFlowId: null,
      timelineBoardId: null,
      tasksCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const task = makeTask('t1', 'TODO', 0);
    task.todoItems = [{ id: 'todo-1', title: 'Inline item', completed: false }];

    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', [task]);
    fixture.detectChanges();

    const toggled: Array<{ taskId: string; todoId: string }> = [];
    fixture.componentInstance.todoToggled.subscribe((ev) => toggled.push(ev));

    const checkbox = (fixture.nativeElement as HTMLElement).querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(checkbox).toBeTruthy();

    checkbox.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 40, clientY: 40 }));
    expect(fixture.componentInstance.dnd.activeId()).toBeNull();
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 40, clientY: 40 }));

    checkbox.click();
    expect(toggled).toEqual([{ taskId: 't1', todoId: 'todo-1' }]);
    fixture.destroy();
  });

  it('reorders TaskTodoChecklistComponent items via TrelloDndController commit', async () => {
    await TestBed.configureTestingModule({
      imports: [TaskTodoChecklistComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TaskTodoChecklistComponent);
    const items: TaskTodoItem[] = [
      { id: 'a', title: 'First', completed: false },
      { id: 'b', title: 'Second', completed: true },
    ];
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const emitted: TaskTodoItem[][] = [];
    fixture.componentInstance.todosReordered.subscribe((list) => emitted.push(list));

    fixture.componentInstance.dnd['config'].onCommit({ todos: ['b', 'a'] }, 'b', 'todos', 'todos', 0);
    expect(emitted.length).toBe(1);
    expect(emitted[0].map((i) => i.id)).toEqual(['b', 'a']);
    fixture.destroy();
  });

  it('prevents closed cross-slot overflow and keeps card widths stable during DnD', async () => {
    await TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TasksBoardComponent> = TestBed.createComponent(TasksBoardComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    hostEl.style.display = 'block';
    hostEl.style.width = '720px';
    hostEl.style.height = '320px';
    document.body.appendChild(hostEl);

    const board: TaskBoardView = {
      id: 'b1',
      slug: 'b1',
      title: 'Board',
      description: null,
      keyPrefix: 'LT',
      columns: [
        { id: 'TODO', title: 'To Do', color: 'sky', order: 0 },
        { id: 'IN_PROGRESS', title: 'In Progress', color: 'amber', order: 1 },
      ],
      towerElement: null,
      seasonsStreamSlug: 's',
      seasonsFeedSlug: 'f',
      defaultFlowId: null,
      timelineBoardId: null,
      tasksCount: 2,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const t1 = makeTask('t1', 'IN_PROGRESS', 0);
    const t2 = makeTask('t2', 'TODO', 0);
    t2.title = 'Связать аккаунты героев (/party/heroes) с дневником задач';

    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', [t1, t2]);
    fixture.detectChanges();

    const dnd = fixture.componentInstance.dnd;
    const todoContainer = dnd['containerNodes'].get('TODO')!;
    const cardEl = hostEl.querySelector('lemon-task-card') as HTMLElement;
    expect(todoContainer).toBeTruthy();
    expect(cardEl).toBeTruthy();
    expect(getComputedStyle(todoContainer).scrollbarGutter).toBe('stable');

    const idleWidth = cardEl.getBoundingClientRect().width;
    expect(todoContainer.scrollHeight).toBeLessThanOrEqual(todoContainer.clientHeight);

    // Simulate dragging a tall card (260px) while hovering TODO at a lower Y offset, then resetting
    dnd.activeId.set(t1.id);
    dnd.activeHeight.set(260);
    dnd.originContainerId.set('IN_PROGRESS');
    dnd.overContainerId.set('TODO');
    dnd.crossSlotY.set(200);
    dnd.crossInsertTarget.set({ containerId: 'TODO', index: 1 });
    fixture.detectChanges();

    const hoveredWidth = cardEl.getBoundingClientRect().width;
    expect(Math.abs(hoveredWidth - idleWidth)).toBeLessThanOrEqual(0.5);

    // Move cross-insert to IN_PROGRESS; TODO is closed and must NOT inherit crossSlotY/activeHeight overflow
    dnd.overContainerId.set('IN_PROGRESS');
    dnd.crossInsertTarget.set({ containerId: 'IN_PROGRESS', index: 0 });
    fixture.detectChanges();

    expect(todoContainer.scrollHeight).toBeLessThanOrEqual(todoContainer.clientHeight);
    expect(Math.abs(cardEl.getBoundingClientRect().width - idleWidth)).toBeLessThanOrEqual(0.5);

    // Resetting drag internals clears activeHeight and crossSlotY
    dnd['resetDragInternals'](false);
    fixture.detectChanges();
    expect(dnd.activeHeight()).toBe(110);
    expect(dnd.crossSlotY()).toBe(0);
    expect(todoContainer.scrollHeight).toBeLessThanOrEqual(todoContainer.clientHeight);

    fixture.destroy();
    hostEl.remove();
  });

  it('computes cached container hit-testing, cross-insert slots, and proximity-scaled auto-scroll velocity without DOM reads', () => {
    const cachedContainers = new Map<string, CachedContainerRect>([
      ['TODO', { id: 'TODO', left: 0, right: 272, top: 0, bottom: 500, width: 272, height: 500, initialScrollTop: 0 }],
      ['DONE', { id: 'DONE', left: 284, right: 556, top: 0, bottom: 500, width: 272, height: 500, initialScrollTop: 0 }],
    ]);
    // With board scrolled 100px right, DONE shifts visually left to 184..456
    expect(findTargetContainerCached(220, 120, cachedContainers, ['TODO', 'DONE'], 100)).toBe('DONE');

    const cachedItems = new Map<string, CachedItemRect>([
      ['a', { id: 'a', top: 0, bottom: 100, height: 100, offsetTop: 0 }],
      ['b', { id: 'b', top: 108, bottom: 208, height: 100, offsetTop: 108 }],
    ]);
    expect(
      computeCrossInsertIndexCached(80, ['a', 'b'], cachedItems, 0, 100, 8, null, cachedContainers.get('DONE')),
    ).toBe(0);
    // Scrolled down by 50px shifts items up by 50px
    expect(
      computeCrossInsertIndexCached(80, ['a', 'b'], cachedItems, 50, 100, 8, null, cachedContainers.get('DONE')),
    ).toBe(1);

    // Auto-scroll velocity is 0 in middle, negative near start, positive near end
    expect(computeEdgeScrollVelocity(250, 0, 500, 60, 500)).toBe(0);
    expect(computeEdgeScrollVelocity(10, 0, 500, 60, 500)).toBeLessThan(0);
    expect(computeEdgeScrollVelocity(490, 0, 500, 60, 500)).toBeGreaterThan(0);
  });

  it('renders Trello-style ghost origin card, highlighted foreign column border, and solid landing slot during cross-column drag', async () => {
    await TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TasksBoardComponent> = TestBed.createComponent(TasksBoardComponent);
    const board: TaskBoardView = {
      id: 'b1',
      slug: 'b1',
      title: 'Board',
      description: null,
      keyPrefix: 'TR',
      columns: [
        { id: 'SRC', title: 'Варгунин', color: 'slate', order: 0 },
        { id: 'DST', title: 'Свои', color: 'sky', order: 1 },
        { id: 'OTHER', title: 'Другое', color: 'emerald', order: 2 },
      ],
      towerElement: null,
      seasonsStreamSlug: 's',
      seasonsFeedSlug: 'f',
      defaultFlowId: null,
      timelineBoardId: null,
      tasksCount: 2,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const t1 = makeTask('t1', 'SRC', 0);
    const t2 = makeTask('t2', 'DST', 0);

    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', [t1, t2]);
    fixture.detectChanges();

    const dnd = fixture.componentInstance.dnd;
    dnd.activeId.set(t1.id);
    dnd.activeItem.set(t1);
    dnd.activeHeight.set(110);
    dnd.originContainerId.set('SRC');
    dnd.overContainerId.set('DST');
    dnd.crossInsertTarget.set({ containerId: 'DST', index: 0 });
    dnd.crossSlotY.set(0);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const columns = Array.from(hostEl.querySelectorAll('.lemon-board-column')) as HTMLElement[];
    // Target column has strong primary border + ring
    expect(columns[1].className).toContain('border-primary');
    expect(columns[1].className).toContain('ring-2');

    // Origin card is rendered as a faded ghost (opacity-40, visible content)
    const originCardArticle = columns[0].querySelector('lemon-task-card article') as HTMLElement;
    expect(originCardArticle.className).toContain('opacity-40');
    expect(originCardArticle.firstElementChild?.className).not.toContain('invisible');

    // Target column landing slot is solid tinted surface (not dashed)
    const landingSlot = columns[1].querySelector('[data-test-id="dnd-cross-landing-slot"]') as HTMLElement;
    expect(landingSlot.className).not.toContain('border-dashed');
    expect(landingSlot.className).toContain('opacity-100');

    // Only origin/hovered columns are active for will-change
    expect(dnd.isColumnActiveOrHovered('SRC')).toBeTrue();
    expect(dnd.isColumnActiveOrHovered('DST')).toBeTrue();
    expect(dnd.isColumnActiveOrHovered('OTHER')).toBeFalse();

    fixture.destroy();
  });
});
