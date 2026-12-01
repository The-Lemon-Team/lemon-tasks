import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TaskDetailView,
  TaskLinkType,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import {
  TaskCommentsComponent,
  TasksViewportSelectDirective,
} from '@lemon/tasks-ui';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';
import { TasksApiService } from '../../services/tasks-api.service';

export type TaskQuickPopupTab = 'COMMENTS' | 'LINKS';

type PopoverDialogElement = HTMLDialogElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

const POPUP_GAP_PX = 8;
const POPUP_EDGE_PAD_PX = 10;
let nextPopupAnchorId = 0;

const LINK_TYPE_OPTIONS: Array<{ value: TaskLinkType; label: string }> = [
  { value: 'RELATES_TO', label: 'Связана с' },
  { value: 'SUBTASK', label: 'Подзадача' },
  { value: 'BLOCKS', label: 'Блокирует' },
  { value: 'BLOCKED_BY', label: 'Заблокирована' },
  { value: 'DUPLICATES', label: 'Дублирует' },
];

@Component({
  selector: 'app-task-quick-popup',
  standalone: true,
  imports: [
    FormsModule,
    TasksViewportSelectDirective,
    TaskCommentsComponent,
    CloudThemedSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-quick-popup.component.html',
})
export class TaskQuickPopupComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(TasksApiService);

  readonly task = input.required<TaskView>();
  readonly initialTab = input<TaskQuickPopupTab>('COMMENTS');
  readonly anchorEl = input<HTMLElement | null>(null);
  readonly allTasks = input<TaskView[]>([]);
  readonly activeAccount = input<TaskTrackerAccountView | null>(null);

  readonly closed = output<void>();
  readonly openFullTask = output<TaskView>();
  readonly openLinkedTask = output<string>();

  readonly popupDialog = viewChild<ElementRef<PopoverDialogElement>>('popupDialog');

  protected readonly linkTypeOptions = LINK_TYPE_OPTIONS;
  readonly supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  readonly activeTab = signal<TaskQuickPopupTab>('COMMENTS');
  readonly detail = signal<TaskDetailView | null>(null);
  readonly loadingDetail = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);
  readonly linkingBusy = signal<boolean>(false);

  linkType: TaskLinkType = 'RELATES_TO';
  linkTargetId = '';

  private readonly anchorName = `--lemon-task-popup-${++nextPopupAnchorId}`;
  private boundAnchorEl: HTMLElement | null = null;
  private viewReady = false;
  private destroyed = false;
  private listenersAttached = false;
  private positionRaf: number | null = null;

  private readonly onViewportChange = (): void => {
    if (this.positionRaf !== null) return;
    this.positionRaf = requestAnimationFrame(() => {
      this.positionRaf = null;
      this.syncPopupPosition();
    });
  };

  private readonly onFallbackOutsideClick = (event: MouseEvent): void => {
    const dialog = this.popupDialog()?.nativeElement;
    const target = event.target as Node | null;
    if (!dialog || !target) return;
    if (dialog.contains(target)) return;
    if (this.boundAnchorEl?.contains(target)) return;
    this.requestClose();
  };

  private readonly onFallbackEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      this.requestClose();
    }
  };

  readonly effectiveLinks = computed(() => this.detail()?.links ?? this.task().links);
  readonly effectiveComments = computed(() => this.detail()?.comments ?? []);
  readonly effectiveCommentsCount = computed(
    () => this.detail()?.comments.length ?? this.task().commentsCount,
  );

  readonly linkableTaskOptions = computed<CloudSelectOption<string>[]>(() => {
    const selfId = this.task().id;
    const linkedIds = new Set(
      this.effectiveLinks().map((l) => l.peerTask?.id || l.targetTaskId),
    );
    return this.allTasks()
      .filter((t) => t.id !== selfId && !linkedIds.has(t.id))
      .map((t) => ({
        value: t.id,
        label: `${t.key} · ${t.title}`,
        badge: t.status,
      }));
  });

  constructor() {
    effect(
      () => {
        const t = this.task();
        const tab = this.initialTab();
        const anchor = this.anchorEl();
        untracked(() => {
          this.activeTab.set(tab);
          this.detail.set(null);
          void this.loadTaskDetail(t.id);
          if (this.viewReady) {
            this.bindAnchor(anchor);
            this.openPopover();
            this.syncPopupPosition();
          }
        });
      },
      { allowSignalWrites: true },
    );
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.bindAnchor(this.anchorEl());
    this.openPopover();
    this.syncPopupPosition();
    this.attachListeners();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.detachListeners();
    this.clearAnchor();
    const dialog = this.popupDialog()?.nativeElement;
    if (dialog && this.supportsPopover && typeof dialog.hidePopover === 'function') {
      try {
        if (dialog.matches(':popover-open')) {
          dialog.hidePopover();
        }
      } catch {
        // Ignore transient detach state
      }
    }
  }

  onPopoverToggle(event: Event): void {
    const nextState = (event as { newState?: string }).newState;
    if (nextState === 'closed' && !this.destroyed) {
      this.closed.emit();
    }
  }

  requestClose(): void {
    const dialog = this.popupDialog()?.nativeElement;
    if (dialog && this.supportsPopover && typeof dialog.hidePopover === 'function') {
      try {
        if (dialog.matches(':popover-open')) {
          dialog.hidePopover();
          return;
        }
      } catch {
        // Fall through to emit closed directly
      }
    }
    this.closed.emit();
  }

  private openPopover(): void {
    const dialog = this.popupDialog()?.nativeElement;
    if (!dialog) return;
    if (this.supportsPopover && typeof dialog.showPopover === 'function') {
      try {
        if (!dialog.matches(':popover-open')) {
          dialog.showPopover();
        }
      } catch {
        dialog.classList.add('is-task-popup-open');
      }
    } else {
      dialog.classList.add('is-task-popup-open');
    }
  }

  private bindAnchor(nextEl: HTMLElement | null): void {
    if (this.boundAnchorEl === nextEl) return;
    this.clearAnchor();
    this.boundAnchorEl = nextEl;
    if (nextEl && this.supportsAnchorPositioning()) {
      nextEl.style.setProperty('anchor-name', this.anchorName);
    }
  }

  private clearAnchor(): void {
    if (this.boundAnchorEl) {
      this.boundAnchorEl.style.removeProperty('anchor-name');
      this.boundAnchorEl = null;
    }
  }

  private syncPopupPosition(): void {
    const dialog = this.popupDialog()?.nativeElement;
    if (!dialog || typeof window === 'undefined') return;
    const anchor = this.anchorEl();

    if (anchor && this.supportsAnchorPositioning()) {
      anchor.style.setProperty('anchor-name', this.anchorName);
      dialog.style.setProperty('position-anchor', this.anchorName);
      dialog.removeAttribute('data-tp-fixed');
      dialog.setAttribute('data-tp-anchored', '');
      dialog.style.top = '';
      dialog.style.bottom = '';
      dialog.style.left = '';
      dialog.style.right = '';
      return;
    }

    dialog.removeAttribute('data-tp-anchored');
    dialog.setAttribute('data-tp-fixed', '');

    if (!anchor) {
      dialog.style.left = '';
      dialog.style.top = '';
      dialog.style.right = '';
      dialog.style.bottom = '';
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const aRect = anchor.getBoundingClientRect();
    const dRect = dialog.getBoundingClientRect();
    const popupWidth = Math.min(dRect.width || 440, vw - POPUP_EDGE_PAD_PX * 2);
    const popupHeight = Math.min(dRect.height || 420, vh - POPUP_EDGE_PAD_PX * 2);

    const spaceBelow = vh - aRect.bottom - POPUP_GAP_PX - POPUP_EDGE_PAD_PX;
    const spaceAbove = aRect.top - POPUP_GAP_PX - POPUP_EDGE_PAD_PX;
    const openUp = spaceBelow < Math.min(popupHeight, 260) && spaceAbove > spaceBelow;

    if (openUp) {
      dialog.style.top = 'auto';
      dialog.style.bottom = `${Math.max(POPUP_EDGE_PAD_PX, vh - aRect.top + POPUP_GAP_PX)}px`;
    } else {
      dialog.style.bottom = 'auto';
      const top = Math.min(
        Math.max(POPUP_EDGE_PAD_PX, aRect.bottom + POPUP_GAP_PX),
        Math.max(POPUP_EDGE_PAD_PX, vh - popupHeight - POPUP_EDGE_PAD_PX),
      );
      dialog.style.top = `${top}px`;
    }

    const preferredLeft = aRect.right - popupWidth;
    const maxLeft = Math.max(POPUP_EDGE_PAD_PX, vw - popupWidth - POPUP_EDGE_PAD_PX);
    const clampedLeft = Math.min(Math.max(POPUP_EDGE_PAD_PX, preferredLeft), maxLeft);
    dialog.style.left = `${clampedLeft}px`;
    dialog.style.right = 'auto';
  }

  private supportsAnchorPositioning(): boolean {
    return (
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('position-area: block-end') &&
      CSS.supports('position-try-fallbacks: flip-block')
    );
  }

  private attachListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    window.addEventListener('resize', this.onViewportChange, { passive: true });
    window.addEventListener('scroll', this.onViewportChange, { passive: true, capture: true });
    if (!this.supportsPopover) {
      document.addEventListener('click', this.onFallbackOutsideClick, true);
      document.addEventListener('keydown', this.onFallbackEscape);
    }
    this.listenersAttached = true;
  }

  private detachListeners(): void {
    if (this.positionRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.positionRaf);
      this.positionRaf = null;
    }
    if (!this.listenersAttached || typeof window === 'undefined') return;
    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('scroll', this.onViewportChange, { capture: true });
    document.removeEventListener('click', this.onFallbackOutsideClick, true);
    document.removeEventListener('keydown', this.onFallbackEscape);
    this.listenersAttached = false;
  }

  private async loadTaskDetail(taskId: string): Promise<void> {
    this.loadingDetail.set(true);
    this.loadError.set(null);
    try {
      const loaded = await this.api.fetchTaskDetail(taskId);
      if (this.task().id === taskId) {
        this.detail.set(loaded);
      }
    } catch (err) {
      this.loadError.set(err instanceof Error ? err.message : 'Не удалось загрузить данные задачи');
    } finally {
      this.loadingDetail.set(false);
    }
  }

  async onCommentSubmitted(ev: { body: string; parentCommentId?: string }): Promise<void> {
    const updated = await this.api.addComment(this.task().id, ev.body, ev.parentCommentId);
    this.detail.set(updated);
  }

  async onCommentLiked(commentId: string): Promise<void> {
    const updated = await this.api.toggleCommentLike(commentId, this.task().id);
    if (updated) this.detail.set(updated);
  }

  async onCommentPinned(ev: { commentId: string; isPinned: boolean }): Promise<void> {
    const updated = await this.api.toggleCommentPin(ev.commentId, ev.isPinned, this.task().id);
    if (updated) this.detail.set(updated);
  }

  async onCommentDeleted(commentId: string): Promise<void> {
    const updated = await this.api.deleteComment(commentId, this.task().id);
    if (updated) this.detail.set(updated);
  }

  async onAddLink(targetTaskId: string | null): Promise<void> {
    if (!targetTaskId || this.linkingBusy()) return;
    this.linkingBusy.set(true);
    try {
      const updated = await this.api.linkTask(this.task().id, targetTaskId, this.linkType);
      this.detail.set(updated);
      this.linkTargetId = '';
    } finally {
      this.linkingBusy.set(false);
    }
  }

  async onRemoveLink(linkId: string): Promise<void> {
    const updated = await this.api.unlinkTask(this.task().id, linkId);
    this.detail.set(updated);
  }
}
