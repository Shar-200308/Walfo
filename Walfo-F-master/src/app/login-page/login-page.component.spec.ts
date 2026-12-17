import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { of, throwError } from 'rxjs';

import { LoginPageComponent } from './login-page.component';
import { WebService } from '../web.service';

describe('LoginPageComponent', () => {
  let component: LoginPageComponent;
  let fixture: ComponentFixture<LoginPageComponent>;
  let webSpy: jasmine.SpyObj<WebService>;

  beforeEach(async () => {
    webSpy = jasmine.createSpyObj('WebService', [
      'verifyCredentials',
      'verifyFaceAndSendOtp',
      'loginVerify',
      'reportSpoofAttempt'
    ]);
    webSpy.verifyFaceAndSendOtp.and.returnValue(of({ status: true, message: 'OTP sent' }));
    webSpy.reportSpoofAttempt.and.returnValue(of({ status: true }));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, RouterModule.forRoot([])],
      declarations: [LoginPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WebService, useValue: webSpy }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LoginPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.toaster = { title: '', message: '', isRed: false, sIcon: true, showToaster: jasmine.createSpy('showToaster') };
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should submit bestFrontalDescriptor in verifyFace even if current frame faceDetected dropped', () => {
    component.loginForm.setValue({ email: 'student@example.com', password: 'secret' });
    component.livenessVerified = true;
    component.faceDetected = false;
    component.faceDescriptor = null;
    component.bestFrontalDescriptor = [0.1, 0.2, 0.3];
    component.bestFrontalImage = 'data:image/jpeg;base64,abc';

    component.verifyFace();

    expect(webSpy.verifyFaceAndSendOtp).toHaveBeenCalled();
    const payload = webSpy.verifyFaceAndSendOtp.calls.mostRecent().args[0];
    expect(payload.face_descriptor).toEqual([0.1, 0.2, 0.3]);
    expect(component.Otp).toBeTrue();
  });

  it('should not increment failedAttempts or trigger LOCKDOWN on HTTP 429 rate limit', () => {
    component.loginForm.setValue({ email: 'student@example.com', password: 'secret' });
    component.livenessVerified = true;
    component.bestFrontalDescriptor = [0.1, 0.2];
    component.failedAttempts = 2;

    webSpy.verifyFaceAndSendOtp.and.returnValue(
      throwError(() => ({ status: 429, error: { detail: 'Throttled' } }))
    );

    component.verifyFace();

    expect(component.failedAttempts).toBe(2);
    expect(component.mismatchBlocked).toBeFalse();
    expect(component.toaster.title).toBe('Too Many Requests');
    expect(component.toaster.message).toBe('Throttled');
  });

  it('should scale detectPhoneShake relative to face box width and require 25 frames for spoof variance', () => {
    const compAny = component as any;
    const largeBox = { x: 100, y: 100, width: 400, height: 400 };
    for (let i = 0; i < 6; i++) {
      // Smooth 40px shift on a 400px-wide box (avgThreshold = 100px) should not trigger false shake
      expect(compAny.detectPhoneShake({ ...largeBox, x: 100 + i * 40 })).toBeFalse();
    }

    // Less than 25 frames should never flag spoof
    compAny.earHistory = new Array(20).fill(0.3);
    expect(compAny.isSpoofAttempt()).toBeFalse();

    // 25 identical frames should trigger spoof
    compAny.earHistory = new Array(25).fill(0.3);
    expect(compAny.isSpoofAttempt()).toBeTrue();
  });
});
