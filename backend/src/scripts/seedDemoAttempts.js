// Idempotent demo attempt seeder for local testing.
// Uses the real HTTP submit endpoint so scoring, snapshots and validation
// exactly match a normal player submission.
// Run: npm run seed:demo:attempts
import '../config/env.js';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { Attempt } from '../models/Attempt.js';
import { Quiz } from '../models/Quiz.js';
import { User } from '../models/User.js';
import { app } from '../app.js';

const DEMO_PASSWORD = 'Demo@12345';

// C = correct option, W = wrong option, S = skip (null)
const ATTEMPT_SPECS = [
  // Team 1: Aarav & Diya (both complete all 3 published quizzes)
  { email: 'aarav.sharma@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'C', 'C'], time: 165, daysAgo: 0 },
  { email: 'aarav.sharma@example.com', slug: 'math-and-logic-sprint', pattern: ['C', 'C', 'C'], time: 410, daysAgo: 1 },
  { email: 'aarav.sharma@example.com', slug: 'science-and-tech-quiz', pattern: ['C', 'C', 'W'], time: 470, daysAgo: 2 },
  { email: 'diya.patel@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'C', 'W'], time: 215, daysAgo: 1 },
  { email: 'diya.patel@example.com', slug: 'math-and-logic-sprint', pattern: ['C', 'W', 'C'], time: 520, daysAgo: 2 },
  { email: 'diya.patel@example.com', slug: 'science-and-tech-quiz', pattern: ['C', 'C', 'C'], time: 450, daysAgo: 3 },

  // Team 4: Vikram & Sneha (2 published quizzes each)
  { email: 'vikram.nair@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'W', 'C'], time: 240, daysAgo: 2 },
  { email: 'vikram.nair@example.com', slug: 'math-and-logic-sprint', pattern: ['C', 'C', 'W'], time: 590, daysAgo: 3 },
  { email: 'sneha.kulkarni@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'C', 'C'], time: 195, daysAgo: 2 },
  { email: 'sneha.kulkarni@example.com', slug: 'math-and-logic-sprint', pattern: ['W', 'C', 'C'], time: 555, daysAgo: 3 },

  // Team 3: only Rohan submitted (keeps "Waiting for player 2" state)
  { email: 'rohan.verma@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'C', 'S'], time: 305, daysAgo: 3 },
  { email: 'rohan.verma@example.com', slug: 'math-and-logic-sprint', pattern: ['C', 'S', 'C'], time: 680, daysAgo: 4 },

  // No-team players (player leaderboard only, excluded from team leaderboard)
  { email: 'kabir.malhotra@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'C', 'C'], time: 140, daysAgo: 0 },
  { email: 'kabir.malhotra@example.com', slug: 'math-and-logic-sprint', pattern: ['C', 'C', 'C'], time: 360, daysAgo: 1 },
  { email: 'kabir.malhotra@example.com', slug: 'science-and-tech-quiz', pattern: ['C', 'C', 'C'], time: 390, daysAgo: 2 },
  { email: 'ananya.rao@example.com', slug: 'general-knowledge-basics', pattern: ['C', 'W', 'C'], time: 260, daysAgo: 4 },
  { email: 'ananya.rao@example.com', slug: 'math-and-logic-sprint', pattern: ['S', 'C', 'W'], time: 700, daysAgo: 4 },
  { email: 'ananya.rao@example.com', slug: 'science-and-tech-quiz', pattern: ['C', 'C', 'S'], time: 540, daysAgo: 5 }
];

async function api(base, path, { method = 'GET', token, body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`${method} ${path} failed (${response.status}): ${data.message ?? JSON.stringify(data)}`);
  }
  return data;
}

function buildAnswers(quiz, pattern) {
  if (pattern.length !== quiz.questions.length) {
    throw new Error(`Pattern length mismatch for quiz ${quiz.slug}`);
  }

  return quiz.questions.map((question, index) => {
    const marker = pattern[index];
    let selectedOptionId = null;

    if (marker === 'C') {
      selectedOptionId = String(question.options.find((option) => option.isCorrect)?._id ?? '');
    } else if (marker === 'W') {
      selectedOptionId = String(question.options.find((option) => !option.isCorrect)?._id ?? '');
    } else if (marker !== 'S') {
      throw new Error(`Unknown answer marker: ${marker}`);
    }

    if (marker !== 'S' && !selectedOptionId) {
      throw new Error(`Unable to choose an option for question ${index + 1} in ${quiz.slug}`);
    }

    return { questionId: String(question._id), selectedOptionId };
  });
}

async function seedDemoAttempts() {
  await connectDatabase();
  await Promise.all([User.init(), Quiz.init(), Attempt.init()]);

  const server = app.listen(0);
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;

  try {
    // Read quiz answer keys directly from the database; the public quiz API
    // intentionally hides isCorrect from players.
    const quizzes = await Quiz.find({ isPublished: true }).lean();
    const quizBySlug = new Map(quizzes.map((quiz) => [quiz.slug, quiz]));

    const tokens = new Map();
    let created = 0;
    let skipped = 0;

    for (const spec of ATTEMPT_SPECS) {
      const user = await User.findOne({ email: spec.email.toLowerCase() });
      const quiz = quizBySlug.get(spec.slug);
      if (!user || !quiz) {
        throw new Error(`Missing demo user or published quiz for ${spec.email} / ${spec.slug}`);
      }

      if (await Attempt.exists({ user: user._id, quiz: quiz._id })) {
        skipped += 1;
        continue;
      }

      if (!tokens.has(spec.email)) {
        const login = await api(base, '/api/auth/login', {
          method: 'POST',
          body: { email: spec.email, password: DEMO_PASSWORD }
        });
        tokens.set(spec.email, login.token);
      }

      const result = await api(base, `/api/attempts/${quiz._id}/submit`, {
        method: 'POST',
        token: tokens.get(spec.email),
        body: {
          answers: buildAnswers(quiz, spec.pattern),
          timeTakenSeconds: spec.time
        }
      });

      const submittedAt = new Date(Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000);
      await Attempt.updateOne({ _id: result.attempt.id }, { $set: { submittedAt } });

      created += 1;
      console.log(
        `Created attempt: ${spec.email} / ${quiz.title}` +
          ` (score ${result.attempt.score}/${result.attempt.maxScore})`
      );
    }

    console.log(`Demo attempts complete: ${created} created, ${skipped} skipped.`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

seedDemoAttempts().catch((error) => {
  console.error('Demo attempt seed failed:', error);
  process.exitCode = 1;
});
