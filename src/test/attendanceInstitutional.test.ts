/**
 * Savantix (Aegis) - Institutional Attendance & Calendar Test Suite
 * @file attendanceInstitutional.test.ts
 *
 * Verifies universal privacy-purged default institutional profile, holidays,
 * vacations, exams, subjects, and localStorage persistence/rehydration.
 */

class MockLocalStorage {
  private store: Map<string, string> = new Map();
  getItem(key: string): string | null { return this.store.get(key) ?? null; }
  setItem(key: string, value: string): void { this.store.set(key, String(value)); }
  removeItem(key: string): void { this.store.delete(key); }
  clear(): void { this.store.clear(); }
  get length(): number { return this.store.size; }
  key(index: number): string | null { return Array.from(this.store.keys())[index] ?? null; }
}

if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MockLocalStorage(),
    writable: true,
    configurable: true
  });
}

import {
  DEFAULT_PROFILE,
  DEFAULT_ABSENCES,
  DEFAULT_HOLIDAYS,
  DEFAULT_VACATIONS,
  DEFAULT_EXAMS,
  DEFAULT_ON_DUTY,
  DEFAULT_SUBJECTS,
  INSTITUTIONAL_STORAGE_KEY,
  LEGACY_SUBJECTS_STORAGE_KEY,
  loadInstitutionalState,
  saveInstitutionalState
} from '../services/attendanceRegulatorService';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`Assertion failed [${message}]: Expected "${expected}", but got "${actual}"`);
  }
}

export async function runAttendanceInstitutionalTests(): Promise<void> {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: Institutional Attendance & Calendar Tests');
  console.log('===============================================================\n');

  let passed = 0;
  let total = 0;

  function test(name: string, fn: () => void) {
    total++;
    try {
      fn();
      console.log(`  PASS ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  FAIL ${name}`);
      console.error(`    ${err.message}`);
      throw err;
    }
  }

  test('Institutional Profile: uses clean privacy-purged universal defaults', () => {
    assertEqual(DEFAULT_PROFILE.schoolName, 'Your Institution', 'Default school name');
    assertEqual(DEFAULT_PROFILE.board, 'Secondary / Higher Secondary / University', 'Default board');
    assertEqual(DEFAULT_PROFILE.stream, 'General Academic Track', 'Default stream');
    assertEqual(DEFAULT_PROFILE.sessionStart, '2026-04-01', 'Session start');
    assertEqual(DEFAULT_PROFILE.lockDate, '2026-12-31', 'Lock date');
    assertEqual(DEFAULT_PROFILE.totalWorkingDays, 140, 'Default total working days');
    assertEqual(DEFAULT_PROFILE.workingDaysHeld, 0, 'Fresh working days held');
    assertEqual(DEFAULT_PROFILE.presentDays, 0, 'Fresh present days');
    assertEqual(DEFAULT_PROFILE.absentDays, 0, 'Fresh absent days');
  });

  test('Privacy Defaults: starts with empty personal absences and on-duty records', () => {
    assert(Array.isArray(DEFAULT_ABSENCES), 'DEFAULT_ABSENCES must be an array');
    assertEqual(DEFAULT_ABSENCES.length, 0, 'No hardcoded personal absences');
    assert(Array.isArray(DEFAULT_ON_DUTY), 'DEFAULT_ON_DUTY must be an array');
    assertEqual(DEFAULT_ON_DUTY.length, 0, 'No hardcoded personal on-duty records');
  });

  test('Default Calendar: includes universal holidays, vacations, and exam milestones', () => {
    assertEqual(DEFAULT_HOLIDAYS.length, 5, 'Default public holidays');
    assert(DEFAULT_HOLIDAYS.some(h => h.date === '2026-05-01'), 'May Day holiday present');
    assertEqual(DEFAULT_VACATIONS.length, 2, 'Default vacation windows');
    assertEqual(DEFAULT_EXAMS.length, 2, 'Default exam milestones');
  });

  test('Default Subjects: includes 5 core subjects with practical flags', () => {
    assertEqual(DEFAULT_SUBJECTS.length, 5, 'Five universal default subjects');
    const physics = DEFAULT_SUBJECTS.find(s => s.name === 'Physics');
    const math = DEFAULT_SUBJECTS.find(s => s.name === 'Mathematics');
    assert(!!physics && physics.isPracticalSubject === true, 'Physics is practical');
    assert(!!math && math.isPracticalSubject === false, 'Mathematics is theoretical');
  });

  test('Persistence & Hydration: saves and reloads institutional state without corruption', () => {
    localStorage.clear();
    const testEmail = 'student@example.com';
    const initialState = loadInstitutionalState(testEmail);
    assertEqual(initialState.profile.schoolName, 'Your Institution', 'Initial state load fallback');

    const modifiedState = {
      ...initialState,
      absences: [
        { id: 'abs_test_1', date: '2026-08-10', dayOfWeek: 'Monday', reason: 'Medical leave', category: 'medical' as const, isPracticalDay: false }
      ],
      profile: {
        ...initialState.profile,
        presentDays: 49,
        absentDays: 1,
        workingDaysHeld: 50
      }
    };
    saveInstitutionalState(modifiedState, testEmail);

    assert(localStorage.getItem(INSTITUTIONAL_STORAGE_KEY) !== null, 'Institutional storage key set');
    assert(localStorage.getItem(LEGACY_SUBJECTS_STORAGE_KEY) !== null, 'Legacy subjects key maintained');

    const rehydrated = loadInstitutionalState(testEmail);
    assertEqual(rehydrated.profile.presentDays, 49, 'Rehydrated present days');
    assertEqual(rehydrated.profile.workingDaysHeld, 50, 'Rehydrated working days held');
    assertEqual(rehydrated.profile.absentDays, 1, 'Rehydrated absent days');
    assertEqual(rehydrated.holidays.length, 5, 'Holidays preserved');
    assertEqual(rehydrated.vacations.length, 2, 'Vacations preserved');
    assertEqual(rehydrated.exams.length, 2, 'Exams preserved');
  });

  console.log(`\nINSTITUTIONAL ATTENDANCE TESTS COMPLETE: ${passed}/${total} PASSED\n`);
}

if (typeof process !== 'undefined' && process.argv[1]?.includes('attendanceInstitutional.test')) {
  runAttendanceInstitutionalTests().catch(err => {
    console.error('Test execution failed:', err);
    process.exit(1);
  });
}
