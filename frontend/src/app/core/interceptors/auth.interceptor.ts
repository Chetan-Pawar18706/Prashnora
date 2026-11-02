import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.token();

  if (!token) {
    return next(req);
  }

  return next(
    req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    })
  ).pipe(
    catchError((error: unknown) => {
      // The stored token is no longer accepted by the API (expired/invalid).
      // Clear the local session once and send the user back to login.
      const isAnswerKeyUnlock = req.url.includes('/answer-key/unlock');
      if (error instanceof HttpErrorResponse && error.status === 401 && !isAnswerKeyUnlock) {
        authService.handleUnauthorizedSession();
      }

      return throwError(() => error);
    })
  );
};
