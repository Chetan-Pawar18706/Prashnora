import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { API_BASE_URL } from '../config/api';
import { AuthResponse, User } from '../models/auth.model';

const TOKEN_KEY = 'prashnora_token';
const USER_KEY = 'prashnora_user';
const LEGACY_TOKEN_KEY = 'prashnora_token';
const LEGACY_USER_KEY = 'prashnora_user';

function isStoredUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const user = value as Record<string, unknown>;
  return (
    typeof user['id'] === 'string' &&
    typeof user['name'] === 'string' &&
    typeof user['email'] === 'string' &&
    (user['role'] === 'admin' || user['role'] === 'player')
  );
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly token = signal<string | null>(this.readStoredToken());
  readonly currentUser = signal<User | null>(this.token() ? this.readStoredUser() : null);
  readonly isAuthenticated = computed(() => Boolean(this.token()));
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');
  readonly beforeLogout = signal(false); // Lets the quiz page flush an active attempt.

  register(payload: { name: string; email: string; password: string; teamNumber?: number }) {
    return this.http.post<AuthResponse>(`${API_BASE_URL}/auth/register`, payload).pipe(
      tap((response) => this.persistAuth(response))
    );
  }

  // Refreshes the locally stored user so sessions created before the team
  // feature pick up their teamNumber without requiring a fresh login.
  refreshCurrentUser(): void {
    if (!this.token()) {
      return;
    }

    this.http.get<{ user: User & { _id?: string } }>(`${API_BASE_URL}/auth/me`).subscribe({
      next: ({ user }) => {
        const id = user.id ?? user._id;
        if (!id) {
          return;
        }

        // Store the same shape as login/register so session validation on the
        // next page load and consumers of user.id keep working.
        const normalized: User = {
          id,
          name: user.name,
          email: user.email,
          role: user.role,
          teamNumber: user.teamNumber ?? null
        };
        localStorage.setItem(USER_KEY, JSON.stringify(normalized));
        this.currentUser.set(normalized);
      },
      error: () => {}
    });
  }

  login(payload: { email: string; password: string }) {
    return this.http.post<AuthResponse>(`${API_BASE_URL}/auth/login`, payload).pipe(
      tap((response) => this.persistAuth(response))
    );
  }

  logout(): void {
    this.beforeLogout.set(true);

    // Outside a quiz there is nothing to flush, so log out immediately. On a
    // quiz page the component auto-submits and calls completeLogout(); this
    // timer is only a fallback for a hung network request.
    if (!this.router.url.startsWith('/quiz/')) {
      this.completeLogout();
      return;
    }

    setTimeout(() => {
      if (this.beforeLogout()) {
        this.completeLogout();
      }
    }, 8000);
  }

  // Completes logout after the quiz page has finished its cleanup.
  completeLogout(): void {
    this.clearSession();
    this.router.navigateByUrl('/');
  }

  // Clears the locally stored session without navigating.
  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
    this.token.set(null);
    this.currentUser.set(null);
    this.beforeLogout.set(false);
  }

  // Called when the API rejects the stored token (expired or invalid).
  // Clears the session and sends the user back to the login page.
  handleUnauthorizedSession(): void {
    if (!this.token()) {
      return;
    }

    console.warn('Session expired or invalid. Please log in again.');
    this.clearSession();
    this.router.navigateByUrl('/login');
  }

  private persistAuth(response: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    this.token.set(response.token);
    this.currentUser.set(response.user);
  }

  private readStoredToken(): string | null {
    this.migrateLegacySession();
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      return null;
    }

    if (this.isTokenExpired(token)) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return null;
    }

    const rawUser = localStorage.getItem(USER_KEY);
    try {
      if (!rawUser || !isStoredUser(JSON.parse(rawUser))) {
        throw new Error('Stored user data is invalid.');
      }
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return null;
    }

    return token;
  }

  // Retained migration hook. The legacy constants now match the active keys,
  // so each branch is skipped to avoid deleting a valid session.
  private migrateLegacySession(): void {
    if (LEGACY_TOKEN_KEY !== TOKEN_KEY) {
      const legacyToken = localStorage.getItem(LEGACY_TOKEN_KEY);
      if (legacyToken && !localStorage.getItem(TOKEN_KEY)) {
        localStorage.setItem(TOKEN_KEY, legacyToken);
      }
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    }

    if (LEGACY_USER_KEY !== USER_KEY) {
      const legacyUser = localStorage.getItem(LEGACY_USER_KEY);
      if (legacyUser && !localStorage.getItem(USER_KEY)) {
        localStorage.setItem(USER_KEY, legacyUser);
      }
      localStorage.removeItem(LEGACY_USER_KEY);
    }
  }

  private isTokenExpired(token: string): boolean {
    try {
      const payload = token.split('.')[1];
      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const decoded = JSON.parse(atob(padded)) as { exp?: number };

      return typeof decoded.exp !== 'number' || decoded.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  private readStoredUser(): User | null {
    const rawUser = localStorage.getItem(USER_KEY);
    if (!rawUser) {
      return null;
    }

    try {
      const user: unknown = JSON.parse(rawUser);
      return isStoredUser(user) ? user : null;
    } catch {
      return null;
    }
  }
}
