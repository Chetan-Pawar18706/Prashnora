import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AbstractControl, FormArray, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Quiz } from '../../core/models/quiz.model';
import { QuizService } from '../../core/services/quiz.service';

function nonBlankValidator(control: AbstractControl): ValidationErrors | null {
  return String(control.value ?? '').trim().length > 0 ? null : { required: true };
}

function secretValidator(required: boolean) {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) {
      return required ? { required: true } : null;
    }
    return value.length >= 12 && value.length <= 72 ? null : { secretLength: true };
  };
}

// Mirrors backend/src/routes/quizzes.js validateQuestionImage so bad URLs are
// caught in the editor instead of failing only on Save.
function imageUrlValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (!value) {
    return null;
  }
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(value) && value.length <= 4_500_000) {
    return null;
  }
  if (/^https?:\/\/[^\s]+$/i.test(value) && value.length <= 2048) {
    return null;
  }
  return { invalidImageUrl: true };
}

type EditorOption = {
  _id?: string;
  text: string;
  isCorrect?: boolean;
};

type EditorQuestion = {
  _id?: string;
  questionText: string;
  imageUrl: string;
  explanation: string;
  points: number;
  negativePoints: number;
  options: EditorOption[];
};

@Component({
  selector: 'app-quiz-editor-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './quiz-editor-page.component.html',
  styleUrl: './quiz-editor-page.component.css'
})
export class QuizEditorPageComponent {
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  private readonly quizService = inject(QuizService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly errorMessage = signal('');
  readonly imageErrors = signal<Record<number, string>>({});
  readonly previewImageLoadFailed = signal(false);
  readonly saving = signal(false);
  readonly loadingQuiz = signal(false);
  readonly quizId = signal<string | null>(this.route.snapshot.paramMap.get('id'));
  readonly existingAnswerSecretConfigured = signal(false);

  readonly form = this.formBuilder.group({
    title: ['', [Validators.required, nonBlankValidator]],
    slug: ['', [Validators.required, nonBlankValidator]],
    description: ['', [Validators.required, nonBlankValidator]],
    category: ['', [Validators.required, nonBlankValidator]],
    difficulty: ['Beginner', Validators.required],
    durationInMinutes: [15, [Validators.required, Validators.min(1)]],
    answerKeySecret: [
      '',
      (control: AbstractControl) => secretValidator(!this.quizId() || !this.existingAnswerSecretConfigured())(control)
    ],
    isPublished: [true],
    questions: this.formBuilder.array([this.createQuestionGroup()])
  });

  constructor() {
    const id = this.quizId();
    if (id) {
      this.loadQuiz(id);
    }
  }

  get questionForms() {
    return this.form.controls.questions as FormArray;
  }

  /* ---------- Read-only builder chrome helpers (no form logic changes) ---------- */

  get quizTitle(): string {
    return String(this.form.controls.title.value ?? '').trim();
  }

  get totalQuestions(): number {
    return this.questionForms.length;
  }

  get totalMarks(): number {
    return this.questionForms.controls.reduce(
      (total, question) => total + Number(question.get('points')?.value ?? 0),
      0
    );
  }

  get isPublished(): boolean {
    return this.form.controls.isPublished.value === true;
  }

  get secretReady(): boolean {
    const secret = this.form.controls.answerKeySecret.value.trim();
    if (this.quizId()) {
      return this.existingAnswerSecretConfigured() || (secret.length >= 12 && secret.length <= 72);
    }
    return secret.length >= 12 && secret.length <= 72;
  }

  get secretValidationMessage(): string {
    if (this.form.controls.answerKeySecret.valid) {
      return '';
    }
    if (!this.quizId()) {
      return 'Set a unique answer-key secret of 12–72 characters.';
    }
    return this.existingAnswerSecretConfigured()
      ? 'Enter 12–72 characters for the new secret, or leave it blank to keep the current one.'
      : 'This quiz has no secret yet. Set one (12–72 characters) to save your changes.';
  }

  get completedQuestions(): number {
    return this.questionForms.controls.filter((question) => {
      const options = question.get('options') as FormArray | null;
      const questionText = String(question.get('questionText')?.value ?? '').trim();
      if (!options || options.length !== 4 || !questionText) {
        return false;
      }

      const allOptionsFilled = options.controls.every(
        (option) => String(option.get('text')?.value ?? '').trim().length > 0
      );
      const correctCount = options.controls.filter((option) => option.get('isCorrect')?.value === true).length;
      return allOptionsFilled && correctCount === 1;
    }).length;
  }

  get completionPercent(): number {
    const basicsComplete = [
      this.form.controls.title.value,
      this.form.controls.slug.value,
      this.form.controls.description.value,
      this.form.controls.category.value
    ].filter((value) => String(value ?? '').trim().length > 0).length;
    const stepsDone = basicsComplete + (this.secretReady ? 1 : 0) + this.completedQuestions;
    const stepsTotal = 5 + this.totalQuestions;
    return Math.min(100, Math.round((stepsDone / stepsTotal) * 100));
  }

  questionPoints(questionIndex: number): number {
    return Number(this.questionForms.at(questionIndex)?.get('points')?.value ?? 0);
  }

  questionNegativePoints(questionIndex: number): number {
    return Number(this.questionForms.at(questionIndex)?.get('negativePoints')?.value ?? 0);
  }

  createQuestionGroup(question?: Partial<EditorQuestion>) {
    const sourceOptions = question?.options ?? [];
    const normalizedOptions = Array.from({ length: 4 }, (_, index) => ({
      _id: sourceOptions[index]?._id ?? '',
      text: sourceOptions[index]?.text ?? '',
      isCorrect: sourceOptions[index]?.isCorrect ?? false
    }));

    // New questions start with no correct option so admins explicitly choose
    // the answer key instead of silently grading Option 1.
    const firstCorrectIndex = normalizedOptions.findIndex((option) => option.isCorrect);

    const options = normalizedOptions.map((option, index) => ({
      _id: option._id,
      text: option.text,
      isCorrect: index === firstCorrectIndex
    }));

    return this.formBuilder.group({
      _id: [question?._id ?? ''],
      questionText: [question?.questionText ?? '', [Validators.required, nonBlankValidator]],
      imageUrl: [question?.imageUrl ?? '', [imageUrlValidator]],
      explanation: [question?.explanation ?? ''],
      points: [question?.points ?? 1, [Validators.required, Validators.min(1)]],
      negativePoints: [question?.negativePoints ?? 0, [Validators.required, Validators.min(0)]],
      options: this.formBuilder.array(
        options.map((option) => this.createOptionGroup(option.text, option.isCorrect, option._id))
      )
    });
  }

  createOptionGroup(text = '', isCorrect = false, id = '') {
    return this.formBuilder.group({
      _id: [id],
      text: [text, [Validators.required, nonBlankValidator]],
      isCorrect: [isCorrect]
    });
  }

  getOptions(questionIndex: number) {
    return this.questionForms.at(questionIndex).get('options') as FormArray;
  }

  addQuestion() {
    this.questionForms.push(this.createQuestionGroup());
  }

  removeQuestion(questionIndex: number) {
    if (this.questionForms.length > 1) {
      this.questionForms.removeAt(questionIndex);
    }
  }

  setCorrectOption(questionIndex: number, optionIndex: number) {
    this.getOptions(questionIndex).controls.forEach((control, index) => {
      control.patchValue({ isCorrect: index === optionIndex });
    });
  }

  questionImageUrl(questionIndex: number): string {
    return String(this.questionForms.at(questionIndex)?.get('imageUrl')?.value ?? '').trim();
  }

  questionImageUrlError(questionIndex: number): string {
    const control = this.questionForms.at(questionIndex)?.get('imageUrl');
    if (!control?.hasError('invalidImageUrl')) {
      return '';
    }
    return 'Use an http(s):// image URL or upload a PNG/JPG/GIF/WebP file under 3 MB.';
  }

  onQuestionImageLoadError(): void {
    this.previewImageLoadFailed.set(true);
  }

  clearQuestionImageLoadError(): void {
    this.previewImageLoadFailed.set(false);
  }

  private setImageError(questionIndex: number, message: string): void {
    this.imageErrors.update((errors) => {
      const next = { ...errors };
      if (message) {
        next[questionIndex] = message;
      } else {
        delete next[questionIndex];
      }
      return next;
    });
  }

  clearQuestionImage(questionIndex: number): void {
    this.questionForms.at(questionIndex)?.get('imageUrl')?.setValue('');
    this.setImageError(questionIndex, '');
    this.clearQuestionImageLoadError();
  }

  onImageSelected(event: Event, questionIndex: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file) {
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
      this.setImageError(questionIndex, 'Choose a PNG, JPG, GIF or WebP image.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      this.setImageError(questionIndex, 'Image is larger than 3 MB. Choose a smaller file.');
      return;
    }

    this.setImageError(questionIndex, '');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.questionForms.at(questionIndex)?.get('imageUrl')?.setValue(reader.result);
        this.setImageError(questionIndex, '');
        this.clearQuestionImageLoadError();
      }
    };
    reader.onerror = () => this.setImageError(questionIndex, 'Unable to read that image. Try again.');
    reader.readAsDataURL(file);
  }

  private loadQuiz(id: string) {
    this.loadingQuiz.set(true);
    this.errorMessage.set('');

    this.quizService.getQuizById(id).subscribe({
      next: ({ quiz }) => {
        this.loadingQuiz.set(false);
        this.errorMessage.set('');
        this.existingAnswerSecretConfigured.set(quiz.hasAnswerKeySecret === true);
        this.form.controls.answerKeySecret.updateValueAndValidity();
        this.form.patchValue({
          title: quiz.title,
          slug: quiz.slug,
          description: quiz.description,
          category: quiz.category,
          difficulty: quiz.difficulty,
          durationInMinutes: quiz.durationInMinutes,
          isPublished: quiz.isPublished
        });

        this.questionForms.clear();
        quiz.questions.forEach((question) => this.questionForms.push(this.createQuestionGroup(question)));

        if (!quiz.questions.length) {
          this.questionForms.push(this.createQuestionGroup());
        }
      },
      error: (error: any) => {
        this.loadingQuiz.set(false);
        this.errorMessage.set(error.error?.message ?? 'Unable to load quiz.');
      }
    });
  }

  submit() {
    this.errorMessage.set('');
    this.saving.set(true);

    const rawValue = this.form.getRawValue();
    const hasInvalidCorrectAnswer = rawValue.questions.some(
      (question) => question.options.filter((option) => option.isCorrect).length !== 1
    );

    if (hasInvalidCorrectAnswer) {
      this.saving.set(false);
      this.errorMessage.set('Each question must have exactly one correct option.');
      return;
    }

    const hasInvalidNegativeMarking = rawValue.questions.some(
      (question) => Number(question.negativePoints) > Number(question.points)
    );

    if (hasInvalidNegativeMarking) {
      this.saving.set(false);
      this.errorMessage.set('Negative marking cannot be greater than question points.');
      return;
    }

    const { answerKeySecret, ...quizFields } = rawValue;
    const payload: Partial<Quiz> & { answerKeySecret?: string } = {
      ...quizFields,
      title: rawValue.title.trim(),
      slug: rawValue.slug.trim().toLowerCase(),
      description: rawValue.description.trim(),
      category: rawValue.category.trim(),
      difficulty: rawValue.difficulty as Quiz['difficulty'],
      answerKeySecret: answerKeySecret.trim() || undefined,
      questions: rawValue.questions.map((question) => ({
        _id: question._id || undefined,
        questionText: question.questionText.trim(),
        imageUrl: question.imageUrl?.trim() || undefined,
        explanation: question.explanation,
        points: question.points,
        negativePoints: question.negativePoints,
        options: question.options.map((option) => ({
          _id: option._id || undefined,
          text: option.text.trim(),
          isCorrect: option.isCorrect
        }))
      }))
    };

    const id = this.quizId();
    const request = id ? this.quizService.updateQuiz(id, payload) : this.quizService.createQuiz(payload);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.router.navigateByUrl('/dashboard');
      },
      error: (error: any) => {
        this.saving.set(false);
        this.errorMessage.set(error.error?.message ?? 'Unable to save quiz.');
      }
    });
  }
}
