import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminPlayerDetail, AdminPlayerRow } from '../../core/models/auth.model';
import { AdminPlayerService } from '../../core/services/admin-player.service';
import { ToastService } from '../../core/services/toast.service';
import { formatDuration } from '../../shared/grading';

type ModalMode = 'view' | 'edit' | 'remove' | null;

@Component({
  selector: 'app-admin-players-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-players-page.component.html',
  styleUrl: './admin-players-page.component.css'
})
export class AdminPlayersPageComponent {
  private readonly adminPlayerService = inject(AdminPlayerService);
  private readonly toast = inject(ToastService);

  readonly players = signal<AdminPlayerRow[]>([]);
  readonly loading = signal(false);
  readonly errorMessage = signal('');

  readonly search = signal('');
  readonly teamFilter = signal<string>('all');

  readonly modalMode = signal<ModalMode>(null);
  readonly selected = signal<AdminPlayerRow | null>(null);
  readonly detail = signal<AdminPlayerDetail | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  private viewRequestId = 0;

  // edit form
  readonly editName = signal('');
  readonly editEmail = signal('');
  readonly editTeamNumber = signal('');
  readonly editPassword = signal('');
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly formSuccess = signal('');

  readonly removing = signal(false);
  readonly removeError = signal('');

  readonly teamNumbers = computed(() => {
    const set = new Set<number>();
    for (const player of this.players()) {
      if (player.teamNumber != null) set.add(player.teamNumber);
    }
    return Array.from(set).sort((a, b) => a - b);
  });

  readonly filteredPlayers = computed(() => {
    const q = this.search().trim().toLowerCase();
    const filter = this.teamFilter();
    return this.players().filter((player) => {
      if (filter === 'no-team' && player.teamNumber != null) return false;
      if (filter !== 'all' && filter !== 'no-team' && String(player.teamNumber ?? '') !== filter) return false;
      if (!q) return true;
      const team = player.teamNumber != null ? String(player.teamNumber) : '';
      const hay = `${player.name} ${player.email} ${team} ${team ? `team ${team}` : 'no team'}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly noTeamCount = computed(() => this.players().filter((p) => p.teamNumber == null).length);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.adminPlayerService.getPlayers().subscribe({
      next: ({ players }) => {
        this.players.set(players);
        this.normalizeTeamFilter();
        this.loading.set(false);
      },
      error: (error: any) => {
        this.errorMessage.set(error?.error?.message ?? 'Unable to load players.');
        this.loading.set(false);
      }
    });
  }

  private normalizeTeamFilter(): void {
    const filter = this.teamFilter();
    if (filter === 'all' || filter === 'no-team') {
      return;
    }
    if (!this.teamNumbers().includes(Number(filter))) {
      this.teamFilter.set('all');
    }
  }

  openView(player: AdminPlayerRow): void {
    const requestId = ++this.viewRequestId;
    this.selected.set(player);
    this.modalMode.set('view');
    this.detail.set(null);
    this.detailError.set('');
    this.detailLoading.set(true);
    this.adminPlayerService.getPlayer(player.id).subscribe({
      next: ({ player: detail }) => {
        if (requestId !== this.viewRequestId || this.modalMode() !== 'view' || this.selected()?.id !== player.id) {
          return;
        }
        this.detail.set(detail);
        this.detailLoading.set(false);
      },
      error: (error: any) => {
        if (requestId !== this.viewRequestId || this.modalMode() !== 'view' || this.selected()?.id !== player.id) {
          return;
        }
        this.detailError.set(error?.error?.message ?? 'Unable to load player details.');
        this.detailLoading.set(false);
      }
    });
  }

  openEdit(player: AdminPlayerRow): void {
    this.selected.set(player);
    this.modalMode.set('edit');
    this.editName.set(player.name);
    this.editEmail.set(player.email);
    this.editTeamNumber.set(player.teamNumber != null ? String(player.teamNumber) : '');
    this.editPassword.set('');
    this.formError.set('');
    this.formSuccess.set('');
  }

  openRemove(player: AdminPlayerRow): void {
    this.selected.set(player);
    this.modalMode.set('remove');
    this.removeError.set('');
  }

  closeModal(): void {
    if (this.saving() || this.removing()) return;
    this.modalMode.set(null);
    this.selected.set(null);
    this.detail.set(null);
    this.detailError.set('');
    this.formError.set('');
    this.formSuccess.set('');
    this.removeError.set('');
    this.editPassword.set('');
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeModal();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modalMode()) {
      this.closeModal();
    }
  }

  saveEdit(): void {
    const player = this.selected();
    if (!player || this.saving()) return;

    const name = this.editName().trim();
    const email = this.editEmail().trim().toLowerCase();
    const rawTeam = this.editTeamNumber().trim();
    const password = this.editPassword();

    if (!name || name.length > 80) {
      this.formError.set('Enter a valid name (up to 80 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      this.formError.set('Enter a valid email address.');
      return;
    }
    if (rawTeam && !/^[1-9]\d{0,3}$/.test(rawTeam)) {
      this.formError.set('Team number must be a whole number from 1 to 9999, or left blank for no team.');
      return;
    }
    if (password && (password.length < 6 || new TextEncoder().encode(password).length > 72)) {
      this.formError.set('Password must be between 6 and 72 characters.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    this.formSuccess.set('');

    const payload: { name: string; email: string; teamNumber: number | null; password?: string } = {
      name,
      email,
      teamNumber: rawTeam ? Number(rawTeam) : null
    };
    if (password) {
      payload.password = password;
    }

    this.adminPlayerService.updatePlayer(player.id, payload).subscribe({
      next: ({ player: updated, message }) => {
        this.players.update((rows) =>
          rows.map((row) =>
            row.id === updated.id ? { ...row, ...updated, totalAttempts: row.totalAttempts } : row
          )
        );
        this.normalizeTeamFilter();
        this.selected.set({ ...player, ...updated, totalAttempts: player.totalAttempts });
        this.formSuccess.set(message || 'Player updated.');
        this.editPassword.set('');
        this.saving.set(false);
        this.toast.success('Player details updated.');
      },
      error: (error: any) => {
        this.formError.set(error?.error?.message ?? 'Unable to update player.');
        this.saving.set(false);
      }
    });
  }

  confirmRemove(): void {
    const player = this.selected();
    if (!player || this.removing()) return;
    this.removing.set(true);
    this.removeError.set('');
    this.adminPlayerService.removePlayer(player.id).subscribe({
      next: ({ deletedAttempts }) => {
        this.players.update((rows) => rows.filter((row) => row.id !== player.id));
        this.normalizeTeamFilter();
        this.removing.set(false);
        this.toast.success(`Player removed. ${deletedAttempts} attempt(s) deleted.`);
        this.modalMode.set(null);
        this.selected.set(null);
      },
      error: (error: any) => {
        this.removeError.set(error?.error?.message ?? 'Unable to remove player.');
        this.removing.set(false);
      }
    });
  }

  formatDate(value: string): string {
    if (!value) return '-';
    return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatDateTime(value: string): string {
    if (!value) return '-';
    return new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  formatTime(seconds?: number): string {
    return formatDuration(seconds ?? 0);
  }
}
