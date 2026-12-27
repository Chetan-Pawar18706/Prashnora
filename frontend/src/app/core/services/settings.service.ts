import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../config/api';

export interface AppSettings {
  teamModeEnabled: boolean;
  adminScoreOnLeaderboardEnabled: boolean;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly http = inject(HttpClient);

  getPublicSettings() {
    return this.http.get<{ settings: AppSettings }>(`${API_BASE_URL}/settings/public`);
  }

  updateSettings(payload: Partial<AppSettings>) {
    return this.http.put<{ message: string; settings: AppSettings }>(`${API_BASE_URL}/settings`, payload);
  }
}
