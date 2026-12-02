import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  NgZone,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

export const QUICK_COLUMN_COLORS = [
  { id: 'slate', label: 'Серый', dotClass: 'bg-text-muted' },
  { id: 'sky', label: 'Голубой', dotClass: 'bg-info' },
  { id: 'amber', label: 'Янтарный', dotClass: 'bg-warning' },
  { id: 'indigo', label: 'Индиго', dotClass: 'bg-indigo-400' },
  { id: 'emerald', label: 'Изумрудный', dotClass: 'bg-success' },
  { id: 'rose', label: 'Розовый', dotClass: 'bg-danger' },
] as const;

function hasOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('dialog[open], [appModalOverlay]')) {
    return true;
  }
  try {
    return (
      document.querySelector('[popover]:not([popover="hint"]):not([popover="manual"]):popover-open') !==
      null
    );
  } catch {
    return false;
  }
}

/** Trello-style inline "+ Добавить список" trigger and form with safe outside-click/Escape dismissal. */
@Component({
  selector: 'lemon-board-add-column-card',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-add-column-card.component.html',
})
export class BoardAddColumnCardComponent implements OnDestroy {
  private readonly ngZone = inject(NgZone);

  readonly keyboardGrabbed = input<boolean>(false);
  readonly columnAdded = output<{ title: string; color: string }>();
  readonly configureColumnsRequested = output<void>();

  protected readonly quickColors = QUICK_COLUMN_COLORS;
  readonly addingColumn = signal<boolean>(false);
  readonly newColumnTitle = signal<string>('');
  readonly newColumnColor = signal<string>('sky');

  private readonly formRef = viewChild<ElementRef<HTMLFormElement>>('addColumnForm');
  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('addColumnTrigger');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('addColumnInput');

  private listenersAttached = false;
  private pointerDownInside = false;
  private overlayOnPointerDown = false;
  private pointerResetTimer: ReturnType<typeof setTimeout> | null = null;
  private focusRaf: number | null = null;

  private readonly onDocPointerDown = (event: PointerEvent): void => {
    if (!this.addingColumn()) return;
    if (this.pointerResetTimer) {
      clearTimeout(this.pointerResetTimer);
      this.pointerResetTimer = null;
    }
    this.overlayOnPointerDown = hasOpenOverlay();
    if (this.overlayOnPointerDown) {
      this.pointerDownInside = false;
      return;
    }
    const formEl = this.formRef()?.nativeElement;
    const target = event.target as Node | null;
    this.pointerDownInside = !!(formEl && target && formEl.contains(target));
  };

  private readonly onDocPointerUp = (): void => {
    if (!this.pointerDownInside && !this.overlayOnPointerDown) return;
    if (this.pointerResetTimer) clearTimeout(this.pointerResetTimer);
    this.pointerResetTimer = setTimeout(() => {
      this.pointerResetTimer = null;
      this.pointerDownInside = false;
      this.overlayOnPointerDown = false;
    }, 0);
  };

  private readonly onDocPointerCancel = (): void => {
    if (this.pointerResetTimer) {
      clearTimeout(this.pointerResetTimer);
      this.pointerResetTimer = null;
    }
    this.pointerDownInside = false;
    this.overlayOnPointerDown = false;
  };

  private readonly onDocClick = (event: MouseEvent): void => {
    const pointerDownInside = this.pointerDownInside;
    const overlayOnPointerDown = this.overlayOnPointerDown;
    this.onDocPointerCancel();

    if (!this.addingColumn()) return;
    if (pointerDownInside || overlayOnPointerDown || hasOpenOverlay()) return;

    const formEl = this.formRef()?.nativeElement;
    const target = event.target as Node | null;
    if (!formEl || !target || formEl.contains(target)) return;

    this.ngZone.run(() => this.cancelAddColumn());
  };

  private readonly onDocKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!this.addingColumn() || this.keyboardGrabbed() || hasOpenOverlay()) return;
    event.preventDefault();
    this.ngZone.run(() => this.cancelAddColumn(true));
  };

  ngOnDestroy(): void {
    this.detachListeners();
    this.cancelFocusRaf();
  }

  openAddColumnForm(): void {
    this.addingColumn.set(true);
    this.newColumnTitle.set('');
    this.newColumnColor.set('sky');
    this.attachListeners();
    this.scheduleFocus(() => {
      const inputEl = this.inputRef()?.nativeElement;
      if (inputEl && typeof document !== 'undefined' && document.activeElement !== inputEl) {
        inputEl.focus();
      }
    });
  }

  cancelAddColumn(restoreFocus = false): void {
    this.addingColumn.set(false);
    this.newColumnTitle.set('');
    this.detachListeners();
    if (restoreFocus) {
      this.scheduleFocus(() => this.triggerRef()?.nativeElement.focus());
    } else {
      this.cancelFocusRaf();
    }
  }

  onAddColumnEscape(event: Event): void {
    if (!this.addingColumn()) return;
    event.preventDefault();
    event.stopPropagation();
    this.cancelAddColumn(true);
  }

  onAddColumnFocusOut(event: FocusEvent): void {
    if (!this.addingColumn()) return;
    const formEl = this.formRef()?.nativeElement;
    const nextTarget = event.relatedTarget as Node | null;
    if (!formEl || !nextTarget) return;
    if (formEl.contains(nextTarget) || hasOpenOverlay()) return;
    this.cancelAddColumn();
  }

  submitNewColumn(): void {
    const clean = this.newColumnTitle().trim();
    if (!clean) return;
    this.columnAdded.emit({ title: clean, color: this.newColumnColor() });
    this.addingColumn.set(false);
    this.newColumnTitle.set('');
    this.detachListeners();
    this.cancelFocusRaf();
  }

  private attachListeners(): void {
    if (this.listenersAttached || typeof document === 'undefined') return;
    this.ngZone.runOutsideAngular(() => {
      document.addEventListener('pointerdown', this.onDocPointerDown, true);
      document.addEventListener('pointerup', this.onDocPointerUp, true);
      document.addEventListener('pointercancel', this.onDocPointerCancel, true);
      document.addEventListener('click', this.onDocClick, true);
      document.addEventListener('keydown', this.onDocKeyDown);
    });
    this.listenersAttached = true;
  }

  private detachListeners(): void {
    this.onDocPointerCancel();
    if (!this.listenersAttached || typeof document === 'undefined') return;
    document.removeEventListener('pointerdown', this.onDocPointerDown, true);
    document.removeEventListener('pointerup', this.onDocPointerUp, true);
    document.removeEventListener('pointercancel', this.onDocPointerCancel, true);
    document.removeEventListener('click', this.onDocClick, true);
    document.removeEventListener('keydown', this.onDocKeyDown);
    this.listenersAttached = false;
  }

  private scheduleFocus(callback: () => void): void {
    this.cancelFocusRaf();
    if (typeof requestAnimationFrame !== 'function') return;
    this.focusRaf = requestAnimationFrame(() => {
      this.focusRaf = null;
      callback();
    });
  }

  private cancelFocusRaf(): void {
    if (this.focusRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.focusRaf);
      this.focusRaf = null;
    }
  }
}
