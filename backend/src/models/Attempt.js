import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    selectedOptionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    isCorrect: {
      type: Boolean,
      required: true
    },
    pointsAwarded: {
      type: Number,
      required: true
    }
  },
  { _id: false }
);

const snapshotOptionSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    text: {
      type: String,
      required: true
    }
  },
  { _id: false }
);

// Questions are copied into the attempt so that later edits to a quiz never
// change the historical review of an attempt that was already submitted.
const snapshotQuestionSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    questionText: {
      type: String,
      required: true
    },
    imageUrl: {
      type: String,
      default: ''
    },
    options: {
      type: [snapshotOptionSchema],
      default: []
    },
    correctOptionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    explanation: {
      type: String,
      default: ''
    },
    points: {
      type: Number,
      required: true
    },
    negativePoints: {
      type: Number,
      default: 0
    }
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true
    },
    quizTitle: {
      type: String,
      default: ''
    },
    quizCategory: {
      type: String,
      default: ''
    },
    quizDifficulty: {
      type: String,
      default: ''
    },
    questions: {
      type: [snapshotQuestionSchema],
      default: []
    },
    answers: {
      type: [answerSchema],
      default: []
    },
    score: {
      type: Number,
      required: true
    },
    maxScore: {
      type: Number,
      required: true
    },
    percentage: {
      type: Number,
      required: true
    },
    correctCount: {
      type: Number,
      default: 0
    },
    wrongCount: {
      type: Number,
      default: 0
    },
    skippedCount: {
      type: Number,
      default: 0
    },
    timeTakenSeconds: {
      type: Number,
      default: 0
    },
    // Distinguishes a genuine 0-second submit from a missing/invalid duration.
    timeReported: {
      type: Boolean,
      default: false
    },
    submittedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

// One attempt per player per quiz, enforced by the database so two concurrent
// submissions can never both succeed.
attemptSchema.index({ user: 1, quiz: 1 }, { unique: true });
attemptSchema.index({ user: 1, submittedAt: -1 });
attemptSchema.index({ quiz: 1 });
attemptSchema.index({ submittedAt: -1 });

export const Attempt = mongoose.model('Attempt', attemptSchema);
