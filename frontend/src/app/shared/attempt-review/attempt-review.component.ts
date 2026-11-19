import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { AttemptReview, AttemptReviewQuestion } from '../../core/models/quiz.model';
import { QuizService } from '../../core/services/quiz.service';
import { gradeClass as gradeClassFor, gradeLabel as gradeLabelFor } from '../../shared/grading';

@Component({
  selector: 'app-attempt-review',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="panel answer-review">
      <div class="review-heading" *ngIf="!compact">
        <div>
          <span class="eyebrow">{{ isAdminView() ? 'Player Answer Review' : 'Answer Review' }}</span>
          <h2>{{ review()?.quiz?.title || (isAdminView() ? 'Player answers' : 'Your answers') }}</h2>
          <p class="muted" *ngIf="review() as data">{{ data.quiz.category }} • {{ data.quiz.difficulty }}</p>
          <p class="review-player" *ngIf="isAdminView() && review()?.player">
            <strong>Player:</strong> {{ review()?.player?.name }}
            <span *ngIf="review()?.player?.email">({{ review()?.player?.email }})</span>
          </p>
        </div>
        <span
          class="review-status"
          *ngIf="review() as data"
          [class.review-status-unlocked]="data.answerKeyUnlocked"
        >
          {{ data.answerKeyUnlocked ? 'Answer key unlocked' : 'Answer key locked' }}
        </span>
      </div>

      <p class="muted" *ngIf="loading()">Loading answer review...</p>
      <p class="error" *ngIf="errorMessage()">{{ errorMessage() }}</p>

      <ng-container *ngIf="review() as data">
        <div class="review-score-card" *ngIf="!compact">
          <div class="review-score-ring" [style.background]="scoreRingBackground()">
            <div class="review-score-ring-inner">
              <strong>{{ data.attempt.percentage }}%</strong>
              <span>Score</span>
            </div>
          </div>

          <div class="review-score-body">
            <div class="review-score-head">
              <strong class="review-score-marks">{{ data.attempt.score }} / {{ data.attempt.maxScore }} marks</strong>
              <span class="review-grade" [ngClass]="gradeClass()">Grade {{ gradeLabel() }}</span>
            </div>

            <div class="review-score-stats">
              <span class="review-score-stat review-score-correct"><strong>{{ data.attempt.correctCount }}</strong> Correct</span>
              <span class="review-score-stat review-score-wrong"><strong>{{ data.attempt.wrongCount }}</strong> Wrong</span>
              <span class="review-score-stat review-score-skipped"><strong>{{ data.attempt.skippedCount }}</strong> Skipped</span>
              <span class="review-score-stat review-score-accuracy"><strong>{{ data.attempt.accuracy ?? 0 }}%</strong> Accuracy</span>
            </div>

            <div class="review-score-meta">
              <span>
                Attempted
                <strong>{{ data.attempt.attemptedCount ?? (data.attempt.correctCount + data.attempt.wrongCount) }} / {{ data.attempt.totalQuestions ?? data.questions.length }}</strong>
              </span>
              <span>Correct marks <strong>{{ data.attempt.marksFromCorrect ?? 0 }}</strong></span>
              <span>Negative marks <strong>{{ data.attempt.negativeMarksLost ?? 0 }}</strong></span>
              <span>Submitted <strong>{{ data.attempt.submittedAt | date: 'medium' }}</strong></span>
            </div>
          </div>
        </div>

        <div class="review-locked" *ngIf="!compact && !data.answerKeyUnlocked">
          <strong>🔒 Correct answers are hidden</strong>
          <p *ngIf="data.viewerIsAdmin">Unlock this quiz's answer key from its quiz card to reveal correct answers and explanations here.</p>
          <p *ngIf="!data.viewerIsAdmin">Your admin must use this quiz's unique secret to reveal the correct answers and explanations.</p>
          <button class="secondary-button" type="button" (click)="load()" [disabled]="loading()">
            {{ loading() ? 'Checking...' : 'Check again' }}
          </button>
        </div>

        <div class="compact-review-heading" *ngIf="compact">
          <span class="eyebrow">Answer Review</span>
          <h3>Your answers with the released answer key</h3>
        </div>

        <div class="review-list">
          <article class="review-question" *ngFor="let question of data.questions; let index = index">
            <div class="review-question-head">
              <h3>Question {{ index + 1 }}</h3>
              <span class="review-badge" *ngIf="data.answerKeyUnlocked" [ngClass]="badgeClass(question)">
                {{ badgeLabel(question) }}
              </span>
            </div>

            <p class="review-question-text">{{ question.questionText }}</p>

            <div
              *ngIf="question.imageUrl as imageUrl"
              class="review-image-wrap"
              (mouseenter)="openImageZoom(imageUrl)"
              (mouseleave)="scheduleImageZoomClose()"
            >
              <img
                [src]="trustedImage(imageUrl)"
                [alt]="'Image for question ' + (index + 1)"
                class="review-question-image"
                (load)="clearImageFailure(imageUrl)"
                (error)="markImageFailed(imageUrl)"
              />
              <span class="image-zoom-hint">Hover to enlarge</span>
            </div>
            <p class="review-image-error" *ngIf="imageFailed(question.imageUrl ?? '')">
              Image could not be loaded.
            </p>

            <div class="review-options">
              <div
                class="review-option"
                *ngFor="let option of question.options"
                [class.review-option-selected]="option._id === question.selectedOptionId"
                [class.review-option-correct]="data.answerKeyUnlocked && option._id === question.correctOptionId"
                [class.review-option-wrong]="data.answerKeyUnlocked && option._id === question.selectedOptionId && option._id !== question.correctOptionId"
              >
                <span>{{ option.text }}</span>
                <span class="review-tags">
                  <span
                    class="review-tag review-tag-correct"
                    *ngIf="data.answerKeyUnlocked && option._id === question.correctOptionId"
                  >
                    Correct answer
                  </span>
                  <span
                    class="review-tag review-tag-your"
                    *ngIf="option._id === question.selectedOptionId"
                  >
                    {{ isAdminView() ? "Player's answer" : 'Your answer' }}
                  </span>
                </span>
              </div>
            </div>

            <div class="review-meta">
              <span><strong>{{ isAdminView() ? "Player's answer:" : 'Your answer:' }}</strong> {{ question.selectedOptionText || 'Not answered' }}</span>
              <span *ngIf="data.answerKeyUnlocked">
                <strong>Correct answer:</strong> {{ question.correctOptionText || '—' }}
              </span>
              <span *ngIf="data.answerKeyUnlocked">
                <strong>Marks:</strong> {{ question.pointsAwarded }} / {{ question.points }}
              </span>
            </div>

            <div class="review-explanation" *ngIf="data.answerKeyUnlocked && question.explanation">
              <strong>Explanation</strong>
              <p>{{ question.explanation }}</p>
            </div>

            <p class="review-hidden-note" *ngIf="!data.answerKeyUnlocked">
              The correct answer and explanation will appear here once the admin unlocks the answer key.
            </p>
          </article>
        </div>
      </ng-container>

      <div
        class="image-zoom-overlay"
        *ngIf="zoomedImage() as zoomedUrl"
        (mouseenter)="openImageZoom(zoomedUrl)"
        (mouseleave)="scheduleImageZoomClose()"
        (click)="closeImageZoom()"
      >
        <img [src]="trustedImage(zoomedUrl)" alt="Enlarged question image" />
        <span class="image-zoom-close-hint">Click to close</span>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .answer-review {
        display: grid;
        gap: 1.25rem;
      }

      .review-score-card {
        display: flex;
        align-items: center;
        gap: 1.25rem;
        flex-wrap: wrap;
        padding: 1.1rem 1.25rem;
        border-radius: 20px;
        background: rgba(255, 255, 255, 0.6);
        border: 1px solid rgba(31, 41, 51, 0.08);
      }

      .review-score-ring {
        display: grid;
        place-items: center;
        width: 104px;
        height: 104px;
        border-radius: 50%;
        flex: 0 0 auto;
      }

      .review-score-ring-inner {
        display: grid;
        place-items: center;
        align-content: center;
        gap: 0.1rem;
        width: 82px;
        height: 82px;
        border-radius: 50%;
        background: var(--surface-strong);
      }

      .review-score-ring-inner strong {
        font-size: 1.2rem;
        line-height: 1;
      }

      .review-score-ring-inner span {
        font-size: 0.62rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--muted);
        font-weight: 700;
      }

      .review-score-body {
        display: grid;
        gap: 0.6rem;
        flex: 1 1 300px;
      }

      .review-score-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .review-score-marks {
        font-size: 1.15rem;
      }

      .review-grade {
        padding: 0.3rem 0.7rem;
        border-radius: 999px;
        font-size: 0.72rem;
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

      .review-score-stats {
        display: flex;
        gap: 0.6rem;
        flex-wrap: wrap;
      }

      .review-score-stat {
        padding: 0.4rem 0.7rem;
        border-radius: 999px;
        font-size: 0.82rem;
        font-weight: 600;
        background: rgba(31, 41, 51, 0.05);
        color: var(--muted);
      }

      .review-score-stat strong {
        color: var(--text);
      }

      .review-score-correct strong {
        color: var(--success);
      }

      .review-score-wrong strong {
        color: var(--danger);
      }

      .review-score-skipped strong {
        color: #4b8fe2;
      }

      .review-score-accuracy strong {
        color: var(--accent-dark);
      }

      .review-score-meta {
        display: flex;
        gap: 0.5rem 1rem;
        flex-wrap: wrap;
        font-size: 0.8rem;
        color: var(--muted);
      }

      .review-score-meta strong {
        color: var(--text);
      }

      @media (max-width: 640px) {
        .review-score-card {
          justify-content: center;
          text-align: center;
        }

        .review-score-body {
          justify-items: center;
        }

        .review-score-head {
          justify-content: center;
        }

        .review-score-stats,
        .review-score-meta {
          justify-content: center;
        }
      }

      .review-heading,
      .review-question-head,
      .review-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .review-heading h2 {
        margin: 0.35rem 0 0.25rem;
      }

      .review-player {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        margin: 0.35rem 0 0;
        padding: 0.35rem 0.7rem;
        border-radius: 999px;
        background: rgba(239, 124, 83, 0.12);
        color: var(--muted);
        font-size: 0.82rem;
      }

      .review-player strong {
        color: var(--text);
      }

      .review-status {
        padding: 0.55rem 0.9rem;
        border-radius: 999px;
        background: rgba(179, 65, 53, 0.12);
        color: var(--danger);
        font-weight: 700;
        white-space: nowrap;
      }

      .review-status-unlocked {
        background: rgba(11, 139, 97, 0.14);
        color: var(--success);
      }

      .review-locked {
        display: grid;
        gap: 0.75rem;
        justify-items: start;
        padding: 1.25rem;
        border-radius: 18px;
        background: rgba(255, 255, 255, 0.6);
        border: 1px dashed rgba(31, 41, 51, 0.18);
      }

      .review-locked p {
        margin: 0;
        color: var(--muted);
      }

      .compact-review-heading {
        display: grid;
        gap: 0.25rem;
        margin: 1.5rem 0 0;
      }

      .compact-review-heading h3 {
        margin: 0;
        font-size: 1.15rem;
      }

      .review-list {
        display: grid;
        gap: 1rem;
        margin-top: 0.85rem;
      }

      .review-question {
        display: grid;
        gap: 0.9rem;
        padding: 1.25rem;
        border-radius: 20px;
        background: rgba(255, 255, 255, 0.64);
        border: 1px solid rgba(31, 41, 51, 0.08);
      }

      .review-question-head h3 {
        margin: 0;
      }

      .review-question-text {
        margin: 0;
        font-size: 1.05rem;
        line-height: 1.6;
      }

      .review-image-wrap {
        position: relative;
        display: inline-block;
        width: fit-content;
        max-width: 100%;
      }

      .review-question-image {
        cursor: zoom-in;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }

      .review-image-wrap:hover .review-question-image {
        transform: scale(1.04);
        box-shadow: 0 14px 32px rgba(58, 40, 27, 0.18);
      }

      .review-image-error {
        margin: 0;
        color: var(--danger);
        font-size: 0.82rem;
      }

      .image-zoom-hint {
        position: absolute;
        right: 0.6rem;
        bottom: 0.6rem;
        padding: 0.25rem 0.55rem;
        border-radius: 999px;
        background: rgba(31, 41, 51, 0.72);
        color: #fff;
        font-size: 0.7rem;
        pointer-events: none;
      }

      .image-zoom-overlay {
        position: fixed;
        inset: 0;
        z-index: 2000;
        display: grid;
        place-items: center;
        padding: 2rem;
        background: rgba(15, 20, 26, 0.82);
        cursor: zoom-out;
      }

      .image-zoom-overlay img {
        max-width: 94vw;
        max-height: 88vh;
        border-radius: 18px;
        box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
        object-fit: contain;
      }

      .image-zoom-close-hint {
        position: absolute;
        bottom: 1.25rem;
        color: rgba(255, 255, 255, 0.85);
        font-size: 0.85rem;
      }

      .review-options {
        display: grid;
        gap: 0.6rem;
      }

      .review-option {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.75rem;
        padding: 0.8rem 0.95rem;
        border-radius: 14px;
        border: 1px solid rgba(31, 41, 51, 0.12);
        background: rgba(255, 255, 255, 0.8);
      }

      .review-option-selected {
        border-color: var(--accent);
        box-shadow: 0 8px 20px rgba(239, 124, 83, 0.14);
      }

      .review-option-correct {
        border-color: var(--success);
        background: rgba(11, 139, 97, 0.08);
      }

      .review-option-wrong {
        border-color: var(--danger);
        background: rgba(179, 65, 53, 0.08);
      }

      .review-tags {
        display: flex;
        gap: 0.4rem;
        flex-wrap: wrap;
        justify-content: flex-end;
      }

      .review-tag {
        padding: 0.28rem 0.6rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }

      .review-tag-correct {
        background: rgba(11, 139, 97, 0.16);
        color: var(--success);
      }

      .review-tag-your {
        background: rgba(239, 124, 83, 0.18);
        color: var(--accent-dark);
      }

      .review-meta {
        justify-content: flex-start;
        color: var(--muted);
        font-size: 0.92rem;
      }

      .review-meta strong {
        color: var(--text);
      }

      .review-badge {
        padding: 0.35rem 0.75rem;
        border-radius: 999px;
        font-weight: 700;
        font-size: 0.8rem;
      }

      .review-badge-correct {
        background: rgba(11, 139, 97, 0.16);
        color: var(--success);
      }

      .review-badge-wrong {
        background: rgba(179, 65, 53, 0.14);
        color: var(--danger);
      }

      .review-badge-skipped {
        background: rgba(95, 108, 123, 0.16);
        color: var(--muted);
      }

      .review-explanation {
        padding: 0.9rem 1rem;
        border-radius: 14px;
        background: rgba(239, 124, 83, 0.1);
        border-left: 4px solid var(--accent);
      }

      .review-explanation p {
        margin: 0.35rem 0 0;
        color: var(--muted);
        line-height: 1.6;
      }

      .review-hidden-note {
        margin: 0;
        color: var(--muted);
        font-size: 0.9rem;
        font-style: italic;
      }

      @media (max-width: 640px) {
        .review-option {
          grid-template-columns: 1fr;
        }

        .review-tags {
          justify-content: flex-start;
        }
      }
    `
  ]
})
export class AttemptReviewComponent implements OnChanges {
  @Input({ required: true }) attemptId!: string;
  @Input() compact = false;

  private readonly quizService = inject(QuizService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly review = signal<AttemptReview | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly zoomedImage = signal<string | null>(null);
  readonly failedImageUrls = signal<string[]>([]);
  private zoomCloseTimer: ReturnType<typeof setTimeout> | null = null;
  readonly gradeLabel = computed(() => gradeLabelFor(this.review()?.attempt.percentage ?? 0));
  readonly gradeClass = computed(() => gradeClassFor(this.review()?.attempt.percentage ?? 0));
  readonly isAdminView = computed(() => this.review()?.viewerIsAdmin === true);
  readonly scoreRingBackground = computed(() => {
    const percentage = Math.max(0, Math.min(100, this.review()?.attempt.percentage ?? 0));
    return `conic-gradient(var(--accent) ${percentage}%, rgba(31, 41, 51, 0.09) ${percentage}% 100%)`;
  });

  trustedImage(imageUrl: string): SafeUrl {
    return this.sanitizer.bypassSecurityTrustUrl(imageUrl);
  }

  imageFailed(imageUrl: string): boolean {
    return this.failedImageUrls().includes(imageUrl);
  }

  markImageFailed(imageUrl: string): void {
    if (!this.imageFailed(imageUrl)) {
      this.failedImageUrls.update((urls) => [...urls, imageUrl]);
    }
  }

  clearImageFailure(imageUrl: string): void {
    this.failedImageUrls.update((urls) => urls.filter((url) => url !== imageUrl));
  }

  openImageZoom(imageUrl: string): void {
    if (this.zoomCloseTimer) {
      clearTimeout(this.zoomCloseTimer);
      this.zoomCloseTimer = null;
    }
    this.zoomedImage.set(imageUrl);
  }

  scheduleImageZoomClose(): void {
    if (this.zoomCloseTimer) {
      clearTimeout(this.zoomCloseTimer);
    }
    this.zoomCloseTimer = setTimeout(() => {
      this.zoomedImage.set(null);
      this.zoomCloseTimer = null;
    }, 150);
  }

  closeImageZoom(): void {
    if (this.zoomCloseTimer) {
      clearTimeout(this.zoomCloseTimer);
      this.zoomCloseTimer = null;
    }
    this.zoomedImage.set(null);
  }

  ngOnChanges(): void {
    if (this.attemptId) {
      this.load();
    }
  }

  load(): void {
    if (!this.attemptId || this.loading()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');
    this.review.set(null);

    this.quizService.getAttemptReview(this.attemptId).subscribe({
      next: (review) => {
        this.review.set(review);
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error.error?.message ?? 'Unable to load the answer review.');
        this.loading.set(false);
      }
    });
  }

  badgeLabel(question: AttemptReviewQuestion): string {
    if (!question.selectedOptionId) {
      return 'Skipped';
    }

    return question.isCorrect ? 'Correct' : 'Wrong';
  }

  badgeClass(question: AttemptReviewQuestion): string {
    if (!question.selectedOptionId) {
      return 'review-badge-skipped';
    }

    return question.isCorrect ? 'review-badge-correct' : 'review-badge-wrong';
  }
}
