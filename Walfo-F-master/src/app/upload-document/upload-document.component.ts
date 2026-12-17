import { Component, OnDestroy, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { WebService } from '../web.service';
import { ToasterComponent } from '../toaster/toaster.component';

export interface FilePreviewMeta {
  name: string;
  sizeLabel: string;
  ext: string;
  isImage: boolean;
}

@Component({
  selector: 'app-upload-document',
  standalone: false,
  templateUrl: './upload-document.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './upload-document.component.css'
})
export class UploadDocumentComponent implements OnDestroy {
  public uploadForm: FormGroup | any;
  file: any;
  loader = false;
  isDragging = false;
  fileError = '';
  fileMeta: FilePreviewMeta | null = null;
  previewUrl: string | null = null;

  readonly MAX_FILE_BYTES = 10 * 1024 * 1024;
  readonly ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

  @ViewChild('Toaster') toaster: ToasterComponent | any;

  constructor(private web: WebService) {
    this.uploadForm = new FormGroup({
      title: new FormControl('', [Validators.required]),
      document: new FormControl('', [Validators.required]),
    });
  }

  ngOnDestroy() {
    this.revokePreviewUrl();
  }

  createDocument() {
    if (this.uploadForm.valid && this.file) {
      this.loader = true;
      const data = new FormData();
      data.append('document', this.file);
      data.append('title', (this.uploadForm.value.title || '').trim());
      this.web.uploadDocument(data).subscribe({
        next: (response: any) => {
          const res = JSON.parse(JSON.stringify(response));
          this.loader = false;
          if (res.status) {
            this.uploadForm.reset();
            this.clearFile();
            this.toaster.title = 'Success';
            this.toaster.isRed = false;
            this.toaster.sIcon = true;
            this.toaster.message = res.message;
            this.toaster.showToaster();
          } else {
            this.toaster.title = 'Error';
            this.toaster.isRed = true;
            this.toaster.sIcon = false;
            this.toaster.message = typeof res.message === 'string'
              ? res.message
              : this.extractErrorMessage({ error: res });
            this.toaster.showToaster();
          }
        },
        error: (error: any) => {
          this.loader = false;
          this.toaster.title = 'Error';
          this.toaster.isRed = true;
          this.toaster.sIcon = false;
          this.toaster.message = this.extractErrorMessage(error);
          this.toaster.showToaster();
        }
      });
    } else {
      this.uploadForm.markAllAsTouched();
    }
  }

  getFile(event: any) {
    const selected = event?.target?.files?.[0];
    if (selected) {
      this.setSelectedFile(selected);
    }
    if (event?.target) {
      event.target.value = '';
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) {
      this.setSelectedFile(dropped);
    }
  }

  setSelectedFile(file: File | null | undefined) {
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedMime = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    const validType = this.ALLOWED_EXTS.includes(ext) || allowedMime.includes(file.type);

    if (!validType) {
      this.clearFile();
      this.fileError = 'Unsupported file format. Allowed: PDF, JPG, JPEG, PNG, WEBP.';
      this.uploadForm.get('document')?.markAsTouched();
      this.showValidationToast(this.fileError);
      return;
    }

    if (file.size > this.MAX_FILE_BYTES) {
      this.clearFile();
      this.fileError = 'File exceeds 10 MB limit. Please choose a smaller file.';
      this.uploadForm.get('document')?.markAsTouched();
      this.showValidationToast(this.fileError);
      return;
    }

    this.fileError = '';
    this.revokePreviewUrl();
    this.file = file;
    this.uploadForm.patchValue({ document: file.name });
    this.uploadForm.get('document')?.markAsTouched();

    const currentTitle = (this.uploadForm.get('title')?.value || '').trim();
    if (!currentTitle) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (baseName) {
        this.uploadForm.patchValue({ title: baseName });
      }
    }

    const isImg = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) || file.type.startsWith('image/');
    if (isImg && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      this.previewUrl = URL.createObjectURL(file);
    }

    this.fileMeta = {
      name: file.name,
      sizeLabel: this.formatFileSize(file.size),
      ext: ext ? ext.toUpperCase() : 'FILE',
      isImage: isImg
    };
  }

  clearFile() {
    this.revokePreviewUrl();
    this.file = null;
    this.fileMeta = null;
    this.fileError = '';
    this.uploadForm.patchValue({ document: '' });
  }

  private revokePreviewUrl() {
    if (this.previewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
  }

  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  private extractErrorMessage(error: any): string {
    const payload = error?.error;
    if (typeof payload === 'string' && payload.trim()) {
      return payload;
    }
    if (payload && typeof payload === 'object') {
      if (typeof payload.message === 'string' && payload.message.trim()) {
        return payload.message;
      }
      if (typeof payload.detail === 'string' && payload.detail.trim()) {
        return payload.detail;
      }
      const parts: string[] = [];
      for (const [key, val] of Object.entries(payload)) {
        if (key === 'status' || key === 'status_code') continue;
        if (Array.isArray(val)) {
          parts.push(`${key}: ${val.map(v => String(v)).join(', ')}`);
        } else if (typeof val === 'string') {
          parts.push(`${key}: ${val}`);
        } else if (val !== null && val !== undefined) {
          parts.push(`${key}: ${JSON.stringify(val)}`);
        }
      }
      if (parts.length > 0) {
        return parts.join(' | ');
      }
    }
    return 'Upload failed. Please try again.';
  }

  private showValidationToast(message: string) {
    if (this.toaster && typeof this.toaster.showToaster === 'function') {
      this.toaster.title = 'Invalid File';
      this.toaster.isRed = true;
      this.toaster.sIcon = false;
      this.toaster.message = message;
      this.toaster.showToaster();
    }
  }
}
