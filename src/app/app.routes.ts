import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Backend } from './core/data/backend';

const signedIn: CanActivateFn = async () => {
  const backend = inject(Backend);
  const router = inject(Router);
  return await backend.verifiedSession().catch(() => false) || router.createUrlTree(['/auth/sign-in']);
};

export const routes: Routes = [
  { path: '', redirectTo: 'lists', pathMatch: 'full' },
  {
    path: 'lists',
    canActivate: [signedIn],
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
    canActivate: [signedIn],
    loadComponent: () =>
      import('./features/household/household.component').then((module) => module.HouseholdComponent)
  },
  { path: '**', redirectTo: 'lists' }
];
