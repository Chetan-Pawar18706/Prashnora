// Idempotent demo data seeder for local testing.
// Run: npm run seed:demo
// Existing users/quizzes are never overwritten; teams never exceed 2 players.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Quiz } from '../models/Quiz.js';

const DEMO_PASSWORD = 'Demo@12345';

const DEMO_USERS = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@example.com', teamNumber: 1 },
  { name: 'Diya Patel', email: 'diya.patel@example.com', teamNumber: 1 },
  { name: 'Rohan Verma', email: 'rohan.verma@example.com', teamNumber: 3 },
  { name: 'Meera Iyer', email: 'meera.iyer@example.com', teamNumber: 3 },
  { name: 'Vikram Nair', email: 'vikram.nair@example.com', teamNumber: 4 },
  { name: 'Sneha Kulkarni', email: 'sneha.kulkarni@example.com', teamNumber: 4 },
  { name: 'Kabir Malhotra', email: 'kabir.malhotra@example.com' },
  { name: 'Ananya Rao', email: 'ananya.rao@example.com' }
];

function question(questionText, options, explanation, points = 1, negativePoints = 0) {
  return {
    questionText,
    options: options.map(([text, isCorrect]) => ({ text, isCorrect })),
    explanation,
    points,
    negativePoints
  };
}

const DEMO_QUIZZES = [
  {
    title: 'General Knowledge Basics',
    slug: 'general-knowledge-basics',
    description: 'A quick beginner-friendly quiz covering everyday general knowledge.',
    category: 'General Knowledge',
    difficulty: 'Beginner',
    durationInMinutes: 10,
    isPublished: true,
    isAnswerKeyUnlocked: true,
    answerKeySecret: 'GKBasicsSecret2026',
    questions: [
      question(
        'What is the capital of India?',
        [['New Delhi', true], ['Mumbai', false], ['Kolkata', false], ['Chennai', false]],
        'New Delhi is the capital of India.'
      ),
      question(
        'Which planet is known as the Red Planet?',
        [['Venus', false], ['Mars', true], ['Jupiter', false], ['Mercury', false]],
        'Mars appears red due to iron oxide on its surface.'
      ),
      question(
        'How many continents are there on Earth?',
        [['5', false], ['6', false], ['7', true], ['8', false]],
        'There are seven continents: Africa, Antarctica, Asia, Europe, North America, Oceania and South America.'
      )
    ]
  },
  {
    title: 'Math & Logic Sprint',
    slug: 'math-and-logic-sprint',
    description: 'Sharpen your arithmetic and reasoning with a timed sprint.',
    category: 'Mathematics',
    difficulty: 'Intermediate',
    durationInMinutes: 15,
    isPublished: true,
    isAnswerKeyUnlocked: false,
    answerKeySecret: 'MathLogicSecret2026',
    questions: [
      question(
        'What is 15% of 200?',
        [['20', false], ['25', false], ['30', true], ['35', false]],
        '15% of 200 = 0.15 × 200 = 30.'
      ),
      question(
        'If all cats are animals and some animals are pets, which statement must be true?',
        [
          ['All cats are pets', false],
          ['Some cats may be pets', true],
          ['No cat is a pet', false],
          ['All pets are cats', false]
        ],
        'It is possible, but not guaranteed, that some cats are pets.'
      ),
      question(
        'What comes next in the sequence 2, 6, 12, 20, 30, ?',
        [['40', false], ['42', true], ['44', false], ['46', false]],
        'Differences increase by 2: 4, 6, 8, 10, 12, so 30 + 12 = 42.',
        2,
        1
      )
    ]
  },
  {
    title: 'Science & Tech Quiz',
    slug: 'science-and-tech-quiz',
    description: 'A challenge on physics, computing and modern technology.',
    category: 'Science & Technology',
    difficulty: 'Advanced',
    durationInMinutes: 12,
    isPublished: true,
    isAnswerKeyUnlocked: false,
    answerKeySecret: 'ScienceTechSecret2026',
    questions: [
      question(
        'What does HTTP stand for?',
        [
          ['HyperText Transfer Protocol', true],
          ['High Transfer Text Protocol', false],
          ['Hyperlink Text Transmission Program', false],
          ['Host Transfer Terminal Protocol', false]
        ],
        'HTTP stands for HyperText Transfer Protocol.'
      ),
      question(
        'Which SI unit measures electric resistance?',
        [['Volt', false], ['Ampere', false], ['Ohm', true], ['Watt', false]],
        'Electrical resistance is measured in ohms (Ω).'
      ),
      question(
        'Which layer of the Earth is directly beneath the crust?',
        [['Outer core', false], ['Mantle', true], ['Inner core', false], ['Atmosphere', false]],
        'The mantle lies directly beneath the Earth’s crust.'
      )
    ]
  },
  {
    title: 'History Challenge (Draft)',
    slug: 'history-challenge-draft',
    description: 'Draft quiz for testing activation, editing and preview flows.',
    category: 'History',
    difficulty: 'Beginner',
    durationInMinutes: 8,
    isPublished: false,
    isAnswerKeyUnlocked: false,
    answerKeySecret: 'HistoryDraftSecret2026',
    questions: [
      question(
        'Which empire built the Taj Mahal?',
        [['Mughal Empire', true], ['Maurya Empire', false], ['Gupta Empire', false], ['Chola Empire', false]],
        'The Taj Mahal was commissioned by Mughal emperor Shah Jahan.'
      ),
      question(
        'In which year did India gain independence?',
        [['1945', false], ['1947', true], ['1950', false], ['1952', false]],
        'India gained independence on 15 August 1947.'
      )
    ]
  }
];

