import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';

import { CgpaCalculatorComponent } from './cgpa-calculator.component';

describe('CgpaCalculatorComponent', () => {
  let component: CgpaCalculatorComponent;
  let fixture: ComponentFixture<CgpaCalculatorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CgpaCalculatorComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CgpaCalculatorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create seeded with one blank subject row', () => {
    expect(component).toBeTruthy();
    expect(component.subjects.length).toBe(1);
    expect(component.subjects[0]).toEqual({ name: '', marks: null });
  });

  it('should compute grade points, clamp bounds, and ignore blank string marks', () => {
    expect(component.getGradePoint(-15)).toBe(0);
    expect(component.getGradePoint(130)).toBe(10);

    component.subjects = [
      { name: 'Math', marks: 92 },
      { name: 'Empty', marks: '' as unknown as null },
      { name: 'Physics', marks: 81 }
    ];
    component.calculateCGPA();
    expect(component.cgpa).toBe(9.5);
  });
});
