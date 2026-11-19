import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, Output, computed, signal } from '@angular/core';
import { gradeClass as gradeClassFor, gradeLabel as gradeLabelFor } from '../grading';

export interface AttemptScorecardData {
  quizTitle: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  submittedAt: string;
}

@Component({
  selector: 'app-attempt-scorecard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="scorecard-overlay" (click)="onBackdropClick($event)">
      <section
        class="scorecard-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorecard-title"
        (click)="$event.stopPropagation()"
      >
        <header class="scorecard-header">
          <div>
            <span class="eyebrow">Your Scorecard</span>
            <h2 id="scorecard-title">{{ card()?.quizTitle || 'Quiz attempt' }}</h2>
          </div>
          <button type="button" class="scorecard-close" aria-label="Close scorecard" (click)="closed.emit()">
            &times;
          </button>
        </header>

        <ng-container *ngIf="card() as scorecard">
          <div class="scorecard-hero" [ngClass]="gradeClassFor(scorecard.percentage)">
            <div class="scorecard-ring" [style.background]="ringBackground()">
              <div class="scorecard-ring-inner">
                <strong>{{ scorecard.percentage }}%</strong>
                <span>{{ gradeLabelFor(scorecard.percentage) }}</span>
              </div>
            </div>
            <div class="scorecard-hero-copy">
              <h3>{{ scorecard.score }} / {{ scorecard.maxScore }}</h3>
              <p>Marks scored out of maximum marks</p>
              <p class="scorecard-date">Submitted {{ scorecard.submittedAt | date: 'medium' }}</p>
            </div>
          </div>

          <div class="scorecard-breakdown">
            <div class="scorecard-stat">
              <span>Correct</span>
              <strong class="stat-correct">{{ scorecard.correctCount }}</strong>
            </div>
            <div class="scorecard-stat">
              <span>Wrong</span>
              <strong class="stat-wrong">{{ scorecard.wrongCount }}</strong>
            </div>
            <div class="scorecard-stat">
              <span>Skipped</span>
              <strong class="stat-skipped">{{ scorecard.skippedCount }}</strong>
            </div>
            <div class="scorecard-stat">
              <span>Accuracy</span>
              <strong>{{ accuracy() }}%</strong>
            </div>
          </div>

          <p class="scorecard-note">
            This saved scorecard is always available here — even after many days. Use
            <strong>View Answer</strong> when the answer key is unlocked.
          </p>

          <footer class="scorecard-actions">
            <button type="button" class="primary-button" (click)="closed.emit()">Close</button>
          </footer>
        </ng-container>
      </section>
    </div>
  `,
  styles: [
    `
      .scorecard-overlay {
        position: fixed;
        inset: 0;
        z-index: 1000;
        display: grid;
        place-items: center;
        padding: 1.25rem;
        background: rgba(31, 41, 51, 0.55);
        backdrop-filter: blur(3px);
      }

      .scorecard-modal {
        width: min(100%, 540px);
        max-height: calc(100vh - 2.5rem);
        overflow-y: auto;
        padding: 1.75rem;
        border: 1px solid var(--border);
        border-radius: 24px;
        background: var(--surface-strong);
        box-shadow: var(--shadow);
      }

      .scorecard-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 1rem;
      }

      .scorecard-header h2 {
        margin: 0.35rem 0 0;
        font-size: 1.5rem;
      }

      .scorecard-close {
        width: 2.25rem;
        height: 2.25rem;
        border-radius: 50%;
        background: rgba(31, 41, 51, 0.06);
        color: var(--text);
        font-size: 1.5rem;
        line-height: 1;
      }

      .scorecard-hero {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        margin-top: 1.5rem;
        padding: 1.25rem;
        border: 1px solid var(--border);
        border-radius: 18px;
        background: rgba(255, 255, 255, 0.75);
      }

      .scorecard-ring {
        display: grid;
        place-items: center;
        flex: 0 0 110px;
        width: 110px;
        height: 110px;
        border-radius: 50%;
      }

      .scorecard-ring-inner {
        display: grid;
        place-content: center;
        width: 88px;
        height: 88px;
        border-radius: 50%;
        background: var(--surface-strong);
        text-align: center;
      }

      .scorecard-ring-inner strong {
        font-size: 1.7rem;
      }

      .scorecard-ring-inner span {
        color: var(--muted);
        font-size: 0.85rem;
      }

      .scorecard-hero-copy h3 {
        margin: 0;
        font-size: 2rem;
      }

      .scorecard-hero-copy p {
        margin: 0.35rem 0 0;
        color: var(--muted);
      }

      .scorecard-date {
        font-size: 0.85rem;
      }

      .scorecard-breakdown {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.75rem;
        margin-top: 1.25rem;
      }

      .scorecard-stat {
        display: grid;
        gap: 0.3rem;
        padding: 0.9rem;
        border: 1px solid var(--border);
        border-radius: 14px;
        text-align: center;
        background: rgba(255, 255, 255, 0.6);
      }

      .scorecard-stat span {
        color: var(--muted);
        font-size: 0.8rem;
      }

      .scorecard-stat strong {
        font-size: 1.3rem;
      }

      .stat-correct { color: var(--success); }
      .stat-wrong { color: var(--danger); }
      .stat-skipped { color: var(--muted); }

      .scorecard-note {
        margin: 1.25rem 0 0;
        padding: 0.85rem 1rem;
        border-radius: 12px;
        background: rgba(31, 41, 51, 0.05);
        color: var(--muted);
        font-size: 0.9rem;
      }

      .scorecard-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 1.25rem;
      }

      @media (max-width: 560px) {
        .scorecard-hero {
          flex-direction: column;
          text-align: center;
        }

        .scorecard-breakdown {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
    `
  ]
})
export class AttemptScorecardComponent {
  private readonly _card = signal<AttemptScorecardData | null>(null);

  @Input()
  set data(value: AttemptScorecardData | null) {
    this._card.set(value);
  }

  @Output() readonly closed = new EventEmitter<void>();

  readonly card = this._card.asReadonly();
  readonly gradeLabelFor = gradeLabelFor;
  readonly gradeClassFor = gradeClassFor;

  readonly accuracy = computed(() => {
    const scorecard = this._card();
    if (!scorecard) {
      return 0;
    }
    const decided = scorecard.correctCount + scorecard.wrongCount;
    return decided === 0 ? 0 : Math.round((scorecard.correctCount / decided) * 100);
  });

  readonly ringBackground = computed(() => {
    const percentage = Math.max(0, Math.min(100, this._card()?.percentage ?? 0));
    return `conic-gradient(var(--accent) ${percentage}%, rgba(31, 41, 51, 0.08) 0)`;
  });

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this._card()) {
      this.closed.emit();
    }
  }
}
