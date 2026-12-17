import {Component, OnInit, ChangeDetectionStrategy} from '@angular/core';

@Component({
  selector: 'app-welcome-page',
  standalone: false,
  templateUrl: './welcome-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './welcome-page.component.css'
})
export class WelcomePageComponent implements OnInit {
  nickName = '';

  ngOnInit() {
    const raw = localStorage.getItem('nickname');
    if (!raw) {
      this.nickName = '';
      return;
    }
    try {
      this.nickName = JSON.parse(raw);
    } catch {
      this.nickName = raw;
    }
  }
}
