import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { UserDetailsService } from './user-details.service';
import { Observable, of } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class AuthService implements CanActivate {

  private justAuthenticatedAt = 0;

  constructor(public router: Router, private user: UserDetailsService) { }

  markJustAuthenticated() {
    this.justAuthenticatedAt = Date.now();
  }

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean> {
    if (!this.user.isLoggedIn()) {
      this.router.navigate(['/login']);
      return of(false);
    }

    // Avoid a redundant blocking validate-token call immediately after OTP verification
    if (Date.now() - this.justAuthenticatedAt < 15000) {
      this.justAuthenticatedAt = 0;
      return of(true);
    }

    return this.user.validateToken().pipe(
      timeout(6000),
      map((response: any) => {
        if (response && response.status) {
          return true;
        }
        if (response && response.status === false) {
          this.user.removeToken();
          this.router.navigate(['/login']);
          return false;
        }
        return false;
      }),
      catchError(err => {
        if (err?.status === 401 || err?.status === 403) {
          this.user.removeToken();
          this.router.navigate(['/login']);
          return of(false);
        }
        if (err?.status === 0 || err?.status >= 500) {
          // Keep user logged in during Render cold starts, offline blips, or 5xx errors
          return of(true);
        }
        return of(true);
      })
    );
  }
}
