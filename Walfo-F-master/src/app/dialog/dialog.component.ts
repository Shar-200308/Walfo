import { Component, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { WebService } from '../web.service';
import { ToasterComponent } from '../toaster/toaster.component';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-dialog',
  standalone: false,
  templateUrl: './dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dialog.component.css'
})
export class DialogComponent {
  showDialog = false;
  confirmingDelete = false;
  deleting = false;

  public dialogData: any;
  public parent_component: any;
  @ViewChild('Toaster') toaster: ToasterComponent | any;

  constructor(private web: WebService, private http: HttpClient) {
  }

  closeDialog() {
    this.showDialog = false;
    this.confirmingDelete = false;
    this.deleting = false;
  }

  requestDelete() {
    this.confirmingDelete = true;
  }

  cancelDelete() {
    this.confirmingDelete = false;
  }

  deleteDocument() {
    if (!this.dialogData) return;
    this.deleting = true;
    const doc = JSON.parse(JSON.stringify(this.dialogData));
    this.web.deleteDocument(doc.id).subscribe({
      next: (response) => {
        const res = JSON.parse(JSON.stringify(response));
        this.deleting = false;
        this.confirmingDelete = false;
        if (res.status) {
          this.toaster.title = 'Success';
          this.toaster.message = res.message;
          this.toaster.sIcon = true;
          this.toaster.isRed = false;
          this.toaster.showToaster();
          this.showDialog = false;
          if (this.parent_component && typeof this.parent_component.getData === 'function') {
            this.parent_component.getData();
          }
        } else {
          this.toaster.title = 'Error';
          this.toaster.message = res.message;
          this.toaster.sIcon = false;
          this.toaster.isRed = true;
          this.toaster.showToaster();
        }
      },
      error: (err) => {
        this.deleting = false;
        this.confirmingDelete = false;
        this.toaster.title = 'Error';
        this.toaster.message = err?.error?.message || 'Unable to delete document. Please try again.';
        this.toaster.sIcon = false;
        this.toaster.isRed = true;
        this.toaster.showToaster();
      }
    });
  }

  getURL() {
    return this.dialogData?.document_url || '';
  }

  isImage(fileUrl: string): boolean {
    if (!fileUrl) return false;
    const cleanUrl = fileUrl.split('?')[0].split('#')[0];
    const ext = cleanUrl.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '');
  }

  downloadDocument() {
    let fileUrl = this.getURL();
    if (!fileUrl) return;

    if (this.isImage(fileUrl)) {
      fileUrl = fileUrl.replace('/upload/', '/upload/fl_attachment/');
    }
    const fileName = this.dialogData?.document?.split('/').pop() || 'download';

    this.http.get(fileUrl, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      },
      error: () => {
        window.open(this.getURL(), '_blank', 'noopener,noreferrer');
      }
    });
  }
}
