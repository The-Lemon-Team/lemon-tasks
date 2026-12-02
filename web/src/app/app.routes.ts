import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Routes } from '@angular/router';

@Component({
  selector: 'app-task-modal-route-slot',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class TaskModalRouteSlotComponent {}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'boards' },
  {
    path: 'boards',
    loadComponent: () =>
      import('./pages/boards-directory/boards-directory.component').then(
        (m) => m.BoardsDirectoryComponent,
      ),
    title: 'Доски · Lemon Tasks',
  },
  {
    path: 'boards/:boardId',
    loadComponent: () =>
      import('./pages/board-workspace/board-workspace.component').then(
        (m) => m.BoardWorkspaceComponent,
      ),
    title: 'Доска · Lemon Tasks',
    children: [
      {
        path: 'tasks/:taskId',
        component: TaskModalRouteSlotComponent,
        title: 'Задача · Lemon Tasks',
      },
    ],
  },
  {
    path: 'tasks/:taskId',
    loadComponent: () =>
      import('./pages/board-workspace/board-workspace.component').then(
        (m) => m.BoardWorkspaceComponent,
      ),
    title: 'Задача · Lemon Tasks',
  },
  { path: '**', redirectTo: 'boards' },
];
