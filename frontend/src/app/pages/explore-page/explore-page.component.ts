import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Quiz } from '../../core/models/quiz.model';
import { AuthService } from '../../core/services/auth.service';
import { QuizService } from '../../core/services/quiz.service';

type SortMode = 'featured' | 'title' | 'duration' | 'questions';

@Component({
  selector: 'app-explore-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './explore-page.component.html',
  styleUrl: './explore-page.component.css'
})
export class ExplorePageComponent {
  private readonly quizService = inject(QuizService);
  readonly authService = inject(AuthService);

  readonly quizzes = signal<Quiz[]>([]);
  readonly attemptedQuizIds = signal<Set<string>>(new Set<string>());
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  readonly search = signal('');
  readonly category = signal('');
  readonly difficulty = signal('');
  readonly sort = signal<SortMode>('featured');

  readonly categories = computed(() =>
    [...new Set(this.quizzes().map((quiz) => quiz.category).filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b))
  );

  readonly categoryCount = computed(() => this.categories().length);

  // Only count attempts for published quizzes currently shown here, so
  // deleted or unpublished quizzes never inflate "attempted by you".
  readonly attemptedPublishedQuizCount = computed(() => {
    const visibleIds = new Set(this.quizzes().map((quiz) => quiz._id));
    let count = 0;
    for (const id of this.attemptedQuizIds()) {
      if (visibleIds.has(id)) {
        count += 1;
      }
    }
    return count;
  });

  readonly filteredQuizzes = computed(() => {
    const term = this.search().trim().toLowerCase();
    const category = this.category();
    const difficulty = this.difficulty();

    const matches = this.quizzes().filter((quiz) => {
      const haystack = `${quiz.title ?? ''} ${quiz.description ?? ''} ${quiz.category ?? ''}`.toLowerCase();
      if (term && !haystack.includes(term)) {
        return false;
      }
      if (category && quiz.category !== category) {
        return false;
      }
      if (difficulty && quiz.difficulty !== difficulty) {
        return false;
      }
      return true;
    });

    switch (this.sort()) {
      case 'title':
        return [...matches].sort((a, b) => a.title.localeCompare(b.title));
      case 'duration':
        return [...matches].sort((a, b) => a.durationInMinutes - b.durationInMinutes);
      case 'questions':
        return [...matches].sort((a, b) => b.questions.length - a.questions.length);
      default:
        return matches;
    }
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.quizService.getPublishedQuizzes().subscribe({
      next: (response) => {
        this.quizzes.set(response.quizzes);
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error?.error?.message ?? 'Unable to load quizzes. Check that the backend is running.');
        this.loading.set(false);
      }
    });

    // Attempt data only decorates the cards; a failed lookup never blocks navigation.
    this.quizService.getAttemptHistory().subscribe({
      next: (response) => {
        this.attemptedQuizIds.set(
          new Set(
            response.attempts
              .map((attempt) => attempt.quiz?._id)
              .filter((id): id is string => Boolean(id))
          )
        );
      },
      error: () => this.attemptedQuizIds.set(new Set<string>())
    });
  }

  totalMarks(quiz: Quiz): number {
    return (quiz.questions ?? []).reduce((sum, question) => sum + (question.points || 0), 0);
  }

  isAttempted(quizId: string): boolean {
    return this.attemptedQuizIds().has(quizId);
  }

  hasNegativeMarking(quiz: Quiz): boolean {
    return (quiz.questions ?? []).some((question) => (question.negativePoints || 0) > 0);
  }

  clearFilters(): void {
    this.search.set('');
    this.category.set('');
    this.difficulty.set('');
    this.sort.set('featured');
  }

  hasActiveFilters(): boolean {
    return Boolean(this.search() || this.category() || this.difficulty() || this.sort() !== 'featured');
  }
}
