import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartContainer } from '../components/ChartContainer';
import { TimeRangeFilter } from '../components/TimeRangeFilter';
import { useClub } from '../context/ClubContext';
import type { TimeRangeKey } from '../types';
import {
  computeCalendarHeatmap,
  computeDailySeries,
  computeMonthlySeries,
  computeStudentAggregates,
  computeWeeklySeries,
  filterSessionsByRange,
} from '../utils/analytics';

const PALETTE = ['#10B981', '#34D399', '#6EE7B7', '#059669', '#A7F3D0'];

export function AnalyticsPage() {
  const { students, sessions, settings } = useClub();
  const [range, setRange] = useState<TimeRangeKey>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('all');

  const filteredSessions = useMemo(
    () =>
      filterSessionsByRange(sessions, range, {
        customStart,
        customEnd,
        timezone: settings.timezone,
        studentId: selectedStudent,
      }),
    [sessions, range, customStart, customEnd, settings.timezone, selectedStudent]
  );

  const dailySeries = useMemo(
    () => computeDailySeries(filteredSessions, settings.timezone),
    [filteredSessions, settings.timezone]
  );

  const weeklySeries = useMemo(
    () => computeWeeklySeries(filteredSessions, settings.timezone),
    [filteredSessions, settings.timezone]
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(filteredSessions, settings.timezone),
    [filteredSessions, settings.timezone]
  );

  const studentAggregates = useMemo(
    () =>
      computeStudentAggregates(students, filteredSessions).sort(
        (a, b) => b.totalMinutes - a.totalMinutes
      ),
    [students, filteredSessions]
  );

  const studentComparison = useMemo(
    () =>
      studentAggregates.map((a) => ({
        name: a.student.name.split(' ')[0],
        hours: Number(a.totalHours.toFixed(2)),
        wh: Number(a.totalWh.toFixed(2)),
      })),
    [studentAggregates]
  );

  const donutData = useMemo(
    () =>
      studentAggregates
        .filter((a) => a.totalWh > 0)
        .map((a) => ({
          name: a.student.name,
          value: Number(a.totalWh.toFixed(4)),
        })),
    [studentAggregates]
  );

  const heatmapCells = useMemo(
    () => computeCalendarHeatmap(filteredSessions, 84, settings.timezone),
    [filteredSessions, settings.timezone]
  );

  const [hoveredCell, setHoveredCell] = useState<{
    date: string;
    hours: number;
    sessions: number;
  } | null>(null);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[#9EB0A5]">
            <span>Cohort Scope:</span>
            <select
              value={selectedStudent}
              onChange={(e) => setSelectedStudent(e.target.value)}
              className="rounded-lg border border-[#222E27] bg-[#111714] px-3 py-1.5 text-xs text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Registered Students</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>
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

      {/* Row 1: Daily Line + Weekly Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartContainer
          title="Daily Fasting Hours Trend"
          subtitle="Smooth daily curve of mobile switch-off duration"
          isEmpty={dailySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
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
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="hours"
                  name="Hours"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#10B981' }}
                  activeDot={{ r: 5, fill: '#34D399' }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>

        <ChartContainer
          title="Weekly Fasting Hours"
          subtitle="Total fasting hours aggregated by calendar week"
          isEmpty={weeklySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weeklySeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1C2720"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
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
                  }}
                />
                <Bar
                  dataKey="hours"
                  name="Hours"
                  fill="#10B981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      {/* Row 2: Monthly Progress + Student-Wise Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartContainer
          title="Monthly Fasting Progress"
          subtitle="Month-over-month hours switched off"
          isEmpty={monthlySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlySeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1C2720"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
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
                  }}
                />
                <Bar
                  dataKey="hours"
                  name="Hours"
                  fill="#34D399"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>

        <ChartContainer
          title="Student-Wise Comparison"
          subtitle="Estimated electricity saved (Wh) by student"
          isEmpty={studentComparison.every((s) => s.wh === 0)}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={studentComparison}
                margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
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
                  unit=" Wh"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1310',
                    borderColor: '#24322A',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="wh"
                  name="Est. Wh Saved"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={46}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      {/* Row 3: Cumulative Electricity & Cumulative Financial Savings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartContainer
          title="Cumulative Estimated Electricity Savings"
          subtitle="Running total in watt-hours (Wh)"
          isEmpty={dailySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="anaElecGrad" x1="0" y1="0" x2="0" y2="1">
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
                  unit=" Wh"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1310',
                    borderColor: '#24322A',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(v) => [`${Number(v ?? 0).toFixed(3)} Wh`, 'Est. Saved']}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeWh"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#anaElecGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>

        <ChartContainer
          title="Cumulative Estimated Financial Savings"
          subtitle="Running total in Indian Rupees (INR)"
          isEmpty={dailySeries.length === 0}
        >
          {() => (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailySeries}
                margin={{ top: 8, right: 12, left: -6, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="anaInrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6EE7B7" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#6EE7B7" stopOpacity={0.02} />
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
                  tickFormatter={(v) => `₹${Number(v).toFixed(2)}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1310',
                    borderColor: '#24322A',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(v) => [`₹${Number(v ?? 0).toFixed(6)}`, 'Est. INR']}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeINR"
                  stroke="#6EE7B7"
                  strokeWidth={2}
                  fill="url(#anaInrGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      {/* Row 4: Contribution Donut + Calendar Activity Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <ChartContainer
            title="Student Contribution Breakdown"
            subtitle="Proportion of collective estimated energy saved"
            isEmpty={donutData.length === 0}
          >
            {() => (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="55%"
                    outerRadius="82%"
                    paddingAngle={2}
                    stroke="none"
                  >
                    {donutData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={PALETTE[idx % PALETTE.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1310',
                      borderColor: '#24322A',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(v) => [`${Number(v ?? 0).toFixed(3)} Wh`, 'Est. Saved']}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartContainer>
        </div>

        <section className="lg:col-span-7 rounded-xl border border-[#222E27] bg-[#111714] p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-sm sm:text-base font-semibold text-[#E8EFEA]">
                12-Week Fasting Activity Heatmap
              </h3>
              <p className="text-xs text-[#7D8F84] mt-0.5">
                Daily intensity across the past 84 days
              </p>
            </div>
            <div className="text-xs font-mono text-[#9EB0A5]">
              {hoveredCell
                ? `${hoveredCell.date} · ${hoveredCell.hours}h (${hoveredCell.sessions} sessions)`
                : 'Hover a day cell for details'}
            </div>
          </div>

          <div className="grid grid-cols-12 sm:grid-cols-14 gap-1.5 py-2">
            {heatmapCells.map((cell) => {
              const colorClass =
                cell.intensity === 0
                  ? 'bg-[#17201B]'
                  : cell.intensity === 1
                  ? 'bg-emerald-950 border border-emerald-800/60'
                  : cell.intensity === 2
                  ? 'bg-emerald-800/80'
                  : cell.intensity === 3
                  ? 'bg-emerald-600'
                  : 'bg-emerald-400';

              return (
                <button
                  key={cell.date}
                  type="button"
                  onMouseEnter={() => setHoveredCell(cell)}
                  onFocus={() => setHoveredCell(cell)}
                  aria-label={`${cell.date}: ${cell.hours} hours, ${cell.sessions} sessions`}
                  className={`aspect-square rounded-xs transition-transform hover:scale-110 focus:outline-none focus:ring-1 focus:ring-emerald-400 ${colorClass}`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1C2720] text-[11px] text-[#7D8F84]">
            <span>Less</span>
            <span className="w-3 h-3 rounded-xs bg-[#17201B]" />
            <span className="w-3 h-3 rounded-xs bg-emerald-950 border border-emerald-800/60" />
            <span className="w-3 h-3 rounded-xs bg-emerald-800/80" />
            <span className="w-3 h-3 rounded-xs bg-emerald-600" />
            <span className="w-3 h-3 rounded-xs bg-emerald-400" />
            <span>More</span>
          </div>
        </section>
      </div>
    </div>
  );
}
