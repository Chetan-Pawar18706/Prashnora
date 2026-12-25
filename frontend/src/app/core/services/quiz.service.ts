import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../config/api';
import {
  AttemptHistory,
  AttemptReview,
  LeaderboardEntry,
  Quiz,
  TeamLeaderboardEntry
} from '../models/quiz.model';

type QuizWritePayload = Partial<Quiz> & { answerKeySecret?: string };

export interface SubmittedAttempt {
  id: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions?: number;
  attemptedCount?: number;
  accuracy?: number;
  marksFromCorrect?: number;
  negativeMarksLost?: number;
  timeTakenSeconds?: number;
  submittedAt: string;
}

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly http = inject(HttpClient);

  getPublishedQuizzes() {
    return this.http.get<{ quizzes: Quiz[] }>(`${API_BASE_URL}/quizzes`);
  }

  getAllQuizzes() {
    return this.http.get<{ quizzes: Quiz[] }>(`${API_BASE_URL}/quizzes?scope=all`);
  }

  getQuizById(id: string) {
    return this.http.get<{ quiz: Quiz }>(`${API_BASE_URL}/quizzes/${id}`);
  }

  createQuiz(payload: QuizWritePayload) {
    return this.http.post<{ quiz: Quiz }>(`${API_BASE_URL}/quizzes`, payload);
  }

  updateQuiz(id: string, payload: QuizWritePayload) {
    return this.http.patch<{ quiz: Quiz }>(`${API_BASE_URL}/quizzes/${id}`, payload);
  }

  submitAttempt(
    quizId: string,
    answers: { questionId: string; selectedOptionId: string | null }[],
    timeTakenSeconds = 0
  ) {
    return this.http.post<{ attempt: SubmittedAttempt }>(`${API_BASE_URL}/attempts/${quizId}/submit`, {
      answers,
      timeTakenSeconds
    });
  }

  getAttemptHistory() {
    return this.http.get<{ attempts: AttemptHistory[] }>(`${API_BASE_URL}/attempts/me/history`);
  }

  getAdminLeaderboard(quizId = 'all') {
    const params = quizId && quizId !== 'all' ? { quizId } : undefined;
    return this.http.get<{ attempts: LeaderboardEntry[]; quizzes: Array<{ _id: string; title: string }> }>(
      `${API_BASE_URL}/attempts/admin/leaderboard`,
      params ? { params } : {}
    );
  }

  getAdminTeamLeaderboard(quizId = 'all') {
    const params = quizId && quizId !== 'all' ? { quizId } : undefined;
    return this.http.get<{ teams: TeamLeaderboardEntry[]; quizzes: Array<{ _id: string; title: string }> }>(
      `${API_BASE_URL}/attempts/admin/team-leaderboard`,
      params ? { params } : {}
    );
  }

  getAttemptReview(attemptId: string) {
    return this.http.get<AttemptReview>(`${API_BASE_URL}/attempts/${attemptId}/review`, {
      headers: { 'Cache-Control': 'no-cache' },
      params: { _: Date.now() }
    });
  }

  unlockAnswerKey(quizId: string, secretKey: string) {
    return this.http.post<{ message: string; quiz: Quiz }>(`${API_BASE_URL}/quizzes/${quizId}/answer-key/unlock`, {
      secretKey
    });
  }

  lockAnswerKey(quizId: string) {
    return this.http.post<{ message: string; quiz: Quiz }>(`${API_BASE_URL}/quizzes/${quizId}/answer-key/lock`, {});
  }

  getAdminOverview() {
    return this.http.get<{
      metrics: { totalAttempts: number; totalQuizzes: number };
      recentAttempts: Array<{
        _id: string;
        score: number;
        maxScore: number;
        percentage: number;
        correctCount?: number;
        wrongCount?: number;
        skippedCount?: number;
        submittedAt: string;
        user: { _id: string; name: string };
        quiz: { _id: string; title: string; category: string; difficulty: string; isAnswerKeyUnlocked?: boolean };
      }>;
    }>(`${API_BASE_URL}/attempts/admin/overview`);
  }

  deleteQuiz(id: string) {
    return this.http.delete<{ message: string; deletedAttempts: number }>(`${API_BASE_URL}/quizzes/${id}`);
  }

  deleteAttempt(id: string) {
    return this.http.delete<{ message: string; deletedCount: number }>(`${API_BASE_URL}/attempts/${id}`);
  }

  deleteStudentAttempts(userId: string) {
    return this.http.delete<{ message: string; deletedCount: number }>(`${API_BASE_URL}/attempts/user/${userId}`);
  }

  deleteQuizAttempts(quizId: string) {
    return this.http.delete<{ message: string; deletedCount: number }>(`${API_BASE_URL}/attempts/quiz/${quizId}`);
  }
}
