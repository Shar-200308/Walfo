import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { UserDetailsService } from './user-details.service';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'Walfo-F';
  showHeader = true;
  showNavbar = false;
  private routerSub: Subscription | null = null;

  constructor(private router: Router, private userDetails: UserDetailsService) {}

  ngOnInit() {
    this.routerSub = this.router.events.subscribe((event: any) => {
      if (event instanceof NavigationEnd) {
        const cleanPath = (event.urlAfterRedirects || '/').split('?')[0].split('#')[0];
        const isPublicAuthOrLanding =
          cleanPath === '/' ||
          cleanPath === '' ||
          cleanPath === '/login' ||
          cleanPath === '/signup' ||
          cleanPath === '/forgot-password';
        const isLoggedIn = this.userDetails.isLoggedIn();

        this.showHeader = isPublicAuthOrLanding || !isLoggedIn;
        this.showNavbar = !this.showHeader && isLoggedIn;
      }
    });
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
    this.routerSub = null;
  }
}
