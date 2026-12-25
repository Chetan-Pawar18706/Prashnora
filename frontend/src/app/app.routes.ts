import { Routes } from '@angular/router';
import { AdminAttemptReviewPageComponent } from './pages/admin-attempt-review-page/admin-attempt-review-page.component';
import { AttemptReviewPageComponent } from './pages/attempt-review-page/attempt-review-page.component';
import { AuthPageComponent } from './pages/auth-page/auth-page.component';
import { DashboardPageComponent } from './pages/dashboard-page/dashboard-page.component';
import { AdminLeaderboardPageComponent } from './pages/admin-leaderboard-page/admin-leaderboard-page.component';
import { AdminPlayersPageComponent } from './pages/admin-players-page/admin-players-page.component';
import { AdminSettingsPageComponent } from './pages/admin-settings-page/admin-settings-page.component';
import { ExplorePageComponent } from './pages/explore-page/explore-page.component';
import { ProfilePageComponent } from './pages/profile-page/profile-page.component';
import { HomePageComponent } from './pages/home-page/home-page.component';
import { QuizEditorPageComponent } from './pages/quiz-editor-page/quiz-editor-page.component';
import { QuizPlayPageComponent } from './pages/quiz-play-page/quiz-play-page.component';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { quizExitGuard } from './core/guards/quiz-exit.guard';

export const routes: Routes = [
  { path: '', component: HomePageComponent },
  { path: 'login', component: AuthPageComponent, data: { mode: 'login' } },
  { path: 'register', component: AuthPageComponent, data: { mode: 'register' } },
  { path: 'dashboard', component: DashboardPageComponent, canActivate: [authGuard] },
  { path: 'explore', component: ExplorePageComponent, canActivate: [authGuard] },
  { path: 'profile', component: ProfilePageComponent, canActivate: [authGuard] },
  {
    path: 'quiz/:id',
    component: QuizPlayPageComponent,
    canActivate: [authGuard],
    canDeactivate: [quizExitGuard]
  },
  { path: 'attempts/:id/review', component: AttemptReviewPageComponent, canActivate: [authGuard] },
  { path: 'admin/attempts/:id/review', component: AdminAttemptReviewPageComponent, canActivate: [authGuard, adminGuard] },
  {
    path: 'admin/leaderboard',
    component: AdminLeaderboardPageComponent,
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'admin/players',
    component: AdminPlayersPageComponent,
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'admin/settings',
    component: AdminSettingsPageComponent,
    canActivate: [authGuard, adminGuard]
  },
  { path: 'admin/quizzes/new', component: QuizEditorPageComponent, canActivate: [authGuard, adminGuard] },
  { path: 'admin/quizzes/:id/edit', component: QuizEditorPageComponent, canActivate: [authGuard, adminGuard] },
  { path: '**', redirectTo: '' }
];

