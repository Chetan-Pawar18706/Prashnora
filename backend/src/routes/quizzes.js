import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Attempt } from '../models/Attempt.js';
import { Quiz } from '../models/Quiz.js';

const router = express.Router();

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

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
    questions: (data.questions ?? []).map((question) => ({
      _id: question._id,
      questionText: question.questionText,
      imageUrl: question.imageUrl ?? '',
      points: question.points,
      negativePoints: question.negativePoints ?? 0,
      options: (question.options ?? []).map((option) => ({
        _id: option._id,
        text: option.text
      }))
    }))
  };
}

function validateQuestionImage(question, label) {
  const value = question.imageUrl;
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return;
  }

  if (typeof value !== 'string') {
    throw badRequest(`${label} image must be a URL or an uploaded image.`);
  }

  const image = value.trim();

  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(image)) {
    if (image.length > 4_500_000) {
      throw badRequest(`${label} image is too large. Use a file under 3 MB.`);
    }
    return;
  }

  if (/^https?:\/\/[^\s]+$/i.test(image) && image.length <= 2048) {
    return;
  }

  throw badRequest(`${label} image must be an http(s) URL or a PNG/JPG/GIF/WebP upload.`);
}

function validateQuestionPayload(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw badRequest('A quiz must contain at least one question.');
  }

  questions.forEach((question, index) => {
    const label = `Question ${index + 1}`;

    if (!question || typeof question !== 'object') {
      throw badRequest(`${label} is invalid.`);
    }

    if (typeof question.questionText !== 'string' || !question.questionText.trim()) {
      throw badRequest(`${label} needs question text.`);
    }

    validateQuestionImage(question, label);

    if (!Array.isArray(question.options) || question.options.length !== 4) {
      throw badRequest(`${label} must have exactly 4 options.`);
    }

    if (question.options.some((option) => !option || typeof option.text !== 'string' || !option.text.trim())) {
      throw badRequest(`${label} has an empty option.`);
    }

    if (question.options.filter((option) => option.isCorrect === true).length !== 1) {
      throw badRequest(`${label} must have exactly one correct option.`);
    }

    if (question.points !== undefined && (!Number.isFinite(Number(question.points)) || Number(question.points) < 1)) {
      throw badRequest(`${label} points must be a number of at least 1.`);
    }

    if (
      question.negativePoints !== undefined &&
      (!Number.isFinite(Number(question.negativePoints)) || Number(question.negativePoints) < 0)
    ) {
      throw badRequest(`${label} negative points must be zero or more.`);
    }

    if (Number(question.negativePoints ?? 0) > Number(question.points ?? 1)) {
      throw badRequest(`${label} negative points cannot be greater than its points.`);
    }
  });
}

function questionContent(question) {
  return {
    questionText: String(question.questionText ?? '').trim(),
    imageUrl: typeof question.imageUrl === 'string' ? question.imageUrl.trim() : '',
    explanation: typeof question.explanation === 'string' ? question.explanation : '',
    points: Number(question.points ?? 1),
    negativePoints: Number(question.negativePoints ?? 0),
    options: (question.options ?? []).map((option) => ({
      text: String(option.text ?? '').trim(),
      isCorrect: option.isCorrect === true
    }))
  };
}

function questionsActuallyChanged(incoming, existing) {
  if (!Array.isArray(incoming) || incoming.length !== existing.length) {
    return true;
  }
  return incoming.some(
    (question, index) =>
      JSON.stringify(questionContent(question)) !== JSON.stringify(questionContent(existing[index]))
  );
}

