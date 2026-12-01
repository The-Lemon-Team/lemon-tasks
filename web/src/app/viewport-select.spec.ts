import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TaskTrackerAccountView } from '@lemon/tasks-sdk';
import { TasksViewportSelectDirective } from '@lemon/tasks-ui';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';
import { CreateTaskModalComponent } from './components/create-task-modal/create-task-modal.component';

function buildAccounts(count: number): TaskTrackerAccountView[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `acc-${idx}`,
    actorId: `actor-${idx}`,
    profileId: null,
    handle: `hero_${idx}`,
    displayName: `Герой ${idx}`,
    avatarIcon: 'alexey',
    avatarImageUrl: null,
    towerElement: idx % 2 === 0 ? 'FIRE' : 'EARTH',
    roleLabel: `Роль героя ${idx}`,
    seasonsStreamSlug: 'lemon-tasks',
    seasonsFeedSlug: `tasks-diary-actor-${idx}`,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
}

@Component({
  standalone: true,
  imports: [CloudThemedSelectComponent, TasksViewportSelectDirective],
  template: `
    <div
      style="position: fixed; left: 24px; bottom: 20px; width: 280px; height: 64px; overflow: hidden; padding: 12px;"
    >
      <lemon-themed-select
        [options]="options()"
        [value]="selected()"
        [searchable]="true"
        [compact]="true"
        placement="down"
        align="right"
        panelWidthClass="w-64"
        (valueChange)="selected.set($event)"
      />
    </div>
  `,
})
class ClippedBottomHostComponent {
  readonly options = signal<CloudSelectOption<string | null>[]>(
    Array.from({ length: 14 }, (_, idx) => ({
      value: `opt-${idx}`,
      label: `Вариант ${idx}`,
      subtitle: `Описание ${idx}`,
    })),
  );
  readonly selected = signal<string | null>(null);
}

