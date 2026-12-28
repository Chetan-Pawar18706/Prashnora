import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AttemptHistory, Quiz } from '../../core/models/quiz.model';
import { AuthService } from '../../core/services/auth.service';
import { QuizService } from '../../core/services/quiz.service';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { AttemptScorecardComponent, AttemptScorecardData } from '../../shared/attempt-scorecard/attempt-scorecard.component';
import { BrandLogoComponent } from '../../shared/brand-logo/brand-logo.component';
import {
  filterAttempts,
  filterQuizzes,
  filterRecentAttempts,
  formatAttemptDate,
  getTotalMarks,
  hasNegativeMarking
} from './dashboard-page.filters';
import { RecentAttempt } from './dashboard-page.types';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, FormsModule, AttemptScorecardComponent, BrandLogoComponent],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.css'
})
export class DashboardPageComponent {
  readonly authService = inject(AuthService);
  private readonly quizService = inject(QuizService);
  private readonly settingsService = inject(SettingsService);
  private readonly toast = inject(ToastService);
  readonly teamModeEnabled = signal<boolean | null>(null);

  // Data
  readonly quizzes = signal<Quiz[]>([]);
  readonly attempts = signal<AttemptHistory[]>([]);
  readonly adminMetrics = signal({ totalAttempts: 0, totalQuizzes: 0 });
  readonly recentAttempts = signal<RecentAttempt[]>([]);

  // Search
  readonly quizSearchQuery = signal('');
  readonly appliedQuizSearchQuery = signal('');
  readonly attemptSearchQuery = signal('');
  readonly appliedAttemptSearchQuery = signal('');

  // Admin attempt filters
  readonly filterStudentName = signal('');
  readonly filterCategory = signal('');
  readonly filterLevel = signal('');
  readonly filterDate = signal('');
  readonly filterQuizTitle = signal('');

  // UI state
  readonly loading = signal(true);
  readonly togglingQuizId = signal<string | null>(null);
  readonly deletingQuizId = signal<string | null>(null);
  readonly deletingAttemptId = signal<string | null>(null);
  readonly unlockingQuizId = signal<string | null>(null);
  readonly lockingQuizId = signal<string | null>(null);
  readonly answerKeyInputs = signal<Record<string, string>>({});
  readonly answerKeyFeedback = signal<Record<string, { type: 'pending' | 'success' | 'error'; message: string }>>({});
  readonly actionError = signal('');
  readonly loadError = signal('');
  readonly selectedScorecard = signal<AttemptScorecardData | null>(null);
  readonly scorecardAttemptId = signal<string | null>(null);
  readonly scorecardShowAnswers = signal(false);
  private scorecardOpenRequestId = 0;

  // Shared helpers used by the template
  readonly formatAttemptDate = formatAttemptDate;
  readonly getTotalMarks = getTotalMarks;
  readonly hasNegativeMarking = hasNegativeMarking;

  readonly userInitial = computed(() => {
    const name = this.authService.currentUser()?.name ?? 'P';
    return name.trim().charAt(0).toUpperCase() || 'P';
  });
  readonly teamNumber = computed(() =>
    this.teamModeEnabled() === true ? this.authService.currentUser()?.teamNumber ?? null : null
  );
  readonly featuredQuiz = computed(() => this.quizzes()[0] ?? null);
  readonly publishedQuizCount = computed(() => this.quizzes().filter((quiz) => quiz.isPublished).length);
  readonly draftQuizCount = computed(() => this.quizzes().filter((quiz) => !quiz.isPublished).length);

  readonly bestScore = computed(() =>
    this.attempts().length ? Math.max(...this.attempts().map((attempt) => attempt.percentage)) : 0
  );
  readonly latestScore = computed(() => this.attempts()[0]?.percentage ?? 0);
  readonly latestAttemptSummary = computed(() => {
    const latest = this.recentAttempts()[0];
    if (!latest) {
      return 'No recent submissions yet.';
    }

    return `${latest.user.name} scored ${latest.percentage}% in ${latest.quiz.title}.`;
  });
  readonly attemptedQuizIds = computed(
    () =>
      new Set(
        this.attempts()
          .map((attempt) => attempt.quiz?._id)
          .filter((id): id is string => Boolean(id))
      )
  );

