import test from 'node:test';
import assert from 'node:assert/strict';
import * as http from 'node:http';
import { ACTORS_SEED } from '@lemon/heroes-sdk';
import { buildCommentForest } from '@lemon/tasks-sdk';
import { DatabaseService } from '../src/database/database.service';
import { FlowsIntegrationService } from '../src/integrations/flows-integration.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { TASKS_MCP_TOOLS, TasksMcpExecutor } from '../src/mcp/tasks-mcp.executor';
import { createTasksMcpHttpServer } from '../src/mcp/tasks-mcp.http';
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

test('Atomic Trello board task reordering updates status, position, and completedAt', async () => {
  const { tasks } = createFixture();
  const board = await tasks.createBoard({ title: 'DnD Board', keyPrefix: 'DND' });
  const t1 = await tasks.createTask({ boardId: board.id, title: 'Card 1', status: 'TODO' });
  const t2 = await tasks.createTask({ boardId: board.id, title: 'Card 2', status: 'TODO' });

  const res = await tasks.reorderBoardTasks(board.id, {
    items: [
      { id: t2.id, status: 'TODO', position: 0 },
      { id: t1.id, status: 'DONE', position: 0 },
    ],
  });
  assert.equal(res.updatedCount, 2);

  const ws = await tasks.getBoardWorkspace(board.id);
  const updated1 = ws.tasks.find((t) => t.id === t1.id)!;
  const updated2 = ws.tasks.find((t) => t.id === t2.id)!;
  assert.equal(updated1.status, 'DONE');
  assert.ok(updated1.completedAt);
  assert.equal(updated2.status, 'TODO');
  assert.equal(updated2.position, 0);
});

test('All @lemon/heroes-sdk characters are loaded with avatars and checklist todoItems preserve assigneeAccountIds', async () => {
  const { tasks } = createFixture();
  const accounts = await tasks.listAccounts();
  assert.ok(accounts.length >= 24, `Expected >=24 hero accounts, got ${accounts.length}`);
  assert.ok(accounts.some((a) => a.actorId === 'actor-zeus' && a.avatarIcon === 'zeus'));
  assert.ok(accounts.some((a) => a.actorId === 'actor-yuka' && a.avatarIcon === 'yuka'));
  const alisaSeed = ACTORS_SEED.find((actor) => actor.id === 'actor-alisa');
  assert.ok(alisaSeed?.avatarImageUrl);
  assert.ok(
    accounts.some(
      (a) => a.actorId === 'actor-alisa' && a.avatarImageUrl === alisaSeed.avatarImageUrl,
    ),
  );

  const created = await tasks.createTask({
    boardId: 'board-lemon-stack',
    title: 'Todo Assignees Test',
    todoItems: [
      {
        title: 'Assign stacked heroes to checklist item',
        completed: false,
        assigneeAccountIds: ['acc-task-zeus', 'acc-task-poseidon', 'acc-task-zeus'],
      },
      {
        title: 'Single assignee shorthand',
        completed: false,
        assigneeAccountId: 'acc-task-yuka',
      },
    ],
  });
  assert.deepEqual(created.todoItems[0].assigneeAccountIds, ['acc-task-zeus', 'acc-task-poseidon']);
  assert.deepEqual(created.todoItems[1].assigneeAccountIds, ['acc-task-yuka']);
});

test('Updating board tasklists supports adding, configuring, reordering, and safely migrating tasks from removed lists', async () => {
  const { tasks } = createFixture();
  const board = await tasks.createBoard({
    title: 'Configurable Lists Board',
    keyPrefix: 'CLB',
    columns: [
      { id: 'TODO', title: 'К выполнению', color: 'sky', order: 0 },
      { id: 'QA', title: 'Тестирование', color: 'indigo', order: 1 },
    ],
  });
  const qaTask = await tasks.createTask({
    boardId: board.id,
    title: 'Task in QA',
    status: 'QA',
  });

  const updated = await tasks.updateBoard(board.slug, {
    columns: [
      { id: 'TODO', title: 'В очереди', color: 'amber', order: 0 },
      { id: 'DEPLOY', title: 'Релиз', color: 'emerald', order: 1 },
    ],
  });

  assert.equal(updated.columns.length, 2);
  assert.equal(updated.columns[0].title, 'В очереди');
  assert.equal(updated.columns[0].color, 'amber');
  assert.equal(updated.columns[1].id, 'DEPLOY');

  const ws = await tasks.getBoardWorkspace(board.id);
  const migrated = ws.tasks.find((t) => t.id === qaTask.id)!;
  assert.equal(migrated.status, 'TODO');
});

