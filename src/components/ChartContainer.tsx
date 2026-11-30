import React, { useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  heightClass?: string;
  children: (expanded: boolean) => React.ReactNode;
}

export function ChartContainer({
  title,
  subtitle,
  isEmpty = false,
  emptyMessage = 'No fasting sessions match the current filter.',
  heightClass = 'h-72',
  children,
}: ChartContainerProps) {
  const [expanded, setExpanded] = useState(false);

  const content = (
    <div
      className={`rounded-xl border border-[#222E27] bg-[#111714] flex flex-col ${
        expanded ? 'w-full max-w-5xl max-h-[88vh] p-6' : 'p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-semibold text-[#E8EFEA] truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#7D8F84] mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
          className="p-1.5 rounded-lg border border-[#222E27] bg-[#0D1310] text-[#8D9F94] hover:text-emerald-300 hover:border-emerald-500/30 transition-colors shrink-0"
        >
          {expanded ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {isEmpty ? (
        <div
          className={`${
            expanded ? 'h-96' : heightClass
          } flex items-center justify-center border border-dashed border-[#222E27] rounded-lg text-xs text-[#7D8F84] px-4 text-center`}
        >
          {emptyMessage}
        </div>
      ) : (
        <div className={`${expanded ? 'h-[62vh]' : heightClass} w-full min-w-0`}>
          {children(expanded)}
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      >
        {content}
      </div>
    );
  }

  return content;
}
