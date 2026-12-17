import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { WebService } from './web.service';

describe('WebService', () => {
  let service: WebService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(WebService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should URL-encode document id in deleteDocument()', () => {
    service.deleteDocument('a/b?c=1').subscribe();
    const req = httpMock.expectOne(`${service.serverIp}user/delete-document/a%2Fb%3Fc%3D1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ status: true });
  });
});
