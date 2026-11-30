import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus, UserPlus } from 'lucide-react';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ChartContainer } from '../components/ChartContainer';
import { TimeRangeFilter } from '../components/TimeRangeFilter';
import { useClub } from '../context/ClubContext';
import type { NavigationSection, TimeRangeKey } from '../types';
import {
  computeDailySeries,
  computeDashboardSummary,
  computeStudentAggregates,
  filterSessionsByRange,
} from '../utils/analytics';
import {
  formatCurrencyINR,
  formatDuration,
  formatEnergyWh,
} from '../utils/calculations';

interface DashboardPageProps {
  onNavigate: (section: NavigationSection) => void;
}

const CHART_PALETTE = ['#10B981', '#34D399', '#6EE7B7', '#059669', '#A7F3D0'];

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { students, sessions, settings, loadingInitial } = useClub();
  const [range, setRange] = useState<TimeRangeKey>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const filteredSessions = useMemo(
    () =>
      filterSessionsByRange(sessions, range, {
        customStart,
        customEnd,
        timezone: settings.timezone,
      }),
    [sessions, range, customStart, customEnd, settings.timezone]
  );

  const summary = useMemo(
    () =>
      computeDashboardSummary(
        students,
        filteredSessions,
        sessions,
        settings.timezone
      ),
    [students, filteredSessions, sessions, settings.timezone]
  );

  const dailySeries = useMemo(
    () => computeDailySeries(filteredSessions, settings.timezone),
    [filteredSessions, settings.timezone]
  );

  const studentAggregates = useMemo(
    () =>
      computeStudentAggregates(students, filteredSessions).sort(
        (a, b) => b.totalMinutes - a.totalMinutes
      ),
    [students, filteredSessions]
  );

  const recentSessions = useMemo(
    () =>
      [...filteredSessions]
        .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))
        .slice(0, 6),
    [filteredSessions]
  );

  const studentNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of students) m.set(s.id, s.name);
    return m;
  }, [students]);

  const studentBarData = useMemo(
    () =>
      studentAggregates.map((a) => ({
        name: a.student.name.split(' ')[0],
        fullName: a.student.name,
        hours: Number(a.totalHours.toFixed(2)),
        wh: Number(a.totalWh.toFixed(3)),
        moneyINR: a.totalMoneyINR,
      })),
    [studentAggregates]
  );

  const contributionData = useMemo(
    () =>
      studentAggregates
        .filter((a) => a.totalWh > 0)
        .map((a) => ({
          name: a.student.name,
          value: Number(a.totalWh.toFixed(4)),
          pct:
            summary.totalWh > 0 ? (a.totalWh / summary.totalWh) * 100 : 0,
        })),
    [studentAggregates, summary.totalWh]
  );

  const inrDecimals = summary.totalMoneyINR < 1 ? 6 : 4;

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#7D8F84]">
            Collective Environmental Impact · Tariff ₹
            {settings.electricityRate.toFixed(2)}/kWh · Estimated Savings Only
          </p>
        </div>
        <TimeRangeFilter
          value={range}
          onChange={setRange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
        />
      </div>

      {/* Empty Club Onboarding Prompt (only when 0 students and 0 sessions) */}
      {!loadingInitial && students.length === 0 && sessions.length === 0 && (
        <section className="rounded-xl border border-[#222E27] bg-[#111714] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display text-lg font-semibold text-[#E8EFEA]">
              Initialize Your Green Club Cohort
            </h2>
            <p className="text-sm text-[#9EB0A5] leading-relaxed">
              Register participating students and their smartphone battery
              specifications once, then log mobile fasting intervals to compute
              conserved electricity and financial savings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Register First Student</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('log')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#24322A] bg-[#161E1A] text-[#E8EFEA] hover:bg-[#1D2822] text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Open Fasting Log</span>
            </button>
          </div>
        </section>
      )}

      {/* 8 Key Metrics Grid */}
      <section aria-label="Collective performance metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Total Registered Students */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">Registered Students</div>
            <div className="text-2xl sm:text-3xl font-semibold text-[#E8EFEA]">
              <AnimatedNumber value={summary.totalStudents} decimals={0} />
            </div>
            <div className="text-xs text-[#8D9F94]">
              Active cohort participants
            </div>
          </div>

          {/* 2. Total Mobile Fasting Hours */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">Total Fasting Hours</div>
            <div className="text-2xl sm:text-3xl font-semibold text-emerald-400">
              <AnimatedNumber
                value={summary.totalHours}
                decimals={2}
                suffix=" hrs"
              />
            </div>
            <div className="text-xs text-[#8D9F94] font-mono tabular-nums">
              {formatDuration(summary.totalMinutes)} combined off-time
            </div>
          </div>

          {/* 3. Total Fasting Sessions */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">Total Fasting Sessions</div>
            <div className="text-2xl sm:text-3xl font-semibold text-[#E8EFEA]">
              <AnimatedNumber value={summary.totalSessions} decimals={0} />
            </div>
            <div className="text-xs text-[#8D9F94]">
              Verified switch-off intervals
            </div>
          </div>

          {/* 4. Estimated Electricity Saved (Wh & kWh) */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">
              Estimated Electricity Saved
            </div>
            <div className="text-2xl sm:text-3xl font-semibold text-emerald-300">
              <AnimatedNumber
                value={summary.totalWh}
                decimals={2}
                suffix=" Wh"
              />
            </div>
            <div className="text-xs text-[#8D9F94] font-mono tabular-nums">
              {summary.totalKwh.toFixed(6)} kWh estimated
            </div>
          </div>

          {/* 5. Estimated Money Saved (INR) */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">
              Estimated Money Saved (INR)
            </div>
            <div className="text-2xl sm:text-3xl font-semibold text-[#E8EFEA]">
              <AnimatedNumber
                value={summary.totalMoneyINR}
                decimals={inrDecimals}
                prefix="₹"
              />
            </div>
            <div className="text-xs text-[#8D9F94]">
              Estimated at ₹{settings.electricityRate.toFixed(2)}/kWh
            </div>
          </div>

          {/* 6. Average Fasting Duration per Student */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">
              Avg Duration per Student
            </div>
            <div className="text-2xl sm:text-3xl font-semibold text-[#E8EFEA]">
              <AnimatedNumber
                value={summary.averageMinutesPerStudent / 60}
                decimals={2}
                suffix=" hrs"
              />
            </div>
            <div className="text-xs text-[#8D9F94] font-mono tabular-nums">
              {formatDuration(summary.averageMinutesPerStudent)} mean
            </div>
          </div>

          {/* 7. Today's Total Fasting Hours */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">Today&apos;s Fasting Hours</div>
            <div className="text-2xl sm:text-3xl font-semibold text-emerald-400">
              <AnimatedNumber
                value={summary.todayHours}
                decimals={2}
                suffix=" hrs"
              />
            </div>
            <div className="text-xs text-[#8D9F94] font-mono tabular-nums">
              {formatDuration(summary.todayMinutes)} logged today
            </div>
          </div>

          {/* 8. Most Active Student */}
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-2">
            <div className="text-xs text-[#7D8F84]">Most Active Student</div>
            <div className="text-xl sm:text-2xl font-semibold text-[#E8EFEA] truncate">
              {summary.mostActiveStudent
                ? summary.mostActiveStudent.student.name
                : 'No activity yet'}
            </div>
            <div className="text-xs text-[#8D9F94] font-mono tabular-nums truncate">
              {summary.mostActiveStudent
                ? `${formatDuration(
                    summary.mostActiveStudent.totalMinutes
                  )} · ${summary.mostActiveStudent.sessionsCount} sessions`
                : 'Log a session to rank'}
            </div>
          </div>
        </div>
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartContainer
          title="Daily Mobile Fasting Hours"
          subtitle="Total collective hours switched off per calendar day"
          isEmpty={dailySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="dashHoursGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1C2720"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#7D8F84"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#7D8F84"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1310',
                    borderColor: '#24322A',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#E8EFEA',
                  }}
                  formatter={(value) => [`${Number(value ?? 0)} hrs`, 'Fasting']}
                />
                <Area
                  type="monotone"
                  dataKey="hours"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#dashHoursGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>

        <ChartContainer
          title="Cumulative Estimated Electricity Savings"
          subtitle="Running total conserved energy in watt-hours (Wh)"
          isEmpty={dailySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="dashCumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34D399" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1C2720"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#7D8F84"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#7D8F84"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit=" Wh"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1310',
                    borderColor: '#24322A',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#E8EFEA',
                  }}
                  formatter={(value) => [
                    `${Number(value ?? 0).toFixed(3)} Wh (est.)`,
                    'Cumulative Saved',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeWh"
                  stroke="#34D399"
                  strokeWidth={2}
                  fill="url(#dashCumGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ChartContainer
            title="Student-Wise Fasting Duration Comparison"
            subtitle="Total mobile fasting hours per registered participant"
            isEmpty={studentBarData.every((s) => s.hours === 0)}
          >
            {() => (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={studentBarData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#1C2720"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    stroke="#7D8F84"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#7D8F84"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    unit="h"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1310',
                      borderColor: '#24322A',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#E8EFEA',
                    }}
                    formatter={(value) => [`${Number(value ?? 0)} hrs`, 'Total']}
                  />
                  <Bar
                    dataKey="hours"
                    fill="#10B981"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartContainer>
        </div>

        <ChartContainer
          title="Individual Contribution to Savings"
          subtitle="Share of estimated Wh conserved"
          isEmpty={contributionData.length === 0}
        >
          {() => (
            <div className="h-full flex flex-col justify-between">
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={contributionData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="55%"
                      outerRadius="82%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {contributionData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0D1310',
                        borderColor: '#24322A',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E8EFEA',
                      }}
                      formatter={(value) => [
                        `${Number(value ?? 0).toFixed(3)} Wh (est.)`,
                        'Saved',
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-[#1C2720]">
                {contributionData.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-[#C2D1C8] truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            CHART_PALETTE[idx % CHART_PALETTE.length],
                        }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#8D9F94] shrink-0">
                      {item.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartContainer>
      </div>

      {/* Recent Mobile Fasting Activity */}
      <section className="rounded-xl border border-[#222E27] bg-[#111714] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1D2821] flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
              Recent Mobile Fasting Activity
            </h3>
            <p className="text-xs text-[#7D8F84]">
              Latest committed sessions with estimated energy & cost impact
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('log')}
            className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            <span>View Full Log</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#7D8F84]">
            No mobile fasting sessions recorded for the selected time range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1D2821] text-[#7D8F84]">
                  <th className="py-3 px-5 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Switch-Off Window</th>
                  <th className="py-3 px-4 font-medium text-right">Duration</th>
                  <th className="py-3 px-4 font-medium text-right">
                    Est. Electricity
                  </th>
                  <th className="py-3 px-5 font-medium text-right">
                    Est. Savings
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A241E]">
                {recentSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="hover:bg-[#151D19] transition-colors"
                  >
                    <td className="py-3.5 px-5 font-medium text-[#E8EFEA] whitespace-nowrap">
                      {studentNameMap.get(session.studentId) ?? session.studentId}
                    </td>
                    <td className="py-3.5 px-4 text-[#9EB0A5] font-mono tabular-nums whitespace-nowrap">
                      {new Date(session.startTime).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(session.endTime).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#E8EFEA] whitespace-nowrap">
                      {formatDuration(session.durationMinutes)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                      {formatEnergyWh(session.electricitySavedWh)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#E8EFEA] whitespace-nowrap">
                      {formatCurrencyINR(session.moneySavedINR)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
