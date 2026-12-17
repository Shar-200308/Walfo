import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { UserDetailsService } from '../user-details.service';

@Component({
  selector: 'app-navbar',
  standalone: false,
  templateUrl: './navbar.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './navbar.component.css'
})
export class NavbarComponent {

  isMenuOpen = false;
  showMenu = false;
  showLogoutConfirm = false;

  constructor(public router: Router, private user: UserDetailsService) {
  }

  openMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    this.showMenu = !this.showMenu;
  }

  closeMenu() {
    this.isMenuOpen = false;
    this.showMenu = false;
  }

  doLogout() {
    this.showLogoutConfirm = true;
  }

  confirmLogout() {
    this.showLogoutConfirm = false;
    this.user.removeToken();
    if (this.showMenu) {
      this.closeMenu();
    }
    this.router.navigate(['/login']);
  }

  cancelLogout() {
    this.showLogoutConfirm = false;
  }
}
