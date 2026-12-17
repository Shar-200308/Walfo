import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DialogComponent } from './dialog.component';

describe('DialogComponent', () => {
  let component: DialogComponent;
  let fixture: ComponentFixture<DialogComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DialogComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DialogComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should detect image extensions including webp and strip query/hash', () => {
    expect(component.isImage('')).toBeFalse();
    expect(component.isImage('https://example.com/photo.webp?v=1#top')).toBeTrue();
    expect(component.isImage('https://example.com/doc.pdf?download=1')).toBeFalse();
  });

  it('should reset confirmingDelete when closeDialog is called', () => {
    component.showDialog = true;
    component.requestDelete();
    expect(component.confirmingDelete).toBeTrue();

    component.closeDialog();
    expect(component.showDialog).toBeFalse();
    expect(component.confirmingDelete).toBeFalse();
  });

  it('should use fl_attachment only for images and fetch PDFs directly', () => {
    component.dialogData = {
      document_url: 'https://res.cloudinary.com/demo/image/upload/v1/sample.png',
      document: 'sample.png'
    };
    component.downloadDocument();
    const imgReq = httpMock.expectOne('https://res.cloudinary.com/demo/image/upload/fl_attachment/v1/sample.png');
    imgReq.flush(new Blob(['img']));

    component.dialogData = {
      document_url: 'https://res.cloudinary.com/demo/raw/upload/v1/transcript.pdf',
      document: 'transcript.pdf'
    };
    component.downloadDocument();
    const pdfReq = httpMock.expectOne('https://res.cloudinary.com/demo/raw/upload/v1/transcript.pdf');
    pdfReq.flush(new Blob(['pdf']));
  });
});
