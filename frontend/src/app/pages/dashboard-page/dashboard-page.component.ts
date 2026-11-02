import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AttemptHistory, Quiz } from '../../core/models/quiz.model';
import { QuizService } from '../../core/services/quiz.service';

interface RecentAttempt {
  _id: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  submittedAt: string;
  user: { _id: string; name: string };
  quiz: { _id: string; title: string; category: string; difficulty: string; isAnswerKeyUnlocked?: boolean };
}

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  template: `
    <section class="dashboard-hero panel" [class.dashboard-hero-admin]="authService.isAdmin()" [class.dashboard-hero-player]="!authService.isAdmin()">
      <div class="dashboard-hero-copy">
        <span class="eyebrow">Dashboard</span>
        <h1>{{ authService.currentUser()?.name }}, ready for the next {{ authService.isAdmin() ? 'publish cycle' : 'quiz' }}?</h1>
        <p>
          {{
            authService.isAdmin()
              ? 'Manage your quiz inventory, monitor live activity, and keep the platform ready for candidates.'
              : 'Pick your next quiz, track your performance, and continue improving with each attempt.'
          }}
        </p>
      </div>

      <div class="dashboard-hero-actions">
        <a *ngIf="authService.isAdmin()" class="primary-button" routerLink="/admin/quizzes/new">Create New Quiz</a>
        <a *ngIf="!authService.isAdmin() && featuredQuiz()" class="primary-button" [routerLink]="['/quiz', featuredQuiz()!._id]">
          Start Featured Quiz
        </a>
        <div class="dashboard-badges">
          <span>{{ quizzes().length }} {{ authService.isAdmin() ? 'total quizzes' : 'available quizzes' }}</span>
          <span *ngIf="!authService.isAdmin()">{{ attempts().length }} attempts</span>
          <span *ngIf="authService.isAdmin()">{{ adminMetrics().totalAttempts }} total attempts</span>
          <span *ngIf="authService.isAdmin()">{{ publishedQuizCount() }} published</span>
          <span *ngIf="!authService.isAdmin()">Best {{ bestScore() }}%</span>
        </div>
      </div>
    </section>

    <section class="dashboard-stats" *ngIf="!authService.isAdmin(); else adminStats">
      <article class="metric-card dashboard-stat-card dashboard-stat-card-player">
        <span>Available Quizzes</span>
        <strong>{{ quizzes().length }}</strong>
        <p>Fresh quizzes ready to attempt.</p>
      </article>
      <article class="metric-card dashboard-stat-card dashboard-stat-card-player">
        <span>Total Attempts</span>
        <strong>{{ attempts().length }}</strong>
        <p>Your completed quiz submissions.</p>
      </article>
      <article class="metric-card dashboard-stat-card dashboard-stat-card-player">
        <span>Best Score</span>
        <strong>{{ bestScore() }}%</strong>
        <p>Your top performance so far.</p>
      </article>
      <article class="metric-card dashboard-stat-card dashboard-stat-card-player">
        <span>Latest Score</span>
        <strong>{{ latestScore() }}%</strong>
        <p>Your most recent submitted quiz result.</p>
      </article>
    </section>

    <ng-template #adminStats>
      <section class="dashboard-stats dashboard-stats-admin">
        <article class="metric-card dashboard-stat-card dashboard-stat-card-accent">
          <span>Total Quizzes</span>
          <strong>{{ adminMetrics().totalQuizzes }}</strong>
          <p>Full quiz library under your control.</p>
        </article>
        <article class="metric-card dashboard-stat-card">
          <span>Published</span>
          <strong>{{ publishedQuizCount() }}</strong>
          <p>Currently visible to users.</p>
        </article>
        <article class="metric-card dashboard-stat-card">
          <span>Drafts</span>
          <strong>{{ draftQuizCount() }}</strong>
          <p>Quizzes waiting to be published.</p>
        </article>
        <article class="metric-card dashboard-stat-card">
          <span>Total Attempts</span>
          <strong>{{ adminMetrics().totalAttempts }}</strong>
          <p>All submissions across the platform.</p>
        </article>
      </section>
    </ng-template>

    <section class="dashboard-grid dashboard-grid-admin" *ngIf="authService.isAdmin(); else playerGrid">
      <article class="panel dashboard-panel dashboard-panel-wide dashboard-panel-highlight">
        <div class="dashboard-panel-header">
          <div>
            <span class="eyebrow">Operations</span>
            <h2>Admin Control Panel</h2>
            <p class="dashboard-panel-note">Quick actions and live publishing visibility from one place.</p>
          </div>
        </div>

        <div class="admin-action-grid">
          <a class="admin-action-card admin-action-card-primary" routerLink="/admin/quizzes/new">
            <span class="admin-action-kicker">Action</span>
            <strong>Create Quiz</strong>
            <p>Start a fresh quiz with timer, questions, answer key, and scoring.</p>
          </a>
          <div class="admin-action-card">
            <span class="admin-action-kicker">Status</span>
            <strong>Publishing Overview</strong>
            <p>{{ publishedQuizCount() }} published and {{ draftQuizCount() }} draft quizzes in the library.</p>
          </div>
          <div class="admin-action-card">
            <span class="admin-action-kicker">Live Feed</span>
            <strong>Latest Activity</strong>
            <p>{{ latestAttemptSummary() }}</p>
          </div>
        </div>
      </article>

      <article class="panel dashboard-panel dashboard-panel-library">
        <div class="dashboard-panel-header">
          <div>
            <span class="eyebrow">Quiz Zone</span>
            <h2>Quiz Library</h2>
            <p class="dashboard-panel-note">Preview, edit, activate, or deactivate any quiz directly from here.</p>
          </div>
          <span class="dashboard-counter">{{ quizzes().length }}</span>
        </div>

        <p class="error" *ngIf="actionError()">{{ actionError() }}</p>

        <div class="attempt-search" *ngIf="quizzes().length">
          <input 
            type="text" 
            placeholder="Search by quiz name, description, or category..." 
            [value]="quizSearchQuery()"
            (input)="onQuizSearchChange($event)"
            class="search-input"
          />
          <div class="search-actions">
            <span class="search-count">{{ filteredQuizzes().length }} of {{ quizzes().length }}</span>
            <button type="button" class="search-apply-btn" (click)="applyQuizSearch()">
              Apply
            </button>
            <button type="button" class="search-clear-btn" (click)="clearQuizSearch()" [disabled]="!appliedQuizSearchQuery()">
              Clear
            </button>
          </div>
        </div>

        <div class="dashboard-quiz-list" *ngIf="filteredQuizzes().length; else noQuizState">
          <div class="quiz-card dashboard-quiz-card dashboard-quiz-card-admin" *ngFor="let quiz of filteredQuizzes()">
            <div class="dashboard-quiz-main">
              <div>
                <h3>{{ quiz.title }}</h3>
                <p>{{ quiz.description || 'No description added for this quiz yet.' }}</p>
              </div>
              <div class="quiz-meta">
                <span>Category: {{ quiz.category }}</span>
                <span>Level: {{ quiz.difficulty }}</span>
                <span>Duration: {{ quiz.durationInMinutes }} min</span>
                <span>Questions: {{ quiz.questions.length }}</span>
                <span>Negative : {{ hasNegativeMarking(quiz) ? 'Yes' : 'No' }}</span>
                <span>Total Marks: {{ getTotalMarks(quiz) }}</span>
                <span class="status-badge" [class.status-live]="quiz.isPublished">{{ quiz.isPublished ? 'Published' : 'Draft' }}</span>
                <span class="status-badge" [class.status-answers-unlocked]="quiz.isAnswerKeyUnlocked">{{ quiz.isAnswerKeyUnlocked ? 'Answers Visible' : 'Answers Locked' }}</span>
              </div>
            </div>
            <div class="quiz-actions quiz-actions-admin">
              <button class="secondary-button" type="button" (click)="toggleQuizStatus(quiz)" [disabled]="togglingQuizId() === quiz._id">
                {{ togglingQuizId() === quiz._id ? 'Updating...' : quiz.isPublished ? 'Deactivate' : 'Activate' }}
              </button>
              <a class="primary-button" [routerLink]="['/quiz', quiz._id]">Preview Quiz</a>
              <a class="ghost-button" [routerLink]="['/admin/quizzes', quiz._id, 'edit']">Edit Quiz</a>
              <button class="danger-button" type="button" (click)="deleteQuiz(quiz)" [disabled]="deletingQuizId() === quiz._id">
                {{ deletingQuizId() === quiz._id ? 'Deleting...' : 'Delete' }}
              </button>
              <div class="answer-key-control">
                <ng-container *ngIf="quiz.isAnswerKeyUnlocked; else lockedAnswerKey">
                  <span class="answer-key-note">Correct answers are visible to players.</span>
                  <button class="ghost-button" type="button" (click)="lockAnswerKey(quiz)" [disabled]="lockingQuizId() === quiz._id">
                    {{ lockingQuizId() === quiz._id ? 'Locking...' : 'Lock Answers' }}
                  </button>
                </ng-container>
                <ng-template #lockedAnswerKey>
                  <input
                    type="password"
                    placeholder="This quiz's secret"
                    autocomplete="off"
                    [value]="answerKeyValue(quiz._id)"
                    (input)="onAnswerKeyInput(quiz._id, $event)"
                  />
                  <a
                    *ngIf="quiz.hasAnswerKeySecret === false"
                    class="answer-key-note"
                    [routerLink]="['/admin/quizzes', quiz._id, 'edit']"
                  >
                    Set this quiz's secret in Edit Quiz first.
                  </a>
                  <button class="secondary-button" type="button" (click)="unlockAnswerKey(quiz)" [disabled]="unlockingQuizId() === quiz._id">
                    {{ unlockingQuizId() === quiz._id ? 'Unlocking...' : 'Unlock Answers' }}
                  </button>
                  <span
                    *ngIf="answerKeyFeedback()[quiz._id] as feedback"
                    class="answer-key-feedback"
                    [class.answer-key-feedback-success]="feedback.type === 'success'"
                    [class.answer-key-feedback-error]="feedback.type === 'error'"
                    [class.answer-key-feedback-pending]="feedback.type === 'pending'"
                    role="status"
                  >
                    {{ feedback.message }}
                  </span>
                </ng-template>
              </div>
            </div>
          </div>
        </div>

        <ng-template #noQuizState>
          <div class="dashboard-empty">
            <h3>{{ appliedQuizSearchQuery() ? 'No quizzes found matching your search' : 'No quizzes available yet' }}</h3>
            <p class="muted">{{ appliedQuizSearchQuery() ? 'Try adjusting your search criteria.' : 'Once quizzes are added, they will appear here.' }}</p>
          </div>
        </ng-template>
      </article>

      <article class="panel dashboard-panel dashboard-panel-activity">
        <div class="dashboard-panel-header">
          <div>
            <span class="eyebrow">Activity</span>
            <h2>Recent Attempts</h2>
            <p class="dashboard-panel-note">Latest candidate submissions. Open a new page to see each player's answers, correct answers, and explanations.</p>
          </div>
        </div>

        <div class="attempt-search admin-filters" *ngIf="recentAttempts().length">
          <div class="filter-group">
            <label>Student Name</label>
            <input 
              type="text" 
              placeholder="Enter student name..." 
              [value]="filterStudentName()"
              (input)="onFilterChange($event, 'studentName')"
              class="filter-input"
            />
          </div>

          <div class="filter-group">
            <label>Quiz Title</label>
            <input 
              type="text" 
              placeholder="Enter quiz title..." 
              [value]="filterQuizTitle()"
              (input)="onFilterChange($event, 'quizTitle')"
              class="filter-input"
            />
          </div>

          <div class="filter-group">
            <label>Quiz Category</label>
            <input 
              type="text" 
              placeholder="Enter category..." 
              [value]="filterCategory()"
              (input)="onFilterChange($event, 'category')"
              class="filter-input"
            />
          </div>

          <div class="filter-group">
            <label>Level</label>
            <select 
              [value]="filterLevel()"
              (change)="onFilterChange($event, 'level')"
              class="filter-select"
            >
              <option value="">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          <div class="filter-group">
            <label>Date</label>
            <input 
              type="date" 
              [value]="filterDate()"
              (change)="onFilterChange($event, 'date')"
              class="filter-input"
            />
          </div>

          <div class="filter-actions">
            <span class="search-count">{{ filteredRecentAttempts().length }} of {{ recentAttempts().length }}</span>
            <button type="button" class="search-clear-btn" (click)="clearAllFilters()" [disabled]="!hasActiveFilters()">
              Clear All
            </button>
          </div>
        </div>

        <div class="dashboard-history-list" *ngIf="recentAttempts().length; else noAdminAttemptsState">
          <div *ngFor="let item of filteredRecentAttempts()" class="attempt-row dashboard-history-row dashboard-history-row-admin">
            <div class="attempt-info">
              <strong>{{ item.quiz.title }}</strong>
              <span>{{ item.user.name }}</span>
            </div>

            <div class="dashboard-history-meta">
              <div class="score-row">
                <span class="score-pill">{{ item.score }}/{{ item.maxScore }} {{ item.percentage }}%</span>
                <div class="attempt-breakdown">
                  <span class="breakdown-item breakdown-correct">✓ {{ item.correctCount }}</span>
                  <span class="breakdown-item breakdown-wrong">✕ {{ item.wrongCount }}</span>
                  <span class="breakdown-item breakdown-skipped">- {{ item.skippedCount }}</span>
                </div>
              </div>

              <span class="muted attempt-date">{{ formatDate(item.submittedAt) }}</span>

            </div>

            <div class="attempt-actions">
              <a *ngIf="item.quiz.isAnswerKeyUnlocked" class="ghost-button view-answers-link attempt-view-btn" [routerLink]="['/admin/attempts', item._id, 'review']">
                View Answers
              </a>
              <button class="danger-button attempt-delete-btn" type="button" (click)="deleteAttempt(item._id)" [disabled]="deletingAttemptId() === item._id">
                {{ deletingAttemptId() === item._id ? 'Deleting...' : 'Delete' }}
              </button>
            </div>
          </div>
        </div>

        <ng-template #noAdminAttemptsState>
          <div class="dashboard-empty">
            <h3>No attempts recorded yet</h3>
            <p class="muted">Attempt activity will start appearing here once users submit quizzes.</p>
          </div>
        </ng-template>
      </article>
    </section>

    <ng-template #playerGrid>
      <section class="dashboard-grid dashboard-grid-player">
        <article class="panel dashboard-panel dashboard-panel-wide dashboard-panel-highlight dashboard-panel-player-focus" *ngIf="featuredQuiz() as quiz; else playerEmptyHighlight">
          <div class="dashboard-panel-header">
            <div>
              <span class="eyebrow">Recommended</span>
              <h2>{{ quiz.title }}</h2>
              <p class="dashboard-panel-note">Start from this quiz if you want a quick next attempt.</p>
            </div>
            <span class="dashboard-counter">{{ quiz.questions.length }} Q</span>
          </div>

          <div class="player-focus-grid">
            <div class="player-focus-copy">
              <p>{{ quiz.description || 'No description added for this quiz yet.' }}</p>
              <div class="quiz-meta player-meta">
                <span>Category: {{ quiz.category }}</span>
                <span>Level: {{ quiz.difficulty }}</span>
                <span>Duration: {{ quiz.durationInMinutes }} min</span>
                <span>Questions: {{ quiz.questions.length }}</span>
                <span>Negative : {{ hasNegativeMarking(quiz) ? 'Yes' : 'No' }}</span>
                <span>Total Marks: {{ getTotalMarks(quiz) }}</span>
                <span *ngIf="isQuizAttempted(quiz._id)" style="color: var(--success); font-weight: 600;">✓ Attempted</span>
              </div>
            </div>
            <div class="player-focus-actions">
              <button 
                *ngIf="isQuizAttempted(quiz._id)" 
                class="secondary-button" 
                type="button" 
                disabled
                title="You have already attempted this quiz. Only one attempt per quiz is allowed."
              >
                Already Attempted
              </button>
              <a *ngIf="!isQuizAttempted(quiz._id)" class="primary-button" [routerLink]="['/quiz', quiz._id]">Start Quiz</a>
              <span class="player-focus-note">Best score: {{ bestScore() }}% • Latest score: {{ latestScore() }}%</span>
            </div>
          </div>
        </article>

        <ng-template #playerEmptyHighlight>
          <article class="panel dashboard-panel dashboard-panel-wide dashboard-empty">
            <h3>No quizzes available yet</h3>
            <p class="muted">Once quizzes are published, they will appear here for users.</p>
          </article>
        </ng-template>

        <article class="panel dashboard-panel dashboard-panel-player-list">
          <div class="dashboard-panel-header">
            <div>
              <span class="eyebrow">Quiz Zone</span>
              <h2>Available Quizzes</h2>
              <p class="dashboard-panel-note">Choose a quiz based on topic, level, time, and total questions.</p>
            </div>
            <span class="dashboard-counter">{{ quizzes().length }}</span>
          </div>

          <div class="dashboard-quiz-list dashboard-quiz-list-player" *ngIf="quizzes().length; else noPlayerQuizState">
            <div class="quiz-card dashboard-quiz-card dashboard-quiz-card-player" *ngFor="let quiz of quizzes()">
              <div class="dashboard-quiz-main">
                <div>
                  <h3>{{ quiz.title }}</h3>
                  <p>{{ quiz.description || 'No description added for this quiz yet.' }}</p>
                </div>
                <div class="quiz-meta">
                  <span>Category: {{ quiz.category }}</span>
                  <span>Level: {{ quiz.difficulty }}</span>
                  <span>Duration: {{ quiz.durationInMinutes }} min</span>
                  <span>Questions: {{ quiz.questions.length }}</span>
                  <span>Negative : {{ hasNegativeMarking(quiz) ? 'Yes' : 'No' }}</span>
                  <span>Total Marks: {{ getTotalMarks(quiz) }}</span>
                  <span class="status-badge" *ngIf="isQuizAttempted(quiz._id)" style="background: rgba(34, 197, 94, 0.15); color: var(--success);">✓ Attempted</span>
                </div>
              </div>
              <div class="quiz-actions quiz-actions-player">
                <button 
                  *ngIf="isQuizAttempted(quiz._id)" 
                  class="secondary-button" 
                  type="button" 
                  disabled
                  title="You have already attempted this quiz. Only one attempt per quiz is allowed."
                >
                  Already Attempted
                </button>
                <a *ngIf="!isQuizAttempted(quiz._id)" class="primary-button" [routerLink]="['/quiz', quiz._id]">Start Quiz</a>
              </div>
            </div>
          </div>

          <ng-template #noPlayerQuizState>
            <div class="dashboard-empty">
              <h3>No quizzes available yet</h3>
              <p class="muted">Once quizzes are added, they will appear here.</p>
            </div>
          </ng-template>
        </article>

        <article class="panel dashboard-panel dashboard-panel-player-history">
          <div class="dashboard-panel-header">
            <div>
              <span class="eyebrow">Performance</span>
              <h2>Your Attempt History</h2>
              <p class="dashboard-panel-note">Review your previous scores and keep track of improvement.</p>
            </div>
          </div>

          <div class="attempt-search" *ngIf="attempts().length">
            <input 
              type="text" 
              placeholder="Search by exam name, category, level, or date..." 
              [value]="attemptSearchQuery()"
              (input)="onSearchChange($event, true)"
              class="search-input"
            />
            <div class="search-actions">
              <span class="search-count">{{ filteredAttempts().length }} of {{ attempts().length }}</span>
              <button type="button" class="search-apply-btn" (click)="applySearch(true)">
                Apply
              </button>
              <button type="button" class="search-clear-btn" (click)="clearSearch(true)" [disabled]="!appliedAttemptSearchQuery()">
                Clear
              </button>
            </div>
          </div>

          <div class="dashboard-history-list" *ngIf="attempts().length; else noAttemptsState">
            <div *ngFor="let attempt of filteredAttempts()" class="attempt-row dashboard-history-row dashboard-history-row-player">
              <div class="attempt-info">
                <strong>{{ attempt.quiz.title }}</strong>
                <span>{{ attempt.quiz.category }} • {{ attempt.quiz.difficulty }}</span>
              </div>

              <div class="dashboard-history-meta dashboard-history-meta-player">
                <div class="score-row score-row-player">
                  <span class="score-pill">{{ attempt.score }}/{{ attempt.maxScore }} {{ attempt.percentage }}%</span>
                  <div class="attempt-breakdown">
                    <span class="breakdown-item breakdown-correct">✓ {{ attempt.correctCount }}</span>
                    <span class="breakdown-item breakdown-wrong">✕ {{ attempt.wrongCount }}</span>
                    <span class="breakdown-item breakdown-skipped">- {{ attempt.skippedCount }}</span>
                  </div>
                </div>

                <span class="muted attempt-date">{{ formatDate(attempt.submittedAt) }}</span>
              </div>
            </div>
          </div>

          <ng-template #noAttemptsState>
            <div class="dashboard-empty">
              <h3>No attempts yet</h3>
              <p class="muted">Start a quiz to see your scores and progress here.</p>
            </div>
          </ng-template>
        </article>
      </section>
    </ng-template>
  `,
  styles: [
    `
      .dashboard-hero,
      .dashboard-panel,
      .dashboard-stat-card,
      .dashboard-empty,
      .dashboard-quiz-card,
      .dashboard-history-row,
      .admin-action-card {
        border-radius: 26px;
      }

      .dashboard-hero {
        display: grid;
        grid-template-columns: minmax(0, 1.4fr) minmax(320px, 0.8fr);
        gap: 1.5rem;
        align-items: center;
        margin-bottom: 1.5rem;
      }

      .dashboard-hero-admin {
        background: linear-gradient(135deg, rgba(255, 250, 244, 0.96), rgba(247, 236, 220, 0.95));
      }

      .dashboard-hero-player {
        background: linear-gradient(135deg, rgba(255, 251, 245, 0.98), rgba(244, 248, 242, 0.9));
      }

      .dashboard-hero-copy h1,
      .dashboard-panel-header h2 {
        margin: 0.35rem 0 0.75rem;
      }

      .dashboard-hero-copy p,
      .dashboard-stat-card p,
      .dashboard-empty p,
      .dashboard-quiz-card p,
      .admin-action-card p,
      .dashboard-panel-note,
      .player-focus-note {
        margin: 0;
        color: var(--muted);
        line-height: 1.6;
      }

      .dashboard-hero-actions {
        display: grid;
        gap: 1rem;
        justify-items: end;
      }

      .dashboard-badges {
        display: flex;
        gap: 0.75rem;
        flex-wrap: wrap;
        justify-content: flex-end;
      }

      .dashboard-badges span,
      .dashboard-counter,
      .status-badge {
        padding: 0.55rem 0.85rem;
        border-radius: 999px;
        background: rgba(31, 41, 51, 0.08);
        font-weight: 600;
      }

      .status-live {
        background: rgba(11, 139, 97, 0.14);
        color: var(--success);
      }

      .status-answers-unlocked {
        background: rgba(239, 124, 83, 0.16);
        color: var(--accent-dark);
      }

      .dashboard-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 1rem;
        margin-bottom: 1.5rem;
      }

      .dashboard-stat-card {
        background: rgba(255, 250, 244, 0.92);
        min-height: 170px;
      }

      .dashboard-stat-card-player {
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.86), rgba(247, 242, 234, 0.92));
      }

      .dashboard-stat-card-accent {
        background: linear-gradient(180deg, rgba(239, 124, 83, 0.16), rgba(255, 250, 244, 0.92));
      }

      .dashboard-stat-card span {
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.78rem;
        font-weight: 700;
      }

      .dashboard-stat-card strong {
        display: block;
        margin: 0.45rem 0;
        font-size: 2.2rem;
      }

      .dashboard-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1.5rem;
      }

      .dashboard-grid-admin {
        grid-template-columns: minmax(0, 1.45fr) minmax(340px, 0.95fr);
        align-items: start;
      }

      .dashboard-grid-player {
        grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
        align-items: start;
      }

      .dashboard-panel {
        display: grid;
        gap: 1.25rem;
        padding: 1.6rem;
      }

      .dashboard-panel-highlight {
        background: linear-gradient(180deg, rgba(255, 249, 240, 0.98), rgba(255, 255, 255, 0.74));
      }

      .dashboard-panel-player-focus {
        background: linear-gradient(140deg, rgba(255, 249, 239, 0.98), rgba(241, 248, 240, 0.86));
      }

      .dashboard-panel-library,
      .dashboard-panel-player-list,
      .dashboard-panel-player-history,
      .dashboard-panel-activity {
        display: grid;
        grid-template-columns: 1fr;
        auto-rows: max-content;
        gap: 1rem;
        align-content: start;
      }

      .attempt-search {
        display: grid;
        grid-template-columns: 1fr auto auto auto;
        gap: 0.75rem;
        align-items: center;
        padding: 0.75rem 0;
        margin-bottom: 0.5rem;
        border-bottom: 1px solid rgba(31, 41, 51, 0.08);
      }

      .admin-filters {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1rem;
        padding: 1.25rem;
        background: rgba(255, 255, 255, 0.5);
        border-radius: 16px;
        border: 1px solid rgba(31, 41, 51, 0.08);
        margin-bottom: 1rem;
        align-items: flex-end;
      }

      .filter-group {
        display: grid;
        gap: 0.5rem;
      }

      .filter-group label {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }

      .filter-input,
      .filter-select {
        padding: 0.6rem 0.9rem;
        border: 1px solid rgba(31, 41, 51, 0.12);
        border-radius: 12px;
        font-size: 0.95rem;
        background: rgba(255, 255, 255, 0.9);
        font-family: inherit;
        color: inherit;
      }

      .filter-input:focus,
      .filter-select:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(239, 124, 83, 0.1);
      }

      .filter-actions {
        display: flex;
        gap: 0.75rem;
        align-items: center;
        justify-content: flex-end;
      }

      .search-actions {
        display: contents;
      }

      .search-input {
        padding: 0.6rem 0.9rem;
        border: 1px solid rgba(31, 41, 51, 0.12);
        border-radius: 12px;
        font-size: 0.95rem;
        background: rgba(255, 255, 255, 0.8);
        font-family: inherit;
      }

      .search-input:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(239, 124, 83, 0.1);
      }

      .search-count {
        font-size: 0.85rem;
        color: var(--muted);
        font-weight: 600;
        white-space: nowrap;
      }

      .search-clear-btn {
        padding: 0.5rem 0.85rem;
        border: 1px solid rgba(31, 41, 51, 0.15);
        border-radius: 8px;
        font-size: 0.85rem;
        font-weight: 600;
        background: rgba(31, 41, 51, 0.05);
        color: var(--muted);
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.2s ease;
      }

      .search-clear-btn:hover:not(:disabled) {
        background: rgba(31, 41, 51, 0.1);
        border-color: rgba(31, 41, 51, 0.2);
        color: var(--text);
      }

      .search-clear-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }

      .search-apply-btn {
        padding: 0.5rem 0.85rem;
        border: 1px solid var(--accent);
        border-radius: 8px;
        font-size: 0.85rem;
        font-weight: 600;
        background: rgba(239, 124, 83, 0.15);
        color: var(--accent);
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.2s ease;
      }

      .search-apply-btn:hover {
        background: rgba(239, 124, 83, 0.25);
        border-color: var(--accent);
      }

      .search-apply-btn:active {
        transform: scale(0.98);
      }

      .dashboard-history-list {
        overflow-y: auto;
        display: grid;
        gap: 0.5rem;
        padding-right: 0.5rem;
        max-height: 400px;
      }

      .dashboard-history-list::-webkit-scrollbar {
        width: 6px;
      }

      .dashboard-history-list::-webkit-scrollbar-track {
        background: rgba(31, 41, 51, 0.05);
        border-radius: 10px;
      }

      .dashboard-history-list::-webkit-scrollbar-thumb {
        background: rgba(31, 41, 51, 0.2);
        border-radius: 10px;
      }

      .dashboard-history-list::-webkit-scrollbar-thumb:hover {
        background: rgba(31, 41, 51, 0.3);
      }

      .dashboard-panel-wide {
        grid-column: 1 / -1;
      }

      .dashboard-panel-header {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        align-items: start;
        flex-wrap: wrap;
        padding-bottom: 0.4rem;
        border-bottom: 1px solid rgba(31, 41, 51, 0.08);
      }

      .admin-action-grid,
      .dashboard-quiz-list,
      .dashboard-history-list,
      .player-focus-grid {
        display: grid;
        gap: 1rem;
      }

      .admin-action-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .player-focus-grid {
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
      }

      .player-focus-copy {
        display: grid;
        gap: 1rem;
      }

      .player-focus-actions {
        display: grid;
        gap: 0.75rem;
        justify-items: end;
      }

      .player-meta {
        justify-content: flex-start;
      }

      .admin-action-card {
        display: grid;
        gap: 0.6rem;
        padding: 1.25rem;
        background: rgba(255, 255, 255, 0.72);
        border: 1px solid rgba(31, 41, 51, 0.08);
        min-height: 168px;
      }

      .admin-action-card-primary {
        background: linear-gradient(160deg, rgba(239, 124, 83, 0.18), rgba(255, 255, 255, 0.78));
      }

      .admin-action-kicker {
        font-size: 0.76rem;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: var(--accent-dark);
        font-weight: 700;
      }

      .dashboard-quiz-list-player {
        gap: 1.1rem;
      }

      .dashboard-quiz-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 1rem;
        align-items: center;
        padding: 1.25rem;
        background: rgba(255, 255, 255, 0.68);
      }

      .dashboard-quiz-card-admin {
        border: 1px solid rgba(31, 41, 51, 0.08);
      }

      .dashboard-quiz-card-player {
        background: rgba(255, 255, 255, 0.82);
        border: 1px solid rgba(31, 41, 51, 0.08);
      }

      .dashboard-quiz-main {
        display: grid;
        gap: 0.9rem;
      }

      .dashboard-quiz-card h3,
      .dashboard-empty h3,
      .admin-action-card strong {
        margin: 0 0 0.45rem;
      }

      .quiz-actions-admin,
      .quiz-actions-player {
        display: grid;
        gap: 0.65rem;
      }

      .quiz-actions-admin {
        justify-items: end;
      }

      .quiz-actions-admin > *,
      .quiz-actions-player > * {
        min-width: 140px;
      }

      .answer-key-control {
        display: grid;
        gap: 0.5rem;
        padding: 0.75rem;
        border-radius: 14px;
        background: rgba(31, 41, 51, 0.04);
        border: 1px dashed rgba(31, 41, 51, 0.14);
      }

      .answer-key-control input {
        padding: 0.6rem 0.75rem;
        border-radius: 10px;
        font-size: 0.9rem;
      }

      .answer-key-note {
        font-size: 0.82rem;
        color: var(--muted);
        font-weight: 600;
        text-align: right;
      }

      .answer-key-feedback {
        display: block;
        font-size: 0.82rem;
        line-height: 1.4;
      }

      .answer-key-feedback-success {
        color: var(--success);
      }

      .answer-key-feedback-error {
        color: var(--danger);
      }

      .answer-key-feedback-pending {
        color: var(--muted);
      }

      .view-answers-link {
        padding: 0.45rem 0.9rem !important;
        font-size: 0.85rem;
      }

      .dashboard-history-row {
        justify-content: space-between;
        padding: 1rem 1.1rem;
        background: rgba(255, 255, 255, 0.64);
        border: 1px solid rgba(31, 41, 51, 0.08);
      }

      .dashboard-history-row-admin {
        display: grid;
        grid-template-columns: minmax(0, 1.7fr) auto auto;
        gap: 1rem;
        min-height: 128px;
        align-items: center;
        padding: 1.05rem 1.1rem;
      }

      .dashboard-history-row-admin .attempt-info {
        gap: 0.45rem;
      }

      .dashboard-history-row-player {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(125px, auto);
        gap: 0.7rem;
        min-height: 92px;
        align-items: center;
        padding: 0.8rem 0.9rem;
      }

      .attempt-info {
        display: grid;
        gap: 0.15rem;
        min-width: 0;
      }

      .dashboard-history-row strong,
      .dashboard-history-row span {
        display: block;
      }

      .dashboard-history-row strong {
        line-height: 0.95;
        font-size: clamp(0.95rem, 1.1vw, 1.1rem);
        letter-spacing: -0.02em;
        font-weight: 700;
      }

      .attempt-info span {
        font-size: 0.78rem;
        color: rgba(55, 62, 68, 0.82);
      }

      .dashboard-history-meta-player {
        gap: 0.25rem;
      }

      .score-row-player {
        display: grid;
        justify-items: end;
        gap: 0.3rem;
      }

      .score-row-player .score-pill {
        min-width: 0;
        padding: 0.28rem 0.55rem;
        font-size: 0.78rem;
        white-space: nowrap;
      }

      .score-row-player .attempt-breakdown {
        gap: 0.3rem;
        flex-wrap: nowrap;
        font-size: 0.72rem;
      }

      .score-row-player .breakdown-item {
        padding: 0.22rem 0.4rem;
      }

      .dashboard-history-meta-player .attempt-date {
        font-size: 0.72rem;
      }

      .dashboard-history-meta {
        display: grid;
        gap: 0.5rem;
        justify-items: flex-end;
        align-content: center;
        min-width: 0;
      }

      .score-row {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .score-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 124px;
        padding: 0.42rem 0.75rem;
        border-radius: 10px;
        background: rgba(99, 108, 122, 0.12);
        color: #4f5863;
        font-weight: 700;
        font-size: 0.95rem;
      }

      .attempt-breakdown {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        justify-content: center;
      }

      .attempt-date {
        display: block;
        text-align: right;
        font-size: 0.92rem;
        color: rgba(63, 70, 76, 0.8);
      }

      .attempt-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
      }

      .dashboard-history-row-admin .attempt-actions {
        display: grid;
        justify-items: stretch;
        gap: 0.4rem;
      }

      .attempt-view-btn,
      .attempt-delete-btn {
        white-space: nowrap;
        padding: 0.38rem 0.65rem !important;
        min-width: 88px;
        font-size: 0.75rem;
        line-height: 1.2;
        border-radius: 9px;
      }

      .attempt-delete-btn {
        border: 1px solid rgba(85, 90, 95, 0.18);
        background: rgba(255, 255, 255, 0.46);
        color: #4b4f52;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s ease;
      }

      .attempt-view-btn {
        text-align: center;
        justify-content: center;
        border-color: rgba(31, 41, 51, 0.12);
        background: rgba(255, 255, 255, 0.55);
      }

      .attempt-delete-btn:hover:not(:disabled) {
        background: rgba(31, 41, 51, 0.04);
        border-color: rgba(85, 90, 95, 0.28);
      }

      .attempt-delete-btn:disabled {
        opacity: 0.6;
        cursor: wait;
      }

      .attempt-breakdown {
        display: flex;
        gap: 0.75rem;
        font-size: 0.9rem;
        font-weight: 600;
      }

      .breakdown-item {
        padding: 0.35rem 0.65rem;
        border-radius: 8px;
        white-space: nowrap;
      }

      .breakdown-correct {
        background: rgba(88, 179, 104, 0.15);
        color: #58b368;
      }

      .breakdown-wrong {
        background: rgba(239, 107, 99, 0.15);
        color: #ef6b63;
      }

      .breakdown-skipped {
        background: rgba(106, 169, 255, 0.15);
        color: #6aa9ff;
      }

      .dashboard-empty {
        display: grid;
        place-items: center;
        text-align: center;
        min-height: 220px;
        background: rgba(255, 255, 255, 0.5);
        border: 1px dashed rgba(31, 41, 51, 0.14);
      }

      @media (max-width: 1180px) {
        .dashboard-hero,
        .dashboard-stats,
        .admin-action-grid,
        .dashboard-grid-player {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .dashboard-grid-admin {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 900px) {
        .dashboard-hero,
        .dashboard-stats,
        .admin-action-grid,
        .dashboard-grid,
        .dashboard-quiz-card,
        .player-focus-grid {
          grid-template-columns: 1fr;
        }

        .dashboard-hero-actions,
        .dashboard-history-meta,
        .quiz-actions-admin,
        .player-focus-actions {
          justify-items: start;
        }

        .dashboard-badges {
          justify-content: flex-start;
        }

        .quiz-actions-admin > *,
        .quiz-actions-player > * {
          width: 100%;
        }
      }

      @media (max-width: 640px) {
        .dashboard-panel,
        .dashboard-hero,
        .dashboard-stat-card,
        .dashboard-empty,
        .dashboard-quiz-card,
        .dashboard-history-row,
        .admin-action-card {
          padding: 1.1rem;
          border-radius: 22px;
        }

        .dashboard-stats,
        .admin-action-grid,
        .dashboard-grid,
        .dashboard-grid-player {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class DashboardPageComponent {
  // Services
  readonly authService = inject(AuthService); // Used to check if logged-in user is admin or student
  private readonly quizService = inject(QuizService); // Handles all quiz and attempt-related API calls

  // ========== DATA SIGNALS ==========
  // Stores all quizzes (for admin: all quizzes, for student: only published quizzes)
  readonly quizzes = signal<Quiz[]>([]);
  
  // Stores student's own attempt history (student view only)
  readonly attempts = signal<AttemptHistory[]>([]);
  
  // ========== QUIZ SEARCH SIGNALS (Admin Panel) ==========
  // Temporary search input value for quiz search box (before applying)
  readonly quizSearchQuery = signal('');
  // Applied/confirmed search query value used to filter quizzes
  readonly appliedQuizSearchQuery = signal('');
  
  // ========== ATTEMPT SEARCH SIGNALS (Student View) ==========
  // Temporary search input value for student's attempt history
  readonly attemptSearchQuery = signal('');
  // Applied/confirmed search query for filtering student attempts
  readonly appliedAttemptSearchQuery = signal('');
  
  // ========== ADMIN FILTERS SIGNALS (Admin Recent Attempts) ==========
  // Temporary search input for admin's recent attempts section (not currently used)
  readonly adminAttemptSearchQuery = signal('');
  // Applied search query for admin attempts (not currently used)
  readonly appliedAdminAttemptSearchQuery = signal('');
  
  // ========== FILTER SIGNALS FOR ADMIN ATTEMPTS VIEW ==========
  // Filter: Search attempts by student name
  readonly filterStudentName = signal('');
  // Filter: Search attempts by quiz category (e.g., Data Science, Web Dev)
  readonly filterCategory = signal('');
  // Filter: Filter attempts by difficulty level (Beginner, Intermediate, Advanced)
  readonly filterLevel = signal('');
  // Filter: Filter attempts by date (YYYY-MM-DD format)
  readonly filterDate = signal('');
  // Filter: Search attempts by quiz title
  readonly filterQuizTitle = signal('');
  
  // ========== ADMIN METRICS SIGNALS ==========
  // Stores dashboard metrics for admin: total quizzes and total attempts across platform
  readonly adminMetrics = signal({ totalAttempts: 0, totalQuizzes: 0 });
  
  // Stores recent attempts data shown in admin Recent Attempts panel
  // Includes student info, quiz info, score, and submission time
  readonly recentAttempts = signal<RecentAttempt[]>([]);
  
  // ========== UI STATE SIGNALS ==========
  // Tracks which quiz is being toggled (publish/unpublish) - prevents duplicate requests
  readonly togglingQuizId = signal<string | null>(null);
  // Tracks which quiz is being deleted - prevents duplicate requests
  readonly deletingQuizId = signal<string | null>(null);
  // Tracks which attempt is being deleted - prevents duplicate requests
  readonly deletingAttemptId = signal<string | null>(null);
  // Secret-key inputs for unlocking each quiz's answer key (quizId -> input value)
  readonly answerKeyInputs = signal<Record<string, string>>({});
  readonly answerKeyFeedback = signal<Record<string, { type: 'pending' | 'success' | 'error'; message: string }>>({});
  // Tracks which quiz answer key is being unlocked/locked - prevents duplicate requests
  readonly unlockingQuizId = signal<string | null>(null);
  readonly lockingQuizId = signal<string | null>(null);
  // Stores error messages to display to user
  readonly actionError = signal('');
  
  // ========== COMPUTED PROPERTIES (ADMIN DASHBOARD) ==========
  // Returns the first (featured) quiz to display in the featured section
  readonly featuredQuiz = computed(() => this.quizzes()[0] ?? null);
  
  // Counts how many quizzes are published (visible to students)
  readonly publishedQuizCount = computed(() => this.quizzes().filter((quiz) => quiz.isPublished).length);
  
  // Counts how many quizzes are in draft status (not yet visible to students)
  readonly draftQuizCount = computed(() => this.quizzes().filter((quiz) => !quiz.isPublished).length);
  
  // ========== COMPUTED PROPERTIES (STUDENT DASHBOARD) ==========
  // Finds the highest score the student achieved across all attempts
  readonly bestScore = computed(() => (this.attempts().length ? Math.max(...this.attempts().map((attempt) => attempt.percentage)) : 0));
  
  // Gets the most recent attempt score (first attempt since list is sorted by newest first)
  readonly latestScore = computed(() => (this.attempts()[0]?.percentage ?? 0));
  
  // Calculates the average percentage across all student attempts
  readonly averageScore = computed(() => {
    if (!this.attempts().length) {
      return 0;
    }

    const total = this.attempts().reduce((sum, attempt) => sum + attempt.percentage, 0);
    return Math.round(total / this.attempts().length);
  });
  
  // Generates a summary of the latest attempt for display in admin dashboard
  readonly latestAttemptSummary = computed(() => {
    const latest = this.recentAttempts()[0];
    if (!latest) {
      return 'No recent submissions yet.';
    }

    return `${latest.user.name} scored ${latest.percentage}% in ${latest.quiz.title}.`;
  });

  // Creates a Set of quiz IDs that the student has already attempted (for quick lookup)
  readonly attemptedQuizIds = computed(() => {
    return new Set(this.attempts().map(attempt => attempt.quiz._id));
  });

  // ========== HELPER METHOD ==========
  // Checks if a specific quiz has been attempted by the student
  isQuizAttempted(quizId: string): boolean {
    return this.attemptedQuizIds().has(quizId);
  }

  // Checks if a quiz has negative marking (any question has negative points)
  hasNegativeMarking(quiz: Quiz): boolean {
    return quiz.questions.some(question => question.negativePoints > 0);
  }

  // ========== FILTERING COMPUTED PROPERTY FOR ADMIN QUIZ LIST ==========
  // Filters quizzes based on search query (searches in title, description, category)
  // Used in: Admin's Quiz Library panel
  readonly filteredQuizzes = computed(() => {
    const query = this.appliedQuizSearchQuery().toLowerCase().trim();
    if (!query) {
      // If no search query, return all quizzes
      return this.quizzes();
    }

    return this.quizzes().filter((quiz) => {
      if (!quiz) {
        return false;
      }

      try {
        // Convert all fields to lowercase for case-insensitive search
        const title = (quiz.title || '').toLowerCase();
        const description = (quiz.description || '').toLowerCase();
        const category = (quiz.category || '').toLowerCase();
        
        // Return true if query matches any of these fields
        return title.includes(query) || 
               description.includes(query) || 
               category.includes(query);
      } catch (error) {
        console.error('Error filtering quiz:', error);
        return false;
      }
    });
  });

  // ========== FILTERING COMPUTED PROPERTY FOR STUDENT ATTEMPT HISTORY ==========
  // Filters student's own attempt history based on search query
  // Used in: Student's "Your Attempt History" panel
  readonly filteredAttempts = computed(() => {
    const query = this.appliedAttemptSearchQuery().toLowerCase().trim();
    if (!query) {
      // If no search query, return all attempts
      return this.attempts();
    }

    return this.attempts().filter((attempt) => {
      if (!attempt || !attempt.quiz) {
        return false;
      }
      
      try {
        // Extract fields to search in
        const quizTitle = (attempt.quiz.title || '').toLowerCase();
        const category = (attempt.quiz.category || '').toLowerCase();
        const difficulty = (attempt.quiz.difficulty || '').toLowerCase();
        
        // Format the submission date for display/search
        const attemptDate = new Date(attempt.submittedAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        }).toLowerCase();
        
        // Return true if query matches any searchable field
        return quizTitle.includes(query) || 
               category.includes(query) || 
               difficulty.includes(query) || 
               attemptDate.includes(query);
      } catch (error) {
        console.error('Error filtering attempt:', error);
        return false;
      }
    });
  });

  // ========== ADVANCED FILTERING FOR ADMIN RECENT ATTEMPTS VIEW ==========
  // Filters recent attempts using MULTIPLE filter criteria (not just keyword search)
  // Used in: Admin's "Recent Attempts" panel - allows fine-grained filtering
  // FILTERS APPLIED:
  //   1. Student Name - filters by the student who took the quiz
  //   2. Quiz Title - filters by quiz name
  //   3. Category - filters by quiz category
  //   4. Level - filters by difficulty (Beginner/Intermediate/Advanced)
  //   5. Date - filters by submission date (exact match)
  readonly filteredRecentAttempts = computed(() => {
    // Get all current filter values and normalize them
    const studentNameFilter = this.filterStudentName().toLowerCase().trim();
    const categoryFilter = this.filterCategory().toLowerCase().trim();
    const levelFilter = this.filterLevel().trim(); // Level values are exact matches (not lowercase)
    const dateFilter = this.filterDate().trim();   // Date is YYYY-MM-DD format
    const quizTitleFilter = this.filterQuizTitle().toLowerCase().trim();

    return this.recentAttempts().filter((attempt) => {
      if (!attempt || !attempt.quiz || !attempt.user) {
        return false;
      }

      try {
        // FILTER 1: Student Name Filter
        // If filter is active, check if student name contains the filter text
        if (studentNameFilter && !attempt.user.name.toLowerCase().includes(studentNameFilter)) {
          return false; // Student name doesn't match, exclude this attempt
        }
      
        // FILTER 2: Quiz Title Filter
        // If filter is active, check if quiz title contains the filter text
        if (quizTitleFilter && !attempt.quiz.title.toLowerCase().includes(quizTitleFilter)) {
          return false; // Quiz title doesn't match, exclude this attempt
        }

        // FILTER 3: Category Filter
        // If filter is active, check if category contains the filter text
        if (categoryFilter && !attempt.quiz.category.toLowerCase().includes(categoryFilter)) {
          return false; // Category doesn't match, exclude this attempt
        }

        // FILTER 4: Level/Difficulty Filter
        // If filter is active, check for exact match of difficulty level
        if (levelFilter && attempt.quiz.difficulty !== levelFilter) {
          return false; // Difficulty level doesn't match, exclude this attempt
        }

        // FILTER 5: Date Filter
        // If filter is active, check for exact date match (YYYY-MM-DD format)
        if (dateFilter) {
          // Extract date part from timestamp (before 'T')
          const attemptDate = new Date(attempt.submittedAt).toISOString().split('T')[0];
          if (attemptDate !== dateFilter) {
            return false; // Date doesn't match, exclude this attempt
          }
        }

        // All active filters matched, include this attempt
        return true;
      } catch (error) {
        console.error('Error filtering recent attempt:', error, attempt);
        return false;
      }
    });
  });

  constructor() {
    // Load data based on user role (admin or student)
    if (this.authService.isAdmin()) {
      // ADMIN VIEW: Load all quizzes (both published and draft)
      this.quizService.getAllQuizzes().subscribe((response) => this.quizzes.set(response.quizzes));
      
      // ADMIN VIEW: Load admin metrics (total quizzes, total attempts) and recent attempts
      this.quizService.getAdminOverview().subscribe((response) => {
        this.adminMetrics.set(response.metrics);
        this.recentAttempts.set(response.recentAttempts);
      });
    } else {
      // STUDENT VIEW: Load only published quizzes (student can only see published ones)
      this.quizService.getPublishedQuizzes().subscribe((response) => this.quizzes.set(response.quizzes));
      
      // STUDENT VIEW: Load this student's attempt history
      this.quizService.getAttemptHistory().subscribe((response) => this.attempts.set(response.attempts));
    }
  }

  // ========== ADMIN QUIZ MANAGEMENT METHODS ==========
  
  // Toggles quiz publish status (publish/unpublish)
  // Changes visibility of quiz to students
  toggleQuizStatus(quiz: Quiz): void {
    if (!quiz._id || this.togglingQuizId()) {
      return;
    }

    this.actionError.set('');
    this.togglingQuizId.set(quiz._id); // Prevent duplicate requests

    this.quizService.updateQuiz(quiz._id, { isPublished: !quiz.isPublished }).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        // Update the quiz in local list with new publish status
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === updatedQuiz._id ? updatedQuiz : item)));
        this.togglingQuizId.set(null);
      },
      error: (error: any) => {
        this.actionError.set(error.error?.message ?? 'Unable to update quiz status.');
        this.togglingQuizId.set(null);
      }
    });
  }

  // ========== ANSWER KEY RELEASE METHODS (ADMIN) ==========

  answerKeyValue(quizId: string): string {
    return this.answerKeyInputs()[quizId] ?? '';
  }

  onAnswerKeyInput(quizId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.answerKeyInputs.update((inputs) => ({ ...inputs, [quizId]: value }));
    this.answerKeyFeedback.update((feedback) => {
      const nextFeedback = { ...feedback };
      delete nextFeedback[quizId];
      return nextFeedback;
    });
  }

  unlockAnswerKey(quiz: Quiz): void {
    if (!quiz._id || this.unlockingQuizId()) {
      return;
    }

    const secretKey = this.answerKeyValue(quiz._id).trim();
    if (!secretKey) {
      this.actionError.set('Enter this quiz’s unique answer-key secret to unlock its answers.');
      return;
    }

    this.actionError.set('');
    this.answerKeyFeedback.update((feedback) => ({
      ...feedback,
      [quiz._id]: { type: 'pending', message: 'Checking this quiz’s secret…' }
    }));
    this.unlockingQuizId.set(quiz._id);

    this.quizService.unlockAnswerKey(quiz._id, secretKey).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        const unlockedQuiz = { ...updatedQuiz, isAnswerKeyUnlocked: true };
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === unlockedQuiz._id ? unlockedQuiz : item)));
        this.setRecentQuizUnlockState(unlockedQuiz._id, true);
        this.answerKeyFeedback.update((feedback) => ({
          ...feedback,
          [quiz._id]: { type: 'success', message: 'Answer key unlocked for this quiz.' }
        }));
        this.answerKeyInputs.update((inputs) => {
          const nextInputs = { ...inputs };
          delete nextInputs[quiz._id];
          return nextInputs;
        });
        this.unlockingQuizId.set(null);
      },
      error: (error: any) => {
        const message = error.error?.message ?? 'Unable to unlock the answer key. Check that the backend is running the latest code.';
        this.actionError.set(message);
        this.answerKeyFeedback.update((feedback) => ({
          ...feedback,
          [quiz._id]: { type: 'error', message }
        }));
        this.unlockingQuizId.set(null);
      }
    });
  }

  lockAnswerKey(quiz: Quiz): void {
    if (!quiz._id || this.lockingQuizId() || !confirm(`Hide correct answers and explanations for "${quiz.title}"?`)) {
      return;
    }

    this.actionError.set('');
    this.lockingQuizId.set(quiz._id);

    this.quizService.lockAnswerKey(quiz._id).subscribe({
      next: ({ quiz: updatedQuiz }) => {
        this.quizzes.update((quizzes) => quizzes.map((item) => (item._id === updatedQuiz._id ? updatedQuiz : item)));
        this.setRecentQuizUnlockState(updatedQuiz._id, updatedQuiz.isAnswerKeyUnlocked === true);
        this.lockingQuizId.set(null);
      },
      error: (error: any) => {
        this.actionError.set(error.error?.message ?? 'Unable to lock the answer key.');
        this.lockingQuizId.set(null);
      }
    });
  }

  private setRecentQuizUnlockState(quizId: string, isUnlocked: boolean): void {
    this.recentAttempts.update((attempts) =>
      attempts.map((attempt) =>
        attempt.quiz._id === quizId
          ? { ...attempt, quiz: { ...attempt.quiz, isAnswerKeyUnlocked: isUnlocked } }
          : attempt
      )
    );
  }

  // Deletes a quiz entirely (admin only)
  deleteQuiz(quiz: Quiz): void {
    if (!quiz._id || this.deletingQuizId() || !confirm(`Are you sure you want to delete "${quiz.title}"? This action cannot be undone.`)) {
      return;
    }

    this.actionError.set('');
    this.deletingQuizId.set(quiz._id); // Prevent duplicate requests

    this.quizService.deleteQuiz(quiz._id).subscribe({
      next: () => {
        // Remove quiz from local list
        this.quizzes.update((quizzes) => quizzes.filter((item) => item._id !== quiz._id));
        this.deletingQuizId.set(null);
      },
      error: (error: any) => {
        this.actionError.set(error.error?.message ?? 'Unable to delete quiz.');
        this.deletingQuizId.set(null);
      }
    });
  }

  // ========== ATTEMPT MANAGEMENT METHODS ==========
  
  // Deletes an attempt record (admin or student can delete their own)
  deleteAttempt(attemptId: string): void {
    if (!attemptId || this.deletingAttemptId() || !confirm('Are you sure you want to delete this attempt? This action cannot be undone.')) {
      return;
    }

    this.actionError.set('');
    this.deletingAttemptId.set(attemptId); // Prevent duplicate requests

    this.quizService.deleteAttempt(attemptId).subscribe({
      next: () => {
        // Update student attempts (player view)
        this.attempts.update((attempts) => attempts.filter((item) => item._id !== attemptId));
        
        // Update admin recent attempts (admin view)
        this.recentAttempts.update((attempts) => attempts.filter((item) => item._id !== attemptId));
        
        // Update admin metrics (decrease total attempts count)
        this.adminMetrics.update((metrics) => ({
          ...metrics,
          totalAttempts: Math.max(0, metrics.totalAttempts - 1)
        }));
        
        this.deletingAttemptId.set(null);
      },
      error: (error: any) => {
        this.actionError.set(error.error?.message ?? 'Unable to delete attempt.');
        this.deletingAttemptId.set(null);
      }
    });
  }

  // ========== SEARCH METHODS FOR STUDENT ATTEMPTS ==========
  
  // Updates the search query value as user types (not yet applied)
  onSearchChange(event: Event, isStudentSearch: boolean): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    
    if (isStudentSearch) {
      // Student's own attempt history search
      this.attemptSearchQuery.set(value);
    } else {
      // Admin's attempt search (currently not used)
      this.adminAttemptSearchQuery.set(value);
    }
  }

  // ========== FILTER METHODS FOR ADMIN ATTEMPTS ==========
  
  // Updates filter values as user types in admin filter inputs
  // Filters are applied immediately (no "Apply" button needed)
  onFilterChange(event: Event, filterType: 'studentName' | 'category' | 'level' | 'date' | 'quizTitle'): void {
    let value = '';
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      value = event.target.value;
    }
    
    // Update the appropriate filter signal based on filter type
    switch (filterType) {
      case 'studentName':
        this.filterStudentName.set(value);
        break;
      case 'category':
        this.filterCategory.set(value);
        break;
      case 'level':
        this.filterLevel.set(value);
        break;
      case 'date':
        this.filterDate.set(value);
        break;
      case 'quizTitle':
        this.filterQuizTitle.set(value);
        break;
    }
  }

  // Checks if any admin filters are currently active
  hasActiveFilters(): boolean {
    return !!(this.filterStudentName() || this.filterCategory() || this.filterLevel() || this.filterDate() || this.filterQuizTitle());
  }

  // Clears all admin filters at once
  clearAllFilters(): void {
    this.filterStudentName.set('');
    this.filterCategory.set('');
    this.filterLevel.set('');
    this.filterDate.set('');
    this.filterQuizTitle.set('');
  }

  // ========== SEARCH METHODS FOR QUIZ AND STUDENT ATTEMPTS ==========
  
  // Applies the search query to filter results (user clicks "Apply" button)
  applySearch(isStudentSearch: boolean): void {
    if (isStudentSearch) {
      // Apply student's attempt search
      const searchValue = this.attemptSearchQuery().trim();
      this.appliedAttemptSearchQuery.set(searchValue);
    } else {
      // Apply admin's attempt search (currently not used)
      const searchValue = this.adminAttemptSearchQuery().trim();
      this.appliedAdminAttemptSearchQuery.set(searchValue);
    }
  }

  // Clears the applied search filter and search input
  clearSearch(isStudentSearch: boolean): void {
    if (isStudentSearch) {
      // Clear student attempt search
      this.attemptSearchQuery.set('');
      this.appliedAttemptSearchQuery.set('');
    } else {
      // Clear admin attempt search (currently not used)
      this.adminAttemptSearchQuery.set('');
      this.appliedAdminAttemptSearchQuery.set('');
    }
  }

  // ========== QUIZ SEARCH METHODS (ADMIN PANEL) ==========
  
  // Updates quiz search input value as user types (not yet applied)
  onQuizSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.quizSearchQuery.set(input.value);
  }

  // Applies the quiz search query to filter the quiz list (user clicks "Apply")
  applyQuizSearch(): void {
    const searchValue = this.quizSearchQuery().trim();
    this.appliedQuizSearchQuery.set(searchValue);
  }

  // Clears the quiz search - resets both input and applied filter
  clearQuizSearch(): void {
    this.quizSearchQuery.set('');
    this.appliedQuizSearchQuery.set('');
  }

  // ========== UTILITY METHODS ==========
  
  // Formats a date string for display (e.g., "12 Jan 2025")
  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  // Calculates total marks for a quiz by summing marks from all questions
  getTotalMarks(quiz: Quiz): number {
    if (!quiz.questions || quiz.questions.length === 0) {
      return 0;
    }
    return quiz.questions.reduce((sum, question) => sum + (question.points || 0), 0);
  }
}