import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { QuizService } from '../../core/services/quiz.service';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="landing-hero panel">
      <div class="hero-copy">
        <span class="eyebrow">Prashnora · Quiz platform</span>
        <h1 class="hero-title">
          <span>Learn.</span> <span>Play.</span> <span class="accent-word">Master.</span>
        </h1>
        <p class="hero-lead">
          Create quizzes, take on timed challenges, and see where you stand — with instant scores and a
          full answer review after every attempt.
        </p>

        <div class="hero-proof" *ngIf="countState() !== 'hidden'">
          <span class="skeleton proof-skeleton" *ngIf="countState() === 'loading'"></span>
          <span class="chip badge-success" *ngIf="countState() === 'ready'">
            <span aria-hidden="true">✦</span>
            {{ publishedCount() }} {{ publishedCount() === 1 ? 'published quiz' : 'published quizzes' }} ready to play
          </span>
        </div>

        <div class="home-actions">
          <a class="primary-button hero-cta" [routerLink]="authService.isAuthenticated() ? '/dashboard' : '/register'">
            {{ authService.isAuthenticated() ? 'Open Dashboard' : 'Get Started' }}
            <span class="cta-arrow" aria-hidden="true">→</span>
          </a>
          <a class="secondary-button" routerLink="/login" *ngIf="!authService.isAuthenticated()">Login</a>
        </div>

        <p class="hero-note">One account for playing quizzes and keeping your score history.</p>
      </div>

      <!-- Decorative product mockup: pure CSS, no external assets or invented data. -->
      <div class="hero-visual" aria-hidden="true">
        <span class="visual-halo"></span>

        <span class="float-chip float-chip-a"><span class="float-icon">◷</span> Timed quizzes</span>
        <span class="float-chip float-chip-b"><span class="float-icon">✦</span> Instant scoring</span>
        <span class="float-chip float-chip-c"><span class="float-icon">✓</span> Answer review</span>

        <div class="mock-card">
          <div class="mock-header">
            <span class="mock-title"><span class="mock-logo">P</span> Quiz session</span>
            <span class="mock-timer">◷ Timer</span>
          </div>

          <div class="mock-progress"><span class="mock-progress-fill"></span></div>

          <div class="mock-question">
            <span class="mock-kicker">Question</span>
            <span class="mock-line line-lg"></span>
            <span class="mock-line line-md"></span>
          </div>

          <div class="mock-options">
            <div class="mock-option is-selected">
              <span class="option-key">A</span><span class="option-bar"></span><span class="option-check">✓</span>
            </div>
            <div class="mock-option">
              <span class="option-key">B</span><span class="option-bar bar-short"></span>
            </div>
            <div class="mock-option">
              <span class="option-key">C</span><span class="option-bar"></span>
            </div>
            <div class="mock-option">
              <span class="option-key">D</span><span class="option-bar bar-short"></span>
            </div>
          </div>

          <div class="mock-bottom">
            <div class="mock-palette">
              <span class="dot is-active">1</span>
              <span class="dot">2</span>
              <span class="dot">3</span>
              <span class="dot">4</span>
              <span class="dot">5</span>
            </div>
            <span class="mock-next">Next →</span>
          </div>
        </div>
      </div>
    </section>

    <section class="landing-section">
      <div class="section-heading">
        <div>
          <span class="eyebrow">How it works</span>
          <h2>From quiz to mastery in three steps</h2>
        </div>
        <p class="muted">The same simple flow works for every published quiz.</p>
      </div>

      <div class="steps-grid">
        <article class="step-card">
          <span class="step-num">01</span>
          <h3>Create or choose</h3>
          <p>Admins build and publish quizzes. Players find the available ones from the dashboard.</p>
        </article>
        <article class="step-card">
          <span class="step-num">02</span>
          <h3>Play with focus</h3>
          <p>Answer under a timer, move between questions with the palette, and submit when you're ready.</p>
        </article>
        <article class="step-card">
          <span class="step-num">03</span>
          <h3>See the result</h3>
          <p>Get an instant score, review each answer, and track your attempts over time.</p>
        </article>
      </div>
    </section>

    <section class="landing-section">
      <div class="section-heading">
        <div>
          <span class="eyebrow">Built for practice</span>
          <h2>Everything you need to learn by doing</h2>
        </div>
        <p class="muted">Practical tools, not vanity metrics.</p>
      </div>

      <div class="feature-grid">
        <article class="panel feature-card">
          <span class="feature-icon">◷</span>
          <h3>Timed interface</h3>
          <p>A real exam-style screen with a visible timer and structured navigation.</p>
        </article>
        <article class="panel feature-card">
          <span class="feature-icon">▦</span>
          <h3>Question palette</h3>
          <p>Jump to any question, track your progress, and check what still needs attention.</p>
        </article>
        <article class="panel feature-card">
          <span class="feature-icon">✦</span>
          <h3>Instant scoring</h3>
          <p>Your result is calculated as soon as you submit — no waiting for a manual check.</p>
        </article>
        <article class="panel feature-card">
          <span class="feature-icon">✓</span>
          <h3>Answer review</h3>
          <p>Walk through correct and incorrect answers to understand every question.</p>
        </article>
        <article class="panel feature-card">
          <span class="feature-icon">⚙</span>
          <h3>Publishing control</h3>
          <p>Admins can activate or deactivate quizzes whenever availability changes.</p>
        </article>
        <article class="panel feature-card">
          <span class="feature-icon">▤</span>
          <h3>Attempt history</h3>
          <p>Keep a record of past quizzes and scores in one easy-to-scan place.</p>
        </article>
      </div>
    </section>

    <section class="cta-band">
      <div class="cta-copy">
        <span class="eyebrow">Your next quiz awaits</span>
        <h2>Ready to test what you know?</h2>
        <p>Pick a published quiz, play it under real conditions, and learn from every answer.</p>
      </div>
      <div class="home-actions">
        <a class="primary-button hero-cta" [routerLink]="authService.isAuthenticated() ? '/dashboard' : '/register'">
          {{ authService.isAuthenticated() ? 'Open Dashboard' : 'Get Started' }}
          <span class="cta-arrow" aria-hidden="true">→</span>
        </a>
        <a class="cta-secondary" routerLink="/login" *ngIf="!authService.isAuthenticated()">Login instead</a>
      </div>
    </section>

    <footer class="landing-footer">
      <div class="footer-brand">
        <a routerLink="/" class="brand"><span class="brand-mark">P</span><span>Prashnora</span></a>
        <p class="muted">Learn. Play. Master.</p>
      </div>

      <nav class="footer-nav" aria-label="Footer navigation">
        <a routerLink="/">Home</a>
        <a routerLink="/explore">Explore</a>
        <a routerLink="/dashboard">Dashboard</a>
        <a routerLink="/login" *ngIf="!authService.isAuthenticated()">Login</a>
        <a routerLink="/register" *ngIf="!authService.isAuthenticated()">Register</a>
      </nav>

      <span class="footer-copy muted">© {{ currentYear }} Prashnora</span>
    </footer>
  `,
  styles: [
    `
      :host { display: block; }

      .landing-hero {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(320px, 0.95fr);
        gap: clamp(1.5rem, 4vw, 3.5rem);
        align-items: center;
        padding: clamp(1.5rem, 4vw, 3.25rem);
        border-radius: var(--radius-xl);
        overflow: visible;
        isolation: isolate;
      }

      .landing-hero::after {
        content: '';
        position: absolute;
        z-index: -1;
        top: -35%;
        right: -12%;
        width: 68%;
        height: 150%;
        background: radial-gradient(circle, var(--primary-glow), transparent 64%);
        pointer-events: none;
      }

      .hero-copy { position: relative; z-index: 1; }

      .hero-title {
        margin: 0.8rem 0 1.1rem;
        font-size: clamp(2.6rem, 6vw, 4.5rem);
        line-height: 1.02;
        letter-spacing: -0.055em;
      }

      .hero-title span { display: inline-block; }

      .hero-title .accent-word {
        background: linear-gradient(100deg, var(--primary), var(--secondary) 55%, var(--accent));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }

      .hero-lead {
        max-width: 35rem;
        color: var(--muted-strong);
        font-size: clamp(0.98rem, 1.35vw, 1.12rem);
        line-height: 1.75;
      }

      .hero-proof {
        display: flex;
        align-items: center;
        min-height: 34px;
        margin-top: 1.3rem;
      }

      .proof-skeleton {
        width: 225px;
        height: 30px;
        border-radius: var(--pill);
      }

      .hero-proof .chip {
        border-color: transparent;
        background: var(--success-soft);
        font-size: 0.78rem;
        box-shadow: var(--shadow-xs);
      }

      .home-actions {
        display: flex;
        align-items: center;
        gap: 0.85rem;
        flex-wrap: wrap;
        margin-top: 1.6rem;
      }

      .hero-cta { padding: 0.92rem 1.45rem; font-size: 0.95rem; }

      .cta-arrow {
        display: inline-block;
        transition: transform 0.2s ease;
      }

      .hero-cta:hover .cta-arrow { transform: translateX(4px); }

      .hero-note {
        margin-top: 1rem;
        color: var(--muted);
        font-size: 0.82rem;
      }

      .hero-visual {
        position: relative;
        display: grid;
        place-items: center;
        min-height: 430px;
        padding: 1.5rem 0;
      }

      .visual-halo {
        position: absolute;
        inset: 6% 2%;
        border-radius: 50%;
        background: radial-gradient(circle at 50% 45%, var(--primary-soft), transparent 68%);
        filter: blur(4px);
      }

      .mock-card {
        position: relative;
        width: min(100%, 380px);
        padding: 1.25rem;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-lg);
        background: var(--surface-strong);
        box-shadow: var(--shadow-lg);
        animation: mock-float 7s ease-in-out infinite;
      }

      .mock-header,
      .mock-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .mock-title {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        color: var(--text);
        font-size: 0.82rem;
        font-weight: 800;
      }

      .mock-logo {
        display: grid;
        place-items: center;
        width: 26px;
        height: 26px;
        border-radius: 9px;
        background: linear-gradient(135deg, var(--primary), var(--secondary));
        color: #fff;
        font-size: 0.8rem;
        font-weight: 900;
      }

      .mock-timer {
        padding: 0.35rem 0.65rem;
        border-radius: var(--pill);
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 0.72rem;
        font-weight: 750;
      }

      .mock-progress {
        height: 6px;
        margin: 1.1rem 0 1.3rem;
        border-radius: var(--pill);
        background: var(--surface-soft);
        overflow: hidden;
      }

      .mock-progress-fill {
        display: block;
        width: 42%;
        height: 100%;
        border-radius: inherit;
        background: linear-gradient(90deg, var(--primary), var(--accent));
      }

      .mock-question { display: grid; gap: 0.5rem; }

      .mock-kicker {
        color: var(--primary);
        font-size: 0.66rem;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
      }

      .mock-line,
      .option-bar {
        display: block;
        height: 10px;
        border-radius: var(--pill);
        background: var(--surface-soft);
      }

      .line-lg { width: 92%; }
      .line-md { width: 64%; }

      .mock-options { display: grid; gap: 0.5rem; margin-top: 1.15rem; }

      .mock-option {
        display: flex;
        align-items: center;
        gap: 0.7rem;
        padding: 0.6rem 0.7rem;
        border: 1px solid var(--border);
        border-radius: var(--radius-xs);
        background: var(--surface-soft);
      }

      .mock-option.is-selected {
        border-color: var(--primary);
        background: var(--primary-soft);
        box-shadow: 0 6px 16px var(--primary-glow);
      }

      .option-key {
        display: grid;
        place-items: center;
        flex: 0 0 24px;
        width: 24px;
        height: 24px;
        border-radius: 8px;
        background: var(--surface-strong);
        color: var(--muted);
        font-size: 0.7rem;
        font-weight: 800;
      }

      .is-selected .option-key { background: var(--primary); color: #fff; }
      .option-bar { flex: 1; }
      .bar-short { width: 68%; flex: 0 1 68%; }

      .option-check {
        display: grid;
        place-items: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: var(--success);
        color: #fff;
        font-size: 0.7rem;
        font-weight: 900;
      }

      .mock-bottom { margin-top: 1.2rem; }
      .mock-palette { display: flex; gap: 0.35rem; }

      .dot {
        display: grid;
        place-items: center;
        width: 23px;
        height: 23px;
        border: 1px solid var(--border-strong);
        border-radius: 7px;
        color: var(--muted);
        font-size: 0.68rem;
        font-weight: 700;
      }

      .dot.is-active {
        border-color: var(--primary);
        background: var(--primary);
        color: #fff;
      }

      .mock-next { color: var(--primary); font-size: 0.75rem; font-weight: 800; }

      .float-chip {
        position: absolute;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.6rem 0.9rem;
        border: 1px solid var(--border);
        border-radius: var(--pill);
        background: var(--surface-glass);
        backdrop-filter: blur(12px) saturate(140%);
        box-shadow: var(--shadow);
        color: var(--text);
        font-size: 0.78rem;
        font-weight: 750;
        white-space: nowrap;
        animation: chip-float 5s ease-in-out infinite;
      }

      .float-chip-a { top: 3%; left: -1%; animation-delay: -0.4s; }
      .float-chip-b { top: 45%; right: -2%; animation-delay: -1.8s; }
      .float-chip-c { bottom: 3%; left: 3%; animation-delay: -3s; }

      .float-icon {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 8px;
        background: var(--primary-soft);
        color: var(--primary);
        font-size: 0.85rem;
      }

      @keyframes mock-float {
        0%, 100% { transform: translateY(0) rotate(-1.2deg); }
        50% { transform: translateY(-9px) rotate(-0.5deg); }
      }

      @keyframes chip-float {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-8px); }
      }

      .landing-section { margin-top: clamp(2.75rem, 6vw, 4.5rem); }

      .section-heading p { max-width: 22rem; text-align: right; }

      .steps-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1rem;
        margin-top: 1.5rem;
      }

      .step-card {
        position: relative;
        padding: 1.6rem;
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        background: var(--surface);
        box-shadow: var(--shadow-sm);
        transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
      }

      .step-card:hover {
        transform: translateY(-4px);
        border-color: var(--primary);
        box-shadow: var(--shadow);
      }

      .step-card:not(:last-child)::after {
        content: '→';
        position: absolute;
        top: 50%;
        right: -0.9rem;
        z-index: 1;
        color: var(--primary);
        font-size: 1.1rem;
        font-weight: 800;
      }

      .step-num {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        margin-bottom: 1.1rem;
        border-radius: 14px;
        background: linear-gradient(135deg, var(--primary), var(--secondary));
        color: #fff;
        font-size: 0.85rem;
        font-weight: 800;
        box-shadow: 0 8px 18px var(--primary-glow);
      }

      .step-card p,
      .feature-card p {
        margin-top: 0.55rem;
        color: var(--muted);
        line-height: 1.7;
        font-size: 0.9rem;
      }

      .feature-grid { margin-top: 1.5rem; }

      .feature-icon {
        display: grid;
        place-items: center;
        width: 42px;
        height: 42px;
        margin-bottom: 1rem;
        border-radius: 13px;
        background: var(--primary-soft);
        color: var(--primary);
        font-size: 1.15rem;
        font-weight: 800;
      }

      .cta-band {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1.5rem;
        flex-wrap: wrap;
        margin-top: clamp(2.75rem, 6vw, 4.5rem);
        padding: clamp(1.75rem, 4vw, 3rem);
        border-radius: var(--radius-xl);
        background: linear-gradient(120deg, var(--primary), var(--secondary));
        box-shadow: var(--shadow-lg);
        overflow: hidden;
        isolation: isolate;
      }

      .cta-band::before {
        content: '';
        position: absolute;
        z-index: -1;
        top: -220px;
        right: -120px;
        width: 420px;
        height: 420px;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(255, 255, 255, 0.3), transparent 66%);
      }

      .cta-band .eyebrow,
      .cta-band h2,
      .cta-band p { color: #fff; }
      .cta-band .eyebrow { opacity: 0.82; }
      .cta-band h2 { max-width: 30rem; }
      .cta-band p { max-width: 32rem; margin-top: 0.7rem; color: rgba(255, 255, 255, 0.82); }
      .cta-band .home-actions { margin-top: 0; }
      .cta-band .hero-cta { background: #fff; color: var(--primary); box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18); }
      .cta-band .hero-cta:hover { background: var(--surface-soft); }

      .cta-secondary {
        color: #fff;
        font-size: 0.88rem;
        font-weight: 750;
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .cta-secondary:hover { color: #fff; }

      .landing-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem 2rem;
        flex-wrap: wrap;
        margin-top: 2.75rem;
        padding: 2rem 0.25rem 0.5rem;
        border-top: 1px solid var(--border);
      }

      .footer-brand .brand { color: var(--text); }
      .footer-brand p { margin-top: 0.4rem; font-size: 0.82rem; }

      .footer-nav {
        display: flex;
        align-items: center;
        gap: 1.15rem;
        flex-wrap: wrap;
      }

      .footer-nav a {
        color: var(--muted-strong);
        font-size: 0.86rem;
        font-weight: 700;
      }

      .footer-nav a:hover { color: var(--primary); }
      .footer-copy { font-size: 0.78rem; }

      @media (max-width: 980px) {
        .landing-hero { grid-template-columns: 1fr; }
        .hero-visual { min-height: 390px; }
        .section-heading p { text-align: left; }
        .steps-grid { grid-template-columns: 1fr; }
        .step-card:not(:last-child)::after { display: none; }
      }

      @media (max-width: 680px) {
        .landing-hero { padding: 1.35rem; border-radius: var(--radius-lg); }
        .hero-visual { min-height: 330px; padding: 1.25rem 0; }
        .mock-card { width: min(100%, 310px); padding: 1rem; }
        .float-chip { padding: 0.45rem 0.65rem; font-size: 0.68rem; gap: 0.35rem; }
        .float-icon { width: 20px; height: 20px; font-size: 0.72rem; }
        .float-chip-a { left: -0.5rem; }
        .float-chip-b { right: -0.5rem; }
        .cta-band { align-items: flex-start; }
        .landing-footer { justify-content: flex-start; }
      }
    `
  ]
})
export class HomePageComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly quizService = inject(QuizService);

  readonly publishedCount = signal(0);
  readonly countState = signal<'loading' | 'ready' | 'hidden'>('loading');
  readonly currentYear = new Date().getFullYear();

  ngOnInit(): void {
    this.quizService.getPublishedQuizzes().subscribe({
      next: (response) => {
        this.publishedCount.set(response.quizzes?.length ?? 0);
        this.countState.set('ready');
      },
      error: () => this.countState.set('hidden')
    });
  }
}
