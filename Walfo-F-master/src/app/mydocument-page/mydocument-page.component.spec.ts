import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { of } from 'rxjs';

import { MydocumentPageComponent } from './mydocument-page.component';
import { WebService } from '../web.service';

describe('MydocumentPageComponent', () => {
  let component: MydocumentPageComponent;
  let fixture: ComponentFixture<MydocumentPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterModule.forRoot([])],
      declarations: [MydocumentPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: WebService,
          useValue: {
            getDocuments: () => of({
              status: true,
              data: [
                { id: 1, title: 'Degree Scan', document_url: 'https://example.com/degree.webp' },
                { id: 2, title: 'Resume', document_url: 'https://example.com/resume.pdf' }
              ]
            }),
            serverIp: ''
          }
        }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MydocumentPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and finish loading', () => {
    expect(component).toBeTruthy();
    expect(component.isLoading).toBeFalse();
    expect(component.documentsData.length).toBe(2);
  });

  it('should detect image extensions including webp and strip query/hash', () => {
    expect(component.isImage('')).toBeFalse();
    expect(component.isImage('https://example.com/scan.webp?token=abc#page')).toBeTrue();
    expect(component.isImage('https://example.com/transcript.pdf?token=abc')).toBeFalse();
  });

  it('should filter documents by type and search query', () => {
    component.setFilter('pdf');
    expect(component.documentsData.length).toBe(1);
    expect(component.documentsData[0].title).toBe('Resume');

    component.clearSearchAndFilter();
    expect(component.documentsData.length).toBe(2);
  });
});
