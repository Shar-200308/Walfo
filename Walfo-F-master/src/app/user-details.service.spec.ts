import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UserDetailsService } from './user-details.service';

describe('UserDetailsService', () => {
  let service: UserDetailsService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(UserDetailsService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should reject empty, null, or undefined string tokens in isLoggedIn()', () => {
    expect(service.isLoggedIn()).toBeFalse();
    localStorage.setItem('studentToken', 'null');
    expect(service.isLoggedIn()).toBeFalse();
    localStorage.setItem('studentToken', 'undefined');
    expect(service.isLoggedIn()).toBeFalse();
    localStorage.setItem('studentToken', '   ');
    expect(service.isLoggedIn()).toBeFalse();
    localStorage.setItem('studentToken', 'valid-token-123');
    expect(service.isLoggedIn()).toBeTrue();
  });
});
