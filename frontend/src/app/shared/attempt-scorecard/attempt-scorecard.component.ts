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
  playerName?: string;
  playerEmail?: string;
  rankInQuiz?: number;
  rankOverall?: number;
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
          <div class="scorecard-modal-heading">
            <span class="eyebrow">Saved Result</span>

            <div class="scorecard-player" *ngIf="card()?.playerName as playerName">
              <span class="scorecard-player-avatar">{{ playerInitials() }}</span>
              <span class="scorecard-player-identity">
                <strong>{{ playerName }}</strong>
                <small *ngIf="card()?.playerEmail as playerEmail">{{ playerEmail }}</small>
              </span>
              <span class="scorecard-player-rank" *ngIf="card()?.rankInQuiz as rank">
                #{{ rank }} in quiz
              </span>
            </div>
          </div>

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
  styleUrl: './attempt-scorecard.component.css'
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

  readonly playerInitials = computed(() => {
    const name = this._card()?.playerName?.trim();
    if (!name) {
      return '';
    }
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  });

  private readonly percentage = computed(() => this._card()?.percentage ?? 0);

  readonly gradeLabel = computed(() => gradeLabelFor(this.percentage()));
  readonly gradeRemark = computed(() => gradeRemarkFor(this.percentage()));
  readonly gradeClass = computed(() => gradeClassFor(this.percentage()));

  readonly scoreRingBackground = computed(() => {
    const value = Math.max(0, Math.min(100, this.percentage()));
    return `conic-gradient(var(--accent) ${value}%, var(--border-strong) ${value}% 100%)`;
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