function buildQuestions(questions, existingQuestions = new Map()) {
  return questions.map((question) => {
    const existingQuestion = question._id ? existingQuestions.get(String(question._id)) : null;
    const existingOptions = new Map(
      (existingQuestion?.options ?? []).map((option) => [String(option._id), option])
    );

    return {
      ...(existingQuestion ? { _id: existingQuestion._id } : {}),
      questionText: question.questionText.trim(),
      imageUrl: typeof question.imageUrl === 'string' ? question.imageUrl.trim() : '',
      explanation: typeof question.explanation === 'string' ? question.explanation : '',
      points: Number(question.points ?? 1),
      negativePoints: Number(question.negativePoints ?? 0),
      options: question.options.map((option) => ({
        ...(option._id && existingOptions.has(String(option._id)) ? { _id: option._id } : {}),
        text: option.text.trim(),
        isCorrect: option.isCorrect === true
      }))
    };
  });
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
    const {
      answerKeySecret,
      title,
      slug,
      description,
      category,
      difficulty,
      durationInMinutes,
      isPublished,
      questions
    } = req.body ?? {};
    const normalizedSecret = typeof answerKeySecret === 'string' ? answerKeySecret.trim() : '';

    if (normalizedSecret.length < 12 || Buffer.byteLength(normalizedSecret, 'utf8') > 72) {
      return res.status(400).json({ message: 'Set a unique answer-key secret between 12 and 72 characters for this quiz.' });
    }

    if (typeof slug !== 'string' || !slug.trim()) {
      return res.status(400).json({ message: 'A slug is required.' });
    }

    // Mirror PATCH validation so bad create payloads get friendly, consistent 400s.
    for (const field of ['title', 'description', 'category']) {
      if (typeof req.body?.[field] !== 'string' || !req.body[field].trim()) {
        return res.status(400).json({ message: `${field} must be a non-empty string.` });
      }
    }

    if (typeof durationInMinutes === 'boolean' || !Number.isFinite(Number(durationInMinutes)) || Number(durationInMinutes) < 1) {
      return res.status(400).json({ message: 'Duration must be at least 1 minute.' });
    }

    if (difficulty !== undefined && !DIFFICULTIES.includes(difficulty)) {
      return res.status(400).json({ message: 'Difficulty must be Beginner, Intermediate, or Advanced.' });
    }

    if (isPublished !== undefined && typeof isPublished !== 'boolean') {
      return res.status(400).json({ message: 'isPublished must be a boolean.' });
    }

    validateQuestionPayload(questions);

    const quiz = await Quiz.create({
      title,
      slug: slug.trim().toLowerCase(),
      description,
      category,
      difficulty,
      durationInMinutes,
      isPublished: isPublished === true,
      questions: buildQuestions(questions),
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

    for (const field of ['title', 'slug', 'description', 'category']) {
      if (updates[field] !== undefined && (typeof updates[field] !== 'string' || !updates[field].trim())) {
        return res.status(400).json({ message: `${field} must be a non-empty string.` });
      }
    }

    if (updates.difficulty !== undefined && !DIFFICULTIES.includes(updates.difficulty)) {
      return res.status(400).json({ message: 'Difficulty must be Beginner, Intermediate, or Advanced.' });
    }

    if (
      updates.durationInMinutes !== undefined &&
      (typeof updates.durationInMinutes === 'boolean' ||
        !Number.isFinite(Number(updates.durationInMinutes)) ||
        Number(updates.durationInMinutes) < 1)
    ) {
      return res.status(400).json({ message: 'Duration must be at least 1 minute.' });
    }

    if (updates.isPublished !== undefined && typeof updates.isPublished !== 'boolean') {
      return res.status(400).json({ message: 'isPublished must be a boolean.' });
    }

    if (updates.questions !== undefined) {
      validateQuestionPayload(updates.questions);
    }

    const quiz = await Quiz.findById(req.params.id).select('+answerKeySecretHash');

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    // Legacy quizzes without a secret can never be unlocked; require one when edited.
    if (!quiz.answerKeySecretHash && !normalizedSecret) {
      return res.status(400).json({
        message:
          'This quiz has no answer-key secret. Set a secret (12–72 characters) before saving so its answer key can be unlocked later.'
      });
    }

    if (updates.title !== undefined) quiz.title = updates.title.trim();
    if (updates.slug !== undefined) quiz.slug = updates.slug.trim().toLowerCase();
    if (updates.description !== undefined) quiz.description = updates.description;
    if (updates.category !== undefined) quiz.category = updates.category.trim();
    if (updates.difficulty !== undefined) quiz.difficulty = updates.difficulty;
    if (updates.durationInMinutes !== undefined) quiz.durationInMinutes = Number(updates.durationInMinutes);
    if (typeof updates.isPublished === 'boolean') quiz.isPublished = updates.isPublished;

    let questionsWereUpdated = false;
    if (Array.isArray(updates.questions)) {
      const existingQuestions = new Map(quiz.questions.map((question) => [String(question._id), question]));
      const nextQuestions = buildQuestions(updates.questions, existingQuestions);
      questionsWereUpdated = questionsActuallyChanged(nextQuestions, quiz.questions);
      if (questionsWereUpdated) {
        quiz.questions = nextQuestions;
      }
    }

    if (normalizedSecret) {
      quiz.answerKeySecretHash = await bcrypt.hash(normalizedSecret, 12);
    }

    // Only question/secret changes invalidate an unlocked answer key; editing
    // the title, duration or publish state must not silently re-lock it.
    if (normalizedSecret || questionsWereUpdated) {
      quiz.isAnswerKeyUnlocked = false;
      quiz.answerKeyUnlockedAt = null;
    }

    await quiz.save();
    res.json({ quiz: sanitizeQuizForAdmins(quiz) });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }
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

    // A secret can only be created while creating or editing the quiz.
    if (!quiz.answerKeySecretHash) {
      return res.status(409).json({
        message: 'This quiz has no answer-key secret. Open Edit Quiz, set a secret, save it, then unlock here.'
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
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }

    // Attempts reference the quiz and cannot be reviewed without it, so they
    // are removed together with the quiz.
    const attempts = await Attempt.deleteMany({ quiz: quiz._id });
    await quiz.deleteOne();

    res.json({
      message: `Quiz deleted successfully. ${attempts.deletedCount} attempt(s) were removed.`,
      deletedAttempts: attempts.deletedCount
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({ message: 'Quiz not found.' });
    }
    next(error);
  }
});

export default router;
