export interface RecentAttempt {
  _id: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  totalQuestions?: number;
  submittedAt: string;
  user: { _id: string; name: string };
  quiz: { _id: string; title: string; category: string; difficulty: string; isAnswerKeyUnlocked?: boolean };
}

export interface DashboardFilters {
  studentName: string;
  quizTitle: string;
  category: string;
  level: string;
  date: string;
}
