import type { FastingSession, Student, TimeRangeKey } from '../types';

export interface DashboardSummary {
  totalStudents: number;
  totalMinutes: number;
  totalHours: number;
  totalSessions: number;
  totalWh: number;
  totalKwh: number;
  totalMoneyINR: number;
  averageMinutesPerStudent: number;
  todayMinutes: number;
  todayHours: number;
  mostActiveStudent: {
    student: Student;
    totalMinutes: number;
    sessionsCount: number;
  } | null;
}

export interface StudentAggregate {
  student: Student;
  totalMinutes: number;
  totalHours: number;
  sessionsCount: number;
  totalWh: number;
  totalKwh: number;
  totalMoneyINR: number;
  longestSessionMinutes: number;
  contributionPct: number;
  averageSessionMinutes: number;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  label: string;
  hours: number;
  sessions: number;
  wh: number;
  kwh: number;
  moneyINR: number;
  cumulativeWh: number;
  cumulativeKwh: number;
  cumulativeINR: number;
}

export interface PeriodPoint {
  period: string;
  hours: number;
  sessions: number;
  wh: number;
  moneyINR: number;
}

export interface HeatmapCell {
  date: string;
  hours: number;
  sessions: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export function toDateKey(dateInput: string | Date, timezone = 'Asia/Kolkata'): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function filterSessionsByRange(
  sessions: FastingSession[],
  rangeKey: TimeRangeKey,
  options?: {
    customStart?: string;
    customEnd?: string;
    timezone?: string;
    now?: Date;
    studentId?: string;
  }
): FastingSession[] {
  const timezone = options?.timezone ?? 'Asia/Kolkata';
  const now = options?.now ?? new Date();
  const todayKey = toDateKey(now, timezone);

  let filtered = sessions;
  if (options?.studentId && options.studentId !== 'all') {
    filtered = filtered.filter((s) => s.studentId === options.studentId);
  }

  if (rangeKey === 'all') {
    return filtered;
  }

  if (rangeKey === 'today') {
    return filtered.filter((s) => toDateKey(s.startTime, timezone) === todayKey);
  }

  if (rangeKey === '7d') {
    const cutoff = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    const cutoffKey = toDateKey(cutoff, timezone);
    return filtered.filter((s) => {
      const k = toDateKey(s.startTime, timezone);
      return k >= cutoffKey && k <= todayKey;
    });
  }

  if (rangeKey === 'month') {
    const monthPrefix = todayKey.slice(0, 7); // YYYY-MM
    return filtered.filter((s) =>
      toDateKey(s.startTime, timezone).startsWith(monthPrefix)
    );
  }

  if (rangeKey === 'custom') {
    const startKey = options?.customStart || '';
    const endKey = options?.customEnd || '';
    return filtered.filter((s) => {
      const k = toDateKey(s.startTime, timezone);
      if (startKey && k < startKey) return false;
      if (endKey && k > endKey) return false;
      return true;
    });
  }

  return filtered;
}

export function computeStudentAggregates(
  students: Student[],
  sessions: FastingSession[]
): StudentAggregate[] {
  const map = new Map<
    string,
    {
      totalMinutes: number;
      sessionsCount: number;
      totalWh: number;
      totalKwh: number;
      totalMoneyINR: number;
      longestSessionMinutes: number;
    }
  >();

  for (const st of students) {
    map.set(st.id, {
      totalMinutes: 0,
      sessionsCount: 0,
      totalWh: 0,
      totalKwh: 0,
      totalMoneyINR: 0,
      longestSessionMinutes: 0,
    });
  }

  let groupTotalMinutes = 0;
  for (const s of sessions) {
    const entry = map.get(s.studentId);
    if (!entry) continue;
    entry.totalMinutes += s.durationMinutes;
    entry.sessionsCount += 1;
    entry.totalWh += s.electricitySavedWh;
    entry.totalKwh += s.electricitySavedKwh;
    entry.totalMoneyINR += s.moneySavedINR;
    if (s.durationMinutes > entry.longestSessionMinutes) {
      entry.longestSessionMinutes = s.durationMinutes;
    }
    groupTotalMinutes += s.durationMinutes;
  }

  return students.map((student) => {
    const entry = map.get(student.id)!;
    const contributionPct =
      groupTotalMinutes > 0
        ? (entry.totalMinutes / groupTotalMinutes) * 100
        : 0;
    return {
      student,
      totalMinutes: entry.totalMinutes,
      totalHours: entry.totalMinutes / 60,
      sessionsCount: entry.sessionsCount,
      totalWh: entry.totalWh,
      totalKwh: entry.totalKwh,
      totalMoneyINR: entry.totalMoneyINR,
      longestSessionMinutes: entry.longestSessionMinutes,
      contributionPct,
      averageSessionMinutes:
        entry.sessionsCount > 0
          ? entry.totalMinutes / entry.sessionsCount
          : 0,
    };
  });
}

export function computeDashboardSummary(
  students: Student[],
  filteredSessions: FastingSession[],
  allSessions: FastingSession[],
  timezone = 'Asia/Kolkata',
  now = new Date()
): DashboardSummary {
  let totalMinutes = 0;
  let totalWh = 0;
  let totalKwh = 0;
  let totalMoneyINR = 0;

  for (const s of filteredSessions) {
    totalMinutes += s.durationMinutes;
    totalWh += s.electricitySavedWh;
    totalKwh += s.electricitySavedKwh;
    totalMoneyINR += s.moneySavedINR;
  }

  const todayKey = toDateKey(now, timezone);
  let todayMinutes = 0;
  for (const s of allSessions) {
    if (toDateKey(s.startTime, timezone) === todayKey) {
      todayMinutes += s.durationMinutes;
    }
  }

  const aggregates = computeStudentAggregates(students, filteredSessions);
  const sortedByDuration = [...aggregates].sort(
    (a, b) => b.totalMinutes - a.totalMinutes
  );
  const top = sortedByDuration[0];

  const activeStudentsCount = students.length;
  const averageMinutesPerStudent =
    activeStudentsCount > 0 ? totalMinutes / activeStudentsCount : 0;

  return {
    totalStudents: activeStudentsCount,
    totalMinutes,
    totalHours: totalMinutes / 60,
    totalSessions: filteredSessions.length,
    totalWh,
    totalKwh,
    totalMoneyINR,
    averageMinutesPerStudent,
    todayMinutes,
    todayHours: todayMinutes / 60,
    mostActiveStudent:
      top && top.totalMinutes > 0
        ? {
            student: top.student,
            totalMinutes: top.totalMinutes,
            sessionsCount: top.sessionsCount,
          }
        : null,
  };
}

export function computeDailySeries(
  sessions: FastingSession[],
  timezone = 'Asia/Kolkata'
): DailyPoint[] {
  const byDate = new Map<
    string,
    { hours: number; sessions: number; wh: number; kwh: number; moneyINR: number }
  >();

  for (const s of sessions) {
    const key = toDateKey(s.startTime, timezone);
    if (!key) continue;
    const prev = byDate.get(key) ?? {
      hours: 0,
      sessions: 0,
      wh: 0,
      kwh: 0,
      moneyINR: 0,
    };
    prev.hours += s.durationMinutes / 60;
    prev.sessions += 1;
    prev.wh += s.electricitySavedWh;
    prev.kwh += s.electricitySavedKwh;
    prev.moneyINR += s.moneySavedINR;
    byDate.set(key, prev);
  }

  const sortedKeys = Array.from(byDate.keys()).sort();
  let cumWh = 0;
  let cumKwh = 0;
  let cumINR = 0;

  return sortedKeys.map((date) => {
    const row = byDate.get(date)!;
    cumWh += row.wh;
    cumKwh += row.kwh;
    cumINR += row.moneyINR;
    const [, m, d] = date.split('-');
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const monthLabel = monthNames[Number(m) - 1] ?? m;
    return {
      date,
      label: `${monthLabel} ${Number(d)}`,
      hours: Number(row.hours.toFixed(2)),
      sessions: row.sessions,
      wh: Number(row.wh.toFixed(3)),
      kwh: Number(row.kwh.toFixed(6)),
      moneyINR: Number(row.moneyINR.toFixed(6)),
      cumulativeWh: Number(cumWh.toFixed(3)),
      cumulativeKwh: Number(cumKwh.toFixed(6)),
      cumulativeINR: Number(cumINR.toFixed(6)),
    };
  });
}

export function computeWeeklySeries(
  sessions: FastingSession[],
  timezone = 'Asia/Kolkata'
): PeriodPoint[] {
  const map = new Map<string, PeriodPoint>();
  for (const s of sessions) {
    const key = toDateKey(s.startTime, timezone);
    if (!key) continue;
    const d = new Date(`${key}T00:00:00Z`);
    const day = d.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = (day + 6) % 7;
    const monday = new Date(d.getTime() - diffToMon * 86_400_000);
    const weekKey = monday.toISOString().slice(0, 10);
    const prev = map.get(weekKey) ?? {
      period: `Wk ${weekKey.slice(5)}`,
      hours: 0,
      sessions: 0,
      wh: 0,
      moneyINR: 0,
    };
    prev.hours += s.durationMinutes / 60;
    prev.sessions += 1;
    prev.wh += s.electricitySavedWh;
    prev.moneyINR += s.moneySavedINR;
    map.set(weekKey, prev);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => ({
      ...v,
      hours: Number(v.hours.toFixed(2)),
      wh: Number(v.wh.toFixed(2)),
      moneyINR: Number(v.moneyINR.toFixed(4)),
    }));
}

export function computeMonthlySeries(
  sessions: FastingSession[],
  timezone = 'Asia/Kolkata'
): PeriodPoint[] {
  const map = new Map<string, PeriodPoint>();
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  for (const s of sessions) {
    const key = toDateKey(s.startTime, timezone);
    if (!key) continue;
    const ym = key.slice(0, 7);
    const [y, m] = ym.split('-');
    const prev = map.get(ym) ?? {
      period: `${monthNames[Number(m) - 1] ?? m} ${y}`,
      hours: 0,
      sessions: 0,
      wh: 0,
      moneyINR: 0,
    };
    prev.hours += s.durationMinutes / 60;
    prev.sessions += 1;
    prev.wh += s.electricitySavedWh;
    prev.moneyINR += s.moneySavedINR;
    map.set(ym, prev);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => ({
      ...v,
      hours: Number(v.hours.toFixed(2)),
      wh: Number(v.wh.toFixed(2)),
      moneyINR: Number(v.moneyINR.toFixed(4)),
    }));
}

export function computeCalendarHeatmap(
  sessions: FastingSession[],
  days = 84,
  timezone = 'Asia/Kolkata',
  now = new Date()
): HeatmapCell[] {
  const byDate = new Map<string, { hours: number; sessions: number }>();
  for (const s of sessions) {
    const k = toDateKey(s.startTime, timezone);
    if (!k) continue;
    const prev = byDate.get(k) ?? { hours: 0, sessions: 0 };
    prev.hours += s.durationMinutes / 60;
    prev.sessions += 1;
    byDate.set(k, prev);
  }

  const cells: HeatmapCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const dateKey = toDateKey(d, timezone);
    const entry = byDate.get(dateKey) ?? { hours: 0, sessions: 0 };
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (entry.hours > 0 && entry.hours < 1.5) intensity = 1;
    else if (entry.hours >= 1.5 && entry.hours < 3.5) intensity = 2;
    else if (entry.hours >= 3.5 && entry.hours < 6) intensity = 3;
    else if (entry.hours >= 6) intensity = 4;

    cells.push({
      date: dateKey,
      hours: Number(entry.hours.toFixed(2)),
      sessions: entry.sessions,
      intensity,
    });
  }
  return cells;
}

export type LeaderboardMetric =
  | 'hours'
  | 'sessions'
  | 'electricity'
  | 'money'
  | 'longest';

export function rankStudents(
  aggregates: StudentAggregate[],
  metric: LeaderboardMetric
): StudentAggregate[] {
  return [...aggregates].sort((a, b) => {
    switch (metric) {
      case 'hours':
        return b.totalMinutes - a.totalMinutes;
      case 'sessions':
        return b.sessionsCount - a.sessionsCount || b.totalMinutes - a.totalMinutes;
      case 'electricity':
        return b.totalWh - a.totalWh;
      case 'money':
        return b.totalMoneyINR - a.totalMoneyINR;
      case 'longest':
        return b.longestSessionMinutes - a.longestSessionMinutes;
    }
  });
}
