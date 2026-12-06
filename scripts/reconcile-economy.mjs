#!/usr/bin/env node
/**
 * Idempotent reconciliation of Lemon Economy SpaceTask bounties into Lemon Tasks cards.
 *
 * What it does (never destructive):
 *  - updates a migrated card status when Economy is ahead, but never moves a card backwards;
 *  - completes checklist items that Economy has already marked DONE (never un-completes local work);
 *  - adds mapped performers that are missing on the card (never removes local performers);
 *  - reports cards where Lemon Tasks is ahead of Economy, and actors without tracker accounts.
 *
 * Emitter actors (`actor-master-ai`, `genesis-emitter`) are intentionally excluded from
 * performers: they issue bounties, they do not execute them.
 *
 * Usage:
 *   node scripts/reconcile-economy.mjs            # dry run, prints the plan
 *   node scripts/reconcile-economy.mjs --apply    # applies the plan, then verifies idempotency
 *
 * Env:
 *   TASKS_API_URL    default http://127.0.0.1:3030/api
 *   ECONOMY_API_URL  default http://127.0.0.1:3020/api
 */
const TASKS_API = (process.env.TASKS_API_URL || 'http://127.0.0.1:3030/api').replace(/\/+$/, '');
const ECONOMY_API = (process.env.ECONOMY_API_URL || 'http://127.0.0.1:3020/api').replace(/\/+$/, '');
const APPLY = process.argv.includes('--apply');

const EMITTER_ACTORS = new Set(['actor-master-ai', 'genesis-emitter']);
const STATUS_RANK = { BACKLOG: 0, TODO: 1, IN_PROGRESS: 2, IN_REVIEW: 3, DONE: 4 };

/** Accounts that exist in Economy/TimeLines but were never seeded into the tracker. */
const EXTRA_ACCOUNTS = [
  {
    id: 'acc-task-okatsiya',
    handle: 'okatsiya',
    displayName: 'Окация',
    actorId: 'actor-okatsiya',
    avatarIcon: 'okatsiya',
    roleLabel: 'IT & AI · онбординг героев и витрины персонажей',
  },
];

