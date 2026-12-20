import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';

import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterModule.forRoot([])],
      declarations: [HomeComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    expect(component.slides.length).toBe(3);
    expect(component.currentSlide).toBe(0);
  });

  it('should advance, wrap, and select slides manually', () => {
    component.nextSlide();
    expect(component.currentSlide).toBe(1);

    component.nextSlide();
    expect(component.currentSlide).toBe(2);

    component.nextSlide();
    expect(component.currentSlide).toBe(0);

    component.prevSlide();
    expect(component.currentSlide).toBe(2);

    component.goToSlide(1);
    expect(component.currentSlide).toBe(1);
  });
});
