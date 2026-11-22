import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

/**
 * Reusable Prashnora identity: gradient quiz bubble + "P" mark and wordmark.
 * Use [showWordmark]="false" for a compact favicon-style mark.
 */
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span
      class="brand-logo"
      [class.brand-logo--sm]="size === 'sm'"
      [class.brand-logo--md]="size === 'md'"
      [class.brand-logo--lg]="size === 'lg'"
    >
      <svg class="brand-logo__mark" viewBox="0 0 72 72" role="img" aria-label="Prashnora logo" focusable="false">
        <defs>
          <linearGradient id="pn-mark-gradient" x1="8" y1="6" x2="64" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#6366f1" />
            <stop offset="0.52" stop-color="#8b5cf6" />
            <stop offset="1" stop-color="#06b6d4" />
          </linearGradient>
        </defs>

        <rect x="3" y="3" width="66" height="66" rx="20" fill="url(#pn-mark-gradient)" />

        <!-- Question bubble: Prashnora is a place to ask, play and master. -->
        <path
          d="M21 27c0-5.5 4.5-10 10-10h12c5.5 0 10 4.5 10 10v11c0 5.5-4.5 10-10 10h-7l-9 7v-7.7A10 10 0 0 1 21 38V27Z"
          fill="#fff"
          fill-opacity="0.18"
        />

        <!-- Stylised P inside the bubble. -->
        <path
          d="M29 45V27h9.8c6 0 9.8 3.2 9.8 8.1 0 5-3.8 8.2-9.8 8.2H35V45h-6Zm6-11.3h3c2.7 0 4.3-1.2 4.3-3.1 0-1.9-1.6-3-4.3-3h-3v6.1Z"
          fill="#fff"
        />

        <!-- Spark: the gamified "mastery" moment. -->
        <path d="m54 11 1.6 4.4L60 17l-4.4 1.6L54 23l-1.6-4.4L48 17l4.4-1.6L54 11Z" fill="#a5f3fc" />
      </svg>

      <span class="brand-logo__text" *ngIf="showWordmark">
        <strong class="brand-logo__name">Prashnora</strong>
        <small class="brand-logo__subtitle" *ngIf="subtitle">{{ subtitle }}</small>
      </span>
    </span>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
      }

      .brand-logo {
        --logo-size: 38px;
        --logo-font-size: 1.2rem;
        display: inline-flex;
        align-items: center;
        gap: 0.65rem;
        line-height: 1;
      }

      .brand-logo--sm {
        --logo-size: 30px;
        --logo-font-size: 1rem;
        gap: 0.5rem;
      }

      .brand-logo--lg {
        --logo-size: 54px;
        --logo-font-size: 1.7rem;
        gap: 0.85rem;
      }

      .brand-logo__mark {
        width: var(--logo-size);
        height: var(--logo-size);
        flex: 0 0 auto;
        display: block;
        filter: drop-shadow(0 8px 16px var(--primary-glow));
      }

      .brand-logo__text {
        display: grid;
        gap: 0.2rem;
        min-width: 0;
      }

      .brand-logo__name {
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        font-size: var(--logo-font-size);
        font-weight: 800;
        letter-spacing: -0.045em;
        background: linear-gradient(100deg, var(--primary), var(--secondary) 55%, var(--accent));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }

      .brand-logo__subtitle {
        color: var(--muted);
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }
    `
  ]
})
export class BrandLogoComponent {
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() showWordmark = true;
  @Input() subtitle = '';
}
