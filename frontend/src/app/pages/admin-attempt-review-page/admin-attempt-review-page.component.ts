import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { AttemptReviewComponent } from '../../shared/attempt-review/attempt-review.component';

@Component({
  selector: 'app-admin-attempt-review-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AttemptReviewComponent],
  template: `
    <section class="admin-review-page">
      <div class="admin-review-top">
        <a class="ghost-button" routerLink="/dashboard">← Back to Dashboard</a>
        <span class="admin-only-badge">Admin only</span>
      </div>

      <section class="panel admin-review-intro">
        <span class="eyebrow">Candidate Answers</span>
        <h1>Player Answer Review</h1>
        <p class="muted">
          This page shows the selected answers, correct answers, marks, and explanations for a single
          candidate. Only administrators can open this view.
        </p>
      </section>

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

      .admin-review-page {
        display: grid;
        gap: 1rem;
      }

      .admin-review-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .admin-only-badge {
        padding: 0.4rem 0.8rem;
        border-radius: 999px;
        background: var(--primary-soft);
        color: var(--primary);
        font-size: 0.78rem;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .admin-review-intro h1 {
        margin: 0.4rem 0 0.5rem;
      }

      .admin-review-intro p {
        max-width: 68ch;
        margin: 0;
        line-height: 1.6;
      }
    `
  ]
})
export class AdminAttemptReviewPageComponent {
  private readonly route = inject(ActivatedRoute);

  readonly attemptId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' }
  );
}
