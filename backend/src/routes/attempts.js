import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Attempt } from '../models/Attempt.js';
import { getOrCreateAppSettings } from '../models/AppSetting.js';
import { Quiz } from '../models/Quiz.js';
import { User } from '../models/User.js';

const router = express.Router();

function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

// Scores can go negative with negative marking, but a percentage of marks
// earned is bounded to 0–100 so text and score rings always agree.
function clampPercentage(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return 0;
  }
  return Math.min(100, Math.max(0, number));
}

function parseQuizFilter(raw) {
  const quizId = typeof raw === 'string' ? raw.trim() : '';
  if (!quizId || quizId === 'all') {
    return { filter: {}, quizId: 'all', invalid: false };
  }
  if (!isValidObjectId(quizId)) {
    return { filter: {}, quizId, invalid: true };
  }
  return { filter: { quiz: quizId }, quizId, invalid: false };
}

// Legacy attempts may have scored answers without a question snapshot. In that
// case the stored per-answer pointsAwarded is the source of truth (same as the
// review endpoint), instead of reporting 0/0 marks.
function computeMarkBreakdown(attempt) {
  const questions = attempt.questions ?? [];
  const answers = attempt.answers ?? [];
  let marksFromCorrect = 0;
  let negativeMarksLost = 0;

  if (!questions.length && answers.length) {
    for (const answer of answers) {
      const pointsAwarded = Number(answer.pointsAwarded) || 0;
      if (answer.isCorrect) {
        marksFromCorrect += pointsAwarded;
      } else if (pointsAwarded < 0) {
        negativeMarksLost += Math.abs(pointsAwarded);
      }
    }
    return { marksFromCorrect, negativeMarksLost };
  }

  const answerByQuestion = new Map(answers.map((answer) => [String(answer.questionId), answer]));
  questions.forEach((question) => {
    const answer = answerByQuestion.get(String(question.questionId));
    if (!answer?.selectedOptionId) {
      return;
    }
    if (answer.isCorrect) {
      marksFromCorrect += question.points || 0;
    } else {
      negativeMarksLost += question.negativePoints || 0;
    }
  });

  return { marksFromCorrect, negativeMarksLost };
}


