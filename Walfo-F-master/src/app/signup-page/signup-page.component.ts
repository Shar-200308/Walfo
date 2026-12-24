import { Component, ElementRef, ViewChild, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { throwError, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { AuthService } from '../auth.service';
import { WebService } from '../web.service';
import { ToasterComponent } from '../toaster/toaster.component';

declare var faceapi: any;

// Eye landmark indices (68-point model)
const LEFT_EYE = [36, 37, 38, 39, 40, 41];
const RIGHT_EYE = [42, 43, 44, 45, 46, 47];
const NOSE_TIP = 30;
const FRONTAL_NOSE_RATIO_LIMIT = 0.22;
const PENDING_FACE_DESCRIPTOR_KEY = 'walfo_pending_face_descriptor';
const PENDING_FACE_IMAGE_KEY = 'walfo_pending_face_image';

@Component({
  selector: 'app-signup-page',
  standalone: false,
  templateUrl: './signup-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './signup-page.component.css'
})
export class SignupPageComponent implements OnInit, OnDestroy {
  public signupForm: FormGroup | any;
  Signup = true;
  Otp = false;
  public otpForm: FormGroup | any;
  welcome = false;
  loader = false;
  verifyingOtp = false;
  showPassword = false;

  loadingModels = true;
  faceStatusMessage = 'Initializing camera...';
  faceDetected = false;
  isCameraActive = false;
  faceDescriptor: number[] | null = null;
  faceImageBase64: string | null = null;
  bestFrontalDescriptor: number[] | null = null;
  bestFrontalImage: string | null = null;
  bestFrontalNoseScore = Infinity;
  frontalCaptured = false;

  @ViewChild('webcamVideo') webcamVideo!: ElementRef<HTMLVideoElement>;
  @ViewChild('webcamCanvas') webcamCanvas!: ElementRef<HTMLCanvasElement>;
  private stream: MediaStream | null = null;
  private faceDetectionInterval: any;
  private playHandler: (() => void) | null = null;
  private metadataHandler: (() => void) | null = null;
  private isDestroyed = false;
  private modelsLoadPromise: Promise<void> | null = null;
  private welcomeTimeout1: any;
  private welcomeTimeout2: any;

  @ViewChild('Toaster') toaster: ToasterComponent | any;

  constructor(public router: Router, private web: WebService, private auth: AuthService) {
    this.signupForm = new FormGroup({
      name: new FormControl('', [Validators.required]),
      email: new FormControl('', [Validators.required, Validators.email]),
      password: new FormControl('', [Validators.required]),
    });
    this.otpForm = new FormGroup({
      otp1: new FormControl('', [Validators.required]),
      otp2: new FormControl('', [Validators.required]),
      otp3: new FormControl('', [Validators.required]),
      otp4: new FormControl('', [Validators.required]),
    });
  }

  async ngOnInit() {
    this.restorePendingFaceSession();
    // Automatically load face detection models and start camera on page open
    await this.loadModels();
  }

  private isValidToken(token: any): boolean {
    return typeof token === 'string' && Boolean(token.trim()) && token !== 'null' && token !== 'undefined';
  }

  private savePendingFaceSession(descriptor: number[] | null, image: string | null) {
    try {
      if (descriptor && descriptor.length > 0) {
        sessionStorage.setItem(PENDING_FACE_DESCRIPTOR_KEY, JSON.stringify(descriptor));
      }
      if (image) {
        sessionStorage.setItem(PENDING_FACE_IMAGE_KEY, image);
      }
    } catch (err) {
      console.warn('Could not save pending face data to sessionStorage:', err);
    }
  }

  private restorePendingFaceSession() {
    try {
      if (!this.faceDescriptor) {
        const rawDescriptor = sessionStorage.getItem(PENDING_FACE_DESCRIPTOR_KEY);
        if (rawDescriptor) {
          const parsed = JSON.parse(rawDescriptor);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.faceDescriptor = parsed;
            this.bestFrontalDescriptor = parsed;
            this.frontalCaptured = true;
          }
        }
      }
      if (!this.faceImageBase64) {
        const rawImage = sessionStorage.getItem(PENDING_FACE_IMAGE_KEY);
        if (rawImage) {
          this.faceImageBase64 = rawImage;
          this.bestFrontalImage = rawImage;
        }
      }
    } catch (err) {
      console.warn('Could not restore pending face data from sessionStorage:', err);
    }
  }

  clearPendingFaceSession() {
    try {
      sessionStorage.removeItem(PENDING_FACE_DESCRIPTOR_KEY);
      sessionStorage.removeItem(PENDING_FACE_IMAGE_KEY);
    } catch (err) {
      console.warn('Could not clear pending face data from sessionStorage:', err);
    }
  }

  private getFrontalNoseScore(landmarks: any): number | null {
    const positions = landmarks?.positions;
    if (!positions) return null;
    const leftEyePts = LEFT_EYE.map(i => positions[i]);
    const rightEyePts = RIGHT_EYE.map(i => positions[i]);
    const leftEyeCenterX = leftEyePts.reduce((s, p) => s + p.x, 0) / leftEyePts.length;
    const leftEyeCenterY = leftEyePts.reduce((s, p) => s + p.y, 0) / leftEyePts.length;
    const rightEyeCenterX = rightEyePts.reduce((s, p) => s + p.x, 0) / rightEyePts.length;
    const rightEyeCenterY = rightEyePts.reduce((s, p) => s + p.y, 0) / rightEyePts.length;
    const eyeMidX = (leftEyeCenterX + rightEyeCenterX) / 2;
    const eyeDist = Math.sqrt((leftEyeCenterX - rightEyeCenterX) ** 2 + (leftEyeCenterY - rightEyeCenterY) ** 2);
    if (!eyeDist) return null;
    return Math.abs((positions[NOSE_TIP].x - eyeMidX) / eyeDist);
  }

  ngOnDestroy() {
    this.isDestroyed = true;
    clearTimeout(this.welcomeTimeout1);
    clearTimeout(this.welcomeTimeout2);
    this.stopCamera();
  }

  async loadModels() {
    this.loadingModels = true;
    this.faceStatusMessage = 'Loading face detection models...';

    if (!this.modelsLoadPromise) {
      this.modelsLoadPromise = (async () => {
        if (typeof faceapi === 'undefined' || !faceapi?.nets) {
          throw new Error('Face detection library not loaded.');
        }
        // Use vladmandic CDN — must match the @vladmandic/face-api library in index.html
        const modelUrl = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
        if (!faceapi.nets.ssdMobilenetv1.isLoaded) {
          await faceapi.nets.ssdMobilenetv1.loadFromUri(modelUrl);
        }
        if (!faceapi.nets.faceLandmark68Net.isLoaded) {
          await faceapi.nets.faceLandmark68Net.loadFromUri(modelUrl);
        }
        if (!faceapi.nets.faceRecognitionNet.isLoaded) {
          await faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl);
        }
        if (faceapi.nets.tinyFaceDetector && !faceapi.nets.tinyFaceDetector.isLoaded) {
          try {
            await faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl);
          } catch (tinyErr) {
            console.warn('Optional tinyFaceDetector model failed to load:', tinyErr);
          }
        }
      })().finally(() => {
        this.modelsLoadPromise = null;
      });
    }

    try {
      await this.modelsLoadPromise;
      if (this.isDestroyed) return;
      this.loadingModels = false;
      this.faceStatusMessage = 'Models loaded. Starting camera...';
      await this.startCamera();
    } catch (err) {
      console.error('Error loading face-api models:', err);
      this.loadingModels = false;  // reset so user can retry
      this.faceStatusMessage = 'Failed to load models. Refresh or check connection.';
    }
  }

  async startCamera() {
    if (this.isDestroyed) return;

    if (!navigator?.mediaDevices?.getUserMedia) {
      this.faceStatusMessage = 'Camera unavailable. Use HTTPS or localhost and grant camera permission.';
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });

      if (this.isDestroyed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      if (this.stream) {
        this.stream.getTracks().forEach(track => track.stop());
      }
      this.stream = stream;

      // setTimeout gives Angular time to render the video element before assigning srcObject
      setTimeout(() => {
        if (this.isDestroyed || !this.webcamVideo || !this.webcamVideo.nativeElement) {
          stream.getTracks().forEach(track => track.stop());
          if (this.stream === stream) this.stream = null;
          return;
        }
        const video = this.webcamVideo.nativeElement;
        video.srcObject = this.stream;
        this.isCameraActive = true;
        this.startFaceDetection();
        video.play().catch(() => {});
      }, 50);
    } catch (err) {
      console.error('Error starting webcam:', err);
      this.faceStatusMessage = 'Camera access denied. Please grant permission.';
    }
  }

  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.webcamVideo && this.webcamVideo.nativeElement) {
      if (this.playHandler) {
        this.webcamVideo.nativeElement.removeEventListener('play', this.playHandler);
        this.playHandler = null;
      }
      if (this.metadataHandler) {
        this.webcamVideo.nativeElement.removeEventListener('loadedmetadata', this.metadataHandler);
        this.metadataHandler = null;
      }
      this.webcamVideo.nativeElement.srcObject = null;
    }
    this.isCameraActive = false;
    this.faceDetected = false;
    this.faceDescriptor = null;
    this.faceImageBase64 = null;
    this.bestFrontalDescriptor = null;
    this.bestFrontalImage = null;
    this.bestFrontalNoseScore = Infinity;
    this.frontalCaptured = false;
    this.faceStatusMessage = 'Camera is off.';
    if (this.faceDetectionInterval) {
      clearInterval(this.faceDetectionInterval);
      this.faceDetectionInterval = null;
    }
    const canvas = this.webcamCanvas?.nativeElement;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  toggleCamera() {
    if (this.isCameraActive) {
      this.stopCamera();
    } else {
      if (typeof faceapi === 'undefined' || !faceapi?.nets?.ssdMobilenetv1?.isLoaded) {
        this.loadModels();
      } else {
        this.startCamera();
      }
    }
  }

  private async detectFaceWithFallback(video: HTMLVideoElement): Promise<any> {
    let detection = await faceapi
      .detectSingleFace(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.3 }))
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection && faceapi.nets?.tinyFaceDetector?.isLoaded) {
      detection = await faceapi
        .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 }))
        .withFaceLandmarks()
        .withFaceDescriptor();
    }

    return detection;
  }

  startFaceDetection() {
    const video = this.webcamVideo.nativeElement;
    const canvas = this.webcamCanvas.nativeElement;

    if (this.playHandler) {
      video.removeEventListener('play', this.playHandler);
    }
    if (this.metadataHandler) {
      video.removeEventListener('loadedmetadata', this.metadataHandler);
      this.metadataHandler = null;
    }
    if (this.faceDetectionInterval) {
      clearInterval(this.faceDetectionInterval);
      this.faceDetectionInterval = null;
    }

    const startDetectionLoop = () => {
      if (this.faceDetectionInterval || this.isDestroyed || !this.isCameraActive) return;
      if (video.videoWidth <= 0 || video.videoHeight <= 0) return;

      let displaySize = { width: video.videoWidth, height: video.videoHeight };
      if (typeof faceapi !== 'undefined') {
        faceapi.matchDimensions(canvas, displaySize);
      }

      let isDetecting = false;

      this.faceDetectionInterval = setInterval(async () => {
        if (isDetecting || !this.isCameraActive || video.paused || video.ended || video.readyState < 2) return;
        if (video.videoWidth <= 0 || video.videoHeight <= 0) return;

        if (video.videoWidth !== displaySize.width || video.videoHeight !== displaySize.height) {
          displaySize = { width: video.videoWidth, height: video.videoHeight };
          if (typeof faceapi !== 'undefined') {
            faceapi.matchDimensions(canvas, displaySize);
          }
        }

        isDetecting = true;
        try {
          const detection = await this.detectFaceWithFallback(video);

          const ctx = canvas.getContext('2d');
          ctx?.clearRect(0, 0, canvas.width, canvas.height);

          if (detection) {
            this.faceDetected = true;

            const resizedDetections = faceapi.resizeResults(detection, displaySize);
            faceapi.draw.drawDetections(canvas, resizedDetections);

            const noseScore = this.getFrontalNoseScore(detection.landmarks);
            const isFrontal = noseScore !== null && noseScore < FRONTAL_NOSE_RATIO_LIMIT;

            if (isFrontal) {
              if (noseScore <= this.bestFrontalNoseScore) {
                this.bestFrontalNoseScore = noseScore;
                this.bestFrontalDescriptor = Array.from(detection.descriptor);
                this.captureBase64Frame(video);
                this.bestFrontalImage = this.faceImageBase64;
                this.faceDescriptor = this.bestFrontalDescriptor;
              }
              this.frontalCaptured = true;
              this.faceStatusMessage = 'Frontal face captured! Ready to signup.';
            } else if (this.frontalCaptured) {
              this.faceStatusMessage = 'Best frontal face saved! Ready to signup.';
            } else {
              this.faceStatusMessage = 'Please look straight at the camera for a clear capture.';
            }
          } else {
            this.faceDetected = false;
            if (!this.frontalCaptured) {
              this.faceDescriptor = null;
              this.faceImageBase64 = null;
              this.faceStatusMessage = 'Looking for face... Please align your face in camera view.';
            } else {
              this.faceStatusMessage = 'Best frontal face saved! Ready to signup.';
            }
          }
        } catch (err) {
          console.error('Face detection frame error:', err);
        } finally {
          isDetecting = false;
        }
      }, 200);
    };

    this.playHandler = () => {
      if (this.faceDetectionInterval || this.isDestroyed || !this.isCameraActive) return;

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        startDetectionLoop();
      } else {
        if (this.metadataHandler) {
          video.removeEventListener('loadedmetadata', this.metadataHandler);
        }
        this.metadataHandler = () => {
          this.metadataHandler = null;
          startDetectionLoop();
        };
        video.addEventListener('loadedmetadata', this.metadataHandler, { once: true });
      }
    };

    video.addEventListener('play', this.playHandler);
    if (!video.paused && video.readyState >= 2) {
      this.playHandler();
    }
  }

  captureBase64Frame(video: HTMLVideoElement) {
    try {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = video.videoWidth || 320;
      tempCanvas.height = video.videoHeight || 240;
      const ctx = tempCanvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
      this.faceImageBase64 = tempCanvas.toDataURL('image/jpeg', 0.85);
    } catch (err) {
      console.error('Error capturing base64 frame:', err);
    }
  }

  async doSignup() {
    if (this.signupForm.valid) {
      this.loader = true;
      // Lazily load models and start camera on first signup attempt
      if (!this.isCameraActive) {
        await this.loadModels();
      }
      if (!this.frontalCaptured || !(this.bestFrontalDescriptor || this.faceDescriptor)) {
        this.loader = false;
        this.toaster.title = 'Error';
        this.toaster.message = 'Please look straight at the camera until a clear frontal face is captured.';
        this.toaster.isRed = true;
        this.toaster.sIcon = false;
        this.toaster.showToaster();
        return;
      }
      const raw = this.signupForm.value;
      const formData = {
        name: (raw.name || '').trim(),
        email: (raw.email || '').trim().toLowerCase(),
        password: raw.password
      };
      this.web.createUser(formData).pipe(
        timeout(45000),
        retry({
          count: 1,
          delay: (err: any) => {
            if (err?.status === 0 || err?.status === 502 || err?.status === 504) {
              return timer(2000);
            }
            return throwError(() => err);
          }
        })
      ).subscribe({
        next: (response: any) => {
          this.loader = false;
          const res = response;
          if (res.status) {
            // Preserve best frontal face descriptor/image across OTP step (including mobile app switching)
            const savedDescriptor = this.bestFrontalDescriptor || this.faceDescriptor;
            const savedImage = this.bestFrontalImage || this.faceImageBase64;
            this.savePendingFaceSession(savedDescriptor, savedImage);
            this.stopCamera();
            this.faceDescriptor = savedDescriptor;
            this.faceImageBase64 = savedImage;
            this.bestFrontalDescriptor = savedDescriptor;
            this.bestFrontalImage = savedImage;
            this.frontalCaptured = Boolean(savedDescriptor);

            this.toaster.title = 'Success';
            this.toaster.message = res.message;
            this.toaster.isRed = false;
            this.toaster.sIcon = true;
            this.toaster.showToaster();
            this.Signup = false;
            this.Otp = true;
          } else {
            this.toaster.title = 'Error';
            this.toaster.message = res.message;
            this.toaster.isRed = true;
            this.toaster.sIcon = false;
            this.toaster.showToaster();
          }
        },
        error: (err: any) => {
          this.loader = false;
          this.toaster.title = 'Error';
          const rawMsg = err?.error?.message || err?.error?.detail || '';
          const isFetchFailure = typeof rawMsg === 'string' && /failed to fetch|networkerror|load failed/i.test(rawMsg);
          if (err?.name === 'TimeoutError') {
            this.toaster.message = 'Request timed out while contacting the server. Please try again in a few seconds.';
          } else if (err?.status === 0 || isFetchFailure) {
            this.toaster.message = 'Unable to reach the server. Please check your internet connection or try again in a moment.';
          } else if (err?.status === 429) {
            this.toaster.message = 'Too many attempts. Please wait a minute and try again.';
          } else if (err?.status === 503) {
            this.toaster.message = rawMsg || 'Unable to deliver OTP email right now. Please try again later.';
          } else if (err?.status >= 500) {
            this.toaster.message = 'Server is temporarily unavailable. Please try again shortly.';
          } else {
            this.toaster.message = rawMsg || 'Server error or request timed out. Please try again.';
          }
          this.toaster.isRed = true;
          this.toaster.sIcon = false;
          this.toaster.showToaster();
        }
      });
    } else {
      this.signupForm.markAllAsTouched();
    }
  }

  verifyOtp() {
    if (this.verifyingOtp) return;  // prevent incomplete or double submission
    const otp = (
      (this.otp1?.nativeElement?.value ?? this.otpForm.value.otp1 ?? '') +
      (this.otp2?.nativeElement?.value ?? this.otpForm.value.otp2 ?? '') +
      (this.otp3?.nativeElement?.value ?? this.otpForm.value.otp3 ?? '') +
      (this.otp4?.nativeElement?.value ?? this.otpForm.value.otp4 ?? '')
    ).replace(/[^0-9]/g, '');
    if (otp.length !== 4) return;
    this.verifyingOtp = true;
    this.restorePendingFaceSession();
    const descriptorToSend = this.bestFrontalDescriptor || this.faceDescriptor;
    const imageToSend = this.bestFrontalImage || this.faceImageBase64;
    const data = {
      name: (this.signupForm.value.name || '').trim(),
      email: (this.signupForm.value.email || '').trim().toLowerCase(),
      password: this.signupForm.value.password,
      otp: otp,
      face_descriptor: descriptorToSend,
      face_image: imageToSend
    };
    this.web.verifyOtp(data).pipe(timeout(15000)).subscribe({
      next: (response: any) => {
        this.verifyingOtp = false;
        const res = response;
        if (res.status) {
          if (!this.isValidToken(res.token)) {
            this.toaster.title = 'Error';
            this.toaster.message = 'Account created, but no valid session token was returned. Please log in.';
            this.toaster.isRed = true;
            this.toaster.sIcon = false;
            this.toaster.showToaster();
            return;
          }
          this.clearPendingFaceSession();
          this.stopCamera();
          this.toaster.title = 'Success';
          this.toaster.message = res.message;
          this.toaster.isRed = false;
          this.toaster.sIcon = true;
          this.toaster.showToaster();
          localStorage.setItem('studentToken', res.token.trim());
          localStorage.setItem('nickname', (res.name || this.signupForm.value.name || '').trim());
          if (res.user_id) localStorage.setItem('user_id', String(res.user_id));
          this.auth.markJustAuthenticated();
          this.welcomeTimeout1 = setTimeout(() => {
            this.welcome = true;
          }, 1000);
          this.welcomeTimeout2 = setTimeout(() => {
            this.welcome = false;
            this.router.navigate(['/dashboard']);
          }, 3000);
        } else {
          this.toaster.title = 'Error';
          this.toaster.message = res.message;
          this.toaster.isRed = true;
          this.toaster.sIcon = false;
          this.toaster.showToaster();
        }
      },
      error: (err: any) => {
        this.verifyingOtp = false;
        this.toaster.title = 'Error';
        const rawMsg = err?.error?.message || err?.error?.detail || '';
        const isFetchFailure = typeof rawMsg === 'string' && /failed to fetch|networkerror|load failed/i.test(rawMsg);
        if (err?.name === 'TimeoutError') {
          this.toaster.message = 'Verification timed out. Please check your connection and try again.';
        } else if (err?.status === 0 || isFetchFailure) {
          this.toaster.message = 'Unable to reach the server. Please check your connection and try again.';
        } else if (err?.status === 429) {
          this.toaster.message = 'Too many attempts. Please wait a minute and try again.';
        } else {
          this.toaster.message = rawMsg || 'Verification failed. Please check OTP and try again.';
        }
        this.toaster.isRed = true;
        this.toaster.sIcon = false;
        this.toaster.showToaster();
      }
    });
  }

  @ViewChild('otp1', { static: false }) otp1!: ElementRef<HTMLInputElement>;
  @ViewChild('otp2', { static: false }) otp2!: ElementRef<HTMLInputElement>;
  @ViewChild('otp3', { static: false }) otp3!: ElementRef<HTMLInputElement>;
  @ViewChild('otp4', { static: false }) otp4!: ElementRef<HTMLInputElement>;

  onInput(event: any, current: HTMLInputElement, next?: HTMLInputElement) {
    const inputValue = current.value || '';
    const numericValue = inputValue.replace(/[^0-9]/g, '');
    const controlName = this.getControlName(current);

    if (numericValue.length > 1) {
      this.fillOtpDigits(numericValue);
      return;
    }

    current.value = numericValue;
    if (controlName) {
      this.otpForm.get(controlName)?.setValue(numericValue, { emitEvent: false });
    }

    if (numericValue && next) {
      next.focus();
    }

    if (event?.inputType === 'deleteContentBackward') {
      const previous = this.getPreviousInput(current);
      if (previous) {
        previous.focus();
      }
    }
  }

  onOtpPaste(event: ClipboardEvent) {
    const pasted = (event.clipboardData?.getData('text') || '').replace(/[^0-9]/g, '');
    if (pasted.length > 0) {
      event.preventDefault();
      this.fillOtpDigits(pasted);
    }
  }

  private fillOtpDigits(digits: string) {
    const clean = digits.replace(/[^0-9]/g, '').slice(0, 4);
    const inputs = [this.otp1?.nativeElement, this.otp2?.nativeElement, this.otp3?.nativeElement, this.otp4?.nativeElement];
    const controls = ['otp1', 'otp2', 'otp3', 'otp4'];
    let lastFilledIndex = 0;
    for (let i = 0; i < 4; i++) {
      const digit = clean[i] || '';
      if (inputs[i]) inputs[i].value = digit;
      this.otpForm.get(controls[i])?.setValue(digit, { emitEvent: false });
      if (digit) lastFilledIndex = i;
    }
    this.otpForm.updateValueAndValidity();
    inputs[lastFilledIndex]?.focus();
  }

  private getControlName(current: HTMLInputElement): string | null {
    switch (current) {
      case this.otp1?.nativeElement: return 'otp1';
      case this.otp2?.nativeElement: return 'otp2';
      case this.otp3?.nativeElement: return 'otp3';
      case this.otp4?.nativeElement: return 'otp4';
      default: return null;
    }
  }

  onKeyDown(event: KeyboardEvent, current: HTMLInputElement, previous?: HTMLInputElement) {
    if (event.key === 'Backspace' && !current.value && previous) {
      previous.focus();
      event.preventDefault();
    }
  }

  getPreviousInput(current: HTMLInputElement): HTMLInputElement | null {
    switch (current) {
      case this.otp4.nativeElement: return this.otp3.nativeElement;
      case this.otp3.nativeElement: return this.otp2.nativeElement;
      case this.otp2.nativeElement: return this.otp1.nativeElement;
      default: return null;
    }
  }
}
