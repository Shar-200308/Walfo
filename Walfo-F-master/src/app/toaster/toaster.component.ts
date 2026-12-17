import { Component, OnDestroy, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-toaster',
  standalone: false,
  templateUrl: './toaster.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './toaster.component.css'
})
export class ToasterComponent implements OnDestroy {
  toaster = false;
  sIcon = true;
  isRed = false;

  title = '';
  message = '';
  toasterTimeout: ReturnType<typeof setTimeout> | null = null;

  showToaster() {
    if (this.toasterTimeout) {
      clearTimeout(this.toasterTimeout);
    }
    this.toaster = true;
    this.toasterTimeout = setTimeout(() => {
      this.toaster = false;
      this.toasterTimeout = null;
    }, 4000);
  }

  close() {
    if (this.toasterTimeout) {
      clearTimeout(this.toasterTimeout);
      this.toasterTimeout = null;
    }
    this.toaster = false;
  }

  ngOnDestroy() {
    if (this.toasterTimeout) {
      clearTimeout(this.toasterTimeout);
      this.toasterTimeout = null;
    }
  }
}
