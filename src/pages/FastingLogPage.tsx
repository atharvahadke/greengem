import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Calculator,
  CheckCircle2,
  Clock,
  Edit3,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useClub } from '../context/ClubContext';
import type { FastingSession } from '../types';
import {
  buildDeviceSnapshot,
  calculateFastingSavings,
  formatCurrencyINR,
  formatDuration,
  formatEnergyKwh,
  formatEnergyWh,
  validateSessionInput,
} from '../utils/calculations';

type SortField = 'date' | 'duration' | 'electricity' | 'money';

function formatLocalDateTimeInputs(isoString: string): {
  date: string;
  time: string;
} {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) {
    return { date: '', time: '' };
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

function getDefaultTimes(): {
  offDate: string;
  offTime: string;
  onDate: string;
  onTime: string;
} {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const off = formatLocalDateTimeInputs(oneHourAgo.toISOString());
  const on = formatLocalDateTimeInputs(now.toISOString());
  return {
    offDate: off.date,
    offTime: off.time,
    onDate: on.date,
    onTime: on.time,
  };
}

function combineDateTimeToIso(dateStr: string, timeStr: string): string {
  if (!dateStr || !timeStr) return '';
  const local = new Date(`${dateStr}T${timeStr}:00`);
  if (Number.isNaN(local.getTime())) return '';
  return local.toISOString();
}

export function FastingLogPage({
  onGoToStudents,
}: {
  onGoToStudents: () => void;
}) {
  const {
    students,
    sessions,
    settings,
    saveNewSession,
    saveUpdatedSession,
    removeSession,
    setUnsavedSource,
    retryLastFailedMutation,
    hasFailedMutation,
  } = useClub();

  const defaults = useMemo(() => getDefaultTimes(), []);
  const [studentId, setStudentId] = useState<string>('');
  const [offDate, setOffDate] = useState(defaults.offDate);
  const [offTime, setOffTime] = useState(defaults.offTime);
  const [onDate, setOnDate] = useState(defaults.onDate);
  const [onTime, setOnTime] = useState(defaults.onTime);
  const [notes, setNotes] = useState('');
  const [pendingIdempotencyId, setPendingIdempotencyId] = useState<string>(() =>
    `session-${crypto.randomUUID().slice(0, 8)}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // History filters & sorting
  const [filterStudent, setFilterStudent] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);

  // Edit modal state
  const [editingSession, setEditingSession] = useState<FastingSession | null>(
    null
  );
  const [editOffDate, setEditOffDate] = useState('');
  const [editOffTime, setEditOffTime] = useState('');
  const [editOnDate, setEditOnDate] = useState('');
  const [editOnTime, setEditOnTime] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<FastingSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!studentId && students.length > 0) {
      setStudentId(students[0].id);
    }
  }, [students, studentId]);

  const startIso = combineDateTimeToIso(offDate, offTime);
  const endIso = combineDateTimeToIso(onDate, onTime);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId) ?? null,
    [students, studentId]
  );

  // Track unsaved edits in memory and clear on unmount
  useEffect(() => {
    const dirty = notes.trim().length > 0 || submitError !== null;
    setUnsavedSource('fasting-log-form', dirty);
  }, [notes, submitError, setUnsavedSource]);

  useEffect(() => {
    return () => setUnsavedSource('fasting-log-form', false);
  }, [setUnsavedSource]);

  const livePreview = useMemo(() => {
    if (!selectedStudent || !startIso || !endIso) {
      return { valid: false as const, error: 'Select student and valid timestamps.' };
    }
    const validation = validateSessionInput(
      {
        id: pendingIdempotencyId,
        studentId: selectedStudent.id,
        startTime: startIso,
        endTime: endIso,
        notes,
      },
      sessions
    );
    if (validation.error) {
      return { valid: false as const, error: validation.error };
    }
    const snapshot = buildDeviceSnapshot(selectedStudent, settings);
    const calc = calculateFastingSavings({
      durationMinutes: validation.durationMinutes,
      device: snapshot,
      electricityRate: settings.electricityRate,
    });
    return { valid: true as const, calc };
  }, [
    selectedStudent,
    startIso,
    endIso,
    pendingIdempotencyId,
    notes,
    sessions,
    settings,
  ]);

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!selectedStudent) {
      setSubmitError('Please register and select a student first.');
      return;
    }
    if (!livePreview.valid) {
      setSubmitError(livePreview.error);
      return;
    }

    setSubmitting(true);
    try {
      await saveNewSession({
        id: pendingIdempotencyId,
        studentId: selectedStudent.id,
        startTime: startIso,
        endTime: endIso,
        notes: notes.trim(),
      });
      setSubmitSuccess(
        `Session saved for ${selectedStudent.name} (${formatDuration(
          livePreview.calc.durationMinutes
        )} · Est. ${formatEnergyWh(livePreview.calc.electricitySavedWh)}).`
      );
      setNotes('');
      setPendingIdempotencyId(`session-${crypto.randomUUID().slice(0, 8)}`);
      setUnsavedSource('fasting-log-form', false);
    } catch (err) {
      // Preserve form inputs & same idempotency ID so user can retry safely
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Failed to save session. Your form values are preserved in memory.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (session: FastingSession) => {
    const startParts = formatLocalDateTimeInputs(session.startTime);
    const endParts = formatLocalDateTimeInputs(session.endTime);
    setEditingSession(session);
    setEditOffDate(startParts.date);
    setEditOffTime(startParts.time);
    setEditOnDate(endParts.date);
    setEditOnTime(endParts.time);
    setEditNotes(session.notes);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    setEditError(null);

    const nextStart = combineDateTimeToIso(editOffDate, editOffTime);
    const nextEnd = combineDateTimeToIso(editOnDate, editOnTime);

    const validation = validateSessionInput(
      {
        id: editingSession.id,
        studentId: editingSession.studentId,
        startTime: nextStart,
        endTime: nextEnd,
        notes: editNotes,
      },
      sessions,
      { ignoreSessionId: editingSession.id }
    );
    if (validation.error) {
      setEditError(validation.error);
      return;
    }

    setEditSaving(true);
    try {
      await saveUpdatedSession({
        id: editingSession.id,
        studentId: editingSession.studentId,
        startTime: nextStart,
        endTime: nextEnd,
        notes: editNotes.trim(),
      });
      setEditingSession(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to update session.'
      );
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeSession(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to delete session.'
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const studentNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of students) m.set(s.id, s.name);
    return m;
  }, [students]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sessions.filter((s) => {
      if (filterStudent !== 'all' && s.studentId !== filterStudent) {
        return false;
      }
      if (filterDate) {
        const localDate = formatLocalDateTimeInputs(s.startTime).date;
        if (localDate !== filterDate) return false;
      }
      if (q) {
        const name = (studentNameMap.get(s.studentId) ?? '').toLowerCase();
        const matches =
          name.includes(q) ||
          s.notes.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let diff = 0;
      switch (sortField) {
        case 'date':
          diff = Date.parse(a.startTime) - Date.parse(b.startTime);
          break;
        case 'duration':
          diff = a.durationMinutes - b.durationMinutes;
          break;
        case 'electricity':
          diff = a.electricitySavedWh - b.electricitySavedWh;
          break;
        case 'money':
          diff = a.moneySavedINR - b.moneySavedINR;
          break;
      }
      return sortAsc ? diff : -diff;
    });
  }, [
    sessions,
    filterStudent,
    filterDate,
    searchQuery,
    sortField,
    sortAsc,
    studentNameMap,
  ]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Entry Form + Live Calculation Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-[#222E27] bg-[#111714] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#1D2821] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#E8EFEA]">
                Record Mobile Fasting Session
              </h2>
              <p className="text-xs text-[#7D8F84] mt-0.5">
                Supports overnight & multi-day switch-off windows · Device specs
                auto-loaded
              </p>
            </div>
            <Clock className="w-5 h-5 text-emerald-400 shrink-0" />
          </div>

          {students.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#24322A] p-6 text-center space-y-3">
              <p className="text-xs text-[#9EB0A5]">
                No registered students found. Register a student and their device
                configuration before logging a fasting session.
              </p>
              <button
                type="button"
                onClick={onGoToStudents}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] text-xs font-semibold hover:bg-emerald-400"
              >
                Go to Students Registration
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveSession} className="space-y-4">
              <div>
                <label
                  htmlFor="log-student"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Student Name *
                </label>
                <select
                  id="log-student"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} — {st.phoneModel} ({st.batteryCapacityMah} mAh)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="log-off-date"
                    className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                  >
                    Switch-Off Date *
                  </label>
                  <input
                    id="log-off-date"
                    type="date"
                    required
                    value={offDate}
                    onChange={(e) => setOffDate(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="log-off-time"
                    className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                  >
                    Switch-Off Start Time *
                  </label>
                  <input
                    id="log-off-time"
                    type="time"
                    required
                    value={offTime}
                    onChange={(e) => setOffTime(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="log-on-date"
                    className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                  >
                    Switch-On Date *
                  </label>
                  <input
                    id="log-on-date"
                    type="date"
                    required
                    value={onDate}
                    onChange={(e) => setOnDate(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="log-on-time"
                    className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                  >
                    Switch-On Time *
                  </label>
                  <input
                    id="log-on-time"
                    type="time"
                    required
                    value={onTime}
                    onChange={(e) => setOnTime(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="log-notes"
                  className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
                >
                  Notes (Optional)
                </label>
                <input
                  id="log-notes"
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Overnight sleep fast, afternoon library study"
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] placeholder:text-[#5B6D62] focus:outline-none focus:border-emerald-500"
                />
              </div>

              {submitError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200">
                  <span className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{submitError}</span>
                  </span>
                  {hasFailedMutation && (
                    <button
                      type="button"
                      onClick={() => void retryLastFailedMutation()}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-medium"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              {submitSuccess && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 flex items-center gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{submitSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#1D2821]">
                <span className="text-[11px] text-[#7D8F84]">
                  Unsaved data stays in memory only (no browser storage).
                </span>
                <button
                  type="submit"
                  disabled={submitting || !livePreview.valid}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {submitting ? 'Committing to GitHub...' : 'Save Session'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Live Calculation Preview Panel */}
        <section className="lg:col-span-5 rounded-xl border border-[#222E27] bg-[#111714] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#1D2821] pb-4">
            <Calculator className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
              Live Savings Calculation Preview
            </h3>
          </div>

          {!livePreview.valid ? (
            <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 p-4 text-xs text-amber-200 leading-relaxed">
              {livePreview.error}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-3.5">
                  <div className="text-[11px] text-[#7D8F84]">
                    Total Fasting Duration
                  </div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#E8EFEA] mt-1">
                    {formatDuration(livePreview.calc.durationMinutes)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-3.5">
                  <div className="text-[11px] text-[#7D8F84]">
                    Est. Battery Conserved
                  </div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#E8EFEA] mt-1">
                    {formatEnergyWh(livePreview.calc.batteryEnergyConservedWh)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-3.5">
                  <div className="text-[11px] text-[#7D8F84]">
                    Charging Time Avoided
                  </div>
                  <div className="font-mono tabular-nums text-base font-semibold text-emerald-300 mt-1">
                    {livePreview.calc.chargingTimeAvoidedMinutes.toFixed(1)} min
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E2A23] bg-[#0D1310] p-3.5">
                  <div className="text-[11px] text-[#7D8F84]">
                    Est. Electricity Saved
                  </div>
                  <div className="font-mono tabular-nums text-base font-semibold text-emerald-400 mt-1">
                    {formatEnergyWh(livePreview.calc.electricitySavedWh)}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-[#7D8F84]">
                    {formatEnergyKwh(livePreview.calc.electricitySavedKwh)}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#9EB0A5]">
                    Estimated Financial Savings
                  </div>
                  <div className="text-[11px] text-[#7D8F84]">
                    At ₹{settings.electricityRate.toFixed(2)}/kWh ·{' '}
                    {(settings.chargingEfficiency * 100).toFixed(0)}% efficiency
                  </div>
                </div>
                <div className="font-mono tabular-nums text-xl font-semibold text-emerald-300">
                  {formatCurrencyINR(livePreview.calc.moneySavedINR)}
                </div>
              </div>

              {livePreview.calc.assumedNegligibleSwitchedOff && (
                <p className="text-[11px] text-[#7D8F84] leading-relaxed">
                  Assumption: Switched-off standby consumption is treated as
                  negligible because no switched-off runtime was configured for
                  this device.
                </p>
              )}

              {livePreview.calc.chargerValidationWarning && (
                <p className="text-[11px] text-amber-300 leading-relaxed">
                  Note: {livePreview.calc.chargerValidationWarning}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Fasting History Interface */}
      <section className="rounded-xl border border-[#222E27] bg-[#111714] overflow-hidden">
        <div className="p-5 border-b border-[#1D2821] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
              Fasting Session History ({filteredHistory.length})
            </h3>
            <p className="text-xs text-[#7D8F84]">
              Search, filter, sort, edit, or delete logged sessions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7D8F84] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search sessions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or notes..."
                className="rounded-lg border border-[#24322A] bg-[#0B100E] pl-8 pr-3 py-1.5 text-xs text-[#E8EFEA] placeholder:text-[#5B6D62] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              aria-label="Filter by student"
              value={filterStudent}
              onChange={(e) => setFilterStudent(e.target.value)}
              className="rounded-lg border border-[#24322A] bg-[#0B100E] px-2.5 py-1.5 text-xs text-[#E8EFEA] focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Students</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Filter by date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="rounded-lg border border-[#24322A] bg-[#0B100E] px-2.5 py-1.5 text-xs text-[#E8EFEA] font-mono focus:outline-none focus:border-emerald-500"
            />
            {filterDate && (
              <button
                type="button"
                onClick={() => setFilterDate('')}
                className="text-xs text-[#8D9F94] hover:text-[#E8EFEA]"
              >
                Clear date
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#7D8F84]">
            No fasting sessions match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#1D2821] text-[#7D8F84]">
                  <th className="py-3 px-5 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-[#E8EFEA]"
                    >
                      <span>Switch-Off Window</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('duration')}
                      className="inline-flex items-center gap-1 hover:text-[#E8EFEA]"
                    >
                      <span>Duration</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('electricity')}
                      className="inline-flex items-center gap-1 hover:text-[#E8EFEA]"
                    >
                      <span>Est. Energy</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('money')}
                      className="inline-flex items-center gap-1 hover:text-[#E8EFEA]"
                    >
                      <span>Est. Saved</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-medium">Notes</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A241E]">
                {filteredHistory.map((sess) => {
                  const sName =
                    studentNameMap.get(sess.studentId) ?? sess.studentId;
                  return (
                    <tr key={sess.id} className="hover:bg-[#151D19]">
                      <td className="py-3.5 px-5 font-medium text-[#E8EFEA] whitespace-nowrap">
                        {sName}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[#9EB0A5] whitespace-nowrap">
                        {new Date(sess.startTime).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        →{' '}
                        {new Date(sess.endTime).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#E8EFEA] whitespace-nowrap">
                        {formatDuration(sess.durationMinutes)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                        {formatEnergyWh(sess.electricitySavedWh)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#E8EFEA] whitespace-nowrap">
                        {formatCurrencyINR(sess.moneySavedINR)}
                      </td>
                      <td className="py-3.5 px-4 text-[#8D9F94] max-w-[180px] truncate">
                        {sess.notes || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(sess)}
                            aria-label={`Edit session for ${sName}`}
                            className="p-1.5 rounded-md text-[#8D9F94] hover:text-emerald-300 hover:bg-[#1A241E]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sess)}
                            aria-label={`Delete session for ${sName}`}
                            className="p-1.5 rounded-md text-[#8D9F94] hover:text-rose-400 hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Session Modal */}
      {editingSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-session-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#24322A] bg-[#111714] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1D2821] pb-3">
              <h3
                id="edit-session-title"
                className="font-display text-base font-semibold text-[#E8EFEA]"
              >
                Edit Fasting Session
              </h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                aria-label="Close edit session dialog"
                className="p-1.5 rounded-lg text-[#7D8F84] hover:text-[#E8EFEA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9EB0A5] mb-1">
                    Switch-Off Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editOffDate}
                    onChange={(e) => setEditOffDate(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-xs text-[#E8EFEA] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9EB0A5] mb-1">
                    Switch-Off Time
                  </label>
                  <input
                    type="time"
                    required
                    value={editOffTime}
                    onChange={(e) => setEditOffTime(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-xs text-[#E8EFEA] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9EB0A5] mb-1">
                    Switch-On Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editOnDate}
                    onChange={(e) => setEditOnDate(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-xs text-[#E8EFEA] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9EB0A5] mb-1">
                    Switch-On Time
                  </label>
                  <input
                    type="time"
                    required
                    value={editOnTime}
                    onChange={(e) => setEditOnTime(e.target.value)}
                    className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-xs text-[#E8EFEA] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9EB0A5] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2 text-xs text-[#E8EFEA]"
                />
              </div>

              {editError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-2.5 text-xs text-rose-200">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSession(null)}
                  className="px-4 py-2 rounded-lg text-xs text-[#9EB0A5] hover:bg-[#1A241E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50"
                >
                  {editSaving ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete fasting session"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-[#24322A] bg-[#111714] p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#E8EFEA]">
              Delete Fasting Session?
            </h3>
            <p className="text-xs text-[#9EB0A5] leading-relaxed">
              Are you sure you want to delete the{' '}
              <strong className="text-[#E8EFEA]">
                {formatDuration(deleteTarget.durationMinutes)}
              </strong>{' '}
              session for{' '}
              <strong className="text-[#E8EFEA]">
                {studentNameMap.get(deleteTarget.studentId) ??
                  deleteTarget.studentId}
              </strong>
              ? This will commit the removal to GitHub.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#9EB0A5] hover:bg-[#1A241E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold"
              >
                {deleting ? 'Deleting...' : 'Delete Session'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