async function findFreeTeamSlot(teamNumber) {
  for (const slotIndex of [0, 1]) {
    const occupied = await User.exists({ teamSlot: `${teamNumber}:${slotIndex}` });
    if (!occupied) {
      return `${teamNumber}:${slotIndex}`;
    }
  }
  return null;
}

async function seedDemoData() {
  await connectDatabase();
  await Promise.all([User.init(), Quiz.init()]);

  const admin = process.env.ADMIN_EMAIL
    ? await User.findOne({ email: process.env.ADMIN_EMAIL.toLowerCase(), role: 'admin' })
    : await User.findOne({ role: 'admin' });

  if (!admin) {
    throw new Error('No admin user found. Run npm run seed:admin first.');
  }

  let usersCreated = 0;
  for (const item of DEMO_USERS) {
    const email = item.email.toLowerCase();
    if (await User.exists({ email })) {
      console.log(`Skipping existing user: ${email}`);
      continue;
    }

    const userData = {
      name: item.name,
      email,
      password: DEMO_PASSWORD,
      role: 'player'
    };

    if (item.teamNumber) {
      const slot = await findFreeTeamSlot(item.teamNumber);
      if (!slot) {
        console.log(`Skipping ${email}: Team ${item.teamNumber} already has two players.`);
        continue;
      }
      userData.teamNumber = item.teamNumber;
      userData.teamSlot = slot;
    }

    await User.create(userData);
    usersCreated += 1;
    console.log(
      `Created user: ${email} (${item.teamNumber ? `Team ${item.teamNumber}` : 'No team'})`
    );
  }

  let quizzesCreated = 0;
  for (const item of DEMO_QUIZZES) {
    if (await Quiz.exists({ slug: item.slug })) {
      console.log(`Skipping existing quiz: ${item.slug}`);
      continue;
    }

    const { answerKeySecret, ...quizFields } = item;
    await Quiz.create({
      ...quizFields,
      createdBy: admin._id,
      answerKeySecretHash: await bcrypt.hash(answerKeySecret, 12),
      answerKeyUnlockedAt: item.isAnswerKeyUnlocked ? new Date() : null
    });
    quizzesCreated += 1;
    console.log(`Created quiz: ${item.title} (${item.isPublished ? 'Published' : 'Draft'})`);
  }

  console.log(`Demo seed complete: ${usersCreated} users, ${quizzesCreated} quizzes created.`);
  console.log(`Demo user password: ${DEMO_PASSWORD}`);
  console.log('Demo quiz answer-key secrets: ' + DEMO_QUIZZES.map((q) => `${q.slug}=${q.answerKeySecret}`).join(', '));
}

seedDemoData()
  .catch((error) => {
    console.error('Demo seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
