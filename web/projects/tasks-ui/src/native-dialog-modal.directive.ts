import {
  AfterViewInit,
  Directive,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
} from '@angular/core';

/**
 * Manages a native `<dialog>` element opened via `showModal()` with `closedby="any"`
 * progressive-enhancement light-dismiss fallback (requiring both pointerdown and
 * pointerup outside the dialog bounding rect so text-selection drags don't dismiss).
 */
@Directive({
  selector: 'dialog[lemonNativeDialog]',
  standalone: true,
})
export class TasksNativeDialogDirective implements AfterViewInit, OnDestroy {
  private readonly host = inject(ElementRef<HTMLDialogElement>);

  readonly lightDismiss = input<boolean>(true);
  readonly dismissed = output<void>();

  private pressedOutside = false;
  private destroyed = false;

  private readonly onClose = (): void => {
    const dialog = this.host.nativeElement;
    dialog.returnValue = '';
    if (!this.destroyed) {
      this.dismissed.emit();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pressedOutside = this.isOutsideDialog(e);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.pressedOutside && this.isOutsideDialog(e)) {
      const dialog = this.host.nativeElement;
      if (dialog.open) {
        dialog.close();
      }
    }
    this.pressedOutside = false;
  };

  ngAfterViewInit(): void {
    const dialog = this.host.nativeElement;
    if (this.lightDismiss()) {
      dialog.setAttribute('closedby', 'any');
    } else {
      dialog.setAttribute('closedby', 'closerequest');
    }

    dialog.addEventListener('close', this.onClose);

    if (
      this.lightDismiss() &&
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype)
    ) {
      dialog.addEventListener('pointerdown', this.onPointerDown);
      dialog.addEventListener('pointerup', this.onPointerUp);
    }

    if (typeof dialog.showModal === 'function' && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    const dialog = this.host.nativeElement;
    dialog.removeEventListener('close', this.onClose);
    dialog.removeEventListener('pointerdown', this.onPointerDown);
    dialog.removeEventListener('pointerup', this.onPointerUp);
    if (dialog.open && typeof dialog.close === 'function') {
      try {
        dialog.close();
      } catch {
        // Ignore if already detached
      }
    }
  }

  private isOutsideDialog(e: PointerEvent): boolean {
    const r = this.host.nativeElement.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
}