router.post('/:quizId/submit', requireAuth, requireRole('player', 'admin'), async (req, res, next) => {
  try {
    const { answers, timeTakenSeconds } = req.body ?? {};

    if (!Array.isArray(answers)) {
      return res.status(400).json({ message: 'Answers must be provided as an array.' });
    }

    const quiz = await Quiz.findById(req.params.quizId);

    if (!quiz || !quiz.isPublished) {
      return res.status(404).json({ message: 'Quiz not available.' });
    }

    // The client owns the countdown, so it reports elapsed time. Clamp it to
    // the quiz duration to ignore tampered or stale values.
    const maxTimeSeconds = Math.max(Math.floor((quiz.durationInMinutes || 0) * 60), 0);
    const parsedTime = Number(timeTakenSeconds);
    const timeReported = Number.isFinite(parsedTime) && parsedTime >= 0;
    const elapsedSeconds = timeReported ? Math.min(Math.floor(parsedTime), maxTimeSeconds) : 0;

    const questionsById = new Map(quiz.questions.map((question) => [String(question._id), question]));
    const answerMap = new Map();

    for (const answer of answers) {
      if (
        !answer ||
        typeof answer.questionId !== 'string' ||
        (answer.selectedOptionId !== null && typeof answer.selectedOptionId !== 'string')
      ) {
        return res.status(400).json({ message: 'Each answer must include a question ID and an option ID or null.' });
      }

      const questionId = String(answer.questionId);
      const question = questionsById.get(questionId);

      if (!question || answerMap.has(questionId)) {
        return res.status(400).json({ message: 'Answers contain an unknown or duplicate question.' });
      }

      if (
        answer.selectedOptionId !== null &&
        !question.options.some((option) => String(option._id) === answer.selectedOptionId)
      ) {
        return res.status(400).json({ message: 'Selected option does not belong to its question.' });
      }

      answerMap.set(questionId, answer.selectedOptionId);
    }

    // Friendly pre-check; the unique { user, quiz } index is the real guard
    // against two concurrent submissions.
    const existingAttempt = await Attempt.findOne({
      user: req.user._id,
      quiz: req.params.quizId
    });

    if (existingAttempt) {
      return res.status(403).json({
        message: 'You have already attempted this quiz. Only one attempt per quiz is allowed.',
        attemptedAt: existingAttempt.submittedAt
      });
    }

    const evaluatedAnswers = [];
    let score = 0;
    let maxScore = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    let marksFromCorrect = 0;
    let negativeMarksLost = 0;

    quiz.questions.forEach((question) => {
      maxScore += question.points;
      const selectedOptionId = answerMap.get(String(question._id));
      const correctOption = question.options.find((option) => option.isCorrect);
      const isCorrect = selectedOptionId && correctOption ? String(correctOption._id) === String(selectedOptionId) : false;
      const hasAttempted = Boolean(selectedOptionId);
      const negativeMarks = Number(question.negativePoints) || 0;
      const pointsAwarded = isCorrect ? question.points : hasAttempted ? -negativeMarks : 0;
      score += pointsAwarded;

      if (isCorrect) {
        correctCount++;
        marksFromCorrect += question.points;
      } else if (hasAttempted) {
        wrongCount++;
        negativeMarksLost += negativeMarks;
      } else {
        skippedCount++;
      }

      if (selectedOptionId) {
        evaluatedAnswers.push({
          questionId: question._id,
          selectedOptionId,
          isCorrect,
          pointsAwarded
        });
      }
    });

    const percentage = maxScore === 0 ? 0 : clampPercentage(Number(((score / maxScore) * 100).toFixed(2)));
    const attemptedCount = correctCount + wrongCount;
    const accuracy = attemptedCount === 0 ? 0 : Number(((correctCount / attemptedCount) * 100).toFixed(2));

    // Snapshot the quiz as it looked at submission time so later edits cannot
    // rewrite a player's historical review.
    const snapshotQuestions = quiz.questions.map((question) => {
      const correctOption = question.options.find((option) => option.isCorrect);

      return {
        questionId: question._id,
        questionText: question.questionText,
        imageUrl: question.imageUrl ?? '',
        options: question.options.map((option) => ({ _id: option._id, text: option.text })),
        correctOptionId: correctOption?._id ?? question.options[0]._id,
        explanation: question.explanation ?? '',
        points: question.points,
        negativePoints: question.negativePoints ?? 0
      };
    });

    const attempt = await Attempt.create({
      user: req.user._id,
      quiz: quiz._id,
      quizTitle: quiz.title,
      quizCategory: quiz.category,
      quizDifficulty: quiz.difficulty,
      questions: snapshotQuestions,
      answers: evaluatedAnswers,
      score,
      maxScore,
      percentage,
      correctCount,
      wrongCount,
      skippedCount,
      timeTakenSeconds: elapsedSeconds,
      timeReported
    });

    res.status(201).json({
      attempt: {
        id: attempt._id,
        score,
        maxScore,
        percentage,
        correctCount,
        wrongCount,
        skippedCount,
        totalQuestions: quiz.questions.length,
        attemptedCount,
        accuracy,
        marksFromCorrect,
        negativeMarksLost,
        timeTakenSeconds: attempt.timeTakenSeconds,
        submittedAt: attempt.submittedAt
      }
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not available.' });
    }
    if (error?.code === 11000) {
      return res.status(403).json({
        message: 'You have already attempted this quiz. Only one attempt per quiz is allowed.'
      });
    }
    next(error);
  }
});

router.get('/me/history', requireAuth, async (req, res, next) => {
  try {
    const attempts = await Attempt.find({ user: req.user._id })
      .populate({
        path: 'quiz',
        select: '_id title category difficulty durationInMinutes isAnswerKeyUnlocked +answerKeySecretHash'
      })
      .select(
        '_id score maxScore percentage correctCount wrongCount skippedCount timeTakenSeconds submittedAt quiz user ' +
          'quizTitle quizCategory quizDifficulty questions answers'
      )
      .sort({ submittedAt: -1 });

    const formattedAttempts = attempts.map((attempt) => {
      const questions = attempt.questions ?? [];
      const answers = attempt.answers ?? [];
      const { marksFromCorrect, negativeMarksLost } = computeMarkBreakdown(attempt);

      const decided = (attempt.correctCount || 0) + (attempt.wrongCount || 0);
      const skipped = attempt.skippedCount || 0;

      return {
        _id: attempt._id,
        score: attempt.score || 0,
        maxScore: attempt.maxScore || 0,
        percentage: clampPercentage(attempt.percentage),
        correctCount: attempt.correctCount || 0,
        wrongCount: attempt.wrongCount || 0,
        skippedCount: skipped,
        totalQuestions: questions.length || decided + skipped,
        attemptedCount: answers.filter((answer) => answer.selectedOptionId).length || decided,
        marksFromCorrect,
        negativeMarksLost,
        timeTakenSeconds: attempt.timeTakenSeconds ?? 0,
        submittedAt: attempt.submittedAt,
        quiz: {
          _id: attempt.quiz?._id ?? null,
          title: attempt.quiz?.title || attempt.quizTitle || 'Unknown Quiz',
          category: attempt.quiz?.category || attempt.quizCategory || 'N/A',
          difficulty: attempt.quiz?.difficulty || attempt.quizDifficulty || 'N/A',
          durationInMinutes: attempt.quiz?.durationInMinutes || 0,
          isAnswerKeyUnlocked: Boolean(attempt.quiz?.answerKeySecretHash && attempt.quiz?.isAnswerKeyUnlocked)
        }
      };
    });

    res.json({ attempts: formattedAttempts });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/overview', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const [totalAttempts, totalQuizzes, recentAttempts] = await Promise.all([
      Attempt.countDocuments(),
      Quiz.countDocuments(),
      Attempt.find()
        .populate('user', 'name email')
        .populate({ path: 'quiz', select: '_id title category difficulty isAnswerKeyUnlocked +answerKeySecretHash' })
        .select('_id score maxScore percentage correctCount wrongCount skippedCount timeTakenSeconds submittedAt user quiz quizTitle quizCategory quizDifficulty')
        .sort({ submittedAt: -1 })
        .limit(50)
    ]);

    const formattedAttempts = recentAttempts
      .filter((attempt) => attempt.user && (attempt.quiz || attempt.quizTitle))
      .map((attempt) => ({
        _id: attempt._id,
        score: attempt.score,
        maxScore: attempt.maxScore,
        percentage: clampPercentage(attempt.percentage),
        correctCount: attempt.correctCount || 0,
        wrongCount: attempt.wrongCount || 0,
        skippedCount: attempt.skippedCount || 0,
        timeTakenSeconds: attempt.timeTakenSeconds ?? 0,
        submittedAt: attempt.submittedAt,
        user: {
          _id: attempt.user._id,
          name: attempt.user.name || 'Unknown User'
        },
        quiz: {
          _id: attempt.quiz?._id ?? null,
          title: attempt.quiz?.title || attempt.quizTitle || 'Unknown Quiz',
          category: attempt.quiz?.category || attempt.quizCategory || 'N/A',
          difficulty: attempt.quiz?.difficulty || attempt.quizDifficulty || 'N/A',
          isAnswerKeyUnlocked: Boolean(attempt.quiz?.answerKeySecretHash && attempt.quiz?.isAnswerKeyUnlocked)
        }
      }));

    res.json({
      metrics: {
        totalAttempts,
        totalQuizzes
      },
      recentAttempts: formattedAttempts
    });
  } catch (error) {
    next(error);
  }
});

