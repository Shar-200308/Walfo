import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';

export interface HeroSlide {
  badge: string;
  title: string;
  caption: string;
  image: string;
  alt: string;
}

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit, OnDestroy {
  readonly slides: HeroSlide[] = [
    {
      badge: 'Student Vault Ready',
      title: 'Encrypted Academic Storage',
      caption: 'Keep certificates, transcripts, and ID cards organized in one secure vault.',
      image: '/home_img.png',
      alt: 'Walfo secure student document vault illustration'
    },
    {
      badge: '3D Face Liveness',
      title: 'Anti-Spoof Biometric Lock',
      caption: 'Head-turn liveness checks and face descriptor matching protect every login.',
      image: '/welcome%20img.png',
      alt: 'Biometric face liveness verification illustration'
    },
    {
      badge: 'Instant PDF & ID Preview',
      title: 'One-Click Cloud Access',
      caption: 'Filter PDFs and scans in seconds with built-in preview and download controls.',
      image: '/aadhaar_dummy.png',
      alt: 'Instant cloud document preview illustration'
    }
  ];

  currentSlide = 0;
  private autoSlideTimer: ReturnType<typeof setInterval> | null = null;
  private isPaused = false;

  constructor(public router: Router) {}

  ngOnInit() {
    this.startAutoSlide();
  }

  ngOnDestroy() {
    this.stopAutoSlide();
  }

  goToSlide(index: number) {
    const count = this.slides.length;
    if (count === 0) return;
    this.currentSlide = ((index % count) + count) % count;
  }

  nextSlide() {
    this.goToSlide(this.currentSlide + 1);
  }

  prevSlide() {
    this.goToSlide(this.currentSlide - 1);
  }

  pauseAutoSlide() {
    this.isPaused = true;
  }

  resumeAutoSlide() {
    this.isPaused = false;
  }

  private startAutoSlide() {
    this.stopAutoSlide();
    this.autoSlideTimer = setInterval(() => {
      if (!this.isPaused) {
        this.nextSlide();
      }
    }, 4000);
  }

  private stopAutoSlide() {
    if (this.autoSlideTimer) {
      clearInterval(this.autoSlideTimer);
      this.autoSlideTimer = null;
    }
  }
}
