import type { TimeRangeKey } from '../types';

interface TimeRangeFilterProps {
  value: TimeRangeKey;
  onChange: (next: TimeRangeKey) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
}

const OPTIONS: Array<{ key: TimeRangeKey; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom' },
];

export function TimeRangeFilter({
  value,
  onChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
}: TimeRangeFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Time range filter"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[#222E27] bg-[#111714]"
      >
        {OPTIONS.map((opt) => {
          const active = value === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onChange(opt.key)}
              aria-pressed={active}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-500 text-[#07120C] font-semibold'
                  : 'text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#17201B]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {value === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[#8D9F94]">
            <span>From</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomStartChange(e.target.value)}
              className="rounded-lg border border-[#222E27] bg-[#111714] px-2.5 py-1.5 text-xs text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="flex items-center gap-1.5 text-[#8D9F94]">
            <span>To</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomEndChange(e.target.value)}
              className="rounded-lg border border-[#222E27] bg-[#111714] px-2.5 py-1.5 text-xs text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>
      )}
    </div>
  );
}
