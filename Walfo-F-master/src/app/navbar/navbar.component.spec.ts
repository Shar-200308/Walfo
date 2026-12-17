import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';

import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  let component: NavbarComponent;
  let fixture: ComponentFixture<NavbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterModule.forRoot([])],
      declarations: [NavbarComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should close mobile menu via closeMenu without toggling it open', () => {
    expect(component.showMenu).toBeFalse();
    component.closeMenu();
    expect(component.showMenu).toBeFalse();
    expect(component.isMenuOpen).toBeFalse();

    component.openMenu();
    expect(component.showMenu).toBeTrue();
    component.closeMenu();
    expect(component.showMenu).toBeFalse();
    expect(component.isMenuOpen).toBeFalse();
  });
});
