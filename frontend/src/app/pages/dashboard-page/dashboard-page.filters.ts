import { AttemptHistory, Quiz } from '../../core/models/quiz.model';
import { DashboardFilters, RecentAttempt } from './dashboard-page.types';

function matchesQuery(query: string, ...values: string[]): boolean {
  return values.some((value) => value.toLowerCase().includes(query));
}

function localDateKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function filterQuizzes(quizzes: Quiz[], appliedQuery: string): Quiz[] {
  const query = appliedQuery.toLowerCase().trim();
  if (!query) {
    return quizzes;
  }

  return quizzes.filter((quiz) =>
    matchesQuery(query, quiz.title ?? '', quiz.description ?? '', quiz.category ?? '')
  );
}

export function filterAttempts(attempts: AttemptHistory[], appliedQuery: string): AttemptHistory[] {
  const query = appliedQuery.toLowerCase().trim();
  if (!query) {
    return attempts;
  }

  return attempts.filter((attempt) => {
    if (!attempt?.quiz) {
      return false;
    }

    return matchesQuery(
      query,
      attempt.quiz.title ?? '',
      attempt.quiz.category ?? '',
      attempt.quiz.difficulty ?? '',
      formatAttemptDate(attempt.submittedAt)
    );
  });
}

export function filterRecentAttempts(attempts: RecentAttempt[], filters: DashboardFilters): RecentAttempt[] {
  const studentName = filters.studentName.toLowerCase().trim();
  const quizTitle = filters.quizTitle.toLowerCase().trim();
  const category = filters.category.toLowerCase().trim();
  const level = filters.level.trim();
  const date = filters.date.trim();

  return attempts.filter((attempt) => {
    if (!attempt?.quiz || !attempt.user) {
      return false;
    }

    if (studentName && !attempt.user.name.toLowerCase().includes(studentName)) {
      return false;
    }

    if (quizTitle && !attempt.quiz.title.toLowerCase().includes(quizTitle)) {
      return false;
    }

    if (category && !attempt.quiz.category.toLowerCase().includes(category)) {
      return false;
    }

    if (level && attempt.quiz.difficulty !== level) {
      return false;
    }

    if (date && localDateKey(attempt.submittedAt) !== date) {
      return false;
    }

    return true;
  });
}

export function formatAttemptDate(value: string): string {
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function getTotalMarks(quiz: Quiz): number {
  if (!quiz.questions?.length) {
    return 0;
  }

  return quiz.questions.reduce((sum, question) => sum + (question.points || 0), 0);
}

export function hasNegativeMarking(quiz: Quiz): boolean {
  return quiz.questions.some((question) => question.negativePoints > 0);
}
