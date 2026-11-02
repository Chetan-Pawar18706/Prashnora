import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Quiz } from '../models/Quiz.js';

const router = express.Router();

function sanitizeQuizForAdmins(quiz) {
  const data = quiz.toObject ? quiz.toObject() : { ...quiz };
  const hasAnswerKeySecret = Boolean(data.answerKeySecretHash);
  delete data.answerKeySecretHash;
  if (!hasAnswerKeySecret) {
    data.isAnswerKeyUnlocked = false;
  }

  return { ...data, hasAnswerKeySecret };
}

function sanitizeQuizForPlayers(quiz) {
  const data = quiz.toObject ? quiz.toObject() : { ...quiz };
  const answerKeyUnlocked = Boolean(data.answerKeySecretHash && data.isAnswerKeyUnlocked);
  delete data.answerKeySecretHash;

  return {
    ...data,
    isAnswerKeyUnlocked: answerKeyUnlocked,
    questions: data.questions.map((question) => ({
      _id: question._id,
      questionText: question.questionText,
      points: question.points,
      negativePoints: question.negativePoints ?? 0,
      options: question.options.map((option) => ({
        _id: option._id,
        text: option.text
      }))
    }))
  };
}

router.get('/', async (req, res, next) => {
  try {
    const isAdmin = req.user?.role === 'admin';
    const showAll = req.query.scope === 'all' && isAdmin;
    const filter = showAll ? {} : { isPublished: true };

    const quizzes = await Quiz.find(filter)
      .select('+answerKeySecretHash')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      quizzes: isAdmin ? quizzes.map(sanitizeQuizForAdmins) : quizzes.map(sanitizeQuizForPlayers)
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };

    if (req.user?.role !== 'admin') {
      filter.isPublished = true;
    }

    const query = Quiz.findOne(filter)
      .select('+answerKeySecretHash')
      .populate('createdBy', 'name');
    const quiz = await query;

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    const payload = req.user?.role === 'admin' ? sanitizeQuizForAdmins(quiz) : sanitizeQuizForPlayers(quiz);
    res.json({ quiz: payload });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }
    next(error);
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { answerKeySecret, ...quizPayload } = req.body ?? {};
    const normalizedSecret = typeof answerKeySecret === 'string' ? answerKeySecret.trim() : '';

    if (
      normalizedSecret.length < 12 ||
      Buffer.byteLength(normalizedSecret, 'utf8') > 72
    ) {
      return res.status(400).json({ message: 'Set a unique answer-key secret between 12 and 72 characters for this quiz.' });
    }

    const slug = quizPayload.slug?.trim().toLowerCase();

    const quiz = await Quiz.create({
      ...quizPayload,
      slug,
      answerKeySecretHash: await bcrypt.hash(normalizedSecret, 12),
      createdBy: req.user._id
    });

    res.status(201).json({ quiz: sanitizeQuizForAdmins(quiz) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Slug already exists.' });
    }
    next(error);
  }
});

router.patch('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { answerKeySecret, ...updates } = req.body ?? {};
    const normalizedSecret = typeof answerKeySecret === 'string' ? answerKeySecret.trim() : '';

    if (answerKeySecret !== undefined && typeof answerKeySecret !== 'string') {
      return res.status(400).json({ message: 'Answer-key secret must be a string.' });
    }

    if (
      normalizedSecret &&
      (normalizedSecret.length < 12 || Buffer.byteLength(normalizedSecret, 'utf8') > 72)
    ) {
      return res.status(400).json({ message: 'Answer-key secrets must contain between 12 and 72 characters.' });
    }

    const quiz = await Quiz.findById(req.params.id).select('+answerKeySecretHash');

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    // Update basic fields
    if (updates.title !== undefined) quiz.title = updates.title;
    if (updates.slug !== undefined) quiz.slug = updates.slug.trim().toLowerCase();
    if (updates.description !== undefined) quiz.description = updates.description;
    if (updates.category !== undefined) quiz.category = updates.category;
    if (updates.difficulty !== undefined) quiz.difficulty = updates.difficulty;
    if (updates.durationInMinutes !== undefined) quiz.durationInMinutes = updates.durationInMinutes;
    if (typeof updates.isPublished === 'boolean') quiz.isPublished = updates.isPublished;

    // Update questions array - clear and rebuild to ensure proper subdocument recognition
    if (Array.isArray(updates.questions)) {
      quiz.questions = [];
      updates.questions.forEach((question) => {
        quiz.questions.push({
          questionText: question.questionText,
          explanation: question.explanation,
          points: question.points,
          negativePoints: question.negativePoints || 0,
          options: question.options.map((option) => ({
            text: option.text,
            isCorrect: option.isCorrect
          }))
        });
      });
    }

    if (normalizedSecret) {
      quiz.answerKeySecretHash = await bcrypt.hash(normalizedSecret, 12);
    }

    if (normalizedSecret || Array.isArray(updates.questions)) {
      quiz.isAnswerKeyUnlocked = false;
      quiz.answerKeyUnlockedAt = null;
    }

    await quiz.save();
    res.json({ quiz: sanitizeQuizForAdmins(quiz) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Slug already exists.' });
    }
    next(error);
  }
});

router.post('/:id/answer-key/unlock', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { secretKey } = req.body ?? {};
    const quiz = await Quiz.findById(req.params.id).select('+answerKeySecretHash');

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    if (!quiz.answerKeySecretHash) {
      return res.status(409).json({
        message: 'This quiz has no individual answer-key secret. Edit the quiz and set one before unlocking.'
      });
    }

    if (typeof secretKey !== 'string' || !(await bcrypt.compare(secretKey.trim(), quiz.answerKeySecretHash))) {
      return res.status(400).json({ message: 'Invalid answer-key secret for this quiz.' });
    }

    quiz.isAnswerKeyUnlocked = true;
    quiz.answerKeyUnlockedAt = new Date();
    await quiz.save();

    res.json({
      message: 'Answer key unlocked. Players can now see correct answers.',
      quiz: sanitizeQuizForAdmins(quiz)
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }
    next(error);
  }
});

router.post('/:id/answer-key/lock', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const quiz = await Quiz.findById(req.params.id).select('+answerKeySecretHash');

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    quiz.isAnswerKeyUnlocked = false;
    quiz.answerKeyUnlockedAt = null;
    await quiz.save();

    res.json({
      message: 'Answer key locked. Correct answers are hidden from players.',
      quiz: sanitizeQuizForAdmins(quiz)
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }
    next(error);
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const quiz = await Quiz.findByIdAndDelete(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    res.json({ message: 'Quiz deleted successfully.' });
  } catch (error) {
    next(error);
  }
});

export default router;
