import { CanDeactivateFn } from '@angular/router';
import { QuizPlayPageComponent } from '../../pages/quiz-play-page/quiz-play-page.component';

// Any in-app navigation away from an active quiz (Dashboard, Home, Logout,
// browser back, etc.) flushes the attempt before the route is left.
export const quizExitGuard: CanDeactivateFn<QuizPlayPageComponent> = (component) => {
  if (!component.hasActiveQuiz()) {
    return true;
  }

  return component.submitBeforeExit();
};