describe('Viewport-aware hero selection dropdown', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('opens CreateTaskModalComponent todo hero select inside the viewport without clipping', async () => {
    const fixture = TestBed.createComponent(CreateTaskModalComponent);
    fixture.componentRef.setInput('boardId', 'board-1');
    fixture.componentRef.setInput('accounts', buildAccounts(14));
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const selectEl = hostEl.querySelector('lemon-themed-select') as HTMLElement;
    const triggerBtn = selectEl.querySelector('.ls-trig') as HTMLButtonElement;
    expect(triggerBtn).not.toBeNull();

    // Scroll trigger into view when Karma runs in a compact viewport (e.g. 429px tall)
    triggerBtn.scrollIntoView({ block: 'center' });
    triggerBtn.click();
    fixture.detectChanges();
    TestBed.flushEffects();
    await fixture.whenStable();

    const panel = selectEl.querySelector('.ls-panel') as HTMLElement | null;
    expect(panel).not.toBeNull();
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(panel!.matches(':popover-open')).toBeTrue();
    }

    const panelRect = panel!.getBoundingClientRect();
    expect(panelRect.height).toBeGreaterThan(100);
    expect(panelRect.top).toBeGreaterThanOrEqual(0);
    expect(panelRect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(panelRect.left).toBeGreaterThanOrEqual(0);
    expect(panelRect.right).toBeLessThanOrEqual(window.innerWidth);

    const options = Array.from(panel!.querySelectorAll('.ls-opt')) as HTMLButtonElement[];
    expect(options.length).toBe(15);
    options[2].click();
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(selectEl.querySelector('.ls-panel')).toBeNull();
    expect(fixture.componentInstance.firstTodoAssigneeId).toBe('acc-1');
    fixture.destroy();
  });

  it('escapes overflow:hidden ancestors and flips upward near the bottom viewport edge', async () => {
    const fixture = TestBed.createComponent(ClippedBottomHostComponent);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const triggerBtn = hostEl.querySelector('.ls-trig') as HTMLButtonElement;
    triggerBtn.click();
    fixture.detectChanges();
    TestBed.flushEffects();
    await fixture.whenStable();

    const panel = hostEl.querySelector('.ls-panel') as HTMLElement | null;
    expect(panel).not.toBeNull();

    const triggerRect = triggerBtn.getBoundingClientRect();
    const panelRect = panel!.getBoundingClientRect();
    expect(panelRect.height).toBeGreaterThan(100);
    expect(panelRect.top).toBeGreaterThanOrEqual(0);
    expect(panelRect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(panelRect.bottom).toBeLessThanOrEqual(triggerRect.top + 1);
    fixture.destroy();
  });

  it('positions and clamps dropdown cleanly via the fixed-position fallback when CSS Anchor Positioning is unsupported', async () => {
    const originalSupports = CSS.supports.bind(CSS);
    spyOn(CSS, 'supports').and.callFake((...args: [string] | [string, string]) => {
      const joined = args.join(': ');
      if (joined.includes('position-area') || joined.includes('position-try-fallbacks')) {
        return false;
      }
      return originalSupports(...(args as [string, string]));
    });

    const fixture = TestBed.createComponent(ClippedBottomHostComponent);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const triggerBtn = hostEl.querySelector('.ls-trig') as HTMLButtonElement;
    triggerBtn.click();
    fixture.detectChanges();
    TestBed.flushEffects();
    await fixture.whenStable();

    const panel = hostEl.querySelector('.ls-panel') as HTMLElement | null;
    expect(panel).not.toBeNull();
    expect(panel!.hasAttribute('data-vs-fixed')).toBeTrue();

    const triggerRect = triggerBtn.getBoundingClientRect();
    const panelRect = panel!.getBoundingClientRect();
    expect(panelRect.height).toBeGreaterThan(100);
    expect(panelRect.top).toBeGreaterThanOrEqual(0);
    expect(panelRect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(panelRect.left).toBeGreaterThanOrEqual(0);
    expect(panelRect.right).toBeLessThanOrEqual(window.innerWidth);
    expect(panelRect.bottom).toBeLessThanOrEqual(triggerRect.top + 1);
    fixture.destroy();
  });

  it('promotes header dropdown above <main> even when effect() flushes before DOM render (Zone tick order)', async () => {
    @Component({
      standalone: true,
      imports: [CloudThemedSelectComponent, TasksViewportSelectDirective],
      template: `
        <div class="relative isolate flex h-dvh flex-col overflow-hidden">
          <header class="relative z-30 shrink-0 border-b px-3 py-1.5">
            <div class="flex justify-end">
              <lemon-themed-select
                [options]="options()"
                [value]="selected()"
                [searchable]="true"
                [compact]="true"
                align="right"
                panelWidthClass="w-72"
                (valueChange)="selected.set($event)"
              />
            </div>
          </header>
          <main class="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-200">
            <div class="h-full w-full" data-test-id="main-surface">Board area</div>
          </main>
        </div>
      `,
    })
    class HeaderOverMainHostComponent {
      readonly options = signal<CloudSelectOption<string | null>[]>(
        Array.from({ length: 8 }, (_, idx) => ({
          value: `hero-${idx}`,
          label: `Герой ${idx}`,
        })),
      );
      readonly selected = signal<string | null>('hero-0');
    }

    const fixture = TestBed.createComponent(HeaderOverMainHostComponent);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const triggerBtn = hostEl.querySelector('.ls-trig') as HTMLButtonElement;
    triggerBtn.click();

    // Simulate Angular ZoneAwareEffectScheduler flushing effect() via microtask BEFORE ApplicationRef.tick() renders @if (isOpen())
    TestBed.flushEffects();
    await Promise.resolve();
    expect(hostEl.querySelector('.ls-panel')).toBeNull();

    // Now Angular renders the DOM and runs afterNextRender hooks
    fixture.detectChanges();
    await fixture.whenStable();

    const panel = hostEl.querySelector('.ls-panel') as HTMLElement | null;
    expect(panel).not.toBeNull();
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      expect(panel!.matches(':popover-open')).toBeTrue();
    }
    expect(panel!.hasAttribute('data-vs-anchored') || panel!.hasAttribute('data-vs-fixed')).toBeTrue();

    const panelRect = panel!.getBoundingClientRect();
    const hitEl = document.elementFromPoint(
      panelRect.left + panelRect.width / 2,
      panelRect.top + Math.min(40, panelRect.height / 2),
    );
    expect(hitEl).not.toBeNull();
    expect(panel!.contains(hitEl)).toBeTrue();
    fixture.destroy();
  });
});
