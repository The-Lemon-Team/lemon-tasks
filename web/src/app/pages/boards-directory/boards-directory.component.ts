import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { TaskBoardView, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import {
  basicAccountToStackItem,
  resolveBasicHeroAvatarIcon,
  resolveBasicHeroImageUrl,
} from '@lemon/tasks-ui/core';
import {
  ActorAvatarComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';
import { TasksApiService } from '../../services/tasks-api.service';
import { BoardCoverCardComponent } from './board-cover-card.component';

interface WorkspaceGroup {
  id: string;
  badgeLetter: string;
  badgeClass: string;
  title: string;
  boards: TaskBoardView[];
}

type PopoverElement = HTMLElement & {
  hidePopover?: () => void;
};

@Component({
  selector: 'app-boards-directory',
  standalone: true,
  imports: [NgTemplateOutlet, BoardCoverCardComponent, ActorAvatarComponent, HeroAvatarStackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './boards-directory.component.html',
})
export class BoardsDirectoryComponent implements OnInit {
  protected readonly api = inject(TasksApiService);
  readonly recentSkeletonItems = [0, 1, 2, 3];
  readonly workspaceSkeletonItems = [0, 1, 2];
  readonly showBoardsSkeleton = computed<boolean>(
    () => this.api.boards().length === 0 && (this.api.directoryLoading() || this.api.loading()),
  );
  readonly supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  readonly openMembersWorkspaceId = signal<string | null>(null);

  membersPopoverId(workspaceId: string): string {
    return `workspace-members-popover-${workspaceId}`;
  }

  membersPopoverTitleId(workspaceId: string): string {
    return `workspace-members-title-${workspaceId}`;
  }

  onMembersTriggerClick(workspaceId: string): void {
    if (this.supportsPopover) return;
    this.openMembersWorkspaceId.update((current) => (current === workspaceId ? null : workspaceId));
  }

  onMembersPopoverToggle(workspaceId: string, event: Event): void {
    const nextState = (event as { newState?: string }).newState;
    if (nextState === 'open') {
      this.openMembersWorkspaceId.set(workspaceId);
    } else if (nextState === 'closed' && this.openMembersWorkspaceId() === workspaceId) {
      this.openMembersWorkspaceId.set(null);
    }
  }

  closeMembersPopover(workspaceId: string, triggerButton?: HTMLButtonElement): void {
    if (this.supportsPopover && typeof document !== 'undefined') {
      const popoverEl = document.getElementById(this.membersPopoverId(workspaceId)) as PopoverElement | null;
      if (popoverEl && typeof popoverEl.hidePopover === 'function' && popoverEl.matches(':popover-open')) {
        popoverEl.hidePopover();
      }
    } else if (this.openMembersWorkspaceId() === workspaceId) {
      this.openMembersWorkspaceId.set(null);
    }
    triggerButton?.focus();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (!this.supportsPopover && this.openMembersWorkspaceId() !== null) {
      this.openMembersWorkspaceId.set(null);
    }
  }

  readonly memberStack = computed<HeroAvatarStackItem[]>(() =>
    this.api.accounts().map(basicAccountToStackItem),
  );

  avatarIconFor(acc: TaskTrackerAccountView): string {
    return resolveBasicHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle);
  }

  avatarImageFor(acc: TaskTrackerAccountView): string | null {
    return resolveBasicHeroImageUrl(acc.avatarImageUrl);
  }

  readonly recentBoards = computed<TaskBoardView[]>(() => {
    const boards = this.api.boards();
    const recentIds = this.api.recentBoardIds();
    const picked: TaskBoardView[] = [];
    for (const id of recentIds) {
      const match = boards.find((b) => b.id === id);
      if (match) picked.push(match);
    }
    for (const b of boards) {
      if (!picked.some((p) => p.id === b.id)) picked.push(b);
    }
    return picked.slice(0, 4);
  });

  readonly workspaces = computed<WorkspaceGroup[]>(() => {
    const boards = this.api.boards();
    const coreBoards = boards.filter((b) => !b.towerElement);
    const towerOrder: Record<string, number> = {
      GENESIS: 0,
      FIRE: 1,
      WATER: 2,
      AIR: 3,
      EARTH: 4,
    };
    const towerBoards = boards
      .filter((b) => Boolean(b.towerElement))
      .sort((a, b) => {
        const oa = towerOrder[(a.towerElement || '').toUpperCase()] ?? 99;
        const ob = towerOrder[(b.towerElement || '').toUpperCase()] ?? 99;
        return oa !== ob ? oa - ob : a.title.localeCompare(b.title, 'ru');
      });
    const ownerName = this.api.activeAccount()?.displayName || 'Lemon Stack';
    const groups: WorkspaceGroup[] = [
      {
        id: 'workspace-core',
        badgeLetter: ownerName.slice(0, 1).toUpperCase() || 'L',
        badgeClass: 'bg-indigo-600 text-white',
        title: `${ownerName}: рабочее пространство`,
        boards: coreBoards.length > 0 ? coreBoards : boards,
      },
    ];
    if (towerBoards.length > 0 && coreBoards.length > 0) {
      groups.push({
        id: 'workspace-towers',
        badgeLetter: 'T',
        badgeClass: 'bg-amber-500 text-slate-950',
        title: 'Башни Экономики: проектные доски',
        boards: towerBoards,
      });
    }
    return groups;
  });

  ngOnInit(): void {
    void this.api.loadDirectory();
  }
}
