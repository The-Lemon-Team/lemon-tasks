import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCommentForest } from '@lemon/tasks-sdk';
import { DatabaseService } from '../src/database/database.service';
import { FlowsIntegrationService } from '../src/integrations/flows-integration.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TasksMcpExecutor } from '../src/mcp/tasks-mcp.executor';
import { TasksBusService } from '../src/tasks/tasks-bus.service';
import { TasksService } from '../src/tasks/tasks.service';

function createFixture() {
  const db = new DatabaseService();
  const bus = new TasksBusService();
  const tasks = new TasksService(db, bus);
  const seasons = new SeasonsIntegrationService(tasks, bus);
  const flows = new FlowsIntegrationService(tasks, bus);
  const mcp = new TasksMcpExecutor(tasks, seasons, flows);
  return { tasks, seasons, flows, mcp, bus };
}

test('Boards & Tasks CRUD with hero performers, reactive todos, and links', async () => {
  const { tasks, flows } = createFixture();

  const board = await tasks.createBoard({
    title: 'Design & Clay Sprint',
    keyPrefix: 'DCS',
    description: 'Separated board for UI & Clay prototyping',
  });
  assert.equal(board.keyPrefix, 'DCS');

  const taskA = await tasks.createTask({
    boardId: board.id,
    title: 'Build Hero Diary Panel',
    description: 'Reusable panel for /party/heroes',
    priority: 'HIGH',
    taskKind: 'STORY',
    reporterAccountId: 'acc-task-alexey',
    performers: [
      { actorId: 'actor-berkhoven', role: 'LEAD' },
      { actorId: 'actor-alisa', role: 'REVIEWER' },
    ],
    todoItems: [
      { title: 'Draft API contract', completed: true },
      {
        title: 'Auto-complete on SERVICE_REGISTERED',
        isReactive: true,
        triggerType: 'SERVICE_REGISTERED',
      },
    ],
    tags: ['ui', 'heroes'],
  });
  assert.equal(taskA.key, 'DCS-1');
  assert.equal(taskA.performers.length, 2);

  const taskB = await tasks.createTask({
    boardId: board.id,
    title: 'Attach Media Hub Uploads',
    priority: 'MEDIUM',
  });
  assert.equal(taskB.key, 'DCS-2');

  const link = await tasks.linkTasks(taskA.id, {
    targetTaskId: taskB.id,
    linkType: 'BLOCKS',
    note: 'Diary needs media endpoint ready',
  });
  assert.equal(link.peerTask?.key, 'DCS-2');

  const refreshedA = await tasks.getTask(taskA.id);
  assert.equal(refreshedA.links.length, 1);

  const impulseResult = await flows.triggerImpulse({
    triggerType: 'SERVICE_REGISTERED',
    taskId: taskA.id,
    source: 'test-suite',
  });
  assert.equal(impulseResult.matchedCount, 1);
  const afterImpulse = await tasks.getTask(taskA.id);
  assert.equal(afterImpulse.todoItems[1].completed, true);

  const moved = await tasks.updateTask(taskA.id, { status: 'DONE' });
  assert.equal(moved.status, 'DONE');
  assert.ok(moved.completedAt);

  const delRes = await tasks.deleteTask(taskB.id);
  assert.equal(delRes.deleted, true);
});

test('YouTube-style comments: replies, likes toggle, pin ordering, and cascade delete', async () => {
  const { tasks } = createFixture();

  const c1 = await tasks.addComment('task-lt-2', {
    authorAccountId: 'actor-alisa',
    body: 'First top-level comment',
  });
  const c2 = await tasks.addComment('task-lt-2', {
    authorAccountId: 'actor-berkhoven',
    body: 'Second top-level comment with reply',
  });
  const reply = await tasks.addComment('task-lt-2', {
    authorAccountId: 'actor-ansy',
    parentCommentId: c2.id,
    body: 'Nested reply inside c2',
  });

  await tasks.toggleCommentLike(c1.id, 'actor-berkhoven');
  await tasks.toggleCommentLike(c1.id, 'actor-ansy');
  const liked = await tasks.toggleCommentLike(c1.id, 'actor-ansy');
  assert.equal(liked.likesCount, 1);

  await tasks.updateComment(c2.id, { isPinned: true });
  const detail = await tasks.getTask('task-lt-2');
  const threads = buildCommentForest(detail.comments, 'TOP');
  assert.equal(threads[0].comment.id, c2.id, 'Pinned comment sorts first');
  assert.equal(threads[0].replies[0].comment.id, reply.id);

  await tasks.deleteComment(c2.id);
  const afterDelete = await tasks.getTask('task-lt-2');
  assert.ok(!afterDelete.comments.some((c) => c.id === c2.id || c.id === reply.id));
});

test('Account binding, character diary (/party/heroes), and MCP tool calls', async () => {
  const { tasks, mcp } = createFixture();

  const bound = await tasks.bindAccount({
    handle: 'poseidon_water',
    displayName: 'Посейдон',
    actorId: 'actor-poseidon',
    towerElement: 'WATER',
    roleLabel: 'Эмпат-отражатель',
  });
  assert.equal(bound.actorId, 'actor-poseidon');

  await tasks.assignPerformer('task-lt-2', { actorId: 'actor-poseidon', role: 'PERFORMER' });
  const diary = await tasks.getCharacterDiary('actor-poseidon');
  assert.equal(diary.account.id, bound.id);
  assert.ok(diary.assignedTasks.some((t) => t.key === 'LT-2'));

  const listRes = (await mcp.handleJsonRpc({
    id: 1,
    method: 'tools/call',
    params: { name: 'tasks_list_boards', arguments: {} },
  })) as any;
  assert.ok(Array.isArray(listRes.result.structuredContent));
  assert.ok(listRes.result.structuredContent.length >= 2);
});
