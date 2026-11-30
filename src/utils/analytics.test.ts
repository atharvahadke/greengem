import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCalendarHeatmap,
  computeDailySeries,
  computeDashboardSummary,
  computeStudentAggregates,
  filterSessionsByRange,
  rankStudents,
} from './analytics';
import type { FastingSession, Student } from '../types';

const students: Student[] = [
  {
    id: 's1',
    name: 'Atharva',
    phoneModel: 'Nothing Phone (2)',
    batteryCapacityMah: 4700,
    batteryVoltage: 3.85,
    chargerWattage: 45,
    fullChargeTimeMinutes: 55,
    normalBatteryRuntimeHours: 10,
    createdAt: '2026-11-01T10:00:00+05:30',
  },
  {
    id: 's2',
    name: 'Meera',
    phoneModel: 'Galaxy S24',
    batteryCapacityMah: 4000,
    batteryVoltage: 3.85,
    chargerWattage: 25,
    fullChargeTimeMinutes: 70,
    normalBatteryRuntimeHours: 9,
    createdAt: '2026-11-02T10:00:00+05:30',
  },
];

const snapshot1 = {
  batteryCapacityMah: 4700,
  batteryVoltage: 3.85,
  chargerWattage: 45,
  fullChargeTimeMinutes: 55,
  normalBatteryRuntimeHours: 10,
  chargingEfficiency: 0.85,
};

const sessions: FastingSession[] = [
  {
    id: 'sess-1',
    studentId: 's1',
    startTime: '2026-11-30T09:00:00+05:30',
    endTime: '2026-11-30T12:00:00+05:30',
    durationMinutes: 180,
    electricitySavedWh: 6.386,
    electricitySavedKwh: 0.006386,
    moneySavedINR: 0.03193,
    electricityRate: 5,
    calculationVersion: 1,
    deviceSnapshot: snapshot1,
    notes: 'Morning lecture block',
  },
  {
    id: 'sess-2',
    studentId: 's2',
    startTime: '2026-11-28T20:00:00+05:30',
    endTime: '2026-11-28T22:00:00+05:30',
    durationMinutes: 120,
    electricitySavedWh: 4.026,
    electricitySavedKwh: 0.004026,
    moneySavedINR: 0.02013,
    electricityRate: 5,
    calculationVersion: 1,
    deviceSnapshot: snapshot1,
    notes: 'Study block',
  },
  {
    id: 'sess-3',
    studentId: 's1',
    startTime: '2026-10-15T14:00:00+05:30',
    endTime: '2026-10-15T18:00:00+05:30',
    durationMinutes: 240,
    electricitySavedWh: 8.515,
    electricitySavedKwh: 0.008515,
    moneySavedINR: 0.042575,
    electricityRate: 5,
    calculationVersion: 1,
    deviceSnapshot: snapshot1,
    notes: 'Lab afternoon',
  },
];

test('time-range filtering slices Today, 7d, Month, and All cleanly', () => {
  const now = new Date('2026-11-30T15:00:00+05:30');
  assert.equal(filterSessionsByRange(sessions, 'today', { now }).length, 1);
  assert.equal(filterSessionsByRange(sessions, '7d', { now }).length, 2);
  assert.equal(filterSessionsByRange(sessions, 'month', { now }).length, 2);
  assert.equal(filterSessionsByRange(sessions, 'all', { now }).length, 3);
});

test('dashboard summary and leaderboard rankings aggregate accurately', () => {
  const now = new Date('2026-11-30T15:00:00+05:30');
  const summary = computeDashboardSummary(students, sessions, sessions, 'Asia/Kolkata', now);

  assert.equal(summary.totalStudents, 2);
  assert.equal(summary.totalSessions, 3);
  assert.equal(summary.totalMinutes, 540);
  assert.equal(summary.todayMinutes, 180);
  assert.equal(summary.mostActiveStudent?.student.id, 's1');

  const aggs = computeStudentAggregates(students, sessions);
  const byHours = rankStudents(aggs, 'hours');
  assert.equal(byHours[0].student.id, 's1');
  assert.ok(Math.abs(byHours[0].contributionPct - (420 / 540) * 100) < 1e-6);

  const daily = computeDailySeries(sessions);
  assert.equal(daily.length, 3);
  assert.ok(daily[2].cumulativeWh > daily[0].cumulativeWh);

  const heatmap = computeCalendarHeatmap(sessions, 30, 'Asia/Kolkata', now);
  assert.equal(heatmap.length, 30);
});
