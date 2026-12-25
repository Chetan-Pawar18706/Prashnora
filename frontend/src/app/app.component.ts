import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { SettingsService } from './core/services/settings.service';
import { ThemeService } from './core/services/theme.service';
import { BrandLogoComponent } from './shared/brand-logo/brand-logo.component';
import { ToastHostComponent } from './shared/toast-host/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, ToastHostComponent, BrandLogoComponent],
  template: `
    <div class="shell">
      <header class="topbar" [class.topbar-quiz]="isQuizPage()">
        <a routerLink="/" class="brand" (click)="mobileNavOpen.set(false)">
          <app-brand-logo size="md"></app-brand-logo>
        </a>

        <div
          class="quiz-team-badge"
          *ngIf="quizTeamNumber() as teamNumber"
          [attr.aria-label]="'Playing for Team ' + teamNumber"
        >
          <span>Team</span>
          <strong>{{ teamNumber }}</strong>
        </div>

        <nav class="nav" [class.nav-open]="mobileNavOpen()">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">&#8962;</span> Home
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/explore" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">&#9672;</span> Explore
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/dashboard" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">&#9638;</span> Dashboard
          </a>
          <a *ngIf="isAdmin()" routerLink="/admin/leaderboard" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">&#9819;</span> Leaderboard
          </a>
          <a *ngIf="isAdmin()" routerLink="/admin/quizzes/new" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">&#65291;</span> Create Quiz
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/profile" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-avatar">{{ userInitials() }}</span>
          </a>
          <a *ngIf="!isAuthenticated()" routerLink="/login" routerLinkActive="active" (click)="mobileNavOpen.set(false)">Login</a>
          <a *ngIf="!isAuthenticated()" routerLink="/register" routerLinkActive="active" (click)="mobileNavOpen.set(false)">Register</a>

          <button class="icon-button" type="button" (click)="theme.toggle()" [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'">
            {{ theme.theme() === 'dark' ? '&#9728;' : '&#9790;' }}
          </button>
          <button *ngIf="isAuthenticated()" type="button" class="ghost-button" (click)="logout()">Logout</button>
        </nav>

        <button class="icon-button mobile-menu" type="button" aria-label="Toggle navigation" (click)="mobileNavOpen.set(!mobileNavOpen())">&#9776;</button>
      </header>

      <main>
        <router-outlet></router-outlet>
      </main>

      <app-toast-host></app-toast-host>
    </div>
  `,
  styles: [
    `
      .mobile-menu { display: none; }

      /* The existing flex topbar is left untouched. On /quiz/:id the badge
         sits in the middle of the bar: exactly centered on wide screens, and
         centered in the free space between logo and nav/menu on narrower ones
         so it can never overlap any existing element. */
      .topbar-quiz > .brand {
        min-width: 0;
        overflow: hidden;
      }

      .quiz-team-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        margin: 0 auto;
        min-height: 46px;
        padding: 0.45rem 1.35rem;
        border: 2px solid var(--primary);
        border-radius: var(--pill);
        background: var(--primary-soft);
        color: var(--primary);
        box-shadow: 0 6px 20px var(--primary-glow);
        white-space: nowrap;
        line-height: 1;
      }

      .quiz-team-badge span {
        font-size: 0.95rem;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        opacity: 0.85;
      }

      .quiz-team-badge strong {
        font-size: 1.65rem;
        font-weight: 900;
        letter-spacing: -0.02em;
      }

      @media (min-width: 1400px) {
        .quiz-team-badge {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
        }
      }

      @media (max-width: 820px) {
        .mobile-menu { display: inline-grid; }
        .nav { display: none; }
        .nav.nav-open {
          display: flex;
          width: 100%;
          flex-wrap: wrap;
          padding-top: 0.5rem;
          border-top: 1px solid var(--border);
        }

        /* Keeps the mobile menu button on the first row and the expanded nav
           below it, exactly as in the original design. */
        .topbar-quiz > .nav { order: 3; }

        .quiz-team-badge {
          min-height: 38px;
          padding: 0.35rem 0.8rem;
          gap: 0.35rem;
        }

        .quiz-team-badge span { font-size: 0.72rem; }
        .quiz-team-badge strong { font-size: 1.15rem; }
      }

      @media (max-width: 560px) {
        .quiz-team-badge {
          min-height: 34px;
          padding: 0.3rem 0.6rem;
        }

        .quiz-team-badge span { font-size: 0.65rem; }
        .quiz-team-badge strong { font-size: 1rem; }
      }
    `
  ]
})
export class AppComponent {
  private readonly authService = inject(AuthService);
  private readonly settingsService = inject(SettingsService);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);

  readonly mobileNavOpen = signal(false);
  readonly isQuizPage = signal(this.isQuizUrl(this.router.url));
  readonly teamModeEnabled = signal<boolean | null>(null);
  readonly quizTeamNumber = computed(() =>
    this.isQuizPage() && this.teamModeEnabled() === true ? this.authService.currentUser()?.teamNumber ?? null : null
  );
  readonly isAuthenticated = computed(() => this.authService.isAuthenticated());
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly userInitials = computed(() => {
    const name = this.authService.currentUser()?.name ?? '';
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'P';
  });

  constructor() {
    // Refresh stored user on load so admin-side profile/team edits are picked up
    // on the next page refresh without requiring a fresh login.
    if (this.authService.isAuthenticated()) {
      this.authService.refreshCurrentUser();
    }

    this.settingsService.getPublicSettings().subscribe({
      next: ({ settings }) => this.teamModeEnabled.set(settings.teamModeEnabled !== false),
      error: () => this.teamModeEnabled.set(true)
    });

    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((event) => this.isQuizPage.set(this.isQuizUrl((event as NavigationEnd).urlAfterRedirects)));
  }

  logout(): void {
    this.authService.logout();
  }

  private isQuizUrl(url: string): boolean {
    return /^\/quiz\/[^/?#]+/.test(url.split('?')[0]);
  }
}