test('Tower boards are seeded for GENESIS, FIRE, WATER, AIR (WIND), EARTH and SpaceTask migration is idempotent', async () => {
  const { tasks, mcp } = createFixture();

  const allBoards = await tasks.listBoards();
  for (const expectedId of [
    'board-tower-genesis',
    'board-tower-fire',
    'board-tower-water',
    'board-tower-air',
    'board-tower-earth',
  ]) {
    assert.ok(allBoards.some((b) => b.id === expectedId), `Missing board ${expectedId}`);
  }

  const windWs = await tasks.getBoardByTower('WIND');
  assert.equal(windWs.board.id, 'board-tower-air');
  assert.equal(windWs.board.towerElement, 'AIR');
  assert.ok(windWs.tasks.some((t) => t.id === 'bounty-2-lemon-actions-bus'));

  const genesisWs = await tasks.getBoardByTower('GENESIS');
  assert.equal(genesisWs.board.id, 'board-tower-genesis');
  assert.ok(genesisWs.tasks.some((t) => t.id === 'bounty-1-lemon-space-app'));

  const report1 = await tasks.migrateSpaceTasks({
    tasks: [
      {
        id: 'bounty-1-lemon-space-app',
        title: 'Duplicate bounty should skip',
        towerElement: 'GENESIS',
      },
      {
        id: 'bounty-99-water-stream',
        title: 'Build Reactive Water Relay',
        towerElement: 'WATER',
        rewardAmount: 350,
        currency: 'AP',
        status: 'UNDER_REVIEW',
        assigneeActorId: 'actor-berkhoven',
        steps: [
          { stepId: 's1', title: 'Wire Water bus', status: 'DONE', assigneeActorId: 'actor-berkhoven' },
          { stepId: 's2', title: 'Verify with Poseidon', status: 'PENDING', assigneeActorId: 'actor-poseidon' },
        ],
      },
      {
        id: 'bounty-100-earth-clay',
        title: 'Design Earth Clay Showcase',
        towerElement: 'EARTH',
        rewardAmount: 250,
        currency: 'CLAY',
        status: 'OPEN',
        assigneeActorId: 'actor-alisa',
      },
    ],
  });

  assert.equal(report1.tasksScanned, 3);
  assert.equal(report1.tasksMigrated, 2);
  assert.equal(report1.tasksSkipped, 1);

  const waterWs = await tasks.getBoardByTower('WATER');
  const waterTask = waterWs.tasks.find((t) => t.id === 'bounty-99-water-stream')!;
  assert.ok(waterTask);
  assert.equal(waterTask.status, 'IN_REVIEW');
  assert.equal(waterTask.key, 'WTR-1');
  assert.equal(waterTask.todoItems.length, 2);
  assert.equal(waterTask.todoItems[0].completed, true);

  const earthWs = (await mcp.executeTool('tasks_get_tower_board', { towerElement: 'EARTH' })) as any;
  assert.ok(earthWs.tasks.some((t: any) => t.id === 'bounty-100-earth-clay'));

  const report2 = await tasks.migrateSpaceTasks({
    tasks: [
      {
        id: 'bounty-99-water-stream',
        title: 'Build Reactive Water Relay',
        towerElement: 'WATER',
      },
    ],
  });
  assert.equal(report2.tasksMigrated, 0);
  assert.equal(report2.tasksSkipped, 1);
});

