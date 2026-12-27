import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-settings-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './admin-settings-page.component.html',
  styleUrl: './admin-settings-page.component.css'
})
export class AdminSettingsPageComponent {
  private readonly settingsService = inject(SettingsService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly teamModeEnabled = signal(true);
  readonly adminScoreOnLeaderboardEnabled = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.settingsService.getPublicSettings().subscribe({
      next: ({ settings }) => {
        this.teamModeEnabled.set(settings.teamModeEnabled !== false);
        this.adminScoreOnLeaderboardEnabled.set(settings.adminScoreOnLeaderboardEnabled === true);
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error?.error?.message ?? 'Unable to load settings.');
        this.loading.set(false);
      }
    });
  }

  onTeamModeToggle(event: Event): void {
    const nextValue = (event.target as HTMLInputElement).checked;
    const previous = this.teamModeEnabled();
    this.teamModeEnabled.set(nextValue);
    this.saveSettings({ teamModeEnabled: nextValue }, () => this.teamModeEnabled.set(previous));
  }

  onAdminScoreToggle(event: Event): void {
    const nextValue = (event.target as HTMLInputElement).checked;
    const previous = this.adminScoreOnLeaderboardEnabled();
    this.adminScoreOnLeaderboardEnabled.set(nextValue);
    this.saveSettings(
      { adminScoreOnLeaderboardEnabled: nextValue },
      () => this.adminScoreOnLeaderboardEnabled.set(previous)
    );
  }

  private saveSettings(
    payload: { teamModeEnabled?: boolean; adminScoreOnLeaderboardEnabled?: boolean },
    revert: () => void
  ): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.settingsService.updateSettings(payload).subscribe({
      next: ({ message, settings }) => {
        this.teamModeEnabled.set(settings.teamModeEnabled !== false);
        this.adminScoreOnLeaderboardEnabled.set(settings.adminScoreOnLeaderboardEnabled === true);
        this.successMessage.set(message || 'Settings saved.');
        this.toast.success(message || 'Settings saved.');
        this.saving.set(false);
      },
      error: (error: any) => {
        revert();
        const message = error?.error?.message ?? 'Unable to update settings.';
        this.errorMessage.set(message);
        this.toast.error(message);
        this.saving.set(false);
      }
    });
  }
}
