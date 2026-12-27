import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LeaderboardEntry, TeamLeaderboardEntry } from '../../core/models/quiz.model';
import { AuthService } from '../../core/services/auth.service';
import { QuizService } from '../../core/services/quiz.service';
import {
  AttemptScorecardComponent,
  AttemptScorecardData
} from '../../shared/attempt-scorecard/attempt-scorecard.component';
import { formatDuration } from '../../shared/grading';

type ResultFilter = 'all' | 'winners' | 'best';
type LeaderboardView = 'players' | 'teams';

interface PodiumSlot {
  entry: LeaderboardEntry;
  initials: string;
  place: number;
}

@Component({
  selector: 'app-admin-leaderboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AttemptScorecardComponent],
  templateUrl: './admin-leaderboard-page.component.html',
  styleUrl: './admin-leaderboard-page.component.css'
})
export class AdminLeaderboardPageComponent {
  private readonly quizService = inject(QuizService);
  private readonly authService = inject(AuthService);

  readonly view = signal<LeaderboardView>('players');

  readonly entries = signal<LeaderboardEntry[]>([]);
  readonly loading = signal(false);
  readonly errorMessage = signal('');

  readonly search = signal('');
  readonly quizFilter = signal('');
  readonly categoryFilter = signal('');
  readonly levelFilter = signal('');
  readonly durationFilter = signal('');
  readonly questionsFilter = signal('');
  readonly marksFilter = signal('');
  readonly resultFilter = signal<ResultFilter>('all');

  readonly selectedScorecard = signal<AttemptScorecardData | null>(null);
  readonly scorecardAttemptId = signal<string | null>(null);
  readonly scorecardShowAnswers = signal(false);

  // Team leaderboard state
  readonly teamEntries = signal<TeamLeaderboardEntry[]>([]);
  readonly teamQuizzes = signal<Array<{ _id: string; title: string }>>([]);
  readonly teamLoading = signal(false);
  readonly teamErrorMessage = signal('');
  readonly teamQuizFilter = signal('all');
  readonly teamSearch = signal('');

  readonly quizNameOptions = signal<Array<{ _id: string; title: string }>>([]);

  readonly quizOptions = computed(() =>
    this.quizNameOptions().map((quiz) => ({ value: quiz._id, label: quiz.title }))
  );
  readonly selectedPlayerQuizLabel = computed(() => {
    const quizId = this.quizFilter();
    if (!quizId) {
      return 'All quizzes (combined)';
    }
    return this.quizOptions().find((option) => option.value === quizId)?.label ?? 'Selected quiz';
  });
  readonly selectedTeamQuizLabel = computed(() => {
    const quizId = this.teamQuizFilter();
    if (quizId === 'all') {
      return 'All quizzes (combined)';
    }
    return this.teamQuizzes().find((quiz) => quiz._id === quizId)?.title ?? 'Selected quiz';
  });
  readonly categoryOptions = computed(() => this.uniqueStrings(this.entries().map((entry) => entry.quiz.category)));
  readonly levelOptions = computed(() => this.uniqueStrings(this.entries().map((entry) => entry.quiz.difficulty)));
  readonly durationOptions = computed(() => this.uniqueNumbers(this.entries().map((entry) => entry.quiz.durationInMinutes)));
  readonly questionsOptions = computed(() => this.uniqueNumbers(this.entries().map((entry) => entry.totalQuestions)));
  readonly marksOptions = computed(() => this.uniqueNumbers(this.entries().map((entry) => entry.maxScore)));

  readonly bestPlayer = computed(() => this.entries().find((entry) => entry.isBestPlayer) ?? null);
  readonly winnerCount = computed(() => this.entries().filter((entry) => entry.isWinner).length);
  readonly currentUserId = computed(() => this.authService.currentUser()?.id ?? null);

  readonly filteredTeamEntries = computed(() => {
    const q = this.teamSearch().trim().toLowerCase();
    const rows = this.teamEntries();
    if (!q) return rows;
    return rows.filter((team) => {
      if (String(team.teamNumber).includes(q)) return true;
      return team.members.some((m) => (m.name ?? '').toLowerCase().includes(q));
    });
  });

  readonly topTeam = computed(() => this.filteredTeamEntries()[0] ?? null);

  readonly playerChart = computed(() => {
    const ranked = [...this.entries()].sort((a, b) => a.rankOverall - b.rankOverall || b.score - a.score);
    return ranked.slice(0, 8).map((entry) => ({
      id: entry._id,
      label: entry.user.name,
      sublabel: `${entry.score} / ${entry.maxScore} marks \u00B7 ${entry.percentage}%`,
      percent: Math.max(0, Math.min(100, entry.percentage)),
      highlight: entry.isWinner || entry.isBestPlayer
    }));
  });

  readonly teamChart = computed(() => {
    const ranked = [...this.teamEntries()].sort((a, b) => a.rank - b.rank);
    const maxScore = Math.max(1, ...ranked.map((team) => team.combinedScore || 0));
    return ranked.map((team) => ({
      id: String(team.teamNumber),
      label: `Team ${team.teamNumber}`,
      sublabel: `${team.combinedScore} marks \u00B7 ${formatDuration(team.combinedTime ?? 0)}`,
      percent: Math.max(0, Math.min(100, ((team.combinedScore || 0) / maxScore) * 100)),
      highlight: team.isWinner
    }));
  });

  /** Real top-three finishers, derived from the leaderboard ranks returned by the API. */
  readonly podium = computed(() => {
    const ranked = [...this.entries()].sort(
      (a, b) => a.rankOverall - b.rankOverall || b.percentage - a.percentage
    );

    return {
      first: this.toPodiumSlot(ranked[0]),
      second: this.toPodiumSlot(ranked[1]),
      third: this.toPodiumSlot(ranked[2])
    };
  });