// Admin leaderboard: every saved scorecard with quiz/player metadata and
// winner / best-player flags for filtering in the UI.
// ?quizId=<id> scopes the entire leaderboard (ranks, winners, best player)
// to that quiz; quiz options always include every quiz with attempts.
router.get('/admin/leaderboard', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { filter, invalid } = parseQuizFilter(req.query.quizId);
    if (invalid) {
      return res.status(400).json({ message: 'Invalid quiz filter.' });
    }

    const [attempts, quizzes, settings] = await Promise.all([
      Attempt.find(filter)
        .populate('user', 'name email teamNumber role')
        .populate({
          path: 'quiz',
          select: '_id title category difficulty durationInMinutes isAnswerKeyUnlocked +answerKeySecretHash'
        })
        .sort({ submittedAt: -1 }),
      Quiz.find().select('_id title').sort({ title: 1 }),
      getOrCreateAppSettings()
    ]);
    const showAdminScores = settings.adminScoreOnLeaderboardEnabled === true;

    const timeForRanking = (attempt) => {
      const seconds = Number(attempt.timeTakenSeconds);
      if (attempt.timeReported === true) {
        return Number.isFinite(seconds) && seconds >= 0 ? seconds : Number.MAX_SAFE_INTEGER;
      }
      // Legacy attempts without a reported-time flag: 0 means missing.
      return Number.isFinite(seconds) && seconds > 0 ? seconds : Number.MAX_SAFE_INTEGER;
    };

    const entries = attempts
      .filter((attempt) => {
        if (!attempt.user || (!attempt.quiz && !attempt.quizTitle)) {
          return false;
        }
        if (!showAdminScores && attempt.user.role === 'admin') {
          return false;
        }
        return true;
      })
      .map((attempt) => {
        const questions = attempt.questions ?? [];
        const answers = attempt.answers ?? [];
        const { marksFromCorrect, negativeMarksLost } = computeMarkBreakdown(attempt);

        const quizKey = String(attempt.quiz?._id ?? attempt.quizTitle ?? 'unknown');

        return {
          _id: attempt._id,
          score: attempt.score || 0,
          maxScore: attempt.maxScore || 0,
          percentage: clampPercentage(attempt.percentage),
          correctCount: attempt.correctCount || 0,
          wrongCount: attempt.wrongCount || 0,
          skippedCount: attempt.skippedCount || 0,
          totalQuestions: questions.length || attempt.correctCount + attempt.wrongCount + attempt.skippedCount,
          attemptedCount: answers.filter((answer) => answer.selectedOptionId).length,
          marksFromCorrect,
          negativeMarksLost,
          timeTakenSeconds: attempt.timeTakenSeconds ?? 0,
          submittedAt: attempt.submittedAt,
          quizKey,
          user: {
            _id: attempt.user._id,
            name: attempt.user.name || 'Unknown User',
            email: attempt.user.email || '',
            teamNumber: attempt.user.teamNumber ?? null
          },
          quiz: {
            _id: attempt.quiz?._id ?? null,
            title: attempt.quiz?.title || attempt.quizTitle || 'Unknown Quiz',
            category: attempt.quiz?.category || attempt.quizCategory || 'N/A',
            difficulty: attempt.quiz?.difficulty || attempt.quizDifficulty || 'N/A',
            durationInMinutes: attempt.quiz?.durationInMinutes || 0,
            maxMarks: questions.reduce((total, question) => total + (Number(question.points) || 0), 0),
            isAnswerKeyUnlocked: Boolean(attempt.quiz?.answerKeySecretHash && attempt.quiz?.isAnswerKeyUnlocked)
          }
        };
      });

    const overallOrder = [...entries].sort(
      (a, b) =>
        b.percentage - a.percentage ||
        b.score - a.score ||
        timeForRanking(a) - timeForRanking(b) ||
        new Date(a.submittedAt) - new Date(b.submittedAt)
    );
    const overallRanks = new Map(overallOrder.map((entry, index) => [String(entry._id), index + 1]));

    const quizOrder = [...entries].sort(
      (a, b) =>
        a.quizKey.localeCompare(b.quizKey) ||
        b.score - a.score ||
        timeForRanking(a) - timeForRanking(b) ||
        new Date(a.submittedAt) - new Date(b.submittedAt)
    );
    const quizRanks = new Map();
    quizOrder.forEach((entry) => {
      const current = quizRanks.get(entry.quizKey) ?? 1;
      quizRanks.set(entry.quizKey, current + 1);
      entry.rankOverall = overallRanks.get(String(entry._id));
      entry.rankInQuiz = current;
      entry.isWinner = current === 1;
      entry.isBestPlayer = entry.rankOverall === 1;
    });

    res.json({ attempts: entries, quizzes });
  } catch (error) {
    next(error);
  }
});

