import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AttemptHistory } from '../../core/models/quiz.model';
import { AuthService } from '../../core/services/auth.service';
import { QuizService } from '../../core/services/quiz.service';
import { SettingsService } from '../../core/services/settings.service';
import { ThemeService } from '../../core/services/theme.service';
import {
  AttemptScorecardComponent,
  AttemptScorecardData
} from '../../shared/attempt-scorecard/attempt-scorecard.component';

interface Achievement {
  icon: string;
  title: string;
  description: string;
  unlocked: boolean;
}

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AttemptScorecardComponent],
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.css'
})
export class ProfilePageComponent {
  readonly authService = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly quizService = inject(QuizService);
  private readonly settingsService = inject(SettingsService);

  readonly attempts = signal<AttemptHistory[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly teamModeEnabled = signal<boolean | null>(null);

  readonly selectedScorecard = signal<AttemptScorecardData | null>(null);
  readonly scorecardAttemptId = signal<string | null>(null);
  readonly scorecardShowAnswers = signal(false);

  readonly user = computed(() => this.authService.currentUser());
  readonly teamNumber = computed(() =>
    this.teamModeEnabled() === true ? this.user()?.teamNumber ?? null : null
  );
  readonly initials = computed(() => {
    const name = this.user()?.name ?? 'P';
    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || 'P'
    );
  });

  readonly totalAttempts = computed(() => this.attempts().length);
  readonly bestScore = computed(() =>
    this.attempts().length ? Math.max(...this.attempts().map((attempt) => attempt.percentage)) : 0
  );
  readonly averagePercentage = computed(() => {
    const attempts = this.attempts();
    if (!attempts.length) {
      return 0;
    }
    const total = attempts.reduce((sum, attempt) => sum + attempt.percentage, 0);
    return Number((total / attempts.length).toFixed(1));
  });
  readonly latestAttempt = computed(() => this.attempts()[0] ?? null);
  readonly distinctQuizzes = computed(
    () =>
      new Set(
        this.attempts()
          .map((attempt) => attempt.quiz?._id)
          .filter((id): id is string => Boolean(id))
      ).size
  );

  readonly achievements = computed<Achievement[]>(() => [
    {
      icon: '\u2726',
      title: 'First Steps',
      description: 'Complete your first quiz attempt.',
      unlocked: this.totalAttempts() >= 1
    },
    {
      icon: '\u25CE',
      title: 'Sharpshooter',
      description: 'Score 100% on any quiz.',
      unlocked: this.attempts().some((attempt) => attempt.percentage >= 100)
    },
    {
      icon: '\u25C8',
      title: 'Explorer',
      description: 'Attempt at least 3 different quizzes.',
      unlocked: this.distinctQuizzes() >= 3
    },
    {
      icon: '\u21BB',
      title: 'Consistency',
      description: 'Record at least 5 attempts.',
      unlocked: this.totalAttempts() >= 5
    }
  ]);

  readonly unlockedAchievementCount = computed(() => this.achievements().filter((item) => item.unlocked).length);

  constructor() {
    this.settingsService.getPublicSettings().subscribe({
      next: ({ settings }) => this.teamModeEnabled.set(settings.teamModeEnabled !== false),
      error: () => this.teamModeEnabled.set(true)
    });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.quizService.getAttemptHistory().subscribe({
      next: (response) => {
        this.attempts.set(response.attempts);
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error?.error?.message ?? 'Unable to load your attempt history.');
        this.loading.set(false);
      }
    });
  }

  openScorecard(attempt: AttemptHistory, withAnswers = false): void {
    const showAnswers = withAnswers && attempt.quiz?.isAnswerKeyUnlocked === true;
    this.scorecardAttemptId.set(showAnswers ? attempt._id : null);
    this.scorecardShowAnswers.set(showAnswers);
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
      submittedAt: attempt.submittedAt
    });
  }

  closeScorecard(): void {
    this.selectedScorecard.set(null);
    this.scorecardAttemptId.set(null);
    this.scorecardShowAnswers.set(false);
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }
}

