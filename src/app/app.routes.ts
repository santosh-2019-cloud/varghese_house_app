import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'lists', pathMatch: 'full' },
  {
    path: 'lists',
    loadComponent: () =>
      import('./features/lists/lists.component').then((module) => module.ListsComponent)
  },
  {
    path: 'auth/sign-in',
    loadComponent: () =>
      import('./features/auth/sign-in.component').then((module) => module.SignInComponent)
  },
  {
    path: 'household',
    loadComponent: () =>
      import('./features/household/household.component').then((module) => module.HouseholdComponent)
  },
  { path: '**', redirectTo: 'lists' }
];
