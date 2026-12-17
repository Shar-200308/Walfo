import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WelcomePageComponent } from './welcome-page.component';

describe('WelcomePageComponent', () => {
  let component: WelcomePageComponent;
  let fixture: ComponentFixture<WelcomePageComponent>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      declarations: [WelcomePageComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(WelcomePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should safely parse both plain and JSON-encoded nicknames', () => {
    localStorage.setItem('nickname', 'Alex');
    component.ngOnInit();
    expect(component.nickName).toBe('Alex');

    localStorage.setItem('nickname', JSON.stringify('Sam'));
    component.ngOnInit();
    expect(component.nickName).toBe('Sam');
  });
});