// Team leaderboard: groups attempts by team number (players only). Totals and
// ranks are calculated on the backend. No emails or passwords are returned.
router.get('/admin/team-leaderboard', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { filter: quizFilter, invalid } = parseQuizFilter(req.query.quizId);
    if (invalid) {
      return res.status(400).json({ message: 'Invalid quiz filter.' });
    }

    const [teamUsers, attempts, allQuizzes] = await Promise.all([
      User.find({ role: 'player', teamNumber: { $ne: null } }).select('name teamNumber'),
      Attempt.find(quizFilter)
        .select('user quiz quizTitle score timeTakenSeconds timeReported submittedAt')
        .populate('user', 'name teamNumber role')
        .populate('quiz', 'title'),
      Quiz.find().select('_id title').sort({ title: 1 })
    ]);

    const quizOptionsMap = new Map();
    for (const quiz of allQuizzes) {
      quizOptionsMap.set(String(quiz._id), { _id: String(quiz._id), title: quiz.title || 'Unknown Quiz' });
    }

    const attemptsByUser = new Map();
    for (const attempt of attempts) {
      const user = attempt.user;
      if (!user || user.role === 'admin' || user.teamNumber == null) {
        continue;
      }
      const userId = String(user._id);
      const list = attemptsByUser.get(userId) ?? [];
      list.push(attempt);
      attemptsByUser.set(userId, list);

      // Keep deleted/missing quizzes discoverable in the filter when they have attempts.
      const quizKey = String(attempt.quiz?._id ?? attempt.quiz ?? '');
      const quizTitle = attempt.quiz?.title || attempt.quizTitle || 'Unknown Quiz';
      if (quizKey && !quizOptionsMap.has(quizKey)) {
        quizOptionsMap.set(quizKey, { _id: quizKey, title: quizTitle });
      }
    }

    const teams = new Map();
    for (const member of teamUsers) {
      if (member.teamNumber == null) {
        continue;
      }
      const key = String(member.teamNumber);
      const team = teams.get(key) ?? {
        teamNumber: member.teamNumber,
        members: []
      };
      team.members.push({
        _id: member._id,
        name: member.name || 'Unknown Player'
      });
      teams.set(key, team);
    }

    // Include teams that have attempts but whose users were not returned above
    // (defensive; normal case is covered by teamUsers).
    for (const [userId, userAttempts] of attemptsByUser.entries()) {
      const sample = userAttempts[0]?.user;
      if (!sample || sample.teamNumber == null) continue;
      const key = String(sample.teamNumber);
      const team = teams.get(key) ?? { teamNumber: sample.teamNumber, members: [] };
      if (!team.members.some((m) => String(m._id) === userId)) {
        team.members.push({ _id: sample._id, name: sample.name || 'Unknown Player' });
      }
      teams.set(key, team);
    }

    const toRankingTime = (member) => {
      if (!member.hasSubmitted || !member.timeReported) {
        return Number.MAX_SAFE_INTEGER;
      }
      const seconds = Number(member.timeTakenSeconds);
      return Number.isFinite(seconds) && seconds >= 0 ? seconds : Number.MAX_SAFE_INTEGER;
    };

    const rows = [...teams.values()].map((team) => {
      const members = team.members
        .slice()
        .sort((a, b) => String(a._id).localeCompare(String(b._id)))
        .slice(0, 2)
        .map((member) => {
          const memberAttempts = attemptsByUser.get(String(member._id)) ?? [];
          const score = memberAttempts.reduce((sum, a) => sum + (Number(a.score) || 0), 0);
          const timeTakenSeconds = memberAttempts.reduce(
            (sum, a) => sum + (Number(a.timeTakenSeconds) || 0),
            0
          );
          const attemptCount = memberAttempts.length;
          return {
            _id: member._id,
            name: member.name,
            score,
            timeTakenSeconds,
            attemptCount,
            hasSubmitted: attemptCount > 0,
            timeReported: attemptCount > 0 && memberAttempts.every((a) => a.timeReported === true)
          };
        });

      while (members.length < 2) {
        members.push({
          _id: null,
          name: null,
          score: 0,
          timeTakenSeconds: 0,
          attemptCount: 0,
          hasSubmitted: false,
          timeReported: false
        });
      }

      const combinedScore = members.reduce((sum, m) => sum + m.score, 0);
      const combinedTime = members.reduce((sum, m) => sum + m.timeTakenSeconds, 0);
      const totalAttempts = members.reduce((sum, m) => sum + m.attemptCount, 0);
      const submittedPlayers = members.filter((m) => m.hasSubmitted).length;
      const waitingForPlayer2 = submittedPlayers === 1;
      // Missing time counts as slowest; a genuine reported 0 seconds is fastest.
      const hasSlowestTime = members.some((m) => toRankingTime(m) === Number.MAX_SAFE_INTEGER);
      const rankingTimeValue = hasSlowestTime ? Number.MAX_SAFE_INTEGER : combinedTime;

      return {
        teamNumber: team.teamNumber,
        members: members.map(({ _id, name, score, timeTakenSeconds, attemptCount, hasSubmitted }) => ({
          _id,
          name,
          score,
          timeTakenSeconds,
          attemptCount,
          hasSubmitted
        })),
        combinedScore,
        combinedTime,
        totalAttempts,
        submittedPlayers,
        waitingForPlayer2,
        status: waitingForPlayer2 ? 'Waiting for player 2' : submittedPlayers === 2 ? 'Complete' : 'No submissions',
        _rankingTime: rankingTimeValue
      };
    });

    rows.sort((a, b) =>
      b.combinedScore - a.combinedScore ||
      b.totalAttempts - a.totalAttempts ||
      a._rankingTime - b._rankingTime ||
      a.teamNumber - b.teamNumber
    );

    let currentRank = 0;
    let previous = null;
    const rankedRows = rows.map((row, index) => {
      const isTie =
        previous &&
        previous.combinedScore === row.combinedScore &&
        previous.totalAttempts === row.totalAttempts &&
        previous._rankingTime === row._rankingTime;
      if (!isTie) {
        currentRank = index + 1;
      }
      previous = row;
      const { _rankingTime, ...publicRow } = row;
      return {
        ...publicRow,
        rank: currentRank,
        isWinner: currentRank === 1
      };
    });

    res.json({
      teams: rankedRows,
      quizzes: [...quizOptionsMap.values()].sort((a, b) => a.title.localeCompare(b.title))
    });
  } catch (error) {
    next(error);
  }
});

