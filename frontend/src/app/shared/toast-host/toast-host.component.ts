import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-host" aria-live="polite" aria-atomic="false">
      <div
        class="toast"
        *ngFor="let toast of toastService.toasts()"
        [class.toast-success]="toast.kind === 'success'"
        [class.toast-error]="toast.kind === 'error'"
        [class.toast-info]="toast.kind === 'info'"
        role="status"
      >
        <span class="toast-icon">{{ toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i' }}</span>
        <span class="toast-message">{{ toast.message }}</span>
        <button type="button" class="toast-close" aria-label="Dismiss" (click)="toastService.dismiss(toast.id)">×</button>
      </div>
    </div>
  `
})
export class ToastHostComponent {
  readonly toastService = inject(ToastService);
}
