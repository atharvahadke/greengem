import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeviceSnapshot,
  calculateFastingSavings,
  formatCurrencyINR,
  formatDuration,
  validateSessionInput,
  validateStudentInput,
} from './calculations';
import type { AppSettings, FastingSession, Student } from '../types';

const sampleSettings: AppSettings = {
  electricityRate: 5,
  currency: 'INR',
  defaultBatteryVoltage: 3.85,
  chargingEfficiency: 0.85,
  timezone: 'Asia/Kolkata',
  calculationVersion: 1,
};

const sampleStudent: Student = {
  id: 'student-001',
  name: 'Atharva Kulkarni',
  phoneModel: 'Example Phone 5000',
  batteryCapacityMah: 5000,
  batteryVoltage: 3.85,
  chargerWattage: 33,
  fullChargeTimeMinutes: 60,
  normalBatteryRuntimeHours: 10,
  createdAt: '2026-11-30T10:00:00+05:30',
};

test('8-step energy and financial calculation matches reference formula precision', () => {
  const snapshot = buildDeviceSnapshot(sampleStudent, sampleSettings);
  const res = calculateFastingSavings({
    durationMinutes: 180,
    device: snapshot,
    electricityRate: sampleSettings.electricityRate,
  });

  assert.ok(Math.abs(res.batteryEnergyWh - 19.25) < 1e-9);
  assert.ok(Math.abs(res.electricitySavedWh - 6.794117647) < 1e-6);
  assert.ok(Math.abs(res.electricitySavedKwh - 0.006794117647) < 1e-9);
  assert.ok(Math.abs(res.moneySavedINR - 0.0339705882) < 1e-8);
  assert.ok(Math.abs(res.chargingTimeAvoidedHours - 0.3) < 1e-6);
  assert.equal(res.assumedNegligibleSwitchedOff, true);
  assert.equal(res.chargerValidationWarning, null);
});

test('switchedOffRuntimeHours reduces net conserved energy accurately', () => {
  const resWithSwitchedOff = calculateFastingSavings({
    durationMinutes: 180,
    device: {
      batteryCapacityMah: 5000,
      batteryVoltage: 3.85,
      chargerWattage: 33,
      fullChargeTimeMinutes: 60,
      normalBatteryRuntimeHours: 10,
      switchedOffRuntimeHours: 100,
      chargingEfficiency: 0.85,
    },
    electricityRate: 5,
  });

  // Net consumption = 1.925 - 0.1925 = 1.7325 W -> * 3h = 5.1975 Wh -> /0.85 = 6.11470588 Wh
  assert.ok(Math.abs(resWithSwitchedOff.electricitySavedWh - 6.11470588) < 1e-6);
  assert.equal(resWithSwitchedOff.assumedNegligibleSwitchedOff, false);
});

test('rejects invalid duration or device parameters', () => {
  assert.throws(() =>
    calculateFastingSavings({
      durationMinutes: 0,
      device: buildDeviceSnapshot(sampleStudent, sampleSettings),
      electricityRate: 5,
    })
  );
  assert.throws(() =>
    calculateFastingSavings({
      durationMinutes: 60,
      device: {
        ...buildDeviceSnapshot(sampleStudent, sampleSettings),
        chargingEfficiency: 1.5,
      },
      electricityRate: 5,
    })
  );
});

test('validates session input including overnight, future rejection, and overlap prevention', () => {
  const nowMs = Date.parse('2026-11-30T18:00:00+05:30');
  const existing: FastingSession[] = [
    {
      id: 'session-001',
      studentId: 'student-001',
      startTime: '2026-11-29T22:00:00+05:30',
      endTime: '2026-11-30T06:00:00+05:30', // Overnight 8h session
      durationMinutes: 480,
      electricitySavedWh: 18.117647,
      electricitySavedKwh: 0.018117647,
      moneySavedINR: 0.090588235,
      electricityRate: 5,
      calculationVersion: 1,
      deviceSnapshot: buildDeviceSnapshot(sampleStudent, sampleSettings),
      notes: 'Overnight sleep fast',
    },
  ];

  // Valid daytime session
  const valid = validateSessionInput(
    {
      id: 'session-002',
      studentId: 'student-001',
      startTime: '2026-11-30T14:00:00+05:30',
      endTime: '2026-11-30T17:00:00+05:30',
    },
    existing,
    { nowMs }
  );
  assert.equal(valid.error, null);
  assert.equal(valid.durationMinutes, 180);

  // Overlapping session
  const overlapping = validateSessionInput(
    {
      id: 'session-003',
      studentId: 'student-001',
      startTime: '2026-11-30T05:00:00+05:30',
      endTime: '2026-11-30T07:00:00+05:30',
    },
    existing,
    { nowMs }
  );
  assert.ok(overlapping.error && overlapping.error.includes('overlaps'));

  // Future end time rejected
  const future = validateSessionInput(
    {
      id: 'session-004',
      studentId: 'student-001',
      startTime: '2026-11-30T17:00:00+05:30',
      endTime: '2026-11-30T20:00:00+05:30',
    },
    existing,
    { nowMs }
  );
  assert.ok(future.error && future.error.includes('future'));

  // Editing same session ID ignores self overlap
  const editSelf = validateSessionInput(
    {
      id: 'session-001',
      studentId: 'student-001',
      startTime: '2026-11-29T22:30:00+05:30',
      endTime: '2026-11-30T06:00:00+05:30',
    },
    existing,
    { ignoreSessionId: 'session-001', nowMs }
  );
  assert.equal(editSelf.error, null);
  assert.equal(editSelf.durationMinutes, 450);
});

test('validates student registration bounds and formatting helpers', () => {
  assert.equal(
    validateStudentInput({
      name: 'Diya Nair',
      phoneModel: 'Pixel 8',
      batteryCapacityMah: 4575,
      batteryVoltage: 3.85,
      chargerWattage: 27,
      fullChargeTimeMinutes: 75,
      normalBatteryRuntimeHours: 11,
    }),
    null
  );

  assert.ok(
    validateStudentInput({
      name: 'A',
      phoneModel: 'Pixel 8',
      batteryCapacityMah: 4575,
      batteryVoltage: 3.85,
      chargerWattage: 27,
      fullChargeTimeMinutes: 75,
      normalBatteryRuntimeHours: 11,
    }) !== null
  );

  assert.equal(formatCurrencyINR(0.03397059), '₹0.033971');
  assert.equal(formatDuration(185), '3h 5m');
});