// Detailed, per-question review of a single attempt.
// Correct answers and explanations are only returned once the admin has
// unlocked the answer key for that specific quiz.
router.get('/:id/review', requireAuth, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const attempt = await Attempt.findById(req.params.id)
      .populate({ path: 'quiz', select: '+answerKeySecretHash' })
      .populate('user', 'name email');

    if (!attempt) {
      return res.status(404).json({ message: 'Attempt not found.' });
    }

    const isOwner = String(attempt.user?._id ?? attempt.user) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'You do not have permission to view this attempt.' });
    }

    const quiz = attempt.quiz;
    const snapshot = Array.isArray(attempt.questions) && attempt.questions.length > 0 ? attempt.questions : null;

    if (!quiz && !snapshot) {
      return res.status(404).json({ message: 'Quiz not found for this attempt.' });
    }

    const answerKeyUnlocked = Boolean(
      typeof quiz?.answerKeySecretHash === 'string' &&
        quiz.answerKeySecretHash.length > 0 &&
        quiz.isAnswerKeyUnlocked === true
    );
    const answersByQuestion = new Map(
      attempt.answers.map((answer) => [String(answer.questionId), answer])
    );
    const correctCount = attempt.correctCount ?? 0;
    const attemptedCount = attempt.answers.length;
    const { marksFromCorrect, negativeMarksLost } = computeMarkBreakdown({
      questions: [],
      answers: attempt.answers ?? []
    });
    const accuracy = attemptedCount === 0 ? 0 : Number(((correctCount / attemptedCount) * 100).toFixed(2));

    const sourceQuestions = snapshot
      ? snapshot.map((question) => ({
          questionId: question.questionId,
          questionText: question.questionText,
          imageUrl: question.imageUrl ?? '',
          options: question.options.map((option) => ({ _id: option._id, text: option.text })),
          correctOptionId: question.correctOptionId,
          explanation: question.explanation ?? '',
          points: question.points,
          negativePoints: question.negativePoints ?? 0
        }))
      : quiz.questions.map((question) => ({
          questionId: question._id,
          questionText: question.questionText,
          imageUrl: question.imageUrl ?? '',
          options: question.options.map((option) => ({ _id: option._id, text: option.text })),
          correctOptionId: question.options.find((option) => option.isCorrect)?._id ?? null,
          explanation: question.explanation ?? '',
          points: question.points,
          negativePoints: question.negativePoints ?? 0
        }));

    const questions = sourceQuestions.map((question) => {
      const answer = answersByQuestion.get(String(question.questionId));
      const selectedOption = answer
        ? question.options.find((option) => String(option._id) === String(answer.selectedOptionId))
        : null;

      const review = {
        questionId: question.questionId,
        questionText: question.questionText,
        imageUrl: question.imageUrl ?? '',
        options: question.options,
        selectedOptionId: selectedOption?._id ?? null,
        selectedOptionText: selectedOption?.text ?? null
      };

      // Keep correct answers and explanations server-side until unlocked.
      if (!answerKeyUnlocked) {
        return review;
      }

      const correctOption = question.options.find(
        (option) => String(option._id) === String(question.correctOptionId)
      );

      return {
        ...review,
        correctOptionId: correctOption?._id ?? question.correctOptionId ?? null,
        correctOptionText: correctOption?.text ?? null,
        isCorrect: Boolean(answer?.isCorrect),
        pointsAwarded: answer?.pointsAwarded ?? 0,
        points: question.points,
        negativePoints: question.negativePoints ?? 0,
        explanation: question.explanation ?? ''
      };
    });

    res.json({
      attempt: {
        _id: attempt._id,
        score: attempt.score,
        maxScore: attempt.maxScore,
        percentage: clampPercentage(attempt.percentage),
        correctCount,
        wrongCount: attempt.wrongCount ?? 0,
        skippedCount: attempt.skippedCount ?? 0,
        totalQuestions: sourceQuestions.length,
        attemptedCount,
        accuracy,
        marksFromCorrect,
        negativeMarksLost,
        timeTakenSeconds: attempt.timeTakenSeconds ?? 0,
        submittedAt: attempt.submittedAt
      },
      quiz: {
        _id: quiz?._id ?? attempt.quiz?._id ?? null,
        title: quiz?.title || attempt.quizTitle || 'Unknown Quiz',
        category: quiz?.category || attempt.quizCategory || 'N/A',
        difficulty: quiz?.difficulty || attempt.quizDifficulty || 'N/A'
      },
      player: attempt.user
        ? {
            _id: attempt.user._id,
            name: attempt.user.name,
            email: attempt.user.email
          }
        : null,
      viewerIsAdmin: isAdmin,
      answerKeyUnlocked,
      questions
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Attempt not found.' });
    }
    next(error);
  }
});

// Delete all attempts for a student.
router.delete('/user/:userId', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid user id.' });
    }

    const result = await Attempt.deleteMany({ user: req.params.userId });

    res.json({ message: `${result.deletedCount} attempt(s) deleted successfully.`, deletedCount: result.deletedCount });
  } catch (error) {
    next(error);
  }
});

// Delete all attempts for a quiz.
router.delete('/quiz/:quizId', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.quizId)) {
      return res.status(400).json({ message: 'Invalid quiz id.' });
    }

    const result = await Attempt.deleteMany({ quiz: req.params.quizId });

    res.json({ message: `${result.deletedCount} attempt(s) deleted successfully.`, deletedCount: result.deletedCount });
  } catch (error) {
    next(error);
  }
});

// Delete a single attempt (must come last).
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const attempt = await Attempt.findByIdAndDelete(req.params.id);

    if (!attempt) {
      return res.status(404).json({ message: 'Attempt not found.' });
    }

    res.json({ message: 'Attempt deleted successfully.' });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Attempt not found.' });
    }
    next(error);
  }
});

export default router;