async function request(base, path, init) {
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${init?.method || 'GET'} ${path} -> ${response.status}: ${text.slice(0, 500)}`);
  }
  return text ? JSON.parse(text) : null;
}

function mapStatus(raw) {
  const value = String(raw || '').trim().toUpperCase();
  if (value === 'COMPLETED' || value === 'DONE') return 'DONE';
  if (value === 'IN_REVIEW' || value === 'UNDER_REVIEW') return 'IN_REVIEW';
  if (value === 'IN_PROGRESS') return 'IN_PROGRESS';
  if (value === 'BACKLOG') return 'BACKLOG';
  return 'TODO';
}

function bountyIdOf(task) {
  for (const tag of task.tags || []) {
    if (typeof tag === 'string' && tag.startsWith('bounty:')) return tag.slice('bounty:'.length);
  }
  return null;
}

function normalizeTitle(value) {
  return String(value || '').trim().toLowerCase();
}

function numericSuffix(value) {
  const match = /(\d+)\s*$/.exec(String(value || ''));
  return match ? match[1] : null;
}

function matchTodo(todos, step) {
  if (step.stepId) {
    const exact = todos.find((todo) => todo.id === step.stepId);
    if (exact) return exact;
  }
  const suffix = numericSuffix(step.stepId);
  if (suffix) {
    const bySuffix = todos.find((todo) => numericSuffix(todo.id) === suffix);
    if (bySuffix) return bySuffix;
  }
  const title = normalizeTitle(step.title);
  const exactTitle = todos.find((todo) => normalizeTitle(todo.title) === title);
  if (exactTitle) return exactTitle;
  return (
    todos.find((todo) => {
      const todoTitle = normalizeTitle(todo.title);
      return title.length >= 12 && todoTitle.length >= 12 && (todoTitle.includes(title) || title.includes(todoTitle));
    }) || null
  );
}

function addPlan(plan, action) {
  plan.actions.push(action);
}

function buildPlan(sourceTasks, trackerTasks, accounts) {
  const plan = { actions: [], notes: [], missingCards: [] };
  const byBounty = new Map();
  for (const task of trackerTasks) {
    const bountyId = bountyIdOf(task);
    if (bountyId) byBounty.set(bountyId, task);
  }
  const accountsByActor = new Map();
  for (const account of accounts) {
    if (account.actorId) accountsByActor.set(account.actorId.toLowerCase(), account);
  }

  for (const source of sourceTasks) {
    const card = byBounty.get(source.id);
    if (!card) {
      plan.missingCards.push(source.id);
      continue;
    }

    const economyStatus = mapStatus(source.status);
    const cardStatus = String(card.status || '').toUpperCase();

    if (economyStatus === 'DONE' && cardStatus !== 'DONE') {
      addPlan(plan, { kind: 'status', task: card, from: cardStatus, to: 'DONE', reason: 'economy terminal' });
    } else if (cardStatus === 'DONE') {
      if (economyStatus !== 'DONE') {
        plan.notes.push(`${card.key} ${source.id}: Lemon Tasks DONE, Economy ${source.status} (LT ahead)`);
      }
    } else if ((STATUS_RANK[economyStatus] ?? 1) > (STATUS_RANK[cardStatus] ?? 1)) {
      addPlan(plan, {
        kind: 'status',
        task: card,
        from: cardStatus,
        to: economyStatus,
        reason: 'economy ahead',
      });
    } else if ((STATUS_RANK[economyStatus] ?? 1) < (STATUS_RANK[cardStatus] ?? 1)) {
      plan.notes.push(`${card.key} ${source.id}: Lemon Tasks ${cardStatus}, Economy ${source.status} (LT ahead)`);
    }

    const todos = card.todoItems || [];
    const seenTodoIds = new Set();
    for (const step of source.steps || []) {
      if (String(step.status || '').toUpperCase() !== 'DONE') continue;
      const matched = matchTodo(todos, step);
      if (!matched) {
        plan.notes.push(`${card.key} ${source.id}: no checklist item for DONE step '${step.title}'`);
        continue;
      }
      if (seenTodoIds.has(matched.id)) continue;
      seenTodoIds.add(matched.id);
      if (!matched.completed) {
        addPlan(plan, {
          kind: 'todo',
          task: card,
          todoId: matched.id,
          title: matched.title,
          reason: 'economy step DONE',
        });
      }
    }

    const sourceActors = [];
    if (source.assigneeActorId) sourceActors.push(source.assigneeActorId);
    for (const participant of source.participants || []) sourceActors.push(participant);
    const uniqueActors = Array.from(
      new Set(sourceActors.filter(Boolean).map((actor) => actor.toLowerCase())),
    ).filter((actor) => !EMITTER_ACTORS.has(actor));

    for (const actor of uniqueActors) {
      const account = accountsByActor.get(actor);
      if (!account) {
        plan.notes.push(`${card.key} ${source.id}: unmapped actor ${actor}`);
        continue;
      }
      const exists = (card.performers || []).some((performer) => performer.accountId === account.id);
      if (!exists) {
        const role = source.assigneeActorId?.toLowerCase() === actor ? 'LEAD' : 'PERFORMER';
        addPlan(plan, {
          kind: 'performer',
          task: card,
          accountId: account.id,
          actorId: account.actorId,
          role,
          reason: 'economy participant',
        });
      }
    }
  }

  return plan;
}

async function ensureExtraAccounts(accounts) {
  const byActor = new Map();
  for (const account of accounts) {
    if (account.actorId) byActor.set(account.actorId.toLowerCase(), account);
  }
  const result = [...accounts];
  const created = [];
  for (const extra of EXTRA_ACCOUNTS) {
    if (byActor.has(extra.actorId.toLowerCase())) continue;
    if (!APPLY) {
      result.push(extra);
      created.push({ ...extra, pending: true });
      continue;
    }
    const account = await request(TASKS_API, '/accounts/bind', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(extra),
    });
    byActor.set(extra.actorId.toLowerCase(), account);
    result.push(account);
    created.push(account);
  }
  return { accounts: result, created };
}

async function applyPlan(plan) {
  let applied = 0;
  for (const action of plan.actions) {
    if (action.kind === 'status') {
      await request(TASKS_API, `/tasks/${action.task.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: action.to }),
      });
      applied += 1;
      console.log(`  STATUS  ${action.task.key}  ${action.from} -> ${action.to}  (${action.reason})`);
    } else if (action.kind === 'todo') {
      await request(TASKS_API, `/tasks/${action.task.id}/todos/${encodeURIComponent(action.todoId)}/toggle`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ completedBy: 'economy-reconcile' }),
      });
      applied += 1;
      console.log(`  TODO    ${action.task.key}  '${action.title}' -> done  (${action.reason})`);
    } else if (action.kind === 'performer') {
      await request(TASKS_API, `/tasks/${action.task.id}/performers`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ actorId: action.actorId, role: action.role }),
      });
      applied += 1;
      console.log(`  PERFORM ${action.task.key}  +${action.accountId} as ${action.role}  (${action.reason})`);
    }
  }
  return applied;
}

