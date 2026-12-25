export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'player';
  teamNumber?: number | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}
export interface AdminPlayerRow {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'player';
  teamNumber: number | null;
  totalAttempts: number;
  createdAt: string;
}

export interface AdminPlayerAttempt {
  _id: string;
  quizTitle: string;
  score: number;
  maxScore: number;
  percentage: number;
  timeTakenSeconds: number;
  submittedAt: string;
}

export interface AdminPlayerDetail extends AdminPlayerRow {
  teammateName: string | null;
  bestScore: number;
  averageScore: number;
  attempts: AdminPlayerAttempt[];
}
