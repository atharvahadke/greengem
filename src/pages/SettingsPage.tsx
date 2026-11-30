import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Lock,
  RefreshCw,
  Shield,
  Unlock,
} from 'lucide-react';
import { MethodologyPanel } from '../components/MethodologyPanel';
import { useClub } from '../context/ClubContext';
import { validateSettingsInput } from '../utils/calculations';

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
];

export function SettingsPage() {
  const {
    settings,
    syncInfo,
    repoInfo,
    authRole,
    openAuthModal,
    lockSession,
    refreshData,
    saveSettings,
    setUnsavedSource,
  } = useClub();

  const [electricityRate, setElectricityRate] = useState(
    String(settings.electricityRate)
  );
  const [chargingEfficiencyPct, setChargingEfficiencyPct] = useState(
    String(Math.round(settings.chargingEfficiency * 100))
  );
  const [defaultBatteryVoltage, setDefaultBatteryVoltage] = useState(
    String(settings.defaultBatteryVoltage)
  );
  const [timezone, setTimezone] = useState(settings.timezone);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setElectricityRate(String(settings.electricityRate));
    setChargingEfficiencyPct(
      String(Math.round(settings.chargingEfficiency * 100))
    );
    setDefaultBatteryVoltage(String(settings.defaultBatteryVoltage));
    setTimezone(settings.timezone);
  }, [settings]);

  const isDirty =
    Number(electricityRate) !== settings.electricityRate ||
    Number(chargingEfficiencyPct) / 100 !== settings.chargingEfficiency ||
    Number(defaultBatteryVoltage) !== settings.defaultBatteryVoltage ||
    timezone !== settings.timezone;

  useEffect(() => {
    setUnsavedSource('settings-form', isDirty);
  }, [isDirty, setUnsavedSource]);

  useEffect(() => {
    return () => setUnsavedSource('settings-form', false);
  }, [setUnsavedSource]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    const payload = {
      ...settings,
      electricityRate: Number(electricityRate),
      chargingEfficiency: Number(chargingEfficiencyPct) / 100,
      defaultBatteryVoltage: Number(defaultBatteryVoltage),
      timezone: timezone.trim(),
    };

    const err = validateSettingsInput(payload);
    if (err) {
      setError(err);
      return;
    }

    setSaving(true);
    try {
      await saveSettings(payload);
      setUnsavedSource('settings-form', false);
      setSavedNotice(
        'Configuration committed. New fasting sessions will use these updated defaults without altering historical records.'
      );
    } catch (submitErr) {
      setError(
        submitErr instanceof Error
          ? submitErr.message
          : 'Failed to update settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Configuration Form */}
        <section className="lg:col-span-7 rounded-xl border border-[#222E27] bg-[#111714] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2821] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#E8EFEA]">
                Energy & Tariff Parameters
              </h2>
              <p className="text-xs text-[#7D8F84] mt-0.5">
                Administrator authorization required to commit changes to{' '}
                <span className="font-mono">data/settings.json</span>
              </p>
            </div>

            {authRole === 'admin' ? (
              <button
                type="button"
                onClick={lockSession}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/30 text-emerald-300 text-xs font-medium"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Admin Unlocked</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  openAuthModal(
                    'Enter Administrator Access Code to modify settings.'
                  )
                }
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#24322A] bg-[#161E1A] hover:bg-[#1D2822] text-[#E8EFEA] text-xs font-medium"
              >
                <Lock className="w-3.5 h-3.5 text-amber-300" />
                <span>Unlock Admin</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="set-tariff"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Electricity Tariff (₹ per kWh)
                </label>
                <input
                  id="set-tariff"
                  type="number"
                  min={0.1}
                  max={100}
                  step="0.05"
                  required
                  value={electricityRate}
                  onChange={(e) => setElectricityRate(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="set-efficiency"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Default Charging Efficiency (%)
                </label>
                <input
                  id="set-efficiency"
                  type="number"
                  min={30}
                  max={100}
                  step="1"
                  required
                  value={chargingEfficiencyPct}
                  onChange={(e) => setChargingEfficiencyPct(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="set-voltage"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Default Battery Voltage (V)
                </label>
                <input
                  id="set-voltage"
                  type="number"
                  min={2.5}
                  max={6.0}
                  step="0.01"
                  required
                  value={defaultBatteryVoltage}
                  onChange={(e) => setDefaultBatteryVoltage(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="set-tz"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Club Timezone
                </label>
                <select
                  id="set-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            {savedNotice && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 flex items-center gap-2 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1D2821]">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 disabled:opacity-50 text-xs font-semibold transition-colors"
              >
                {saving ? 'Saving Settings...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </section>

        {/* GitHub Synchronization & Security Card */}
        <section className="lg:col-span-5 rounded-xl border border-[#222E27] bg-[#111714] p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#1D2821] pb-4">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-emerald-400" />
              <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
                GitHub Sync & Security
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void refreshData()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#24322A] bg-[#161E1A] hover:bg-[#1D2822] text-xs font-medium text-[#E8EFEA]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  syncInfo.status === 'syncing' ? 'animate-spin' : ''
                }`}
              />
              <span>Sync Now</span>
            </button>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Storage Backend</dt>
              <dd className="font-mono text-[#E8EFEA]">
                {syncInfo.mode === 'github'
                  ? 'GitHub Repository Contents API'
                  : syncInfo.mode === 'sandbox'
                  ? 'In-Memory Preview Sandbox'
                  : 'Unconfigured'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Repository</dt>
              <dd className="font-mono text-[#E8EFEA]">
                {repoInfo.repo || 'Not configured'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Branch</dt>
              <dd className="font-mono text-[#E8EFEA]">
                {repoInfo.branch || 'main'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Browser Storage</dt>
              <dd className="font-mono text-emerald-400">
                Disabled (GitHub single source of truth)
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Authorization</dt>
              <dd className="font-mono text-[#E8EFEA]">
                {authRole === 'none'
                  ? 'Locked'
                  : authRole === 'admin'
                  ? 'Administrator'
                  : 'Club Member'}
              </dd>
            </div>
          </dl>

          <div className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-3.5 flex items-start gap-2.5 text-xs text-[#8D9F94] leading-relaxed">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p>
              GitHub tokens and access passcodes remain strictly server-side
              inside Netlify Functions. Optimistic SHA concurrency retries
              protect concurrent student submissions.
            </p>
          </div>
        </section>
      </div>

      <MethodologyPanel settings={settings} />
    </div>
  );
}
