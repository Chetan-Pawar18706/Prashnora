import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { ThemeService } from './core/services/theme.service';
import { BrandLogoComponent } from './shared/brand-logo/brand-logo.component';
import { ToastHostComponent } from './shared/toast-host/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, ToastHostComponent, BrandLogoComponent],
  template: `
    <div class="shell">
      <header class="topbar">
        <a routerLink="/" class="brand" (click)="mobileNavOpen.set(false)">
          <app-brand-logo size="md"></app-brand-logo>
        </a>

        <nav class="nav" [class.nav-open]="mobileNavOpen()">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">⌂</span> Home
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/explore" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">◈</span> Explore
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/dashboard" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">▦</span> Dashboard
          </a>
          <a *ngIf="isAdmin()" routerLink="/admin/leaderboard" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">♛</span> Leaderboard
          </a>
          <a *ngIf="isAdmin()" routerLink="/admin/quizzes/new" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-icon">＋</span> Create Quiz
          </a>
          <a *ngIf="isAuthenticated()" routerLink="/profile" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
            <span class="nav-avatar">{{ userInitials() }}</span>
          </a>
          <a *ngIf="!isAuthenticated()" routerLink="/login" routerLinkActive="active" (click)="mobileNavOpen.set(false)">Login</a>
          <a *ngIf="!isAuthenticated()" routerLink="/register" routerLinkActive="active" (click)="mobileNavOpen.set(false)">Register</a>

          <button class="icon-button" type="button" (click)="theme.toggle()" [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'">
            {{ theme.theme() === 'dark' ? '☀' : '☾' }}
          </button>
          <button *ngIf="isAuthenticated()" type="button" class="ghost-button" (click)="logout()">Logout</button>
        </nav>

        <button class="icon-button mobile-menu" type="button" aria-label="Toggle navigation" (click)="mobileNavOpen.set(!mobileNavOpen())">☰</button>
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
      }
    `
  ]
})
export class AppComponent {
  private readonly authService = inject(AuthService);
  readonly theme = inject(ThemeService);

  readonly mobileNavOpen = signal(false);
  readonly isAuthenticated = computed(() => this.authService.isAuthenticated());
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly userInitials = computed(() => {
    const name = this.authService.currentUser()?.name ?? '';
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'P';
  });

  logout(): void {
    this.authService.logout();
  }
}
