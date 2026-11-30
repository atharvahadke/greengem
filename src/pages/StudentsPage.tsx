import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  BatteryCharging,
  Edit3,
  Plus,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useClub } from '../context/ClubContext';
import type { Student } from '../types';
import {
  computeDailySeries,
  computeMonthlySeries,
  computeStudentAggregates,
} from '../utils/analytics';
import {
  formatCurrencyINR,
  formatDuration,
  formatEnergyKwh,
  formatEnergyWh,
  getInitials,
  validateStudentInput,
} from '../utils/calculations';

interface StudentFormState {
  id?: string;
  name: string;
  phoneManufacturer: string;
  phoneModel: string;
  batteryCapacityMah: string;
  batteryVoltage: string;
  chargerWattage: string;
  fullChargeTimeMinutes: string;
  normalBatteryRuntimeHours: string;
  switchedOffRuntimeHours: string;
  avatarInitials: string;
}

export function StudentsPage() {
  const {
    students,
    sessions,
    settings,
    saveNewStudent,
    saveUpdatedStudent,
    removeStudent,
    setUnsavedSource,
  } = useClub();

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState<StudentFormState>({
    name: '',
    phoneManufacturer: '',
    phoneModel: '',
    batteryCapacityMah: '5000',
    batteryVoltage: String(settings.defaultBatteryVoltage),
    chargerWattage: '33',
    fullChargeTimeMinutes: '60',
    normalBatteryRuntimeHours: '10',
    switchedOffRuntimeHours: '',
    avatarInitials: '',
  });

  React.useEffect(() => {
    return () => setUnsavedSource('student-form', false);
  }, [setUnsavedSource]);

  const aggregates = useMemo(
    () => computeStudentAggregates(students, sessions),
    [students, sessions]
  );

  const selectedAggregate = useMemo(
    () => aggregates.find((a) => a.student.id === selectedStudentId) ?? null,
    [aggregates, selectedStudentId]
  );

  const selectedStudentSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.studentId === selectedStudentId)
        .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime)),
    [sessions, selectedStudentId]
  );

  const studentDailySeries = useMemo(
    () => computeDailySeries(selectedStudentSessions, settings.timezone),
    [selectedStudentSessions, settings.timezone]
  );

  const studentMonthlySeries = useMemo(
    () => computeMonthlySeries(selectedStudentSessions, settings.timezone),
    [selectedStudentSessions, settings.timezone]
  );

  const openCreateModal = () => {
    setIsEditing(false);
    setFormError(null);
    setForm({
      name: '',
      phoneManufacturer: '',
      phoneModel: '',
      batteryCapacityMah: '5000',
      batteryVoltage: String(settings.defaultBatteryVoltage),
      chargerWattage: '33',
      fullChargeTimeMinutes: '60',
      normalBatteryRuntimeHours: '10',
      switchedOffRuntimeHours: '',
      avatarInitials: '',
    });
    setFormOpen(true);
    setUnsavedSource('student-form', true);
  };

  const openEditModal = (student: Student) => {
    setIsEditing(true);
    setFormError(null);
    setForm({
      id: student.id,
      name: student.name,
      phoneManufacturer: student.phoneManufacturer ?? '',
      phoneModel: student.phoneModel,
      batteryCapacityMah: String(student.batteryCapacityMah),
      batteryVoltage: String(student.batteryVoltage),
      chargerWattage: String(student.chargerWattage),
      fullChargeTimeMinutes: String(student.fullChargeTimeMinutes),
      normalBatteryRuntimeHours: String(student.normalBatteryRuntimeHours),
      switchedOffRuntimeHours: student.switchedOffRuntimeHours
        ? String(student.switchedOffRuntimeHours)
        : '',
      avatarInitials: student.avatarInitials ?? '',
    });
    setFormOpen(true);
    setUnsavedSource('student-form', true);
  };

  const closeFormModal = () => {
    setFormOpen(false);
    setFormError(null);
    setUnsavedSource('student-form', false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      id:
        isEditing && form.id
          ? form.id
          : `student-${crypto.randomUUID().slice(0, 8)}`,
      name: form.name.trim(),
      phoneManufacturer: form.phoneManufacturer.trim() || undefined,
      phoneModel: form.phoneModel.trim(),
      batteryCapacityMah: Number(form.batteryCapacityMah),
      batteryVoltage: Number(form.batteryVoltage),
      chargerWattage: Number(form.chargerWattage),
      fullChargeTimeMinutes: Number(form.fullChargeTimeMinutes),
      normalBatteryRuntimeHours: Number(form.normalBatteryRuntimeHours),
      switchedOffRuntimeHours: form.switchedOffRuntimeHours.trim()
        ? Number(form.switchedOffRuntimeHours)
        : undefined,
      avatarInitials:
        form.avatarInitials.trim().slice(0, 3).toUpperCase() ||
        getInitials(form.name),
    };

    const err = validateStudentInput(payload);
    if (err) {
      setFormError(err);
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing) {
        await saveUpdatedStudent(payload);
      } else {
        await saveNewStudent(payload);
      }
      setUnsavedSource('student-form', false);
      setFormOpen(false);
    } catch (submitErr) {
      setFormError(
        submitErr instanceof Error
          ? submitErr.message
          : 'Failed to save student configuration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    setSubmitting(true);
    try {
      await removeStudent(id);
      setConfirmDeleteId(null);
      if (selectedStudentId === id) {
        setSelectedStudentId(null);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to delete student.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Profile detail view
  if (selectedAggregate) {
    const { student } = selectedAggregate;
    const batteryWh =
      (student.batteryCapacityMah * student.batteryVoltage) / 1000;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedStudentId(null)}
            className="flex items-center gap-2 text-xs font-medium text-[#9EB0A5] hover:text-[#E8EFEA] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Students</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(student)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#24322A] bg-[#111714] hover:bg-[#17201B] text-xs font-medium text-[#E8EFEA] transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Edit Device Specs</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(student.id)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-950/20 hover:bg-rose-950/40 text-xs font-medium text-rose-300 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Student</span>
            </button>
          </div>
        </div>

        {/* Profile Header */}
        <section className="rounded-xl border border-[#222E27] bg-[#111714] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center font-display font-bold text-lg text-emerald-300 shrink-0">
              {student.avatarInitials || getInitials(student.name)}
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#E8EFEA]">
                {student.name}
              </h2>
              <p className="text-xs text-[#8D9F94] font-mono">
                {student.id} ·{' '}
                {student.phoneManufacturer
                  ? `${student.phoneManufacturer} `
                  : ''}
                {student.phoneModel}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 md:gap-6">
            <div>
              <div className="text-[11px] text-[#7D8F84]">Total Fasting</div>
              <div className="text-base font-semibold font-mono tabular-nums text-emerald-400">
                {selectedAggregate.totalHours.toFixed(2)} hrs
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#7D8F84]">Sessions</div>
              <div className="text-base font-semibold font-mono tabular-nums text-[#E8EFEA]">
                {selectedAggregate.sessionsCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#7D8F84]">
                Est. Electricity
              </div>
              <div className="text-base font-semibold font-mono tabular-nums text-emerald-300">
                {formatEnergyWh(selectedAggregate.totalWh)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#7D8F84]">Est. Saved</div>
              <div className="text-base font-semibold font-mono tabular-nums text-[#E8EFEA]">
                {formatCurrencyINR(selectedAggregate.totalMoneyINR)}
              </div>
            </div>
          </div>
        </section>

        {/* Device Specifications & Longest Session */}
        <section className="rounded-xl border border-[#222E27] bg-[#111714] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1D2821] pb-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EFEA]">
              Registered Smartphone & Battery Parameters
            </h3>
            <span className="text-xs text-[#7D8F84] font-mono tabular-nums">
              Longest Session:{' '}
              {formatDuration(selectedAggregate.longestSessionMinutes)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            <div>
              <div className="text-[#7D8F84]">Battery Capacity</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.batteryCapacityMah} mAh
              </div>
            </div>
            <div>
              <div className="text-[#7D8F84]">Nominal Voltage</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.batteryVoltage} V ({batteryWh.toFixed(2)} Wh)
              </div>
            </div>
            <div>
              <div className="text-[#7D8F84]">Charger Rating</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.chargerWattage} W
              </div>
            </div>
            <div>
              <div className="text-[#7D8F84]">0–100% Charge</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.fullChargeTimeMinutes} min
              </div>
            </div>
            <div>
              <div className="text-[#7D8F84]">Normal Runtime</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.normalBatteryRuntimeHours} hrs
              </div>
            </div>
            <div>
              <div className="text-[#7D8F84]">Switched-Off Runtime</div>
              <div className="font-mono tabular-nums text-sm text-[#E8EFEA] mt-0.5">
                {student.switchedOffRuntimeHours
                  ? `${student.switchedOffRuntimeHours} hrs`
                  : 'Negligible (default)'}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#7D8F84]">
            Estimated Energy Conserved: {formatEnergyKwh(selectedAggregate.totalKwh)} · Updating device parameters applies only to future fasting sessions.
          </p>
        </section>

        {/* Daily & Monthly Progress Graphs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EFEA]">
              Daily Fasting Progress
            </h3>
            {studentDailySeries.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-[#7D8F84]">
                No daily sessions recorded yet.
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={studentDailySeries}>
                    <defs>
                      <linearGradient
                        id="stDailyGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#10B981"
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="95%"
                          stopColor="#10B981"
                          stopOpacity={0.02}
                        />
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
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="hours"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#stDailyGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#222E27] bg-[#111714] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#E8EFEA]">
              Monthly Fasting Progress
            </h3>
            {studentMonthlySeries.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-[#7D8F84]">
                No monthly progress data yet.
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={studentMonthlySeries}>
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
                      fill="#34D399"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Complete Fasting History */}
        <section className="rounded-xl border border-[#222E27] bg-[#111714] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1D2821]">
            <h3 className="font-display text-sm font-semibold text-[#E8EFEA]">
              Complete Fasting History ({selectedStudentSessions.length})
            </h3>
          </div>
          {selectedStudentSessions.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#7D8F84]">
              This student has not logged any fasting sessions yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1D2821] text-[#7D8F84]">
                    <th className="py-3 px-5 font-medium">Start</th>
                    <th className="py-3 px-4 font-medium">End</th>
                    <th className="py-3 px-4 font-medium text-right">
                      Duration
                    </th>
                    <th className="py-3 px-4 font-medium text-right">
                      Est. Electricity
                    </th>
                    <th className="py-3 px-4 font-medium text-right">
                      Est. Saved
                    </th>
                    <th className="py-3 px-5 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A241E]">
                  {selectedStudentSessions.map((sess) => (
                    <tr key={sess.id} className="hover:bg-[#151D19]">
                      <td className="py-3 px-5 font-mono tabular-nums text-[#C2D1C8] whitespace-nowrap">
                        {new Date(sess.startTime).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#C2D1C8] whitespace-nowrap">
                        {new Date(sess.endTime).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E8EFEA]">
                        {formatDuration(sess.durationMinutes)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-300">
                        {formatEnergyWh(sess.electricitySavedWh)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E8EFEA]">
                        {formatCurrencyINR(sess.moneySavedINR)}
                      </td>
                      <td className="py-3 px-5 text-[#8D9F94] max-w-xs truncate">
                        {sess.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {renderFormModal()}
        {renderDeleteModal()}
      </div>
    );
  }

  function renderFormModal() {
    if (!formOpen) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-form-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto"
      >
        <div className="w-full max-w-xl rounded-2xl border border-[#24322A] bg-[#111714] p-6 shadow-2xl space-y-5 my-8">
          <div className="flex items-start justify-between gap-4 border-b border-[#1D2821] pb-4">
            <div>
              <h2
                id="student-form-title"
                className="font-display text-lg font-semibold text-[#E8EFEA]"
              >
                {isEditing
                  ? 'Update Student & Device Configuration'
                  : 'Register Green Club Student'}
              </h2>
              <p className="text-xs text-[#7D8F84] mt-0.5">
                Device specifications are saved once and reused automatically for
                all fasting logs.
              </p>
            </div>
            <button
              type="button"
              onClick={closeFormModal}
              aria-label="Close student form"
              className="p-1.5 rounded-lg text-[#7D8F84] hover:text-[#E8EFEA] hover:bg-[#1A241E]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="st-name"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="st-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="e.g. Atharva Deshmukh"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-initials"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Initials (Optional)
                </label>
                <input
                  id="st-initials"
                  type="text"
                  maxLength={3}
                  value={form.avatarInitials}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      avatarInitials: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Auto"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono uppercase focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="st-mfg"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Phone Manufacturer
                </label>
                <input
                  id="st-mfg"
                  type="text"
                  value={form.phoneManufacturer}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      phoneManufacturer: e.target.value,
                    }))
                  }
                  placeholder="e.g. Google, Samsung, Nothing"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-model"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Phone Model *
                </label>
                <input
                  id="st-model"
                  type="text"
                  required
                  value={form.phoneModel}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, phoneModel: e.target.value }))
                  }
                  placeholder="e.g. Pixel 8"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="st-mah"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Battery Capacity (mAh) *
                </label>
                <input
                  id="st-mah"
                  type="number"
                  required
                  min={500}
                  max={25000}
                  step="1"
                  value={form.batteryCapacityMah}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      batteryCapacityMah: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-volt"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Nominal Voltage (V) *
                </label>
                <input
                  id="st-volt"
                  type="number"
                  required
                  min={2.5}
                  max={6.0}
                  step="0.01"
                  value={form.batteryVoltage}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, batteryVoltage: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-watt"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Charger Power (W) *
                </label>
                <input
                  id="st-watt"
                  type="number"
                  required
                  min={1}
                  max={300}
                  step="0.5"
                  value={form.chargerWattage}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, chargerWattage: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="st-chargetime"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  0–100% Charge Time (min) *
                </label>
                <input
                  id="st-chargetime"
                  type="number"
                  required
                  min={5}
                  max={600}
                  step="1"
                  value={form.fullChargeTimeMinutes}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      fullChargeTimeMinutes: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-runtime"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Normal Runtime (hrs) *
                </label>
                <input
                  id="st-runtime"
                  type="number"
                  required
                  min={1}
                  max={200}
                  step="0.5"
                  value={form.normalBatteryRuntimeHours}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      normalBatteryRuntimeHours: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="st-offruntime"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Switched-Off Runtime (hrs)
                </label>
                <input
                  id="st-offruntime"
                  type="number"
                  min={2}
                  max={5000}
                  step="1"
                  value={form.switchedOffRuntimeHours}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      switchedOffRuntimeHours: e.target.value,
                    }))
                  }
                  placeholder="Optional"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {formError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2.5 text-xs text-rose-200">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1D2821]">
              <button
                type="button"
                onClick={closeFormModal}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#1A241E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 disabled:opacity-50 text-xs font-semibold transition-colors"
              >
                {submitting
                  ? 'Committing...'
                  : isEditing
                  ? 'Save Device Update'
                  : 'Register Student'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderDeleteModal() {
    if (!confirmDeleteId) return null;
    const target = students.find((s) => s.id === confirmDeleteId);
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm student removal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-md rounded-xl border border-[#24322A] bg-[#111714] p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
            Remove Student Profile?
          </h3>
          <p className="text-xs text-[#9EB0A5] leading-relaxed">
            This will remove <strong className="text-[#E8EFEA]">{target?.name}</strong>{' '}
            from <span className="font-mono">studentdata.json</span>. Historical
            fasting records in <span className="font-mono">switchoff.json</span>{' '}
            remain preserved. Administrator authorization is required.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#9EB0A5] hover:bg-[#1A241E]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDeleteStudent(confirmDeleteId)}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold"
            >
              {submitting ? 'Removing...' : 'Confirm Remove'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#7D8F84]">
            {students.length} registered participants · Device specs stored once
            per student
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register Student</span>
        </button>
      </div>

      {students.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#24322A] bg-[#111714] p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
            <Smartphone className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
              No Students Registered Yet
            </h3>
            <p className="text-xs text-[#8D9F94] leading-relaxed">
              Add your Green Club members along with their smartphone battery
              capacity, charger wattage, and normal runtime to start tracking
              mobile fasting sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Register First Student</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {aggregates.map((agg) => {
            const { student } = agg;
            return (
              <div
                key={student.id}
                className="rounded-xl border border-[#222E27] bg-[#111714] p-5 flex flex-col justify-between gap-5 hover:border-[#2E4136] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center font-display font-semibold text-sm text-emerald-300 shrink-0">
                      {student.avatarInitials || getInitials(student.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-[#E8EFEA] truncate">
                        {student.name}
                      </h3>
                      <p className="text-xs text-[#8D9F94] truncate">
                        {student.phoneManufacturer
                          ? `${student.phoneManufacturer} · `
                          : ''}
                        {student.phoneModel}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#6F8176] shrink-0">
                    {student.id}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#1B251F] text-xs">
                  <div>
                    <div className="text-[#7D8F84]">Fasting</div>
                    <div className="font-mono tabular-nums font-medium text-emerald-400 mt-0.5">
                      {agg.totalHours.toFixed(1)}h
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7D8F84]">Est. Energy</div>
                    <div className="font-mono tabular-nums font-medium text-[#E8EFEA] mt-0.5">
                      {agg.totalWh.toFixed(2)} Wh
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7D8F84]">Est. Saved</div>
                    <div className="font-mono tabular-nums font-medium text-[#E8EFEA] mt-0.5">
                      {formatCurrencyINR(agg.totalMoneyINR)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[#8D9F94] font-mono">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {student.batteryCapacityMah}mAh · {student.chargerWattage}W
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(student)}
                      aria-label={`Edit ${student.name}`}
                      className="p-1.5 rounded-md text-[#8D9F94] hover:text-[#E8EFEA] hover:bg-[#1A241E]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStudentId(student.id)}
                      className="px-3 py-1.5 rounded-lg border border-[#24322A] bg-[#161E1A] hover:bg-[#1D2822] text-[#E8EFEA] font-medium transition-colors whitespace-nowrap"
                    >
                      View Profile
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderFormModal()}
      {renderDeleteModal()}
    </div>
  );
}
