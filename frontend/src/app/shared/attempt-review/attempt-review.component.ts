import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { AttemptReview, AttemptReviewQuestion } from '../../core/models/quiz.model';
import { QuizService } from '../../core/services/quiz.service';
import {
  formatDuration as formatDurationFor,
  gradeClass as gradeClassFor,
  gradeLabel as gradeLabelFor
} from '../../shared/grading';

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
              <span>Time taken <strong>{{ formatTimeTaken(data.attempt.timeTakenSeconds) }}</strong></span>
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
          <h3>
            {{ data.answerKeyUnlocked ? 'Your answers with the released answer key' : 'Your answers (answer key locked)' }}
          </h3>
        </div>

        <div class="review-list">
          <article class="review-question" *ngFor="let question of data.questions; let index = index">
            <div class="review-question-head">
              <h3>Question {{ index + 1 }}</h3>
              <span class="review-badge" *ngIf="data.answerKeyUnlocked" [ngClass]="badgeClass(question)">
                {{ badgeLabel(question) }}
              </span>
            </div>

            <div class="review-question-row" [class.review-question-row-with-image]="question.imageUrl">
              <p class="review-question-text">{{ question.questionText }}</p>
              <div
                *ngIf="question.imageUrl as imageUrl"
                class="review-image-wrap"
                (mouseenter)="hoveredImageUrl.set(imageUrl)"
                (mouseleave)="hoveredImageUrl.set(null)"
              >
                <img
                  [src]="trustedImage(imageUrl)"
                  [alt]="'Image for question ' + (index + 1)"
                  class="review-question-image"
                  referrerpolicy="no-referrer"
                  (load)="clearImageFailure(imageUrl)"
                  (error)="markImageFailed(imageUrl)"
                />
              </div>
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

      <div class="image-hover-preview" *ngIf="hoveredImageUrl() as hoveredUrl">
        <img
          [src]="trustedImage(hoveredUrl)"
          alt="Enlarged question image"
          referrerpolicy="no-referrer"
        />
      </div>
    </section>
  `,
  styleUrl: './attempt-review.component.css'
})
export class AttemptReviewComponent implements OnChanges {
  @Input({ required: true }) attemptId!: string;
  @Input() compact = false;

  private readonly quizService = inject(QuizService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly review = signal<AttemptReview | null>(null);
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly failedImageUrls = signal<string[]>([]);
  readonly hoveredImageUrl = signal<string | null>(null);
  readonly gradeLabel = computed(() => gradeLabelFor(this.review()?.attempt.percentage ?? 0));
  readonly gradeClass = computed(() => gradeClassFor(this.review()?.attempt.percentage ?? 0));
  readonly isAdminView = computed(() => this.review()?.viewerIsAdmin === true);
  readonly scoreRingBackground = computed(() => {
    const percentage = Math.max(0, Math.min(100, this.review()?.attempt.percentage ?? 0));
    return `conic-gradient(var(--accent) ${percentage}%, var(--border-strong) ${percentage}% 100%)`;
  });

  trustedImage(imageUrl: string): SafeUrl {
    return this.sanitizer.bypassSecurityTrustUrl(imageUrl);
  }

  formatTimeTaken(seconds?: number): string {
    return formatDurationFor(seconds ?? 0);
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

  private loadToken = 0;

  ngOnChanges(): void {
    this.load();
  }

  load(): void {
    const attemptId = this.attemptId;
    if (!attemptId) {
      return;
    }

    const token = ++this.loadToken;
    this.loading.set(true);
    this.errorMessage.set('');
    this.review.set(null);

    this.quizService.getAttemptReview(attemptId).subscribe({
      next: (review) => {
        if (token !== this.loadToken) {
          return;
        }
        this.review.set(review);
        this.loading.set(false);
      },
      error: (error: any) => {
        if (token !== this.loadToken) {
          return;
        }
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
