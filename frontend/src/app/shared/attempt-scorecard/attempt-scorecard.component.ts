import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, Output, computed, signal } from '@angular/core';
import { AttemptReviewComponent } from '../attempt-review/attempt-review.component';
import {
  distributionShare,
  formatDuration,
  gradeClass as gradeClassFor,
  gradeLabel as gradeLabelFor,
  gradeRemark as gradeRemarkFor
} from '../grading';

export interface AttemptScorecardData {
  quizTitle: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions?: number;
  attemptedCount?: number;
  marksFromCorrect?: number;
  negativeMarksLost?: number;
  timeTakenSeconds?: number;
  durationInMinutes?: number;
  submittedAt: string;
}

@Component({
  selector: 'app-attempt-scorecard',
  standalone: true,
  imports: [CommonModule, AttemptReviewComponent],
  template: `
    <div class="scorecard-overlay" (click)="onBackdropClick($event)">
      <section
        class="scorecard-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorecard-title"
        (click)="$event.stopPropagation()"
      >
        <header class="scorecard-modal-header">
          <span class="eyebrow">Saved Result</span>
          <button type="button" class="scorecard-close" aria-label="Close scorecard" (click)="closed.emit()">
            &times;
          </button>
        </header>

        <ng-container *ngIf="card() as scorecard">
          <div class="result-panel">
            <div class="result-hero">
              <div class="score-ring" [style.background]="scoreRingBackground()">
                <div class="score-ring-inner">
                  <strong>{{ scorecard.percentage }}%</strong>
                  <span>Score</span>
                </div>
              </div>

              <div class="result-hero-copy">
                <span class="eyebrow">Exam Result</span>
                <h2 id="scorecard-title">{{ scorecard.quizTitle }}</h2>
                <p class="result-remark">{{ gradeRemark() }}</p>
                <div class="result-hero-meta">
                  <span class="grade-badge" [ngClass]="gradeClass()">Grade {{ gradeLabel() }}</span>
                  <span class="result-score-line">
                    <strong>{{ scorecard.score }}</strong> / {{ scorecard.maxScore }} marks
                  </span>
                </div>
              </div>
            </div>

            <div class="result-breakdown">
              <div class="result-stat">
                <span class="result-label">Correct</span>
                <strong class="result-value result-correct">{{ scorecard.correctCount }}</strong>
                <span class="result-sub">questions</span>
              </div>
              <div class="result-stat">
                <span class="result-label">Wrong</span>
                <strong class="result-value result-wrong">{{ scorecard.wrongCount }}</strong>
                <span class="result-sub">questions</span>
              </div>
              <div class="result-stat">
                <span class="result-label">Skipped</span>
                <strong class="result-value result-skipped">{{ scorecard.skippedCount }}</strong>
                <span class="result-sub">questions</span>
              </div>
              <div class="result-stat">
                <span class="result-label">Accuracy</span>
                <strong class="result-value result-accuracy">{{ accuracy() }}%</strong>
                <span class="result-sub">of attempted</span>
              </div>
            </div>

            <div class="result-distribution">
              <div class="distribution-bar" aria-hidden="true">
                <span class="distribution-segment distribution-correct" [style.width.%]="correctShare()"></span>
                <span class="distribution-segment distribution-wrong" [style.width.%]="wrongShare()"></span>
                <span class="distribution-segment distribution-skipped" [style.width.%]="skippedShare()"></span>
              </div>
              <div class="distribution-legend">
                <span><i class="legend-dot legend-dot-correct"></i>Correct {{ scorecard.correctCount }}</span>
                <span><i class="legend-dot legend-dot-wrong"></i>Wrong {{ scorecard.wrongCount }}</span>
                <span><i class="legend-dot legend-dot-skipped"></i>Skipped {{ scorecard.skippedCount }}</span>
              </div>
            </div>

            <div class="result-details">
              <div class="result-detail-row">
                <span>Total questions</span>
                <strong>{{ totalQuestions() }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Attempted</span>
                <strong>{{ attemptedCount() }} of {{ totalQuestions() }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Marks from correct answers</span>
                <strong class="result-correct">{{ scorecard.marksFromCorrect ?? 0 }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Negative marks lost</span>
                <strong class="result-wrong">{{ scorecard.negativeMarksLost ?? 0 }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Final score</span>
                <strong>{{ scorecard.score }} / {{ scorecard.maxScore }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Exam duration</span>
                <strong>{{ scorecard.durationInMinutes ?? 0 }} min</strong>
              </div>
              <div class="result-detail-row">
                <span>Time taken</span>
                <strong>{{ formattedTimeTaken() }}</strong>
              </div>
              <div class="result-detail-row">
                <span>Submitted</span>
                <strong>{{ scorecard.submittedAt | date: 'medium' }}</strong>
              </div>
            </div>

          </div>

          <app-attempt-review
            *ngIf="showAnswers && attemptId"
            [attemptId]="attemptId"
            [compact]="true"
          ></app-attempt-review>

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
        width: min(100%, 860px);
        max-height: calc(100vh - 2.5rem);
        overflow-y: auto;
        padding: 1.5rem;
        border: 1px solid var(--border);
        border-radius: 24px;
        background: var(--surface-strong);
        box-shadow: var(--shadow);
      }

      .scorecard-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1rem;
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

      .result-panel {
        width: 100%;
        max-width: 820px;
        margin: 0 auto;
      }

      .result-hero {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        flex-wrap: wrap;
      }

      .score-ring {
        display: grid;
        place-items: center;
        width: 150px;
        height: 150px;
        border-radius: 50%;
        flex: 0 0 auto;
        box-shadow: 0 14px 30px rgba(239, 124, 83, 0.18);
      }

      .score-ring-inner {
        display: grid;
        place-items: center;
        align-content: center;
        gap: 0.15rem;
        width: 118px;
        height: 118px;
        border-radius: 50%;
        background: var(--surface-strong);
      }

      .score-ring-inner strong {
        font-size: 1.7rem;
        line-height: 1;
      }

      .score-ring-inner span {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: var(--muted);
        font-weight: 700;
      }

      .result-hero-copy {
        display: grid;
        gap: 0.45rem;
        flex: 1 1 260px;
      }

      .result-hero-copy h2 {
        margin: 0;
        font-size: 1.45rem;
      }

      .result-remark {
        margin: 0;
        color: var(--muted);
        line-height: 1.55;
      }

      .result-hero-meta {
        display: flex;
        align-items: center;
        gap: 0.9rem;
        flex-wrap: wrap;
      }

      .result-score-line {
        color: var(--muted);
        font-size: 0.98rem;
      }

      .result-score-line strong {
        font-size: 1.35rem;
        color: var(--text);
      }

      .grade-badge {
        padding: 0.4rem 0.85rem;
        border-radius: 999px;
        font-size: 0.78rem;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }

      .grade-excellent {
        background: rgba(11, 139, 97, 0.16);
        color: var(--success);
      }

      .grade-good {
        background: rgba(239, 124, 83, 0.16);
        color: var(--accent-dark);
      }

      .grade-average {
        background: rgba(198, 147, 38, 0.18);
        color: #a46c00;
      }

      .grade-low {
        background: rgba(179, 65, 53, 0.14);
        color: var(--danger);
      }

      .result-breakdown {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 1rem;
        margin: 1.25rem 0 0;
        padding: 1.25rem;
        background: rgba(255, 255, 255, 0.5);
        border-radius: 16px;
      }

      .result-stat {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
        text-align: center;
      }

      .result-label {
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--muted);
        font-weight: 600;
      }

      .result-value {
        font-size: 1.65rem;
        font-weight: 800;
        line-height: 1.1;
      }

      .result-sub {
        font-size: 0.72rem;
        color: var(--muted);
      }

      .result-correct { color: #58b368; }
      .result-wrong { color: #ef6b63; }
      .result-skipped { color: #6aa9ff; }
      .result-accuracy { color: var(--accent-dark); }

      .result-distribution {
        display: grid;
        gap: 0.65rem;
        margin-top: 1rem;
      }

      .distribution-bar {
        display: flex;
        height: 12px;
        border-radius: 999px;
        overflow: hidden;
        background: rgba(31, 41, 51, 0.08);
      }

      .distribution-segment {
        display: block;
        height: 100%;
      }

      .distribution-correct { background: #58b368; }
      .distribution-wrong { background: #ef6b63; }
      .distribution-skipped { background: #6aa9ff; }

      .distribution-legend {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        font-size: 0.82rem;
        color: var(--muted);
        font-weight: 600;
      }

      .distribution-legend span {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
      }

      .legend-dot {
        display: inline-block;
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }

      .legend-dot-correct { background: #58b368; }
      .legend-dot-wrong { background: #ef6b63; }
      .legend-dot-skipped { background: #6aa9ff; }

      .result-details {
        display: grid;
        gap: 0.15rem;
        margin-top: 1rem;
        padding: 1rem 1.1rem;
        border-radius: 16px;
        background: rgba(255, 255, 255, 0.5);
      }

      .result-detail-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 1rem;
        padding: 0.5rem 0;
        border-bottom: 1px dashed rgba(31, 41, 51, 0.08);
        font-size: 0.92rem;
      }

      .result-detail-row:last-child {
        border-bottom: none;
      }

      .result-detail-row span {
        color: var(--muted);
      }

      .result-detail-row strong {
        text-align: right;
      }

      .scorecard-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 1.25rem;
      }

      @media (max-width: 640px) {
        .scorecard-modal { padding: 1rem; }
        .result-breakdown { grid-template-columns: repeat(2, 1fr); }
        .result-hero { justify-content: center; text-align: center; }
        .result-hero-meta { justify-content: center; }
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

  @Input() attemptId: string | null = null;
  @Input() showAnswers = false;
  @Output() readonly closed = new EventEmitter<void>();

  readonly card = this._card.asReadonly();

  private readonly percentage = computed(() => this._card()?.percentage ?? 0);

  readonly gradeLabel = computed(() => gradeLabelFor(this.percentage()));
  readonly gradeRemark = computed(() => gradeRemarkFor(this.percentage()));
  readonly gradeClass = computed(() => gradeClassFor(this.percentage()));

  readonly scoreRingBackground = computed(() => {
    const value = Math.max(0, Math.min(100, this.percentage()));
    return `conic-gradient(var(--accent) ${value}%, rgba(31, 41, 51, 0.09) ${value}% 100%)`;
  });

  readonly accuracy = computed(() => {
    const card = this._card();
    if (!card) {
      return 0;
    }
    const attempted = card.correctCount + card.wrongCount;
    return attempted === 0 ? 0 : Number(((card.correctCount / attempted) * 100).toFixed(2));
  });

  readonly totalQuestions = computed(() => {
    const card = this._card();
    if (!card) {
      return 0;
    }
    return card.totalQuestions ?? card.correctCount + card.wrongCount + card.skippedCount;
  });

  readonly attemptedCount = computed(() => {
    const card = this._card();
    if (!card) {
      return 0;
    }
    return card.attemptedCount ?? card.correctCount + card.wrongCount;
  });

  readonly formattedTimeTaken = computed(() => formatDuration(this._card()?.timeTakenSeconds ?? 0));

  readonly correctShare = computed(() => distributionShare(this._card()?.correctCount ?? 0, this.totalQuestions()));
  readonly wrongShare = computed(() => distributionShare(this._card()?.wrongCount ?? 0, this.totalQuestions()));
  readonly skippedShare = computed(() => distributionShare(this._card()?.skippedCount ?? 0, this.totalQuestions()));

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
