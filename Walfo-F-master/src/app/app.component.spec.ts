import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterModule.forRoot([])
      ],
      declarations: [
        AppComponent
      ],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'Walfo-F'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('Walfo-F');
  });

  it('should hide navbar on /forgot-password and query-parameterized /login even when logged in', async () => {
    const { Router } = await import('@angular/router');
    const router = TestBed.inject(Router);
    localStorage.setItem('studentToken', 'valid-token-123');
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    fixture.detectChanges();

    await router.navigateByUrl('/forgot-password');
    expect(app.showHeader).toBeTrue();
    expect(app.showNavbar).toBeFalse();

    await router.navigateByUrl('/login?next=%2Fdashboard');
    expect(app.showHeader).toBeTrue();
    expect(app.showNavbar).toBeFalse();

    localStorage.removeItem('studentToken');
  });
});
