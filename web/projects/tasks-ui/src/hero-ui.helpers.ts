import { ACTORS_SEED, ArenaActorCardDto } from '@lemon/heroes-sdk';
import {
  TaskPerformerView,
  TaskTodoItem,
  TaskTrackerAccountView,
} from '@lemon/tasks-sdk';
import {
  CloudSelectOption,
  CloudSelectTone,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';

const HERO_SEED_BY_ID = new Map<string, ArenaActorCardDto>(
  ACTORS_SEED.map((a) => [a.id, a]),
);
const HERO_SEED_BY_HANDLE = new Map<string, ArenaActorCardDto>(
  ACTORS_SEED.map((a) => [a.handle.toLowerCase(), a]),
);

export function findHeroSeed(
  actorId?: string | null,
  handle?: string | null,
): ArenaActorCardDto | undefined {
  if (actorId && HERO_SEED_BY_ID.has(actorId)) {
    return HERO_SEED_BY_ID.get(actorId);
  }
  if (handle && HERO_SEED_BY_HANDLE.has(handle.toLowerCase())) {
    return HERO_SEED_BY_HANDLE.get(handle.toLowerCase());
  }
  return undefined;
}

export function resolveHeroAvatarIcon(
  avatarIcon?: string | null,
  actorId?: string | null,
  handle?: string | null,
): string {
  const clean = avatarIcon?.trim();
  if (clean) return clean;
  const seed = findHeroSeed(actorId, handle);
  if (seed?.avatarIcon) return seed.avatarIcon;
  if (actorId?.startsWith('actor-')) return actorId.slice('actor-'.length);
  return 'alexey';
}

export function resolveHeroImageUrl(
  imageUrl?: string | null,
  actorId?: string | null,
  handle?: string | null,
): string | null {
  const clean = imageUrl?.trim();
  if (clean) return clean;
  return findHeroSeed(actorId, handle)?.avatarImageUrl ?? null;
}

export function towerToTone(tower?: string | null): CloudSelectTone {
  switch (tower?.toUpperCase()) {
    case 'FIRE':
      return 'amber';
    case 'EARTH':
      return 'emerald';
    case 'WATER':
      return 'indigo';
    case 'AIR':
      return 'default';
    case 'GENESIS':
      return 'violet';
    default:
      return 'default';
  }
}

export function performerToStackItem(p: TaskPerformerView): HeroAvatarStackItem {
  return {
    id: p.accountId,
    avatarIcon: resolveHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle),
    imageUrl: resolveHeroImageUrl(p.avatarImageUrl, p.actorId, p.handle),
    displayName: p.displayName,
    subtitle: p.role,
    towerElement: p.towerElement,
  };
}

export function accountToStackItem(acc: TaskTrackerAccountView): HeroAvatarStackItem {
  return {
    id: acc.id,
    avatarIcon: resolveHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle),
    imageUrl: resolveHeroImageUrl(acc.avatarImageUrl, acc.actorId, acc.handle),
    displayName: acc.displayName,
    subtitle: acc.roleLabel || `@${acc.handle}`,
    towerElement: acc.towerElement,
  };
}

export function todoAssigneesToStackItems(
  todo: TaskTodoItem,
  accountsById: ReadonlyMap<string, TaskTrackerAccountView>,
): HeroAvatarStackItem[] {
  const ids = todo.assigneeAccountIds;
  if (!ids || ids.length === 0) return [];
  const result: HeroAvatarStackItem[] = [];
  for (const id of ids) {
    const acc = accountsById.get(id);
    if (acc) {
      result.push(accountToStackItem(acc));
    } else {
      const slug = id.replace(/^acc-task-/, '');
      const seed = findHeroSeed(`actor-${slug}`, slug);
      result.push({
        id,
        avatarIcon: seed?.avatarIcon || slug,
        imageUrl: seed?.avatarImageUrl ?? null,
        displayName: seed?.name || id,
        subtitle: seed?.title ?? null,
        towerElement: seed?.tower ?? null,
      });
    }
  }
  return result;
}

export interface HeroProfileCardData {
  id: string;
  accountId?: string;
  actorId: string | null;
  handle: string;
  displayName: string;
  title: string | null;
  taskRole?: string | null;
  rankLabel: string | null;
  categoryLabel: string | null;
  towerElement: string | null;
  avatarIcon: string;
  avatarImageUrl: string | null;
  quote: string | null;
  engineeringRole: string | null;
  affinities: string[];
  traits: {
    charisma: number;
    analytical: number;
    rebelVersus: number;
  } | null;
}

export interface TaskCardHeroInterestEvent {
  profile: HeroProfileCardData;
  anchorEl: HTMLElement | null;
  immediate?: boolean;
}