function printPlan(plan, label) {
  console.log(`\n${label}: ${plan.actions.length} action(s), ${plan.notes.length} note(s), ${plan.missingCards.length} missing card(s)`);
  for (const action of plan.actions) {
    if (action.kind === 'status') {
      console.log(`  STATUS  ${action.task.key}  ${action.from} -> ${action.to}  (${action.reason})`);
    } else if (action.kind === 'todo') {
      console.log(`  TODO    ${action.task.key}  '${action.title}' -> done  (${action.reason})`);
    } else if (action.kind === 'performer') {
      console.log(`  PERFORM ${action.task.key}  +${action.accountId} as ${action.role}  (${action.reason})`);
    }
  }
  if (plan.missingCards.length > 0) {
    console.log('  MISSING CARDS:');
    for (const id of plan.missingCards) console.log(`    - ${id}`);
  }
  if (plan.notes.length > 0) {
    console.log('  NOTES:');
    for (const note of plan.notes) console.log(`    - ${note}`);
  }
}

async function main() {
  console.log(`Tasks API:    ${TASKS_API}`);
  console.log(`Economy API:  ${ECONOMY_API}`);
  console.log(`Mode:         ${APPLY ? 'APPLY' : 'DRY RUN'}`);

  const [sourceTasks, trackerTasks, accountsInitial] = await Promise.all([
    request(ECONOMY_API, '/space/tasks'),
    request(TASKS_API, '/tasks'),
    request(TASKS_API, '/accounts'),
  ]);

  const { accounts, created } = await ensureExtraAccounts(accountsInitial);
  if (created.length > 0) {
    console.log(`\nAccounts ensured: ${created.map((account) => account.id).join(', ')}`);
  }

  const plan = buildPlan(sourceTasks, trackerTasks, accounts);
  printPlan(plan, 'Reconciliation plan');

  if (!APPLY) {
    if (plan.actions.length > 0) {
      console.log('\nDry run only. Re-run with --apply to apply these actions.');
    }
    return;
  }

  console.log('\nApplying:');
  const applied = await applyPlan(plan);
  console.log(`\nApplied ${applied} action(s).`);

  const [sourceTasksAfter, trackerTasksAfter, accountsAfter] = await Promise.all([
    request(ECONOMY_API, '/space/tasks'),
    request(TASKS_API, '/tasks'),
    request(TASKS_API, '/accounts'),
  ]);
  const verifyPlan = buildPlan(sourceTasksAfter, trackerTasksAfter, accountsAfter);
  printPlan(verifyPlan, 'Verification after apply');
  if (verifyPlan.actions.length > 0) {
    console.error('\nReconciliation is not idempotent: actions remain after apply.');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`\nReconciliation failed: ${error.message}`);
  process.exitCode = 1;
});