  readonly filteredEntries = computed(() => {
    const search = this.search().trim().toLowerCase();
    const category = this.categoryFilter();
    const level = this.levelFilter();
    const duration = this.durationFilter();
    const questions = this.questionsFilter();
    const marks = this.marksFilter();
    const result = this.resultFilter();

    return this.entries()
      .filter((entry) => {
        if (
          search &&
          !`${entry.user.name} ${entry.user.email ?? ''} ${entry.quiz.title}`
            .toLowerCase()
            .includes(search)
        ) {
          return false;
        }
        if (category && entry.quiz.category !== category) return false;
        if (level && entry.quiz.difficulty !== level) return false;
        if (duration && String(entry.quiz.durationInMinutes ?? 0) !== duration) return false;
        if (questions && String(entry.totalQuestions ?? 0) !== questions) return false;
        if (marks && String(entry.maxScore ?? 0) !== marks) return false;
        if (result === 'winners' && !entry.isWinner) return false;
        if (result === 'best' && !entry.isBestPlayer) return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.rankOverall - b.rankOverall ||
          b.percentage - a.percentage ||
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.quizService.getAdminLeaderboard(this.quizFilter() || 'all').subscribe({
      next: ({ attempts, quizzes }) => {
        this.entries.set(attempts);
        if (quizzes?.length) {
          this.quizNameOptions.set(quizzes);
        }
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error.error?.message ?? 'Unable to load the leaderboard.');
        this.loading.set(false);
      }
    });
  }

  loadTeams(): void {
    this.teamLoading.set(true);
    this.teamErrorMessage.set('');

    this.quizService.getAdminTeamLeaderboard(this.teamQuizFilter()).subscribe({
      next: ({ teams, quizzes }) => {
        this.teamEntries.set(teams);
        this.teamQuizzes.set(quizzes);
        this.teamLoading.set(false);
      },
      error: (error: any) => {
        this.teamErrorMessage.set(error.error?.message ?? 'Unable to load the team leaderboard.');
        this.teamLoading.set(false);
      }
    });
  }

  showTeams(): void {
    this.view.set('teams');
    if (this.teamEntries().length === 0 && !this.teamLoading()) {
      this.loadTeams();
    }
  }

  showPlayers(): void {
    this.view.set('players');
  }

  onQuizFilterChange(value: string): void {
    this.quizFilter.set(value || '');
    this.load();
  }

  onTeamQuizFilterChange(value: string): void {
    this.teamQuizFilter.set(value || 'all');
    this.loadTeams();
  }

  setResultFilter(value: string): void {
    this.resultFilter.set(value as ResultFilter);
  }

  clearFilters(): void {
    const quizChanged = Boolean(this.quizFilter());
    this.search.set('');
    this.quizFilter.set('');
    this.categoryFilter.set('');
    this.levelFilter.set('');
    this.durationFilter.set('');
    this.questionsFilter.set('');
    this.marksFilter.set('');
    this.resultFilter.set('all');
    if (quizChanged) {
      this.load();
    }
  }

  formatTime(seconds?: number): string {
    return formatDuration(seconds ?? 0);
  }

  memberDisplayName(member: { name: string | null; hasSubmitted: boolean }, index: number): string {
    if (member.name) return member.name;
    return index === 1 ? 'Waiting for player 2' : 'No player';
  }

  openScorecard(entry: LeaderboardEntry, withAnswers = false): void {
    this.scorecardAttemptId.set(withAnswers && entry.quiz.isAnswerKeyUnlocked ? entry._id : null);
    this.scorecardShowAnswers.set(Boolean(withAnswers && entry.quiz.isAnswerKeyUnlocked));
    this.selectedScorecard.set({
      quizTitle: entry.quiz.title,
      score: entry.score,
      maxScore: entry.maxScore,
      percentage: entry.percentage,
      correctCount: entry.correctCount,
      wrongCount: entry.wrongCount,
      skippedCount: entry.skippedCount,
      totalQuestions: entry.totalQuestions,
      attemptedCount: entry.attemptedCount,
      marksFromCorrect: entry.marksFromCorrect,
      negativeMarksLost: entry.negativeMarksLost,
      timeTakenSeconds: entry.timeTakenSeconds,
      durationInMinutes: entry.quiz.durationInMinutes,
      submittedAt: entry.submittedAt,
      playerName: entry.user.name,
      playerEmail: entry.user.email,
      rankInQuiz: entry.rankInQuiz,
      rankOverall: entry.rankOverall
    });
  }

  closeScorecard(): void {
    this.selectedScorecard.set(null);
    this.scorecardAttemptId.set(null);
    this.scorecardShowAnswers.set(false);
  }

  trackById(_: number, entry: LeaderboardEntry): string {
    return entry._id;
  }

  isCurrentUser(entry: LeaderboardEntry): boolean {
    const id = this.currentUserId();
    return Boolean(id && entry.user?._id === id);
  }

  initials(name: string): string {
    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || '?'
    );
  }

  private toPodiumSlot(entry: LeaderboardEntry | undefined): PodiumSlot | null {
    if (!entry) {
      return null;
    }

    return {
      entry,
      initials: this.initials(entry.user?.name ?? '?'),
      place: entry.rankOverall
    };
  }

  private uniqueStrings(values: string[]): string[] {
    return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }

  private uniqueNumbers(values: Array<number | undefined>): number[] {
    return [...new Set(values.filter((value): value is number => typeof value === 'number' && value > 0))].sort(
      (a, b) => a - b
    );
  }

}
