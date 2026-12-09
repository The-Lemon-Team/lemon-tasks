import {
  TaskPerformerView,
  TaskTrackerAccountView,
} from '@lemon/tasks-sdk';
import {
  CloudSelectOption,
  CloudSelectTone,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';

export function resolveBasicHeroAvatarIcon(
  avatarIcon?: string | null,
  actorId?: string | null,
  handle?: string | null,
): string {
  const clean = avatarIcon?.trim();
  if (clean) return clean;
  if (actorId?.startsWith('actor-')) return actorId.slice('actor-'.length);
  if (handle?.trim()) return handle.trim().split('_')[0];
  return 'alexey';
}

const IMAGE_SOURCE_RE =
  /^(?:\/|https?:\/\/|data:image\/|blob:)|\.(?:png|jpe?g|webp|gif|avif)(?:[?#].*)?$/i;

export function resolveBasicHeroImageUrl(imageUrl?: string | null): string | null {
  const clean = imageUrl?.trim();
  if (!clean || !IMAGE_SOURCE_RE.test(clean)) return null;
  return clean;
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

export function basicPerformerToStackItem(p: TaskPerformerView): HeroAvatarStackItem {
  return {
    id: p.accountId,
    avatarIcon: resolveBasicHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle),
    imageUrl: resolveBasicHeroImageUrl(p.avatarImageUrl),
    displayName: p.displayName,
    subtitle: p.role,
    towerElement: p.towerElement,
  };
}

export function basicAccountToStackItem(acc: TaskTrackerAccountView): HeroAvatarStackItem {
  return {
    id: acc.id,
    avatarIcon: resolveBasicHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle),
    imageUrl: resolveBasicHeroImageUrl(acc.avatarImageUrl),
    displayName: acc.displayName,
    subtitle: acc.roleLabel || `@${acc.handle}`,
    towerElement: acc.towerElement,
  };
}

export function basicAccountToSelectOption(acc: TaskTrackerAccountView): CloudSelectOption<string> {
  return {
    value: acc.id,
    label: acc.displayName,
    subtitle: acc.roleLabel || `@${acc.handle}`,
    avatarIcon: resolveBasicHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle),
    imageUrl: resolveBasicHeroImageUrl(acc.avatarImageUrl),
    badge: acc.towerElement || undefined,
    tone: towerToTone(acc.towerElement),
  };
}
