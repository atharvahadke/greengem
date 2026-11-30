import type { AppSettings, FastingSession, Student } from '../types';
import { buildDeviceSnapshot, calculateFastingSavings } from './calculations';

/**
 * Deterministic in-memory preview dataset for exploring UI, analytics, and workflows
 * before GitHub environment variables are connected. Never stored in browser storage.
 */
export function buildPreviewSandboxData(): {
  students: Student[];
  sessions: FastingSession[];
  settings: AppSettings;
} {
  const settings: AppSettings = {
    electricityRate: 5,
    currency: 'INR',
    defaultBatteryVoltage: 3.85,
    chargingEfficiency: 0.85,
    timezone: 'Asia/Kolkata',
    calculationVersion: 1,
  };

  const students: Student[] = [
    {
      id: 'student-001',
      name: 'Atharva Deshmukh',
      phoneManufacturer: 'Nothing',
      phoneModel: 'Nothing Phone (2)',
      batteryCapacityMah: 4700,
      batteryVoltage: 3.85,
      chargerWattage: 45,
      fullChargeTimeMinutes: 55,
      normalBatteryRuntimeHours: 10.5,
      switchedOffRuntimeHours: 240,
      avatarInitials: 'AD',
      createdAt: '2026-11-01T09:00:00+05:30',
    },
    {
      id: 'student-002',
      name: 'Diya Nair',
      phoneManufacturer: 'Google',
      phoneModel: 'Pixel 8',
      batteryCapacityMah: 4575,
      batteryVoltage: 3.85,
      chargerWattage: 27,
      fullChargeTimeMinutes: 75,
      normalBatteryRuntimeHours: 11,
      avatarInitials: 'DN',
      createdAt: '2026-11-01T09:30:00+05:30',
    },
    {
      id: 'student-003',
      name: 'Kabir Sharma',
      phoneManufacturer: 'OnePlus',
      phoneModel: 'OnePlus 12R',
      batteryCapacityMah: 5500,
      batteryVoltage: 3.87,
      chargerWattage: 100,
      fullChargeTimeMinutes: 30,
      normalBatteryRuntimeHours: 12,
      avatarInitials: 'KS',
      createdAt: '2026-11-02T11:15:00+05:30',
    },
    {
      id: 'student-004',
      name: 'Meera Iyer',
      phoneManufacturer: 'Samsung',
      phoneModel: 'Galaxy S24',
      batteryCapacityMah: 4000,
      batteryVoltage: 3.88,
      chargerWattage: 25,
      fullChargeTimeMinutes: 68,
      normalBatteryRuntimeHours: 9.5,
      avatarInitials: 'MI',
      createdAt: '2026-11-03T14:00:00+05:30',
    },
    {
      id: 'student-005',
      name: 'Rohan Joshi',
      phoneManufacturer: 'Xiaomi',
      phoneModel: 'Redmi Note 13 Pro',
      batteryCapacityMah: 5100,
      batteryVoltage: 3.85,
      chargerWattage: 67,
      fullChargeTimeMinutes: 44,
      normalBatteryRuntimeHours: 11.5,
      avatarInitials: 'RJ',
      createdAt: '2026-11-04T16:20:00+05:30',
    },
  ];

  const rawSessions: Array<{
    id: string;
    studentId: string;
    startTime: string;
    endTime: string;
    notes: string;
  }> = [
    {
      id: 'session-001',
      studentId: 'student-001',
      startTime: '2026-11-12T14:00:00+05:30',
      endTime: '2026-11-12T17:30:00+05:30',
      notes: 'Afternoon electronics lab & library study',
    },
    {
      id: 'session-002',
      studentId: 'student-002',
      startTime: '2026-11-14T22:30:00+05:30',
      endTime: '2026-11-15T06:30:00+05:30',
      notes: 'Overnight deep rest mobile fast',
    },
    {
      id: 'session-003',
      studentId: 'student-003',
      startTime: '2026-11-16T09:00:00+05:30',
      endTime: '2026-11-16T13:00:00+05:30',
      notes: 'Morning lectures without smartphone',
    },
    {
      id: 'session-004',
      studentId: 'student-004',
      startTime: '2026-11-18T18:00:00+05:30',
      endTime: '2026-11-18T21:15:00+05:30',
      notes: 'Evening reading & campus walk',
    },
    {
      id: 'session-005',
      studentId: 'student-005',
      startTime: '2026-11-20T23:00:00+05:30',
      endTime: '2026-11-21T07:00:00+05:30',
      notes: 'Overnight power-off challenge',
    },
    {
      id: 'session-006',
      studentId: 'student-001',
      startTime: '2026-11-22T10:00:00+05:30',
      endTime: '2026-11-22T16:00:00+05:30',
      notes: 'Sunday digital detox workshop',
    },
    {
      id: 'session-007',
      studentId: 'student-002',
      startTime: '2026-11-24T13:30:00+05:30',
      endTime: '2026-11-24T17:00:00+05:30',
      notes: 'Exam preparation sprint',
    },
    {
      id: 'session-008',
      studentId: 'student-003',
      startTime: '2026-11-25T22:00:00+05:30',
      endTime: '2026-11-26T06:45:00+05:30',
      notes: 'Overnight sleep fast',
    },
    {
      id: 'session-009',
      studentId: 'student-004',
      startTime: '2026-11-27T09:15:00+05:30',
      endTime: '2026-11-27T12:45:00+05:30',
      notes: 'Green Club seminar & field audit',
    },
    {
      id: 'session-010',
      studentId: 'student-001',
      startTime: '2026-11-28T22:15:00+05:30',
      endTime: '2026-11-29T06:30:00+05:30',
      notes: 'Overnight standby zero-drain test',
    },
    {
      id: 'session-011',
      studentId: 'student-005',
      startTime: '2026-11-29T14:00:00+05:30',
      endTime: '2026-11-29T18:30:00+05:30',
      notes: 'Campus sustainability drive',
    },
    {
      id: 'session-012',
      studentId: 'student-001',
      startTime: '2026-11-30T08:30:00+05:30',
      endTime: '2026-11-30T11:45:00+05:30',
      notes: 'Morning studio & Green Club sync',
    },
    {
      id: 'session-013',
      studentId: 'student-002',
      startTime: '2026-11-30T09:00:00+05:30',
      endTime: '2026-11-30T11:30:00+05:30',
      notes: 'Morning lab session',
    },
  ];

  const sessions: FastingSession[] = rawSessions.map((item) => {
    const student = students.find((s) => s.id === item.studentId)!;
    const durationMinutes = Math.round(
      (Date.parse(item.endTime) - Date.parse(item.startTime)) / 60_000
    );
    const snapshot = buildDeviceSnapshot(student, settings);
    const calc = calculateFastingSavings({
      durationMinutes,
      device: snapshot,
      electricityRate: settings.electricityRate,
    });
    return {
      id: item.id,
      studentId: item.studentId,
      startTime: item.startTime,
      endTime: item.endTime,
      durationMinutes,
      batteryEnergyConservedWh: calc.batteryEnergyConservedWh,
      chargingTimeAvoidedMinutes: calc.chargingTimeAvoidedMinutes,
      electricitySavedWh: calc.electricitySavedWh,
      electricitySavedKwh: calc.electricitySavedKwh,
      moneySavedINR: calc.moneySavedINR,
      electricityRate: settings.electricityRate,
      calculationVersion: settings.calculationVersion,
      deviceSnapshot: snapshot,
      notes: item.notes,
      createdAt: item.endTime,
    };
  });

  return { students, sessions, settings };
}