test('Hero sync updates existing account avatarImageUrl when Lemon Heroes returns a new avatar URL', async () => {
  const { tasks } = createFixture();
  await tasks.bindAccount({
    id: 'acc-task-ansy',
    handle: 'ansy_biz',
    displayName: 'Анси (Ansy)',
    actorId: 'actor-ansy',
    towerElement: 'FIRE',
    avatarIcon: 'ansy',
    avatarImageUrl: '/api/media/old-ansy/file/full',
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify([
        {
          id: 'actor-ansy',
          handle: 'ansy_biz',
          name: 'Анси (Ansy)',
          avatarIcon: 'ansy',
          avatarImageUrl: '/api/media/new-ansy/file/full',
          tower: 'FIRE',
          title: 'Менеджер Связей',
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;

  try {
    const accounts = await tasks.syncHeroesFromSdk(true);
    const ansy = accounts.find((a) => a.actorId === 'actor-ansy');
    assert.equal(ansy?.avatarImageUrl, '/api/media/new-ansy/file/full');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('TaskTodoItem preserves optional per-todo economy payout metadata (rewards, payoutTxIds, paidAt, economyPoolId)', async () => {
  const { tasks } = createFixture();
  const created = await tasks.createTask({
    boardId: 'board-tower-air',
    title: 'Работы портфолио Юноши + посты в Vibe-Roomer',
    status: 'IN_PROGRESS',
    towerElement: 'AIR',
    todoItems: [
      {
        id: 'todo-colossal-head',
        title: 'Колоссальная голова (Архетипы × Композиция)',
        completed: true,
        rewards: [
          { currency: 'ap', amount: 150 },
          { currency: 'wp', amount: 150 },
        ],
        payoutTxIds: ['tx-ap-1', 'tx-wp-1'],
        paidAt: '2026-12-12T22:00:00.000Z',
        economyPoolId: 'pool-air-dec',
      },
      {
        id: 'todo-character',
        title: 'Персонаж',
        completed: false,
      },
    ],
  });

  const item1 = created.todoItems.find((t) => t.id === 'todo-colossal-head')!;
  assert.ok(item1);
  assert.deepEqual(item1.rewards, [
    { currency: 'AP', amount: 150 },
    { currency: 'WP', amount: 150 },
  ]);
  assert.deepEqual(item1.payoutTxIds, ['tx-ap-1', 'tx-wp-1']);
  assert.equal(item1.paidAt, '2026-12-12T22:00:00.000Z');
  assert.equal(item1.economyPoolId, 'pool-air-dec');

  const item2 = created.todoItems.find((t) => t.id === 'todo-character')!;
  assert.equal(item2.rewards, undefined);
  assert.equal(item2.payoutTxIds, undefined);
});

test('MCP executor handles notifications, ping, protocol negotiation, and full tasks_update_task schema', async () => {
  const { mcp } = createFixture();

  const init2025 = (await mcp.handleJsonRpc({
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26' },
  })) as any;
  assert.equal(init2025.result.protocolVersion, '2025-03-26');

  const notif = await mcp.handleJsonRpc({ method: 'notifications/initialized' });
  assert.equal(notif, null);

  const ping = (await mcp.handleJsonRpc({ id: 2, method: 'ping' })) as any;
  assert.deepEqual(ping.result, {});

  const updateSchema = TASKS_MCP_TOOLS.find((tool) => tool.name === 'tasks_update_task');
  assert.ok(updateSchema?.inputSchema.properties.todoItems);
  assert.ok(updateSchema?.inputSchema.properties.mediaAttachments);
  assert.ok(updateSchema?.inputSchema.properties.taskKind);

  const updated = (await mcp.handleJsonRpc({
    id: 3,
    method: 'tools/call',
    params: {
      name: 'tasks_update_task',
      arguments: {
        taskId: 'task-lt-2',
        todoItems: [{ title: 'Проверить кириллицу в MCP', completed: false }],
      },
    },
  })) as any;
  assert.equal(updated.result.structuredContent.todoItems[0].title, 'Проверить кириллицу в MCP');
});

test('MCP HTTP bridge preserves split multibyte UTF-8 chunks and follows Streamable HTTP status codes', async () => {
  let receivedBody = '';
  const upstream = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      receivedBody = Buffer.concat(chunks).toString('utf8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { echo: JSON.parse(receivedBody).params.text } }));
    });
  });

  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const upstreamPort = (upstream.address() as { port: number }).port;
  const proxy = createTasksMcpHttpServer(`http://127.0.0.1:${upstreamPort}`);
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  const proxyPort = (proxy.address() as { port: number }).port;

  try {
    // Send a Cyrillic payload split right across a 2-byte UTF-8 boundary
    const payload = Buffer.from(
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { text: 'что именно произошло' } }),
      'utf8',
    );
    const cyrillicStart = payload.indexOf(Buffer.from('произошло', 'utf8'));
    const splitPoint = cyrillicStart + 1; // intentionally mid-character

    const responseText = await new Promise<string>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: proxyPort,
          path: '/mcp',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        },
      );
      req.on('error', reject);
      req.write(payload.subarray(0, splitPoint));
      setTimeout(() => {
        req.end(payload.subarray(splitPoint));
      }, 10);
    });

    assert.equal(JSON.parse(responseText).result.echo, 'что именно произошло');
    assert.ok(!receivedBody.includes('\uFFFD'));

    const notifRes = await fetch(`http://127.0.0.1:${proxyPort}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notifRes.status, 202);

    const getRes = await fetch(`http://127.0.0.1:${proxyPort}/mcp`, { method: 'GET' });
    assert.equal(getRes.status, 405);
  } finally {
    proxy.close();
    upstream.close();
  }
});
