import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { catchError, forkJoin, of } from 'rxjs';
import { AttemptHistory, Quiz } from '../../core/models/quiz.model';
import { AuthService } from '../../core/services/auth.service';
import { QuizService, SubmittedAttempt } from '../../core/services/quiz.service';
import { AttemptReviewComponent } from '../../shared/attempt-review/attempt-review.component';
import { AttemptScorecardComponent, AttemptScorecardData } from '../../shared/attempt-scorecard/attempt-scorecard.component';
import {
  distributionShare,
  formatDuration,
  gradeClass as gradeClassFor,
  gradeLabel as gradeLabelFor,
  gradeRemark as gradeRemarkFor
} from '../../shared/grading';

interface QuestionUiState {
  visited: boolean;
  answered: boolean;
  markedForReview: boolean;
  submittedWithoutAnswer: boolean;
}

@Component({
  selector: 'app-quiz-play-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AttemptReviewComponent, AttemptScorecardComponent],
  templateUrl: './quiz-play-page.component.html',
  styleUrl: './quiz-play-page.component.css'
})
export class QuizPlayPageComponent implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly quizService = inject(QuizService);
  private readonly authService = inject(AuthService);
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private logoutHandled = false;
  private pendingSubmit: Promise<boolean> | null = null;
  private submittedForExit = false;

  readonly quiz = signal<Quiz | null>(null);
  readonly result = signal<SubmittedAttempt | null>(null);
  readonly isSubmitting = signal(false);
  readonly loadError = signal('');
  readonly submitError = signal('');
  readonly timeLeftInSeconds = signal(0);
  readonly currentQuestionIndex = signal(0);
  readonly isPaletteOpen = signal(true);
  readonly answers = signal<Record<string, string>>({});
  readonly questionStates = signal<QuestionUiState[]>([]);
  readonly alreadyAttempted = signal(false);
  readonly existingAttemptId = signal<string | null>(null);
  readonly existingAttempt = signal<AttemptHistory | null>(null);
  readonly selectedScorecard = signal<AttemptScorecardData | null>(null);
  readonly imageLoadFailed = signal(false);
  readonly imageHovered = signal(false);
  readonly scorecardAttemptId = signal<string | null>(null);
  readonly scorecardShowAnswers = signal(false);
  readonly showSubmitConfirm = signal(false);
  readonly isDraftPreview = computed(() => this.authService.isAdmin() && this.quiz()?.isPublished === false);
  readonly candidateName = computed(() => this.authService.currentUser()?.name ?? 'Candidate');
  readonly totalQuestions = computed(() => this.quiz()?.questions.length ?? 0);
  readonly attemptedCount = computed(() => {
    const result = this.result();
    if (!result) {
      return 0;
    }

    return result.attemptedCount ?? result.correctCount + result.wrongCount;
  });
  readonly accuracy = computed(() => {
    const result = this.result();
    if (!result) {
      return 0;
    }

    if (typeof result.accuracy === 'number') {
      return result.accuracy;
    }

    const attempted = result.correctCount + result.wrongCount;
    return attempted === 0 ? 0 : Number(((result.correctCount / attempted) * 100).toFixed(2));
  });
  readonly gradeLabel = computed(() => gradeLabelFor(this.result()?.percentage ?? 0));
  readonly gradeRemark = computed(() => gradeRemarkFor(this.result()?.percentage ?? 0));
  readonly gradeClass = computed(() => gradeClassFor(this.result()?.percentage ?? 0));
  readonly scoreRingBackground = computed(() => {
    const percentage = Math.max(0, Math.min(100, this.result()?.percentage ?? 0));
    return `conic-gradient(var(--accent) ${percentage}%, rgba(31, 41, 51, 0.09) ${percentage}% 100%)`;
  });
  readonly correctShare = computed(() => this.share(this.result()?.correctCount ?? 0));
  readonly wrongShare = computed(() => this.share(this.result()?.wrongCount ?? 0));
  readonly skippedShare = computed(() => this.share(this.result()?.skippedCount ?? 0));
  readonly currentQuestion = computed(() => this.quiz()?.questions[this.currentQuestionIndex()] ?? null);
  readonly isLastQuestion = computed(() => this.currentQuestionIndex() === this.totalQuestions() - 1);
  readonly reviewButtonLabel = computed(() => {
    const isMarked = this.questionStates()[this.currentQuestionIndex()]?.markedForReview;
    if (isMarked) {
      return 'Remove Review Mark';
    }

    return this.isLastQuestion() ? 'Mark for Review' : 'Mark for Review & Next';
  });
  readonly formattedTimeLeft = computed(() => formatDuration(this.timeLeftInSeconds()));
  readonly timeTakenSeconds = computed(() => {
    const total = Math.floor((this.quiz()?.durationInMinutes ?? 0) * 60);
    return Math.max(0, total - this.timeLeftInSeconds());
  });
  readonly formattedTimeTaken = computed(() => formatDuration(this.timeTakenSeconds()));
  readonly currentStatusLabel = computed(() => this.statusLabel(this.currentQuestionIndex()));
  readonly progressPercent = computed(() => {
    const total = this.totalQuestions();
    return total === 0 ? 0 : Math.round(((this.currentQuestionIndex() + 1) / total) * 100);
  });
  // Match the palette: a question marked for review shows as orange, not green.
  readonly answeredCount = computed(
    () => this.questionStates().filter((state) => state.answered && !state.markedForReview).length
  );
  readonly timerUrgency = computed(() => {
    const secondsLeft = this.timeLeftInSeconds();
    const totalSeconds = Math.max(Math.floor((this.quiz()?.durationInMinutes ?? 0) * 60), 1);
    if (secondsLeft <= 60) {
      return 'timer-critical';
    }

    return secondsLeft / totalSeconds <= 0.2 ? 'timer-warning' : 'timer-normal';
  });

  constructor() {
    const quizId = this.route.snapshot.paramMap.get('id');
    if (!quizId) {
      this.loadError.set('Quiz not found.');
      return;
    }

    this.loadQuiz(quizId);

    // When the user logs out mid-quiz, flush the attempt before clearing the
    // session. The auth service keeps a fallback timer for hung requests.
    effect(
      () => {
        const isLoggingOut = this.authService.beforeLogout();
        if (!isLoggingOut || this.logoutHandled) {
          return;
        }

        if (this.alreadyAttempted() || this.result() || !this.quiz() || this.isDraftPreview()) {
          this.logoutHandled = true;
          this.authService.completeLogout();
          return;
        }

        if (this.isSubmitting()) {
          // A submission is already running; its callback completes the logout.
          return;
        }

        this.logoutHandled = true;
        this.autoSubmitQuizBeforeLogout();
      },
      { allowSignalWrites: true }
    );
  }

  retryLoad(): void {
    const quizId = this.route.snapshot.paramMap.get('id');
    if (quizId) {
      this.loadQuiz(quizId);
    }
  }

  openResultScorecard(withAnswers = false): void {
    const result = this.result();
    if (!result) {
      return;
    }

    this.scorecardAttemptId.set(withAnswers ? result.id : null);
    this.scorecardShowAnswers.set(withAnswers);
    this.selectedScorecard.set({
      quizTitle: this.quiz()?.title ?? 'Quiz attempt',
      score: result.score,
      maxScore: result.maxScore,
      percentage: result.percentage,
      correctCount: result.correctCount,
      wrongCount: result.wrongCount,
      skippedCount: result.skippedCount,
      totalQuestions: result.totalQuestions,
      attemptedCount: result.attemptedCount,
      marksFromCorrect: result.marksFromCorrect,
      negativeMarksLost: result.negativeMarksLost,
      timeTakenSeconds: result.timeTakenSeconds,
      durationInMinutes: this.quiz()?.durationInMinutes,
      submittedAt: result.submittedAt
    });
  }

  openExistingScorecard(withAnswers = false): void {
    const attempt = this.existingAttempt();
    if (!attempt) {
      return;
    }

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
      submittedAt: attempt.submittedAt
    });
  }

  closeScorecard(): void {
    this.selectedScorecard.set(null);
    this.scorecardAttemptId.set(null);
    this.scorecardShowAnswers.set(false);
  }

  private loadQuiz(quizId: string): void {
    this.loadError.set('');
    this.submitError.set('');

    forkJoin({
      quiz: this.quizService.getQuizById(quizId),
      history: this.quizService.getAttemptHistory().pipe(
        catchError(() => of({ attempts: [] as AttemptHistory[] }))
      )
    }).subscribe({
      next: ({ quiz, history }) => {
        if (this.destroyed) {
          return;
        }

        const loadedQuiz = quiz.quiz;
        this.quiz.set(loadedQuiz);

        const existingAttempt = history.attempts.find((attempt) => attempt.quiz?._id === quizId);
        if (existingAttempt) {
          this.existingAttemptId.set(existingAttempt._id);
          this.existingAttempt.set(existingAttempt);
          this.alreadyAttempted.set(true);
          this.clearTimer();
          return;
        }

        this.answers.set({});
        this.questionStates.set(
          loadedQuiz.questions.map((_, index) => ({
            visited: index === 0,
            answered: false,
            markedForReview: false,
            submittedWithoutAnswer: false
          }))
        );
        this.currentQuestionIndex.set(0);
        this.startTimer(loadedQuiz.durationInMinutes);
      },
      error: (error: any) => {
        if (this.destroyed) {
          return;
        }

        this.loadError.set(
          error?.error?.message ?? 'Unable to load this quiz. Check your connection and try again.'
        );
      }
    });
  }

  loadExistingAttempt(quizId?: string): void {
    const targetQuizId = quizId ?? this.quiz()?._id;
    if (!targetQuizId || this.existingAttemptId()) {
      return;
    }

    this.quizService.getAttemptHistory().subscribe({
      next: ({ attempts }) => {
        if (this.destroyed) {
          return;
        }
        const existing = attempts.find((attempt) => attempt.quiz?._id === targetQuizId);
        if (existing) {
          this.existingAttemptId.set(existing._id);
          this.existingAttempt.set(existing);
        }
      },
      error: () => {
        // The already-attempted screen offers a "Load Scorecard" retry button.
      }
    });
  }

  private refreshQuizStatus(quizId: string): void {
    this.quizService.getQuizById(quizId).subscribe({
      next: ({ quiz }) => {
        if (!this.destroyed) {
          this.quiz.set(quiz);
        }
      },
      error: () => {
        // Keep the quiz already loaded; the unlock state simply stays as-is.
      }
    });
  }

  // Used by the route guard and the logout flow. While an active attempt is
  // in progress, leaving the page submits the answers before navigation.
  // Draft preview is admin-only and must never submit/create an attempt.
  hasActiveQuiz(): boolean {
    return (
      Boolean(this.quiz()) &&
      !this.isDraftPreview() &&
      !this.alreadyAttempted() &&
      !this.result() &&
      !this.submittedForExit
    );
  }

  submitBeforeExit(): Promise<boolean> {
    if (!this.hasActiveQuiz()) {
      return Promise.resolve(true);
    }

    const proceed = window.confirm(
      'Leaving this quiz will submit your current answers automatically. Only one attempt per quiz is allowed. Submit and leave?'
    );
    if (!proceed) {
      return Promise.resolve(false);
    }

    return this.performSubmit(this.authService.beforeLogout());
  }

  private autoSubmitQuizBeforeLogout(): void {
    this.performSubmit(true);
  }

  private performSubmit(completeLogout: boolean): Promise<boolean> {
    const existing = this.pendingSubmit;
    if (existing) {
      return existing;
    }

    const quiz = this.quiz();
    if (!quiz || this.result() || this.alreadyAttempted()) {
      return Promise.resolve(true);
    }

    // The timer/guard can submit while the confirmation dialog is open.
    this.showSubmitConfirm.set(false);
    this.submitError.set('');
    this.finalizeCurrentQuestion();
    this.isSubmitting.set(true);

    const isLogout = completeLogout || this.authService.beforeLogout();
    const answers = quiz.questions.map((question) => ({
      questionId: question._id ?? '',
      selectedOptionId: this.selectedOptionId(question._id ?? '') || null
    }));

    const submission = new Promise<boolean>((resolve) => {
      this.quizService.submitAttempt(quiz._id, answers, this.timeTakenSeconds()).subscribe({
        next: (response) => {
          this.isSubmitting.set(false);
          this.submittedForExit = true;
          this.pendingSubmit = null;
          this.clearTimer();

          if (isLogout) {
            this.authService.completeLogout();
            resolve(true);
            return;
          }

          this.refreshQuizStatus(quiz._id);
          this.result.set(response.attempt);
          resolve(true);
        },
        error: (error) => {
          this.isSubmitting.set(false);
          this.pendingSubmit = null;

          // 403 means another tab/device already submitted this quiz.
          if (error.status === 403) {
            this.alreadyAttempted.set(true);
            this.submittedForExit = true;
            this.clearTimer();
            this.refreshQuizStatus(quiz._id);
            this.loadExistingAttempt(quiz._id);
          } else {
            // Keep the attempt active and show the error so the user can retry.
            this.submitError.set(
              error?.error?.message ?? 'Unable to submit your exam. Check your connection and try again.'
            );
          }

          if (isLogout) {
            this.clearTimer();
            this.authService.completeLogout();
            resolve(true);
            return;
          }

          resolve(error.status === 403);
        }
      });
    });

    this.pendingSubmit = submission;
    return submission;
  }

  togglePalette(): void {
    this.isPaletteOpen.update((isOpen) => !isOpen);
  }

  selectOption(questionId: string, optionId: string): void {
    this.answers.update((answers) => ({ ...answers, [questionId]: optionId }));
    this.updateQuestionState(this.currentQuestionIndex(), (state) => ({
      ...state,
      visited: true,
      answered: true,
      submittedWithoutAnswer: false
    }));
  }

  clearResponse(): void {
    const questionId = this.currentQuestion()?._id;
    if (!questionId) {
      return;
    }

    this.answers.update((answers) => {
      const updatedAnswers = { ...answers };
      delete updatedAnswers[questionId];
      return updatedAnswers;
    });

    this.updateQuestionState(this.currentQuestionIndex(), (state) => ({
      ...state,
      visited: true,
      answered: false,
      submittedWithoutAnswer: false
    }));
  }

  goPrevious(): void {
    if (this.currentQuestionIndex() === 0) {
      return;
    }

    this.finalizeCurrentQuestion();
    this.setCurrentQuestion(this.currentQuestionIndex() - 1);
  }

  saveAndNext(): void {
    this.finalizeCurrentQuestion();
    if (!this.isLastQuestion()) {
      this.setCurrentQuestion(this.currentQuestionIndex() + 1);
    }
  }

  markForReviewAndNext(): void {
    const questionId = this.currentQuestion()?._id ?? '';
    const hasAnswer = Boolean(this.selectedOptionId(questionId));

    this.updateQuestionState(this.currentQuestionIndex(), (state) => ({
      ...state,
      visited: true,
      markedForReview: !state.markedForReview,
      answered: hasAnswer,
      submittedWithoutAnswer: !hasAnswer
    }));

    if (!this.isLastQuestion()) {
      this.setCurrentQuestion(this.currentQuestionIndex() + 1);
    }
  }

  goToQuestion(index: number): void {
    if (index === this.currentQuestionIndex() || !this.canAccessQuestion(index)) {
      return;
    }

    this.finalizeCurrentQuestion();
    this.setCurrentQuestion(index);
  }

  selectedOptionId(questionId: string): string | undefined {
    return this.answers()[questionId];
  }

  canAccessQuestion(index: number): boolean {
    if (index <= this.currentQuestionIndex()) {
      return true;
    }

    return this.questionStates()
      .slice(0, index)
      .every((state) => state.visited);
  }

  paletteClass(index: number): string {
    const state = this.questionStates()[index];
    if (!state) {
      return 'status-unvisited';
    }

    if (state.markedForReview) {
      return 'status-review';
    }

    if (state.answered) {
      return 'status-answered';
    }

    if (!state.visited) {
      return 'status-unvisited';
    }

    if (state.submittedWithoutAnswer) {
      return 'status-not-answered';
    }

    return 'status-visited';
  }

  requestSubmit(): void {
    if (this.isSubmitting() || this.result() || this.alreadyAttempted() || this.isDraftPreview()) {
      return;
    }

    this.showSubmitConfirm.set(true);
  }

  cancelSubmit(): void {
    this.showSubmitConfirm.set(false);
  }

  confirmSubmit(): void {
    if (!this.showSubmitConfirm()) {
      return;
    }

    this.showSubmitConfirm.set(false);
    this.submitQuiz();
  }

  onConfirmBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.showSubmitConfirm.set(false);
    }
  }

  submitQuiz(): void {
    if (this.isDraftPreview()) {
      this.showSubmitConfirm.set(false);
      this.submitError.set('Draft preview mode: submission is disabled. Publish the quiz before taking a real attempt.');
      return;
    }
    this.performSubmit(false);
  }

  completeLogoutFromResult(): void {
    this.authService.completeLogout();
  }

  private share(count: number): number {
    const total = this.result()?.totalQuestions ?? this.totalQuestions();
    return distributionShare(count, total);
  }

  trustedImage(imageUrl: string): SafeUrl {
    return this.sanitizer.bypassSecurityTrustUrl(imageUrl);
  }

  clearImageLoadError(): void {
    this.imageLoadFailed.set(false);
  }

  @HostListener('window:beforeunload', ['$event'])
  confirmExitOnReload(event: BeforeUnloadEvent): void {
    if (!this.hasActiveQuiz()) {
      return;
    }
    event.preventDefault();
    event.returnValue = '';
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearTimer();
  }

  private setCurrentQuestion(index: number): void {
    this.imageLoadFailed.set(false);
    this.imageHovered.set(false);
    this.currentQuestionIndex.set(index);
    this.updateQuestionState(index, (state) => ({
      ...state,
      visited: true
    }));
  }

  private finalizeCurrentQuestion(): void {
    const questionId = this.currentQuestion()?._id;
    const hasAnswer = Boolean(questionId && this.selectedOptionId(questionId));

    this.updateQuestionState(this.currentQuestionIndex(), (state) => ({
      ...state,
      visited: true,
      answered: hasAnswer,
      submittedWithoutAnswer: !hasAnswer && !state.markedForReview
    }));
  }

  private updateQuestionState(index: number, updater: (state: QuestionUiState) => QuestionUiState): void {
    this.questionStates.update((states) =>
      states.map((state, stateIndex) => (stateIndex === index ? updater(state) : state))
    );
  }

  private statusLabel(index: number): string {
    const paletteClass = this.paletteClass(index);
    if (paletteClass === 'status-review') {
      return 'Marked for Review';
    }
    if (paletteClass === 'status-answered') {
      return 'Answered';
    }
    if (paletteClass === 'status-not-answered') {
      return 'Not Answered';
    }
    if (paletteClass === 'status-visited') {
      return 'Visited';
    }
    return 'Unvisited';
  }

  private startTimer(durationInMinutes: number): void {
    this.clearTimer();
    const totalSeconds = Math.max(Math.floor(durationInMinutes * 60), 0);
    this.timeLeftInSeconds.set(totalSeconds);

    if (this.isDraftPreview()) {
      return;
    }

    if (totalSeconds === 0) {
      this.submitQuiz();
      return;
    }

    this.timerInterval = setInterval(() => {
      const updatedSeconds = this.timeLeftInSeconds() - 1;
      this.timeLeftInSeconds.set(updatedSeconds);

      if (updatedSeconds <= 0) {
        this.submitQuiz();
      }
    }, 1000);
  }

  private clearTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
