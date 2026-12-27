import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { AttemptReviewComponent } from '../../shared/attempt-review/attempt-review.component';

@Component({
  selector: 'app-attempt-review-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AttemptReviewComponent],
  template: `
    <section class="review-page">
      <div class="review-page-top">
        <a class="ghost-button" routerLink="/dashboard">← Back to Dashboard</a>
      </div>

      <app-attempt-review *ngIf="attemptId()" [attemptId]="attemptId()"></app-attempt-review>

      <section class="panel" *ngIf="!attemptId()">
        <p class="error">Attempt not found.</p>
      </section>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .review-page {
        display: grid;
        gap: 1rem;
      }

      .review-page-top {
        display: flex;
        justify-content: flex-start;
      }
    `
  ]
})
export class AttemptReviewPageComponent {
  private readonly route = inject(ActivatedRoute);

  readonly attemptId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' }
  );
}