  readonly filteredQuizzes = computed(() => filterQuizzes(this.quizzes(), this.appliedQuizSearchQuery()));
  readonly filteredAttempts = computed(() => filterAttempts(this.attempts(), this.appliedAttemptSearchQuery()));
  readonly filteredRecentAttempts = computed(() =>
    filterRecentAttempts(this.recentAttempts(), {
      studentName: this.filterStudentName(),
      quizTitle: this.filterQuizTitle(),
      category: this.filterCategory(),
      level: this.filterLevel(),
      date: this.filterDate()
    })
  );

  constructor() {
    this.settingsService.getPublicSettings().subscribe({
      next: ({ settings }) => this.teamModeEnabled.set(settings.teamModeEnabled !== false),
      error: () => this.teamModeEnabled.set(true)
    });
    this.loadDashboard();
  }

  isQuizAttempted(quizId: string): boolean {
    return this.attemptedQuizIds().has(quizId);
  }

  loadDashboard(): void {
    this.loadError.set('');
    this.loading.set(true);

    const handleError = (error: any) => {
      this.loadError.set(
        error?.error?.message ?? 'Unable to load the dashboard. Check that the backend is running and try again.'
      );
      this.loading.set(false);
    };

    if (this.authService.isAdmin()) {
      this.quizService.getAllQuizzes().subscribe({
        next: (response) => {
          this.quizzes.set(response.quizzes);
          this.loading.set(false);
        },
        error: handleError
      });

      this.quizService.getAdminOverview().subscribe({
        next: (response) => {
          this.adminMetrics.set(response.metrics);
          this.recentAttempts.set(response.recentAttempts);
          this.loading.set(false);
        },
        error: handleError
      });
      return;
    }

    this.quizService.getPublishedQuizzes().subscribe({
      next: (response) => {
        this.quizzes.set(response.quizzes);
        this.loading.set(false);
      },
      error: handleError
    });

    this.quizService.getAttemptHistory().subscribe({
      next: (response) => {
        this.attempts.set(response.attempts);
        this.loading.set(false);
      },
      error: handleError
    });
  }

