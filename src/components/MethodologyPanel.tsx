import { Calculator, Info } from 'lucide-react';
import type { AppSettings } from '../types';

interface MethodologyPanelProps {
  settings: AppSettings;
}

export function MethodologyPanel({ settings }: MethodologyPanelProps) {
  const steps = [
    {
      step: '01. Battery Energy Capacity',
      formula: 'Battery Energy (Wh) = (Capacity in mAh × Nominal Voltage) / 1000',
      note: `Default nominal cell voltage is ${settings.defaultBatteryVoltage} V unless overridden by the student's device configuration.`,
    },
    {
      step: '02. Full Charge Energy Requirement',
      formula: 'Full Charge Energy (Wh) = Battery Energy / Charging Efficiency',
      note: `Accounts for AC-DC adapter and battery thermal losses (configured at ${(
        settings.chargingEfficiency * 100
      ).toFixed(0)}%).`,
    },
    {
      step: '03. Average Charging Power',
      formula: 'Average Charging Power (W) = Full Charge Energy / Full Charge Time (h)',
      note: 'Validated against the charger’s rated wattage instead of assuming constant peak fast-charge draw.',
    },
    {
      step: '04. Normal Usage Drain Rate',
      formula: 'Normal Consumption Rate (Wh/h) = Battery Energy / Normal Runtime (h)',
      note: 'Derived individually from each student’s reported 100% to 0% runtime.',
    },
    {
      step: '05. Battery Energy Conserved',
      formula:
        'Battery Energy Conserved (Wh) = (Normal Rate − Switched-Off Rate) × Fasting Hours',
      note: 'Assumes negligible switched-off standby consumption when no switched-off runtime is provided.',
    },
    {
      step: '06. Estimated Grid Electricity Saved',
      formula: 'Electricity Saved (Wh) = Battery Energy Conserved / Charging Efficiency',
      note: 'Converted to kWh by dividing by 1,000 for utility tariff alignment.',
    },
    {
      step: '07. Equivalent Charging Time Avoided',
      formula: 'Charging Time Avoided (h) = Electricity Saved (Wh) / Average Charging Power (W)',
      note: 'Estimates wall-plug charging duration avoided by keeping the handset powered down.',
    },
    {
      step: '08. Estimated Financial Savings',
      formula: 'Money Saved (INR) = Electricity Saved (kWh) × Electricity Tariff',
      note: `Calculated using ₹${settings.electricityRate.toFixed(
        2
      )} per kWh and stored with full floating-point precision alongside a device snapshot.`,
    },
  ];

  return (
    <section className="rounded-xl border border-[#222E27] bg-[#111714] p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1D2821] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
            <Calculator className="w-4 h-4" />
            <span>Calculation Methodology · Version {settings.calculationVersion}</span>
          </div>
          <h3 className="text-lg font-semibold text-[#E8EFEA]">
            How Estimated Energy & Financial Savings Are Computed
          </h3>
        </div>
      </div>

      <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3.5 flex items-start gap-3 text-xs text-[#BFD3C7] leading-relaxed">
        <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <p>
          All electricity and INR savings shown in this application are{' '}
          <strong className="text-[#E8EFEA]">physics-based estimates</strong>, not
          direct smart-meter measurements. Each fasting session records a snapshot
          of the student’s device parameters, tariff, and formula version so future
          tariff or phone edits never alter historical totals.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {steps.map((item) => (
          <div
            key={item.step}
            className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-4 space-y-2"
          >
            <div className="text-sm font-semibold text-[#E8EFEA]">{item.step}</div>
            <div className="font-mono text-xs text-emerald-300 bg-[#080C0A] rounded px-2.5 py-1.5 border border-[#1A251E] overflow-x-auto">
              {item.formula}
            </div>
            <p className="text-xs text-[#8D9F94] leading-relaxed">{item.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
