import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class UserDetailsService {

  constructor(private http: HttpClient) {}

  setToken(token: any) {
    if (typeof token === 'string' && token.trim() && token !== 'null' && token !== 'undefined') {
      localStorage.setItem('studentToken', token.trim());
    }
  }

  getToken() {
    return localStorage.getItem('studentToken');
  }

  removeToken() {
    localStorage.removeItem('studentToken');
    localStorage.removeItem('nickname');
    localStorage.removeItem('user_id');
  }

  isLoggedIn(): boolean {
    const token = localStorage.getItem('studentToken');
    return Boolean(token && token.trim() && token !== 'null' && token !== 'undefined');
  }

  validateToken(): Observable<any> {
    const token = localStorage.getItem('studentToken');
    const headers = new HttpHeaders({
      'Authorization': `Token ${token}`
    });
    return this.http.get(environment.apiUrl + 'user/validate-token', { headers });
  }
}
