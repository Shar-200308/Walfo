import {Component, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {UserDetailsService} from './user-details.service';
import {ActivatedRoute, NavigationEnd, Router} from '@angular/router';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'Walfo-F';
  showHeader = true;
  showNavbar = false;

  constructor(private router: Router, private userDetails: UserDetailsService) {

  }


  ngOnInit() {
    this.router.events.subscribe((event: any) => {
      if (event instanceof NavigationEnd) {
        const currentUrl = event.urlAfterRedirects;

        const isLoginPage = currentUrl === '/login';
        const isSignupPage = currentUrl === '/signup';
        const isHomePage = currentUrl === '/' || currentUrl === '';
        const isLoggedIn = this.userDetails.isLoggedIn();

        this.showHeader = isLoginPage || isHomePage || !isLoggedIn || isSignupPage;
        this.showNavbar = !this.showHeader && isLoggedIn;
      }
    })
  }




}
