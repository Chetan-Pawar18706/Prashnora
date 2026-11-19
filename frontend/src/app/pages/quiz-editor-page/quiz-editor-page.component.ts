import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Quiz } from '../../core/models/quiz.model';
import { QuizService } from '../../core/services/quiz.service';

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
  template: `
    <section class="panel editor-page">
      <div class="section-heading">
        <div>
          <span class="eyebrow">Admin Builder</span>
          <h1>{{ quizId() ? 'Edit quiz' : 'Create a new quiz' }}</h1>
        </div>
        <button class="secondary-button" type="button" (click)="addQuestion()">Add Question</button>
      </div>

      <form [formGroup]="form" (ngSubmit)="submit()" class="editor-form">
        <div class="grid-two">
          <label>
            Title
            <input type="text" formControlName="title" />
          </label>
          <label>
            Slug
            <input type="text" formControlName="slug" placeholder="javascript-basics-test" />
          </label>
          <label>
            Category
            <input type="text" formControlName="category" />
          </label>
          <label>
            Difficulty
            <select formControlName="difficulty">
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>
          <label>
            Duration (minutes)
            <input type="number" formControlName="durationInMinutes" min="1" />
          </label>
          <label class="checkbox-row">
            <input type="checkbox" formControlName="isPublished" />
            Publish immediately
          </label>
        </div>

        <label>
          Description
          <textarea rows="4" formControlName="description"></textarea>
        </label>

        <label>
          {{ quizId() ? 'Quiz answer-key secret' : 'Unique quiz answer-key secret' }}
          <input
            type="password"
            formControlName="answerKeySecret"
            autocomplete="new-password"
            minlength="12"
            maxlength="72"
            [placeholder]="quizId() ? 'Leave blank to keep the current secret' : 'At least 12 characters'"
          />
          <span class="muted" *ngIf="!quizId()">
            Set a unique secret for this quiz. You will need it to unlock answers from the dashboard.
          </span>
          <span class="muted" *ngIf="quizId() && existingAnswerSecretConfigured()">
            Enter a new secret only to replace the current one. Leave blank to keep it.
          </span>
          <span class="muted" *ngIf="quizId() && !existingAnswerSecretConfigured()">
            This quiz has no secret yet. Add one here (12–72 characters) if you want to unlock its answer key later.
            You can still save other changes without it.
          </span>
        </label>

        <div formArrayName="questions" class="stack">
          <article class="question-card" *ngFor="let question of questionForms.controls; let questionIndex = index" [formGroupName]="questionIndex">
            <div class="section-heading">
              <h2>Question {{ questionIndex + 1 }}</h2>
              <button class="danger-button" type="button" (click)="removeQuestion(questionIndex)" [disabled]="questionForms.length === 1">
                Remove
              </button>
            </div>

            <label>
              Question Text
              <input type="text" formControlName="questionText" />
            </label>
            <label>
              Question Image URL (optional)
              <input
                type="text"
                formControlName="imageUrl"
                placeholder="https://example.com/question.png — or upload a file below"
              />
            </label>
            <label>
              Or upload an image (PNG, JPG, GIF or WebP, up to 3 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                (change)="onImageSelected($event, questionIndex)"
              />
            </label>
            <div class="image-preview-row" *ngIf="questionImageUrl(questionIndex) as imageUrl">
              <img [src]="imageUrl" alt="Question preview" class="question-image-preview" referrerpolicy="no-referrer" />
              <button type="button" class="ghost-button" (click)="clearQuestionImage(questionIndex)">
                Remove image
              </button>
            </div>
            <label>
              Explanation
              <textarea rows="3" formControlName="explanation"></textarea>
            </label>
            <label>
              Points
              <input type="number" formControlName="points" min="1" />
            </label>
            <label>
              Negative Marking
              <input type="number" formControlName="negativePoints" min="0" step="0.25" />
            </label>

            <p class="muted">Each question must have exactly 4 options.</p>
            <div formArrayName="options" class="stack">
              <div class="option-builder" *ngFor="let option of getOptions(questionIndex).controls; let optionIndex = index" [formGroupName]="optionIndex">
                <input type="text" formControlName="text" [placeholder]="'Option ' + (optionIndex + 1)" />
                <label class="checkbox-row">
                  <input type="radio" [checked]="option.value.isCorrect" (change)="setCorrectOption(questionIndex, optionIndex)" />
                  Correct
                </label>
              </div>
            </div>
            
          </article>
        </div>
        <button class="secondary-button" type="button" (click)="addQuestion()">Add Question</button>
        <p class="error" *ngIf="errorMessage()">{{ errorMessage() }}</p>
        <p class="error" *ngIf="imageError()">{{ imageError() }}</p>
        <button class="primary-button" type="submit" [disabled]="form.invalid || saving() || loadingQuiz()">
          {{ saving() ? 'Saving...' : quizId() ? 'Update Quiz' : 'Save Quiz' }}
        </button>
      </form>
    </section>
  `
})
export class QuizEditorPageComponent {
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  private readonly quizService = inject(QuizService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly errorMessage = signal('');
  readonly imageError = signal('');
  readonly saving = signal(false);
  readonly loadingQuiz = signal(false);
  readonly quizId = signal<string | null>(this.route.snapshot.paramMap.get('id'));
  readonly existingAnswerSecretConfigured = signal(false);

  readonly form = this.formBuilder.group({
    title: ['', Validators.required],
    slug: ['', Validators.required],
    description: ['', Validators.required],
    category: ['', Validators.required],
    difficulty: ['Beginner', Validators.required],
    durationInMinutes: [15, [Validators.required, Validators.min(1)]],
    answerKeySecret: [
      '',
      this.quizId()
        ? [Validators.minLength(12), Validators.maxLength(72)]
        : [Validators.required, Validators.minLength(12), Validators.maxLength(72)]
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

  createQuestionGroup(question?: Partial<EditorQuestion>) {
    const sourceOptions = question?.options ?? [];
    const normalizedOptions = Array.from({ length: 4 }, (_, index) => ({
      _id: sourceOptions[index]?._id ?? '',
      text: sourceOptions[index]?.text ?? '',
      isCorrect: sourceOptions[index]?.isCorrect ?? false
    }));

    const firstCorrectIndex = normalizedOptions.findIndex((option) => option.isCorrect);
    const correctIndex = firstCorrectIndex >= 0 ? firstCorrectIndex : 0;

    const options = normalizedOptions.map((option, index) => ({
      _id: option._id,
      text: option.text,
      isCorrect: index === correctIndex
    }));

    return this.formBuilder.group({
      _id: [question?._id ?? ''],
      questionText: [question?.questionText ?? '', Validators.required],
      imageUrl: [question?.imageUrl ?? ''],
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
      text: [text, Validators.required],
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

  clearQuestionImage(questionIndex: number): void {
    this.questionForms.at(questionIndex)?.get('imageUrl')?.setValue('');
    this.imageError.set('');
  }

  onImageSelected(event: Event, questionIndex: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file) {
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
      this.imageError.set('Choose a PNG, JPG, GIF or WebP image.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      this.imageError.set('Image is larger than 3 MB. Choose a smaller file.');
      return;
    }

    this.imageError.set('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.questionForms.at(questionIndex)?.get('imageUrl')?.setValue(reader.result);
      }
    };
    reader.onerror = () => this.imageError.set('Unable to read that image. Try again.');
    reader.readAsDataURL(file);
  }

  private loadQuiz(id: string) {
    this.loadingQuiz.set(true);

    this.quizService.getQuizById(id).subscribe({
      next: ({ quiz }) => {
        this.loadingQuiz.set(false);
        this.existingAnswerSecretConfigured.set(quiz.hasAnswerKeySecret === true);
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
      difficulty: rawValue.difficulty as Quiz['difficulty'],
      answerKeySecret: answerKeySecret.trim() || undefined,
      questions: rawValue.questions.map((question) => ({
        _id: question._id || undefined,
        questionText: question.questionText,
        imageUrl: question.imageUrl?.trim() || undefined,
        explanation: question.explanation,
        points: question.points,
        negativePoints: question.negativePoints,
        options: question.options.map((option) => ({
          _id: option._id || undefined,
          text: option.text,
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
