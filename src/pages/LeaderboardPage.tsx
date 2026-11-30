import { useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { useClub } from '../context/ClubContext';
import {
  computeStudentAggregates,
  type LeaderboardMetric,
  rankStudents,
} from '../utils/analytics';
import {
  formatCurrencyINR,
  formatDuration,
  formatEnergyWh,
  getInitials,
} from '../utils/calculations';

const METRICS: Array<{ id: LeaderboardMetric; label: string }> = [
  { id: 'hours', label: 'Total Fasting Hours' },
  { id: 'sessions', label: 'Completed Sessions' },
  { id: 'electricity', label: 'Electricity Saved' },
  { id: 'money', label: 'Financial Savings' },
  { id: 'longest', label: 'Longest Session' },
];

export function LeaderboardPage() {
  const { students, sessions } = useClub();
  const [metric, setMetric] = useState<LeaderboardMetric>('hours');

  const aggregates = useMemo(
    () => computeStudentAggregates(students, sessions),
    [students, sessions]
  );

  const ranked = useMemo(
    () => rankStudents(aggregates, metric),
    [aggregates, metric]
  );

  const groupTotalWh = useMemo(
    () => aggregates.reduce((acc, a) => acc + a.totalWh, 0),
    [aggregates]
  );

  const groupTotalHours = useMemo(
    () => aggregates.reduce((acc, a) => acc + a.totalHours, 0),
    [aggregates]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#7D8F84]">
            Collective Group Progress · {groupTotalHours.toFixed(1)} hrs · Est.{' '}
            {formatEnergyWh(groupTotalWh)} conserved
          </p>
        </div>

        <div
          role="group"
          aria-label="Leaderboard ranking metric"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[#222E27] bg-[#111714]"
        >
          {METRICS.map((m) => {
            const active = metric === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-[#07120C] font-semibold'
                    : 'text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#17201B]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#24322A] bg-[#111714] p-10 text-center space-y-2">
          <Award className="w-6 h-6 text-emerald-400 mx-auto" />
          <div className="font-display text-base font-semibold text-[#E8EFEA]">
            No Students Ranked Yet
          </div>
          <p className="text-xs text-[#7D8F84]">
            Register students and log fasting sessions to view cohort standings.
          </p>
        </div>
      ) : (
        <section className="rounded-xl border border-[#222E27] bg-[#111714] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1D2821] text-[#7D8F84]">
                  <th className="py-3.5 px-5 font-medium w-16">Rank</th>
                  <th className="py-3.5 px-4 font-medium">Student</th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    Fasting Hours
                  </th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    Sessions
                  </th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    Est. Energy
                  </th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    Est. INR
                  </th>
                  <th className="py-3.5 px-4 font-medium text-right">
                    Longest
                  </th>
                  <th className="py-3.5 px-5 font-medium w-48">
                    Group Contribution
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A241E]">
                {ranked.map((row, idx) => {
                  const rank = idx + 1;
                  return (
                    <tr
                      key={row.student.id}
                      className="hover:bg-[#151D19] transition-colors"
                    >
                      <td className="py-4 px-5 font-mono tabular-nums font-semibold">
                        <span
                          className={
                            rank === 1
                              ? 'text-emerald-400'
                              : rank === 2
                              ? 'text-[#E8EFEA]'
                              : 'text-[#8D9F94]'
                          }
                        >
                          #{rank}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center font-display font-semibold text-xs text-emerald-300 shrink-0">
                            {row.student.avatarInitials ||
                              getInitials(row.student.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#E8EFEA] truncate">
                              {row.student.name}
                            </div>
                            <div className="text-[11px] text-[#7D8F84] truncate">
                              {row.student.phoneModel}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td
                        className={`py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          metric === 'hours'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-[#E8EFEA]'
                        }`}
                      >
                        {row.totalHours.toFixed(2)} hrs
                      </td>
                      <td
                        className={`py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          metric === 'sessions'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-[#E8EFEA]'
                        }`}
                      >
                        {row.sessionsCount}
                      </td>
                      <td
                        className={`py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          metric === 'electricity'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-[#E8EFEA]'
                        }`}
                      >
                        {formatEnergyWh(row.totalWh)}
                      </td>
                      <td
                        className={`py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          metric === 'money'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-[#E8EFEA]'
                        }`}
                      >
                        {formatCurrencyINR(row.totalMoneyINR)}
                      </td>
                      <td
                        className={`py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          metric === 'longest'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-[#9EB0A5]'
                        }`}
                      >
                        {formatDuration(row.longestSessionMinutes)}
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-2 rounded-full bg-[#1A241E] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{
                                width: `${Math.min(100, row.contributionPct)}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-[#9EB0A5] w-11 text-right">
                            {row.contributionPct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
