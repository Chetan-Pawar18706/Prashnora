import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { SettingsService } from '../../core/services/settings.service';
import { BrandLogoComponent } from '../../shared/brand-logo/brand-logo.component';

// Matches backend/src/routes/auth.js email and password validation.
function backendEmailValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : { email: true };
}

function passwordBytesValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  return new TextEncoder().encode(value).length <= 72 ? null : { maxlength: { requiredLength: 72, actualLength: value.length } };
}

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, BrandLogoComponent],
  template: `
    <section class="auth-layout">
      <aside class="auth-story">
        <span class="story-orbit orbit-one" aria-hidden="true"></span>
        <span class="story-orbit orbit-two" aria-hidden="true"></span>

        <a routerLink="/" class="story-brand">
          <app-brand-logo size="md"></app-brand-logo>
        </a>

        <div class="story-main">
          <span class="story-eyebrow">Learn • Play • Master</span>
          <h2>Quiz time, made to feel like play.</h2>
          <p>
            Join a focused quiz experience with real timing, clear scoring, and feedback you can actually use.
          </p>

          <ul class="benefit-list">
            <li>
              <span class="benefit-icon" aria-hidden="true">◷</span>
              <span class="benefit-copy">
                <strong>Timed, exam-style quizzes</strong>
                <small>Answer with a timer and jump between questions using the palette.</small>
              </span>
            </li>
            <li>
              <span class="benefit-icon" aria-hidden="true">✓</span>
              <span class="benefit-copy">
                <strong>Instant scoring and review</strong>
                <small>See your result right away, then walk through every answer.</small>
              </span>
            </li>
            <li>
              <span class="benefit-icon" aria-hidden="true">↺</span>
              <span class="benefit-copy">
                <strong>Your attempts in one place</strong>
                <small>Keep a running history of the quizzes you have taken.</small>
              </span>
            </li>
          </ul>
        </div>

        <p class="story-footer">Built for students who want to practise with purpose.</p>
      </aside>

      <div class="panel auth-card">
        <div class="auth-heading">
          <span class="eyebrow">{{ mode() === 'login' ? 'Welcome back' : 'Create account' }}</span>
          <h1>{{ mode() === 'login' ? 'Login' : 'Register' }}</h1>
          <p class="muted">
            {{ mode() === 'login' ? 'Sign in to continue where you left off.' : 'Create an account to start taking quizzes.' }}
          </p>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
          <label class="field" *ngIf="mode() === 'register'">
            <input type="text" formControlName="name" placeholder=" " autocomplete="name" />
            <span class="field-label">Full name</span>
          </label>

          <label class="field" *ngIf="mode() === 'register' && teamModeEnabled()">
            <input type="text" formControlName="teamNumber" placeholder=" " inputmode="numeric" autocomplete="off" />
            <span class="field-label">Team number</span>
          </label>

          <label class="field">
            <input type="email" formControlName="email" placeholder=" " autocomplete="email" />
            <span class="field-label">Email address</span>
          </label>

          <label class="field">
            <input
              type="password"
              formControlName="password"
              placeholder=" "
              [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
            />
            <span class="field-label">Password</span>
          </label>

          <small class="field-hint">Use at least 6 characters.</small>

          <p class="error" *ngIf="errorMessage()" role="alert">{{ errorMessage() }}</p>

          <button class="primary-button submit-button" type="submit" [disabled]="form.invalid || loading()">
            <span class="button-spinner" *ngIf="loading()" aria-hidden="true"></span>
            <span>{{ loading() ? 'Please wait...' : mode() === 'login' ? 'Login' : 'Create account' }}</span>
            <span aria-hidden="true" *ngIf="!loading()">→</span>
          </button>
        </form>

        <p class="switch-link">
          <span>{{ mode() === 'login' ? 'New to Prashnora?' : 'Already have an account?' }}</span>
          <a [routerLink]="mode() === 'login' ? '/register' : '/login'">
            {{ mode() === 'login' ? 'Create an account' : 'Sign in' }}
            <span aria-hidden="true">→</span>
          </a>
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      :host { display: block; }

      .auth-layout {
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
        place-items: stretch;
        align-items: stretch;
        gap: clamp(1rem, 2.5vw, 1.75rem);
        width: min(1080px, 100%);
        margin: 0 auto;
        padding: clamp(1rem, 3vw, 2.25rem) 1rem;
      }

      .auth-story {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 2rem;
        min-height: 560px;
        padding: clamp(1.75rem, 3vw, 2.75rem);
        border-radius: var(--radius-xl);
        background:
          radial-gradient(420px 320px at 85% 8%, rgba(255, 255, 255, 0.22), transparent 65%),
          radial-gradient(360px 300px at 8% 95%, var(--accent-soft), transparent 70%),
          linear-gradient(145deg, var(--primary), var(--secondary));
        box-shadow: var(--shadow-lg);
        color: #fff;
        overflow: hidden;
        isolation: isolate;
      }

      .story-orbit {
        position: absolute;
        z-index: -1;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 50%;
        pointer-events: none;
      }

      .orbit-one { width: 340px; height: 340px; top: -160px; right: -110px; }
      .orbit-two { width: 260px; height: 260px; bottom: -140px; left: -90px; }

      .story-brand {
        display: inline-flex;
        align-items: center;
        gap: 0.7rem;
        width: fit-content;
        color: #fff;
        font-size: 1.2rem;
        font-weight: 800;
        letter-spacing: -0.03em;
      }

      .story-brand:hover { color: #fff; }

      .story-eyebrow {
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.78);
      }

      .story-main h2 {
        max-width: 15ch;
        margin: 0.85rem 0 0.9rem;
        color: #fff;
        font-size: clamp(1.9rem, 3vw, 2.7rem);
        line-height: 1.12;
      }

      .story-main > p {
        max-width: 34ch;
        color: rgba(255, 255, 255, 0.82);
        font-size: 0.95rem;
        line-height: 1.7;
      }

      .benefit-list {
        display: grid;
        gap: 1.15rem;
        margin: 2rem 0 0;
        padding: 0;
        list-style: none;
      }

      .benefit-list li { display: flex; align-items: flex-start; gap: 0.85rem; }

      .benefit-icon {
        display: grid;
        place-items: center;
        flex: 0 0 42px;
        width: 42px;
        height: 42px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.16);
        font-size: 1.1rem;
      }

      .benefit-copy { display: grid; gap: 0.2rem; }
      .benefit-copy strong { font-size: 0.94rem; font-weight: 800; }
      .benefit-copy small { color: rgba(255, 255, 255, 0.76); font-size: 0.82rem; line-height: 1.55; }
      .story-footer { color: rgba(255, 255, 255, 0.68); font-size: 0.8rem; }

      .auth-card {
        display: flex;
        flex-direction: column;
        justify-content: center;
        width: 100%;
        max-width: none;
        padding: clamp(1.75rem, 3vw, 2.75rem);
        border-radius: var(--radius-xl);
      }

      .auth-heading h1 { margin: 0.55rem 0 0.45rem; }
      .auth-heading p { font-size: 0.9rem; line-height: 1.6; }

      .auth-form { gap: 1.05rem; margin-top: 1.75rem; }

      .field {
        position: relative;
        display: block;
        margin: 0;
      }

      .field input {
        height: 58px;
        padding: 1.35rem 1rem 0.55rem;
        border-radius: var(--radius-sm);
        font-size: 0.92rem;
      }

      .field input:focus {
        box-shadow: 0 0 0 4px var(--primary-soft), 0 10px 24px var(--primary-glow);
      }

      .field-label {
        position: absolute;
        top: 50%;
        left: 1rem;
        transform: translateY(-50%);
        color: var(--muted);
        font-size: 0.92rem;
        font-weight: 600;
        pointer-events: none;
        transition: top 0.18s ease, transform 0.18s ease, font-size 0.18s ease, color 0.18s ease, letter-spacing 0.18s ease;
      }

      .field input:focus + .field-label,
      .field input:not(:placeholder-shown) + .field-label {
        top: 0.72rem;
        transform: none;
        color: var(--primary);
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .field input.ng-touched.ng-invalid { border-color: var(--danger); }
      .field input.ng-touched.ng-invalid:focus { box-shadow: 0 0 0 4px var(--danger-soft); }

      .field-hint {
        display: block;
        margin-top: -0.45rem;
        color: var(--muted);
        font-size: 0.76rem;
      }

      .auth-form .error { padding: 0.7rem 0.9rem; border-radius: var(--radius-xs); background: var(--danger-soft); }

      .submit-button {
        width: 100%;
        min-height: 50px;
        margin-top: 0.25rem;
        font-size: 0.95rem;
      }

      .button-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.45);
        border-top-color: #fff;
        border-radius: 50%;
        animation: button-spin 0.7s linear infinite;
      }

      @keyframes button-spin {
        to { transform: rotate(360deg); }
      }

      .switch-link {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        flex-wrap: wrap;
        margin-top: 1.6rem;
        padding: 0.85rem 1rem;
        border: 1px dashed var(--border-strong);
        border-radius: var(--radius-sm);
        background: var(--surface-soft);
        font-size: 0.86rem;
      }

      .switch-link a { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--primary); font-weight: 800; }
      .switch-link a:hover { text-decoration: underline; text-underline-offset: 3px; }

      @media (max-width: 900px) {
        .auth-layout { grid-template-columns: 1fr; max-width: 560px; }
        .auth-story { min-height: auto; gap: 1.5rem; }
        .story-main h2 { max-width: none; }
        .benefit-list { margin-top: 1.5rem; }
      }

      @media (max-width: 560px) {
        .auth-layout { padding: 0.75rem 0.5rem 2rem; }
        .auth-story,
        .auth-card { padding: 1.35rem; border-radius: var(--radius-lg); }
        .story-footer { display: none; }
      }
    `
  ]
})
export class AuthPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly settingsService = inject(SettingsService);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register'>((this.route.snapshot.data['mode'] as 'login' | 'register') ?? 'login');
  readonly errorMessage = signal('');
  readonly loading = signal(false);
  readonly teamModeEnabled = signal(true);

  readonly form = this.formBuilder.group({
    name: [
      '',
      this.mode() === 'register'
        ? [Validators.required, Validators.maxLength(80), Validators.pattern(/\S/)]
        : []
    ],
    teamNumber: [
      '',
      this.mode() === 'register'
        ? [Validators.required, Validators.pattern(/^[1-9]\d{0,3}$/)]
        : []
    ],
    email: ['', [Validators.required, backendEmailValidator]],
    password: ['', [Validators.required, Validators.minLength(6), passwordBytesValidator]]
  });

  constructor() {
    if (this.mode() === 'register') {
      this.settingsService.getPublicSettings().subscribe({
        next: ({ settings }) => {
          const enabled = settings.teamModeEnabled !== false;
          this.teamModeEnabled.set(enabled);
          this.applyTeamMode(enabled);
        },
        error: () => {
          // Default to ON (safe) if settings cannot be loaded.
          this.teamModeEnabled.set(true);
          this.applyTeamMode(true);
        }
      });
    } else {
      this.applyTeamMode(false);
    }
  }

  private applyTeamMode(enabled: boolean): void {
    const control = this.form.controls.teamNumber;
    if (this.mode() === 'register' && enabled) {
      control.setValidators([Validators.required, Validators.pattern(/^[1-9]\d{0,3}$/)]);
    } else {
      control.clearValidators();
      control.setValue('');
    }
    control.updateValueAndValidity();
  }

  submit() {
    this.errorMessage.set('');
    this.loading.set(true);

    const request =
      this.mode() === 'login'
        ? this.authService.login({
            email: this.form.value.email?.trim() ?? '',
            password: this.form.value.password ?? ''
          })
        : this.authService.register({
            name: this.form.value.name?.trim() ?? '',
            email: this.form.value.email?.trim() ?? '',
            password: this.form.value.password ?? '',
            ...(this.teamModeEnabled() ? { teamNumber: Number(this.form.value.teamNumber?.trim() ?? '') } : {})
          } as { name: string; email: string; password: string; teamNumber: number });

    request.subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl('/dashboard');
      },
      error: (error) => {
        this.loading.set(false);
        this.errorMessage.set(error.error?.message ?? 'Request failed.');
      }
    });
  }
}
