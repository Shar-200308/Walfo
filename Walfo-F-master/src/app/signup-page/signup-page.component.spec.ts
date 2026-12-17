import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { of } from 'rxjs';

import { SignupPageComponent } from './signup-page.component';
import { WebService } from '../web.service';

describe('SignupPageComponent', () => {
  let component: SignupPageComponent;
  let fixture: ComponentFixture<SignupPageComponent>;
  let webSpy: jasmine.SpyObj<WebService>;

  beforeEach(async () => {
    webSpy = jasmine.createSpyObj('WebService', ['createUser', 'verifyOtp']);
    webSpy.createUser.and.returnValue(of({ status: true, message: 'OTP sent' }));
    webSpy.verifyOtp.and.returnValue(of({ status: true, token: 'tok', user_id: '55550001' }));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, RouterModule.forRoot([])],
      declarations: [SignupPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WebService, useValue: webSpy }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SignupPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.toaster = { title: '', message: '', isRed: false, sIcon: true, showToaster: jasmine.createSpy('showToaster') };
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should block incomplete OTP submission in verifyOtp()', () => {
    component.otpForm.patchValue({ otp1: '1', otp2: '2', otp3: '', otp4: '' });
    component.verifyOtp();
    expect(webSpy.verifyOtp).not.toHaveBeenCalled();
  });

  it('should stop camera on doSignup success while preserving faceDescriptor for verifyOtp', async () => {
    spyOn(component, 'stopCamera').and.callThrough();
    component.signupForm.setValue({ name: 'Alex', email: 'alex@example.com', password: 'Password123!' });
    component.isCameraActive = true;
    component.faceDetected = true;
    component.faceDescriptor = [0.5, 0.6];
    component.faceImageBase64 = 'data:image/jpeg;base64,xyz';

    await component.doSignup();

    expect(component.stopCamera).toHaveBeenCalled();
    expect(component.Otp).toBeTrue();
    expect(component.Signup).toBeFalse();
    expect(component.faceDescriptor).toEqual([0.5, 0.6]);
    expect(component.faceImageBase64).toBe('data:image/jpeg;base64,xyz');
  });
});
