import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TaskBoardColumn, TaskBoardView, TaskReorderItem, TaskTodoItem, TaskView } from '@lemon/tasks-sdk';
import { TasksBoardComponent, TaskTodoChecklistComponent } from '@lemon/tasks-ui';
import {
  arrayMove,
  buildInitialDraftContainers,
  CachedContainerRect,
  CachedItemRect,
  computeBoardReorderUpdates,
  computeColumnReorderUpdates,
  computeCrossInsertIndex,
  computeCrossInsertIndexCached,
  computeEdgeScrollVelocity,
  computeIntraInsertIndex,
  computeIntraInsertIndexHorizontal,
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

  it('scopes grab cursor and drag activation in TaskTodoChecklistComponent to the dedicated handle', async () => {
    await TestBed.configureTestingModule({
      imports: [TaskTodoChecklistComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TaskTodoChecklistComponent);
    const items: TaskTodoItem[] = [
      { id: 'a', title: 'First item', completed: false },
      { id: 'b', title: 'Second item', completed: true },
    ];
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const rootEl = fixture.nativeElement as HTMLElement;
    const rowBox = rootEl.querySelector('.touch-manipulation > div') as HTMLElement;
    const handle = rootEl.querySelector('[data-dnd-handle]') as HTMLElement;
    const label = rootEl.querySelector('label') as HTMLLabelElement;
    const checkbox = rootEl.querySelector('input[type="checkbox"]') as HTMLInputElement;

    expect(rowBox.className).toContain('cursor-default');
    expect(rowBox.className).not.toContain('cursor-grab');
    expect(handle.className).toContain('cursor-grab');
    expect(label.className).toContain('cursor-pointer');
    expect(label.className).not.toContain('flex-1');
    expect(checkbox.className).toContain('cursor-pointer');

    // Dragging from the row padding outside the handle must NOT activate DnD
    rowBox.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 120, clientY: 10 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 120, clientY: 40 }),
    );
    expect(fixture.componentInstance.dnd.activeId()).toBeNull();
    window.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 120, clientY: 40 }),
    );

    // Dragging from the dedicated handle activates DnD
    handle.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 10 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 40 }),
    );
    expect(fixture.componentInstance.dnd.activeId()).toBe('a');
    window.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 40 }),
    );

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

  it('computes horizontal intra-container insert index with ±6px hysteresis and column reorder updates', () => {
    const rects = new Map<string, CachedItemRect>([
      ['c1', { id: 'c1', top: 0, bottom: 300, height: 300, left: 0, right: 272, width: 272 }],
      ['c2', { id: 'c2', top: 0, bottom: 300, height: 300, left: 284, right: 556, width: 272 }],
      ['c3', { id: 'c3', top: 0, bottom: 300, height: 300, left: 568, right: 840, width: 272 }],
    ]);
    // c2 midpoint is 284 + 136 = 420. With prevIdx=0, threshold is 420 + 6 = 426.
    expect(computeIntraInsertIndexHorizontal(423, ['c1', 'c2', 'c3'], 'c1', rects, 0, 0)).toBe(0);
    expect(computeIntraInsertIndexHorizontal(430, ['c1', 'c2', 'c3'], 'c1', rects, 0, 0)).toBe(1);
    // Scrolled horizontally left by 100px shifts c3 midpoint (704) to 604
    expect(computeIntraInsertIndexHorizontal(615, ['c1', 'c2', 'c3'], 'c1', rects, 100, 1)).toBe(2);

    const cols: TaskBoardColumn[] = [
      { id: 'c1', title: 'To Do', color: 'sky', order: 0 },
      { id: 'c2', title: 'Doing', color: 'amber', order: 1 },
      { id: 'c3', title: 'Done', color: 'emerald', order: 2 },
    ];
    expect(computeColumnReorderUpdates(['c2', 'c3', 'c1'], cols)).toEqual([
      { id: 'c2', title: 'Doing', color: 'amber', order: 0 },
      { id: 'c3', title: 'Done', color: 'emerald', order: 1 },
      { id: 'c1', title: 'To Do', color: 'sky', order: 2 },
    ]);
  });

  it('supports Trello-style column pointer DnD by header, ignores card handles and header buttons, and supports keyboard reordering', async () => {
    await TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TasksBoardComponent> = TestBed.createComponent(TasksBoardComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    hostEl.style.display = 'block';
    hostEl.style.width = '960px';
    hostEl.style.height = '420px';
    document.body.appendChild(hostEl);

    const board: TaskBoardView = {
      id: 'b1',
      slug: 'b1',
      title: 'Board',
      description: null,
      keyPrefix: 'LT',
      columns: [
        { id: 'TODO', title: 'В работе', color: 'amber', order: 0 },
        { id: 'REVIEW', title: 'На проверке', color: 'indigo', order: 1 },
        { id: 'DONE', title: 'Готово', color: 'emerald', order: 2 },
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

    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', [task]);
    fixture.detectChanges();

    const reorderedEvents: TaskBoardColumn[][] = [];
    fixture.componentInstance.columnsReordered.subscribe((cols) => reorderedEvents.push(cols));

    // 1. Clicking settings button inside header must NOT start column drag
    const settingsBtn = hostEl.querySelector('[data-test-id="board-column-settings-btn"]') as HTMLButtonElement;
    settingsBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 20, clientY: 20 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 120, clientY: 20 }));
    expect(fixture.componentInstance.columnDnd.activeId()).toBeNull();
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 120, clientY: 20 }));

    // 2. Dragging card's [data-dnd-handle] must NOT start column drag
    const cardHandle = hostEl.querySelector('lemon-task-card [data-dnd-handle]') as HTMLElement;
    expect(cardHandle).toBeTruthy();
    cardHandle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 180, clientY: 100 }));
    expect(fixture.componentInstance.columnDnd.activeId()).toBeNull();
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 180, clientY: 100 }));

    // 3. Dragging column 0 header horizontally past column 1 reorders columns and renders overlay
    const headers = Array.from(hostEl.querySelectorAll('[data-test-id="board-column-drag-handle"]')) as HTMLElement[];
    const col0Rect = hostEl.querySelector('[data-column-id="TODO"]')!.getBoundingClientRect();
    const col1Rect = hostEl.querySelector('[data-column-id="REVIEW"]')!.getBoundingClientRect();
    const startX = col0Rect.left + 80;
    const startY = col0Rect.top + 16;

    headers[0].dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: startX, clientY: startY }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: startX + 20, clientY: startY }),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.columnDnd.activeId()).toBe('TODO');
    expect(hostEl.querySelector('[data-test-id="board-column-drag-overlay"]')).toBeTruthy();

    // Move column 0 past column 1's midpoint
    const movePastCol1X = col1Rect.left + col1Rect.width / 2 + 40;
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: movePastCol1X, clientY: startY }),
    );
    // Flush rAF frame synchronously via controller for deterministic test verification
    fixture.componentInstance.columnDnd['flushDragFrame'](performance.now() + 16);
    fixture.detectChanges();

    expect(fixture.componentInstance.columnDnd.intraInsertIndex()).toBe(1);
    expect(fixture.componentInstance.getColumnShiftX('TODO', 0)).toBeGreaterThan(0);
    expect(fixture.componentInstance.getColumnShiftX('REVIEW', 1)).toBeLessThan(0);

    window.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: movePastCol1X, clientY: startY }),
    );
    fixture.detectChanges();

    expect(reorderedEvents.length).toBe(1);
    expect(reorderedEvents[0].map((c) => c.id)).toEqual(['REVIEW', 'TODO', 'DONE']);
    expect(reorderedEvents[0].map((c) => c.order)).toEqual([0, 1, 2]);

    // 4. Keyboard grab-move-drop on column grip handle (Space -> ArrowRight -> Space)
    const grips = Array.from(hostEl.querySelectorAll('[data-test-id="board-column-drag-grip"]')) as HTMLButtonElement[];
    grips[0].focus();
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.keyboardGrabbedColumnId()).toBe('TODO');
    expect(grips[0].getAttribute('aria-pressed')).toBe('true');

    // Move right once then cancel with Escape -> no emit
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.displayColumns().map((c) => c.id)).toEqual(['REVIEW', 'TODO', 'DONE']);

    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.keyboardGrabbedColumnId()).toBeNull();
    expect(fixture.componentInstance.displayColumns().map((c) => c.id)).toEqual(['TODO', 'REVIEW', 'DONE']);
    expect(reorderedEvents.length).toBe(1);

    // Grab again, move right twice, commit with Enter
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    grips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(reorderedEvents.length).toBe(2);
    expect(reorderedEvents[1].map((c) => c.id)).toEqual(['REVIEW', 'DONE', 'TODO']);

    fixture.destroy();
    hostEl.remove();
  });

  it('activates short/empty columns when dragging a tall card or hovering anywhere in the column lane', () => {
    const cachedContainers = new Map<string, CachedContainerRect>([
      ['TODO', { id: 'TODO', left: 12, right: 268, top: 110, bottom: 410, width: 256, height: 300, initialScrollTop: 0 }],
      ['REVIEW', { id: 'REVIEW', left: 296, right: 552, top: 110, bottom: 186, width: 256, height: 76, initialScrollTop: 0 }],
      ['DONE', { id: 'DONE', left: 580, right: 836, top: 110, bottom: 186, width: 256, height: 76, initialScrollTop: 0 }],
    ]);
    const boardBounds = { left: 0, right: 1000, top: 70, bottom: 700 };

    // Tall 280px card overlapping REVIEW's empty box: top=130, bottom=410, cy=270 (84px below rect.bottom!)
    expect(
      findTargetContainerCached(424, 270, cachedContainers, ['TODO', 'REVIEW', 'DONE'], 0, {
        itemTop: 130,
        itemBottom: 410,
        pointerX: 424,
        pointerY: 165,
        boardBounds,
      }),
    ).toBe('REVIEW');

    // Card dragged horizontally into REVIEW's lower lane inside the board (far below rect.bottom)
    expect(
      findTargetContainerCached(424, 520, cachedContainers, ['TODO', 'REVIEW', 'DONE'], 0, {
        itemTop: 460,
        itemBottom: 580,
        pointerX: 424,
        pointerY: 520,
        boardBounds,
      }),
    ).toBe('REVIEW');

    // Fair gap tie-breaking: cx=285 is closer to REVIEW (left=296, dist=11) than TODO (right=268, dist=17)
    expect(
      findTargetContainerCached(285, 250, cachedContainers, ['TODO', 'REVIEW', 'DONE'], 0, {
        itemTop: 190,
        itemBottom: 310,
        pointerX: 285,
        pointerY: 250,
        boardBounds,
      }),
    ).toBe('REVIEW');

    // Dragging far outside board bounds vertically does not match
    expect(
      findTargetContainerCached(424, 900, cachedContainers, ['TODO', 'REVIEW', 'DONE'], 0, {
        itemTop: 840,
        itemBottom: 960,
        pointerX: 424,
        pointerY: 900,
        boardBounds,
      }),
    ).toBeNull();
  });

  it('activates an empty column in TasksBoardComponent when a tall card overlaps it without dragging to the top', async () => {
    await TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    }).compileComponents();

    const fixture: ComponentFixture<TasksBoardComponent> = TestBed.createComponent(TasksBoardComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    hostEl.style.display = 'block';
    hostEl.style.width = '960px';
    hostEl.style.height = '600px';
    document.body.appendChild(hostEl);

    const board: TaskBoardView = {
      id: 'b1',
      slug: 'b1',
      title: 'Board',
      description: null,
      keyPrefix: 'LT',
      columns: [
        { id: 'TODO', title: 'В работе', color: 'amber', order: 0 },
        { id: 'REVIEW', title: 'На проверке', color: 'indigo', order: 1 },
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
    const tallTask = makeTask('t1', 'TODO', 0);
    tallTask.title = 'Запустить независимый модуль Task Tracker для Lemon Stack';
    tallTask.tags = ['lemon-tasks', 'architecture', 'kanban'];
    tallTask.todoItems = [
      { id: 'td1', title: 'Step 1', completed: true },
      { id: 'td2', title: 'Step 2', completed: true },
      { id: 'td3', title: 'Step 3', completed: false },
      { id: 'td4', title: 'Step 4', completed: false },
    ];

    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', [tallTask]);
    fixture.detectChanges();

    const reordered: Array<{ boardId: string; items: TaskReorderItem[] }> = [];
    fixture.componentInstance.tasksReordered.subscribe((ev) => reordered.push(ev));

    const cardEl = hostEl.querySelector('lemon-task-card') as HTMLElement;
    const cardRect = cardEl.getBoundingClientRect();
    const reviewColEl = hostEl.querySelector('[data-column-id="REVIEW"]') as HTMLElement;
    const reviewRect = reviewColEl.getBoundingClientRect();

    // Grab near top of tall card and move horizontally onto the lower half of the empty REVIEW column
    const startX = cardRect.left + cardRect.width / 2;
    const startY = cardRect.top + 24;
    const targetX = reviewRect.left + reviewRect.width / 2;
    const targetY = reviewRect.bottom - 12;

    cardEl.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        pointerId: 7,
        pointerType: 'mouse',
        clientX: startX,
        clientY: startY,
      }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerId: 7,
        pointerType: 'mouse',
        clientX: startX + 20,
        clientY: startY,
      }),
    );
    fixture.detectChanges();
    expect(fixture.componentInstance.dnd.activeId()).toBe('t1');

    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerId: 7,
        pointerType: 'mouse',
        clientX: targetX,
        clientY: targetY,
      }),
    );
    fixture.componentInstance.dnd['flushDragFrame'](performance.now() + 16);
    fixture.detectChanges();

    expect(fixture.componentInstance.dnd.overContainerId()).toBe('REVIEW');
    expect(fixture.componentInstance.dnd.crossInsertTarget()).toEqual({ containerId: 'REVIEW', index: 0 });
    expect(reviewColEl.className).toContain('border-primary');

    window.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 7,
        pointerType: 'mouse',
        clientX: targetX,
        clientY: targetY,
      }),
    );
    fixture.detectChanges();

    expect(reordered.length).toBe(1);
    expect(reordered[0].items).toEqual([{ id: 't1', status: 'REVIEW', position: 0 }]);

    fixture.destroy();
    hostEl.remove();
  });

  it('supports horizontal board scrolling over tasklists via Shift+wheel, non-overflowing wheel, and overscroll-y-contain', () => {
    const board: TaskBoardView = {
      id: 'board-scroll',
      slug: 'board-scroll',
      title: 'Board Scroll',
      description: null,
      keyPrefix: 'SCR',
      columns: [
        { id: 'TODO', title: 'К выполнению', color: 'sky', order: 0 },
        { id: 'IN_PROGRESS', title: 'В работе', color: 'amber', order: 1 },
        { id: 'IN_REVIEW', title: 'Ревью', color: 'indigo', order: 2 },
        { id: 'DONE', title: 'Готово', color: 'emerald', order: 3 },
      ],
      towerElement: null,
      seasonsStreamSlug: 'lemon-tasks',
      seasonsFeedSlug: 'tasks-board-scroll',
      defaultFlowId: null,
      timelineBoardId: null,
      tasksCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const manyTasks = Array.from({ length: 12 }, (_, i) => makeTask(`t-${i}`, 'TODO', i * 10));

    TestBed.configureTestingModule({
      imports: [TasksBoardComponent],
    });
    const fixture = TestBed.createComponent(TasksBoardComponent);
    fixture.componentRef.setInput('board', board);
    fixture.componentRef.setInput('tasks', manyTasks);
    fixture.componentRef.setInput('accounts', []);

    const hostEl = fixture.nativeElement as HTMLElement;
    hostEl.style.width = '500px';
    hostEl.style.height = '260px';
    hostEl.style.display = 'block';
    document.body.appendChild(hostEl);
    fixture.detectChanges();

    const sectionEl = hostEl.querySelector('section') as HTMLElement;
    const columnScrolls = Array.from(hostEl.querySelectorAll('.lemon-column-scroll')) as HTMLElement[];
    expect(columnScrolls.length).toBe(4);
    expect(columnScrolls[0].className).toContain('overscroll-y-contain');
    expect(columnScrolls[0].className).toContain('overflow-x-hidden');
    expect(columnScrolls[0].className).not.toContain('overscroll-contain');

    // 1) Plain vertical wheel over vertically scrollable column must NOT scroll board horizontally
    const tallCard = columnScrolls[0].querySelector('lemon-task-card') as HTMLElement;
    const verticalWheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 100,
    });
    tallCard.dispatchEvent(verticalWheel);
    expect(verticalWheel.defaultPrevented).toBeFalse();
    expect(sectionEl.scrollLeft).toBe(0);

    // 2) Shift + wheel over vertically scrollable column MUST scroll board horizontally
    const shiftWheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
      shiftKey: true,
    });
    tallCard.dispatchEvent(shiftWheel);
    expect(shiftWheel.defaultPrevented).toBeTrue();
    expect(sectionEl.scrollLeft).toBeGreaterThan(0);

    // 3) Plain vertical wheel over empty/non-scrollable tasklist column MUST scroll board horizontally
    const beforeLeft = sectionEl.scrollLeft;
    const nonScrollableColWheel = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 90,
    });
    columnScrolls[1].dispatchEvent(nonScrollableColWheel);
    expect(nonScrollableColWheel.defaultPrevented).toBeTrue();
    expect(sectionEl.scrollLeft).toBeGreaterThan(beforeLeft);

    fixture.destroy();
    hostEl.remove();
  });
});
