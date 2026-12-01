import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Routes } from '@angular/router';
import { BoardsDirectoryComponent } from './pages/boards-directory/boards-directory.component';
import { BoardWorkspaceComponent } from './pages/board-workspace/board-workspace.component';

@Component({
  selector: 'app-task-modal-route-slot',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class TaskModalRouteSlotComponent {}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'boards' },
  { path: 'boards', component: BoardsDirectoryComponent, title: 'Доски · Lemon Tasks' },
  {
    path: 'boards/:boardId',
    component: BoardWorkspaceComponent,
    title: 'Доска · Lemon Tasks',
    children: [
      {
        path: 'tasks/:taskId',
        component: TaskModalRouteSlotComponent,
        title: 'Задача · Lemon Tasks',
      },
    ],
  },
  { path: 'tasks/:taskId', component: BoardWorkspaceComponent, title: 'Задача · Lemon Tasks' },
  { path: '**', redirectTo: 'boards' },
];
