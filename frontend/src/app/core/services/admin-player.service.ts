import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../config/api';
import { AdminPlayerDetail, AdminPlayerRow } from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AdminPlayerService {
  private readonly http = inject(HttpClient);

  getPlayers() {
    return this.http.get<{ players: AdminPlayerRow[] }>(`${API_BASE_URL}/admin/players`);
  }

  getPlayer(id: string) {
    return this.http.get<{ player: AdminPlayerDetail }>(`${API_BASE_URL}/admin/players/${id}`);
  }

  updatePlayer(
    id: string,
    payload: { name: string; email: string; teamNumber: number; password?: string }
  ) {
    return this.http.put<{ message: string; player: AdminPlayerRow }>(`${API_BASE_URL}/admin/players/${id}`, payload);
  }

  removePlayer(id: string) {
    return this.http.delete<{ message: string; deletedAttempts: number }>(`${API_BASE_URL}/admin/players/${id}`);
  }
}
