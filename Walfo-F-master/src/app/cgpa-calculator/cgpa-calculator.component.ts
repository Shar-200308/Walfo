import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-cgpa-calculator',
  standalone: false,
  templateUrl: './cgpa-calculator.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cgpa-calculator.component.css'
})
export class CgpaCalculatorComponent {
  subjects: { name: string; marks: number | null }[] = [
    { name: '', marks: null }
  ];
  cgpa: number | null = null;

  addSubject() {
    this.subjects.push({ name: '', marks: null });
  }

  removeSubject(index: number) {
    this.subjects.splice(index, 1);
    this.calculateCGPA();
  }

  getGradePoint(marks: number): number {
    const clamped = Math.max(0, Math.min(100, Number(marks)));
    if (clamped >= 90) return 10;
    if (clamped >= 80) return 9;
    if (clamped >= 70) return 8;
    if (clamped >= 60) return 7;
    if (clamped >= 50) return 6;
    if (clamped >= 45) return 5;
    if (clamped >= 40) return 4;
    return 0;
  }

  calculateCGPA() {
    let totalPoints = 0;
    let count = 0;

    for (const sub of this.subjects) {
      const raw = sub.marks as unknown;
      if (raw !== null && raw !== undefined && String(raw).trim() !== '' && !Number.isNaN(Number(raw))) {
        totalPoints += this.getGradePoint(Number(raw));
        count++;
      }
    }

    this.cgpa = count > 0 ? totalPoints / count : null;
  }
}
