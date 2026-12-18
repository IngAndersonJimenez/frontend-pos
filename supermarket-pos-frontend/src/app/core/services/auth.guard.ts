import { CanActivateChildFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthSession } from './auth-session';

export const authGuard: CanActivateChildFn = (_route, state) => {
  const session = inject(AuthSession);
  const router = inject(Router);

  if (!session.isAuthenticated) {
    return router.createUrlTree(['/login']);
  }

  if (!session.hasModulePermission(state.url)) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};