/** Resolves full hovercard profile data for an item inside a hero avatar stack. */
export function resolveStackHeroProfile(
  hero: HeroAvatarStackItem,
  accountsById: ReadonlyMap<string, TaskTrackerAccountView>,
  performersByAccountId?: ReadonlyMap<string, TaskPerformerView>,
): HeroProfileCardData {
  const id = hero.id || hero.displayName;
  const performer = hero.id ? (performersByAccountId?.get(hero.id) ?? null) : null;
  const account = hero.id ? (accountsById.get(hero.id) ?? null) : null;
  return resolveHeroProfile({
    id: performer?.accountId ?? id,
    performer,
    account,
    fallbackName: hero.displayName,
    fallbackAvatarIcon: hero.avatarIcon,
    fallbackImageUrl: hero.imageUrl,
    fallbackTower: hero.towerElement,
  });
}

/** Extracts the hovered/focused avatar trigger and resolved hero profile from a stack wrapper event. */
export function resolveStackInterestEvent(
  event: Event,
  heroes: readonly HeroAvatarStackItem[],
  accountsById: ReadonlyMap<string, TaskTrackerAccountView>,
  immediate: boolean,
  performersByAccountId?: ReadonlyMap<string, TaskPerformerView>,
): TaskCardHeroInterestEvent | null {
  const target = event.target as HTMLElement | null;
  const btn = target?.closest('.lemon-stack-item-btn') as HTMLElement | null;
  if (!btn || btn.classList.contains('lemon-stack-overflow')) return null;
  const wrapper = event.currentTarget as HTMLElement | null;
  const buttons = wrapper
    ? Array.from(wrapper.querySelectorAll('.lemon-stack-item-btn:not(.lemon-stack-overflow)'))
    : [];
  const idx = buttons.indexOf(btn);
  const hero = idx >= 0 ? heroes[idx] : undefined;
  if (!hero) return null;
  return {
    profile: resolveStackHeroProfile(hero, accountsById, performersByAccountId),
    anchorEl: btn,
    immediate,
  };
}

/** Resolves the anchor element and hero profile when an avatar inside a stack is clicked. */
export function resolveStackClickEvent(
  hero: HeroAvatarStackItem,
  heroes: readonly HeroAvatarStackItem[],
  wrapper: HTMLElement,
  accountsById: ReadonlyMap<string, TaskTrackerAccountView>,
  performersByAccountId?: ReadonlyMap<string, TaskPerformerView>,
): TaskCardHeroInterestEvent {
  const idx = heroes.findIndex((h) =>
    hero.id ? h.id === hero.id : h.displayName === hero.displayName,
  );
  const buttons = Array.from(
    wrapper.querySelectorAll('.lemon-stack-item-btn:not(.lemon-stack-overflow)'),
  ) as HTMLElement[];
  const anchorEl = (idx >= 0 ? buttons[idx] : null) ?? wrapper;
  return {
    profile: resolveStackHeroProfile(hero, accountsById, performersByAccountId),
    anchorEl,
    immediate: true,
  };
}

export function resolveHeroProfile(params: {
  id: string;
  account?: TaskTrackerAccountView | null;
  performer?: TaskPerformerView | null;
  fallbackName?: string;
  fallbackAvatarIcon?: string | null;
  fallbackImageUrl?: string | null;
  fallbackTower?: string | null;
}): HeroProfileCardData {
  const { id, account, performer } = params;
  const actorId = performer?.actorId ?? account?.actorId ?? (id.startsWith('actor-') ? id : null);
  const handle = performer?.handle ?? account?.handle ?? id.replace(/^acc-task-/, '');
  const seed = findHeroSeed(actorId, handle) ?? findHeroSeed(`actor-${handle}`, handle);

  return {
    id,
    accountId: performer?.accountId ?? account?.id ?? id,
    actorId: actorId ?? seed?.id ?? null,
    handle: seed?.handle ?? handle,
    displayName: performer?.displayName ?? account?.displayName ?? seed?.name ?? params.fallbackName ?? id,
    title: seed?.title ?? account?.roleLabel ?? null,
    taskRole: performer?.role ?? null,
    rankLabel: seed?.rankLabel ?? null,
    categoryLabel: seed?.categoryLabel ?? null,
    towerElement: performer?.towerElement ?? account?.towerElement ?? seed?.tower ?? params.fallbackTower ?? null,
    avatarIcon: resolveHeroAvatarIcon(
      performer?.avatarIcon ?? account?.avatarIcon ?? params.fallbackAvatarIcon,
      actorId ?? seed?.id,
      handle,
    ),
    avatarImageUrl: resolveHeroImageUrl(
      performer?.avatarImageUrl ?? account?.avatarImageUrl ?? params.fallbackImageUrl,
      actorId ?? seed?.id,
      handle,
    ),
    quote: seed?.quote ?? null,
    engineeringRole: seed?.engineeringRole ?? account?.roleLabel ?? null,
    affinities: (seed?.affinities ?? []).slice(0, 4),
    traits: seed?.traits ?? null,
  };
}

export function accountToSelectOption(acc: TaskTrackerAccountView): CloudSelectOption<string> {
  return {
    value: acc.id,
    label: acc.displayName,
    subtitle: acc.roleLabel || `@${acc.handle}`,
    avatarIcon: resolveHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle),
    imageUrl: resolveHeroImageUrl(acc.avatarImageUrl, acc.actorId, acc.handle),
    badge: acc.towerElement || undefined,
    tone: towerToTone(acc.towerElement),
  };
}
