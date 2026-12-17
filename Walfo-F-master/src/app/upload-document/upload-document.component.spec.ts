import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { throwError } from 'rxjs';

import { UploadDocumentComponent } from './upload-document.component';
import { WebService } from '../web.service';

describe('UploadDocumentComponent', () => {
  let component: UploadDocumentComponent;
  let fixture: ComponentFixture<UploadDocumentComponent>;
  let webSpy: jasmine.SpyObj<WebService>;

  beforeEach(async () => {
    webSpy = jasmine.createSpyObj('WebService', ['uploadDocument']);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [UploadDocumentComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WebService, useValue: webSpy }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(UploadDocumentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.toaster = { title: '', message: '', isRed: false, sIcon: true, showToaster: jasmine.createSpy('showToaster') };
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should accept valid files, auto-fill empty title, and clear cleanly', () => {
    const validFile = new File(['hello'], 'semester_4_marksheet.pdf', { type: 'application/pdf' });
    component.setSelectedFile(validFile);

    expect(component.file).toBe(validFile);
    expect(component.fileMeta?.ext).toBe('PDF');
    expect(component.fileMeta?.isImage).toBeFalse();
    expect(component.uploadForm.get('title').value).toBe('semester 4 marksheet');
    expect(component.uploadForm.valid).toBeTrue();

    component.clearFile();
    expect(component.file).toBeNull();
    expect(component.fileMeta).toBeNull();
    expect(component.uploadForm.get('document').value).toBe('');
  });

  it('should reject unsupported formats and oversized files', () => {
    const badFile = new File(['exe'], 'script.exe', { type: 'application/octet-stream' });
    component.setSelectedFile(badFile);
    expect(component.file).toBeNull();
    expect(component.fileError).toContain('Unsupported');

    const bigFile = new File([new Uint8Array(1)], 'large.pdf', { type: 'application/pdf' });
    Object.defineProperty(bigFile, 'size', { value: 11 * 1024 * 1024 });
    component.setSelectedFile(bigFile);
    expect(component.file).toBeNull();
    expect(component.fileError).toContain('10 MB');
  });

  it('should format object validation errors cleanly instead of [object Object]', () => {
    const validFile = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });
    component.setSelectedFile(validFile);
    component.uploadForm.patchValue({ title: 'Transcript' });

    webSpy.uploadDocument.and.returnValue(
      throwError(() => ({ error: { title: ['Already exists'] } }))
    );

    component.createDocument();

    expect(component.toaster.message).toBe('title: Already exists');
    expect(component.toaster.message).not.toContain('[object Object]');
  });
});
