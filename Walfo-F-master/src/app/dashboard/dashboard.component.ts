import { Component, OnInit, OnDestroy, ViewChild, ElementRef, ChangeDetectionStrategy } from '@angular/core';
import { WebService } from '../web.service';
import { DialogComponent } from '../dialog/dialog.component';
import { ToasterComponent } from '../toaster/toaster.component';

declare var faceapi: any;

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit, OnDestroy {

  public count = 0;
  show = false;
  noData = false;
  isLoading = true;

  // User profile
  userName = '';
  userEmail = '';
  userId = '';
  faceImage: string | null = null;

  // Face update camera
  showFaceCamera = false;
  loadingModels = false;
  isCameraActive = false;
  faceDetected = false;
  faceStatusMessage = 'Initializing...';
  faceDescriptor: number[] | null = null;
  faceImageBase64: string | null = null;
  savingFace = false;
  private stream: MediaStream | null = null;
  private faceDetectionInterval: any;
  private playHandler: (() => void) | null = null;
  private metadataHandler: (() => void) | null = null;
  private isDestroyed = false;

  public documentsData: any[] = [];
  public allDocuments: any[] = [];
  public searchTerm = '';
  public activeFilter: 'all' | 'image' | 'pdf' = 'all';
  totalDocuments = 0;
  currentPage = 1;
  readonly PAGE_SIZE = 20;

  @ViewChild('Dialog') dialog: DialogComponent | any;
  @ViewChild('toaster') toaster: ToasterComponent | any;
  @ViewChild('webcamVideo') webcamVideo!: ElementRef<HTMLVideoElement>;
  @ViewChild('webcamCanvas') webcamCanvas!: ElementRef<HTMLCanvasElement>;

  constructor(private web: WebService) {}

  getUserProfile() {
    this.web.validateToken().subscribe({
      next: (response: any) => {
        const res = response;
        if (res && res.status) {
          this.userName = res.name || localStorage.getItem('nickname') || '';
          this.userEmail = res.user || '';
          this.userId = res.user_id || localStorage.getItem('user_id') || '';
          this.faceImage = res.face_image || null;
        }
      },
      error: () => {
        // Keep profile silent if offline/stubbed
      }
    });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil((this.totalDocuments || 0) / this.PAGE_SIZE));
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages || page === this.currentPage || this.isLoading) return;
    this.getData(page);
  }

  getData(page: number = 1) {
    this.isLoading = true;
    this.web.getDocuments(page, this.PAGE_SIZE).subscribe({
      next: (response: any) => {
        const res = response;
        this.isLoading = false;
        if (res && res.status) {
          this.allDocuments = res.data || [];
          this.totalDocuments = res.total ?? this.allDocuments.length;
          this.currentPage = res.page ?? page;
          if (this.allDocuments.length === 0 && this.currentPage > 1) {
            this.getData(this.currentPage - 1);
            return;
          }
          this.filterDocuments();
        } else {
          this.filterDocuments();
        }
      },
      error: () => {
        this.isLoading = false;
        this.filterDocuments();
      }
    });
  }

  setFilter(filter: 'all' | 'image' | 'pdf') {
    this.activeFilter = filter;
    this.filterDocuments();
  }

  clearSearchAndFilter() {
    this.searchTerm = '';
    this.activeFilter = 'all';
    this.filterDocuments();
  }

  filterDocuments() {
    const q = this.searchTerm.toLowerCase().trim();
    this.documentsData = this.allDocuments.filter((doc: any) => {
      const matchesTitle = !q || (doc.title || '').toLowerCase().includes(q);
      if (!matchesTitle) return false;
      if (this.activeFilter === 'all') return true;
      const isImg = this.isImage(doc.document_url || doc.document);
      return this.activeFilter === 'image' ? isImg : !isImg;
    });
    this.show = this.documentsData.length > 0;
    this.noData = !this.isLoading && this.documentsData.length === 0;
    this.count = this.documentsData.length;
  }

  getURL(source: any) {
    return this.web.serverIp + source;
  }

  ngOnInit() {
    this.getData();
    this.getUserProfile();
  }

  ngOnDestroy() {
    this.isDestroyed = true;
    this.stopCamera();
  }

  isImage(fileUrl: string): boolean {
    if (!fileUrl) return false;
    const cleanUrl = fileUrl.split('?')[0].split('#')[0];
    const ext = cleanUrl.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '');
  }

  delete(data: any) {
    this.dialog.showDialog = true;
    this.dialog.dialogData = data;
    this.dialog.parent_component = this;
  }

  // ── Face Camera ─────────────────────────────────────────────────────────────

  async openFaceCamera() {
    this.showFaceCamera = true;
    this.loadingModels = true;
    this.faceStatusMessage = 'Loading face detection models...';
    try {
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
      this.loadingModels = false;
      this.faceStatusMessage = 'Models loaded. Starting camera...';
      await this.startCamera();
    } catch (err) {
      this.loadingModels = false;
      this.faceStatusMessage = 'Failed to load models. Check internet connection.';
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

      if (this.isDestroyed || !this.showFaceCamera) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      if (this.stream) {
        this.stream.getTracks().forEach(track => track.stop());
      }
      this.stream = stream;

      // Wait one tick for @if to render the video element
      setTimeout(() => {
        if (this.isDestroyed || !this.showFaceCamera || !this.webcamVideo || !this.webcamVideo.nativeElement) {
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
    if (this.faceDetectionInterval) {
      clearInterval(this.faceDetectionInterval);
      this.faceDetectionInterval = null;
    }
  }

  closeFaceCamera() {
    this.stopCamera();
    this.showFaceCamera = false;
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
            this.faceStatusMessage = 'Face detected! Click "Save Face Photo".';
            this.faceDescriptor = Array.from(detection.descriptor);
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = video.videoWidth;
            tempCanvas.height = video.videoHeight;
            tempCanvas.getContext('2d')?.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
            this.faceImageBase64 = tempCanvas.toDataURL('image/jpeg', 0.85);
            faceapi.draw.drawDetections(canvas, faceapi.resizeResults(detection, displaySize));
          } else {
            this.faceDetected = false;
            this.faceDescriptor = null;
            this.faceImageBase64 = null;
            this.faceStatusMessage = 'No face detected. Align your face to camera.';
          }
        } catch (err) {
          console.error('Face detection frame error:', err);
        } finally {
          isDetecting = false;
        }
      }, 300);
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

  saveFace() {
    if (!this.faceDescriptor || !this.faceImageBase64) return;
    this.savingFace = true;
    const data = { face_descriptor: this.faceDescriptor, face_image: this.faceImageBase64 };
    this.web.updateFace(data).subscribe((response: any) => {
      const res = response;
      this.savingFace = false;
      if (res.status) {
        this.faceImage = res.face_image;
        this.closeFaceCamera();
        this.toaster.title = 'Success';
        this.toaster.message = 'Face photo saved! It now shows on your profile.';
        this.toaster.sIcon = true;
        this.toaster.isRed = false;
        this.toaster.showToaster();
      } else {
        this.toaster.title = 'Error';
        this.toaster.message = res.message;
        this.toaster.sIcon = false;
        this.toaster.isRed = true;
        this.toaster.showToaster();
      }
    }, () => {
      this.savingFace = false;
      this.toaster.title = 'Error';
      this.toaster.message = 'Failed to save face. Try again.';
      this.toaster.sIcon = false;
      this.toaster.isRed = true;
      this.toaster.showToaster();
    });
  }

  protected readonly length = length;
}
