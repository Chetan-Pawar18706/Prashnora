import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { AuthResponse, User } from '../models/auth.model';

const API_URL = 'http://localhost:5000/api';
const TOKEN_KEY = 'prashnora_token';
const USER_KEY = 'prashnora_user';
const LEGACY_TOKEN_KEY = 'quizforge_token';
const LEGACY_USER_KEY = 'quizforge_user';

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
  readonly beforeLogout = signal(false); // Signal for before-logout event

  register(payload: { name: string; email: string; password: string }) {
    return this.http.post<AuthResponse>(`${API_URL}/auth/register`, payload).pipe(
      tap((response) => this.persistAuth(response))
    );
  }

  login(payload: { email: string; password: string }) {
    return this.http.post<AuthResponse>(`${API_URL}/auth/login`, payload).pipe(
      tap((response) => this.persistAuth(response))
    );
  }

  logout() {
    // Signal logout intent - quiz component will auto-submit if needed
    this.beforeLogout.set(true);
    console.log('🔔 Logout signal set - quiz auto-submit will be triggered');
    
    // Fallback: if no quiz is active, complete logout after a short delay
    // This allows the quiz component time to auto-submit if on quiz page
    setTimeout(() => {
      // Only complete if logout signal is still set (quiz component hasn't already completed it)
      if (this.beforeLogout()) {
        console.log('⏱️ Timeout reached - completing logout');
        this.completeLogout();
      }
    }, 500);
  }

  // Method to complete logout after cleanup (called by quiz component after auto-submit)
  completeLogout(): void {
    console.log('🚪 Completing logout...');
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

  // Preserve sessions created before the Prashnora rebrand.
  private migrateLegacySession(): void {
    const legacyToken = localStorage.getItem(LEGACY_TOKEN_KEY);
    if (legacyToken && !localStorage.getItem(TOKEN_KEY)) {
      localStorage.setItem(TOKEN_KEY, legacyToken);
    }
    localStorage.removeItem(LEGACY_TOKEN_KEY);

    const legacyUser = localStorage.getItem(LEGACY_USER_KEY);
    if (legacyUser && !localStorage.getItem(USER_KEY)) {
      localStorage.setItem(USER_KEY, legacyUser);
    }
    localStorage.removeItem(LEGACY_USER_KEY);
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
