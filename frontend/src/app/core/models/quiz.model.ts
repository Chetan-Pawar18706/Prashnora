export interface QuizOption {
  _id?: string;
  text: string;
  isCorrect?: boolean;
}

export interface QuizQuestion {
  _id?: string;
  questionText: string;
  imageUrl?: string;
  options: QuizOption[];
  explanation?: string;
  points: number;
  negativePoints: number;
}

export interface Quiz {
  _id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  durationInMinutes: number;
  isPublished: boolean;
  isAnswerKeyUnlocked?: boolean;
  hasAnswerKeySecret?: boolean;
  answerKeyUnlockedAt?: string | null;
  questions: QuizQuestion[];
  createdBy?: {
    name: string;
    email?: string;
  };
}

export interface AttemptHistory {
  _id: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions?: number;
  attemptedCount?: number;
  marksFromCorrect?: number;
  negativeMarksLost?: number;
  timeTakenSeconds?: number;
  submittedAt: string;
  quiz: {
    _id: string;
    title: string;
    category: string;
    difficulty: string;
    durationInMinutes?: number;
    maxMarks?: number;
    isAnswerKeyUnlocked?: boolean;
  };
}

export interface LeaderboardEntry extends AttemptHistory {
  user: { _id: string; name: string; email?: string; teamNumber?: number | null };
  quizKey: string;
  rankOverall: number;
  rankInQuiz: number;
  isWinner: boolean;
  isBestPlayer: boolean;
}

export interface TeamLeaderboardMember {
  _id: string | null;
  name: string | null;
  score: number;
  timeTakenSeconds: number;
  attemptCount: number;
  hasSubmitted: boolean;
}

export interface TeamLeaderboardEntry {
  teamNumber: number;
  members: TeamLeaderboardMember[];
  combinedScore: number;
  combinedTime: number;
  totalAttempts: number;
  submittedPlayers: number;
  waitingForPlayer2: boolean;
  status: string;
  rank: number;
  isWinner: boolean;
}

export interface AttemptReviewOption {
  _id: string;
  text: string;
}

export interface AttemptReviewQuestion {
  questionId: string;
  questionText: string;
  imageUrl?: string;
  options: AttemptReviewOption[];
  selectedOptionId: string | null;
  selectedOptionText: string | null;
  correctOptionId?: string | null;
  correctOptionText?: string | null;
  isCorrect?: boolean;
  pointsAwarded?: number;
  points?: number;
  negativePoints?: number;
  explanation?: string;
}

export interface AttemptReview {
  attempt: {
    _id: string;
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
  };
  quiz: {
    _id: string;
    title: string;
    category: string;
    difficulty: string;
  };
  player?: {
    _id: string;
    name: string;
    email?: string;
  } | null;
  viewerIsAdmin?: boolean;
  answerKeyUnlocked: boolean;
  questions: AttemptReviewQuestion[];
}
