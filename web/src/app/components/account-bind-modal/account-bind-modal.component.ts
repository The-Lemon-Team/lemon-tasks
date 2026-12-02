import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TasksModalOverlayDirective } from '@lemon/tasks-ui/core';

@Component({
  selector: 'app-account-bind-modal',
  standalone: true,
  imports: [FormsModule, TasksModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-bind-modal.component.html',
})
export class AccountBindModalComponent {
  readonly closed = output<void>();
  readonly submitted = output<Record<string, unknown>>();

  handle = '';
  displayName = '';
  actorId = '';
  towerElement = '';
  roleLabel = '';

  close(): void {
    this.reset();
    this.closed.emit();
  }

  submit(): void {
    if (!this.handle.trim() || !this.displayName.trim()) return;
    this.submitted.emit({
      handle: this.handle.trim(),
      displayName: this.displayName.trim(),
      actorId: this.actorId.trim() || undefined,
      towerElement: this.towerElement.trim() || undefined,
      roleLabel: this.roleLabel.trim() || undefined,
    });
    this.reset();
  }

  private reset(): void {
    this.handle = '';
    this.displayName = '';
    this.actorId = '';
    this.towerElement = '';
    this.roleLabel = '';
  }
}