  toggleQuizStatus(quiz: Quiz): void {
    if (!quiz._id || this.togglingQuizId()) {
      return;
    }

    this.actionError.set('');
    this.togglingQuizId.set(quiz._id);

    this.quizService.updateQuiz(quiz._id, { isPublished: !quiz.isPublished }).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === updatedQuiz._id ? updatedQuiz : item)));
        this.toast.success(updatedQuiz.isPublished ? 'Quiz published.' : 'Quiz moved back to drafts.');
        this.togglingQuizId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to update quiz status.';
        this.actionError.set(message);
        this.toast.error(message);
        this.togglingQuizId.set(null);
      }
    });
  }

  answerKeyValue(quizId: string): string {
    return this.answerKeyInputs()[quizId] ?? '';
  }

  onAnswerKeyInput(quizId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.answerKeyInputs.update((inputs) => ({ ...inputs, [quizId]: value }));
    this.answerKeyFeedback.update((feedback) => {
      const nextFeedback = { ...feedback };
      delete nextFeedback[quizId];
      return nextFeedback;
    });
  }

  openScorecard(
    attempt: AttemptHistory & { user?: { name: string; email?: string } },
    withAnswers = false
  ): void {
    if (withAnswers && attempt.quiz?._id) {
      // The cached isAnswerKeyUnlocked flag can be stale if an admin locked the
      // key in another tab; confirm with the backend before showing answers.
      const requestId = ++this.scorecardOpenRequestId;
      this.quizService.getQuizById(attempt.quiz._id).subscribe({
        next: ({ quiz }) => {
          if (requestId !== this.scorecardOpenRequestId) {
            return;
          }
          const isUnlocked = quiz.isAnswerKeyUnlocked === true;
          this.setRecentQuizUnlockState(attempt.quiz._id, isUnlocked);
          this.showScorecard(attempt, isUnlocked);
        },
        error: () => {
          if (requestId === this.scorecardOpenRequestId) {
            this.showScorecard(attempt, false);
          }
        }
      });
      return;
    }

    this.showScorecard(attempt, false);
  }

  closeScorecard(): void {
    this.scorecardOpenRequestId += 1;
    this.selectedScorecard.set(null);
    this.scorecardAttemptId.set(null);
    this.scorecardShowAnswers.set(false);
  }

  private showScorecard(
    attempt: AttemptHistory & { user?: { name: string; email?: string } },
    withAnswers: boolean
  ): void {
    this.scorecardAttemptId.set(withAnswers ? attempt._id : null);
    this.scorecardShowAnswers.set(withAnswers);
    this.selectedScorecard.set({
      quizTitle: attempt.quiz.title,
      score: attempt.score,
      maxScore: attempt.maxScore,
      percentage: attempt.percentage,
      correctCount: attempt.correctCount,
      wrongCount: attempt.wrongCount,
      skippedCount: attempt.skippedCount,
      totalQuestions: attempt.totalQuestions,
      attemptedCount: attempt.attemptedCount,
      marksFromCorrect: attempt.marksFromCorrect,
      negativeMarksLost: attempt.negativeMarksLost,
      timeTakenSeconds: attempt.timeTakenSeconds,
      durationInMinutes: attempt.quiz.durationInMinutes,
      submittedAt: attempt.submittedAt,
      playerName: attempt.user?.name,
      playerEmail: attempt.user?.email
    });
  }

  unlockAnswerKey(quiz: Quiz): void {
    if (!quiz._id || this.unlockingQuizId()) {
      return;
    }

    const secretKey = this.answerKeyValue(quiz._id).trim();
    if (!secretKey) {
      this.actionError.set('Enter this quiz’s unique answer-key secret to unlock its answers.');
      return;
    }

    this.actionError.set('');
    this.answerKeyFeedback.update((feedback) => ({
      ...feedback,
      [quiz._id as string]: { type: 'pending', message: 'Checking this quiz’s secret…' }
    }));
    this.unlockingQuizId.set(quiz._id);

    this.quizService.unlockAnswerKey(quiz._id, secretKey).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        const unlockedQuiz = { ...updatedQuiz, isAnswerKeyUnlocked: true };
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === unlockedQuiz._id ? unlockedQuiz : item)));
        this.setRecentQuizUnlockState(unlockedQuiz._id, true);
        this.answerKeyFeedback.update((feedback) => ({
          ...feedback,
          [quiz._id as string]: { type: 'success', message: 'Answer key unlocked for this quiz.' }
        }));
        this.answerKeyInputs.update((inputs) => {
          const nextInputs = { ...inputs };
          delete nextInputs[quiz._id as string];
          return nextInputs;
        });
        this.toast.success('Answer key unlocked.');
        this.unlockingQuizId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to unlock the answer key.';
        this.actionError.set(message);
        this.toast.error(message);
        this.answerKeyFeedback.update((feedback) => ({
          ...feedback,
          [quiz._id as string]: { type: 'error', message }
        }));
        this.unlockingQuizId.set(null);
      }
    });
  }

  lockAnswerKey(quiz: Quiz): void {
    if (!quiz._id || this.lockingQuizId() || !confirm(`Hide correct answers and explanations for "${quiz.title}"?`)) {
      return;
    }

    this.actionError.set('');
    this.lockingQuizId.set(quiz._id);

    this.quizService.lockAnswerKey(quiz._id).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === updatedQuiz._id ? updatedQuiz : item)));
        this.setRecentQuizUnlockState(updatedQuiz._id, updatedQuiz.isAnswerKeyUnlocked === true);
        this.toast.success('Answer key locked.');
        this.lockingQuizId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to lock the answer key.';
        this.actionError.set(message);
        this.toast.error(message);
        this.lockingQuizId.set(null);
      }
    });
  }

  deleteQuiz(quiz: Quiz): void {
    if (
      !quiz._id ||
      this.deletingQuizId() ||
      !confirm(`Delete "${quiz.title}"? This also deletes every attempt recorded for this quiz and cannot be undone.`)
    ) {
      return;
    }

    this.actionError.set('');
    this.deletingQuizId.set(quiz._id);

    this.quizService.deleteQuiz(quiz._id).subscribe({
      next: ({ deletedAttempts }) => {
        this.quizzes.update((quizzes) => quizzes.filter((item) => item._id !== quiz._id));
        this.recentAttempts.update((attempts) => attempts.filter((item) => item.quiz._id !== quiz._id));
        this.adminMetrics.update((metrics) => ({
          totalQuizzes: Math.max(0, metrics.totalQuizzes - 1),
          totalAttempts: Math.max(0, metrics.totalAttempts - deletedAttempts)
        }));
        this.toast.success(`Quiz deleted. ${deletedAttempts} attempt(s) removed.`);
        this.deletingQuizId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to delete quiz.';
        this.actionError.set(message);
        this.toast.error(message);
        this.deletingQuizId.set(null);
      }
    });
  }

  deleteAttempt(attemptId: string): void {
    if (
      !attemptId ||
      this.deletingAttemptId() ||
      !confirm('Are you sure you want to delete this attempt? This action cannot be undone.')
    ) {
      return;
    }

    this.actionError.set('');
    this.deletingAttemptId.set(attemptId);

    this.quizService.deleteAttempt(attemptId).subscribe({
      next: () => {
        this.attempts.update((attempts) => attempts.filter((item) => item._id !== attemptId));
        this.recentAttempts.update((attempts) => attempts.filter((item) => item._id !== attemptId));
        this.adminMetrics.update((metrics) => ({
          ...metrics,
          totalAttempts: Math.max(0, metrics.totalAttempts - 1)
        }));
        this.toast.success('Attempt deleted.');
        this.deletingAttemptId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to delete attempt.';
        this.actionError.set(message);
        this.toast.error(message);
        this.deletingAttemptId.set(null);
      }
    });
  }

  onSearchChange(event: Event): void {
    this.attemptSearchQuery.set((event.target as HTMLInputElement).value);
  }

  applySearch(): void {
    this.appliedAttemptSearchQuery.set(this.attemptSearchQuery().trim());
  }

  clearSearch(): void {
    this.attemptSearchQuery.set('');
    this.appliedAttemptSearchQuery.set('');
  }

  onFilterChange(event: Event, filterType: 'studentName' | 'category' | 'level' | 'date' | 'quizTitle'): void {
    let value = '';
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      value = event.target.value;
    }

    switch (filterType) {
      case 'studentName':
        this.filterStudentName.set(value);
        break;
      case 'category':
        this.filterCategory.set(value);
        break;
      case 'level':
        this.filterLevel.set(value);
        break;
      case 'date':
        this.filterDate.set(value);
        break;
      case 'quizTitle':
        this.filterQuizTitle.set(value);
        break;
    }
  }

  hasActiveFilters(): boolean {
    return Boolean(
      this.filterStudentName() ||
        this.filterCategory() ||
        this.filterLevel() ||
        this.filterDate() ||
        this.filterQuizTitle()
    );
  }

  clearAllFilters(): void {
    this.filterStudentName.set('');
    this.filterCategory.set('');
    this.filterLevel.set('');
    this.filterDate.set('');
    this.filterQuizTitle.set('');
  }

  onQuizSearchChange(event: Event): void {
    this.quizSearchQuery.set((event.target as HTMLInputElement).value);
  }

  applyQuizSearch(): void {
    this.appliedQuizSearchQuery.set(this.quizSearchQuery().trim());
  }

  clearQuizSearch(): void {
    this.quizSearchQuery.set('');
    this.appliedQuizSearchQuery.set('');
  }

  private setRecentQuizUnlockState(quizId: string, isUnlocked: boolean): void {
    this.recentAttempts.update((attempts) =>
      attempts.map((attempt) =>
        attempt.quiz._id === quizId
          ? { ...attempt, quiz: { ...attempt.quiz, isAnswerKeyUnlocked: isUnlocked } }
          : attempt
      )
    );
    this.quizzes.update((quizzes) =>
      quizzes.map((quiz) => (quiz._id === quizId ? { ...quiz, isAnswerKeyUnlocked: isUnlocked } : quiz))
    );
  }
}

