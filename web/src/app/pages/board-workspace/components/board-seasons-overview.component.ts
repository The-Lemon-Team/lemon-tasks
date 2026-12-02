import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeasonsOverviewResponse } from '../../../services/tasks-api.service';

@Component({
  selector: 'app-board-seasons-overview',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (overview(); as ov) {
      <section class="rounded-2xl border border-panel-border bg-panel/95 p-4 text-xs shadow-panel">
        <header class="flex items-center justify-between border-b border-tile-border pb-3">
          <div>
            <h2 class="text-sm font-bold text-text-main">Обзор задач для Lemon Seasons (feed-app)</h2>
            <p class="text-text-secondary">Stream: {{ ov.streamSlug }} · Feed: {{ ov.feedSlug }}</p>
          </div>
          <span
            class="rounded-full border px-2.5 py-0.5 text-[10px] font-bold"
            [class]="ov.connected ? 'border-success/40 bg-success/15 text-success' : 'border-tile-border bg-tile-muted text-text-muted'"
          >
            {{ ov.connected ? 'Seasons Connected' : 'Local Projection' }}
          </span>
        </header>
        <div class="mt-3 grid gap-2.5 md:grid-cols-2">
          @for (item of ov.projectedNotes; track item.taskId) {
            <a
              [routerLink]="['/boards', activeBoardRouteKey(), 'tasks', item.key || item.taskId]"
              class="lemon-task-row block rounded-xl border border-tile-border bg-tile p-3 shadow-tile hover:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-primary">{{ item.title }}</span>
                <span class="rounded border border-tile-border bg-tile-subtle px-2 py-0.5 text-[10px] text-text-secondary">{{ item.status }}</span>
              </div>
              <div class="mt-1 text-[11px] text-text-secondary">
                Исполнители: {{ item.performers.join(', ') || '—' }} · Чек-лист: {{ item.todoStats.completed }}/{{ item.todoStats.total }}
              </div>
            </a>
          }
        </div>
      </section>
    }
  `,
})
export class BoardSeasonsOverviewComponent {
  readonly overview = input<SeasonsOverviewResponse | null>(null);
  readonly activeBoardRouteKey = input.required<string>();
}
