import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { of } from 'rxjs';

import { DashboardComponent } from './dashboard.component';
import { WebService } from '../web.service';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterModule.forRoot([])],
      declarations: [DashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: WebService,
          useValue: {
            getDocuments: () => of({
              status: true,
              data: [
                { id: 1, title: 'ID Card', document_url: 'https://example.com/id.png' },
                { id: 2, title: 'Transcript', document_url: 'https://example.com/transcript.pdf' }
              ]
            }),
            validateToken: () => of({ status: false }),
            serverIp: ''
          }
        }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and finish loading', () => {
    expect(component).toBeTruthy();
    expect(component.isLoading).toBeFalse();
    expect(component.allDocuments.length).toBe(2);
  });

  it('should filter documents by type and search term', () => {
    component.setFilter('image');
    expect(component.documentsData.length).toBe(1);
    expect(component.documentsData[0].title).toBe('ID Card');

    component.setFilter('pdf');
    expect(component.documentsData.length).toBe(1);
    expect(component.documentsData[0].title).toBe('Transcript');

    component.searchTerm = 'nonexistent';
    component.filterDocuments();
    expect(component.documentsData.length).toBe(0);
    expect(component.noData).toBeTrue();

    component.clearSearchAndFilter();
    expect(component.activeFilter).toBe('all');
    expect(component.documentsData.length).toBe(2);
  });

  it('should compute totalPages and clamp goToPage bounds', () => {
    component.totalDocuments = 45;
    expect(component.totalPages).toBe(3);

    const getDataSpy = spyOn(component, 'getData');
    component.goToPage(0);
    component.goToPage(4);
    component.goToPage(1);
    expect(getDataSpy).not.toHaveBeenCalled();

    component.goToPage(2);
    expect(getDataSpy).toHaveBeenCalledWith(2);
  });
});
