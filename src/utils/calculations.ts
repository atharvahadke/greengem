import type {
  AppSettings,
  DeviceSnapshot,
  EnergyCalculationResult,
  FastingSession,
  SessionInputPayload,
  Student,
  StudentValidationInput,
} from '../types';

export interface CalculationParams {
  durationMinutes: number;
  device: Pick<
    DeviceSnapshot,
    | 'batteryCapacityMah'
    | 'batteryVoltage'
    | 'chargerWattage'
    | 'fullChargeTimeMinutes'
    | 'normalBatteryRuntimeHours'
    | 'switchedOffRuntimeHours'
    | 'chargingEfficiency'
  >;
  electricityRate: number;
}

/**
 * Centralized, deterministic 8-step physics & tariff calculation engine.
 * Preserves full floating-point precision internally and guards against invalid/negative values.
 */
export function calculateFastingSavings(
  params: CalculationParams
): EnergyCalculationResult {
  const { durationMinutes, device, electricityRate } = params;

  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error('Fasting duration must be greater than zero minutes.');
  }
  if (!Number.isFinite(electricityRate) || electricityRate < 0) {
    throw new Error('Electricity tariff must be a non-negative number.');
  }

  const {
    batteryCapacityMah,
    batteryVoltage,
    chargerWattage,
    fullChargeTimeMinutes,
    normalBatteryRuntimeHours,
    switchedOffRuntimeHours,
    chargingEfficiency,
  } = device;

  if (
    batteryCapacityMah <= 0 ||
    batteryVoltage <= 0 ||
    chargerWattage <= 0 ||
    fullChargeTimeMinutes <= 0 ||
    normalBatteryRuntimeHours <= 0 ||
    chargingEfficiency <= 0 ||
    chargingEfficiency > 1
  ) {
    throw new Error('Invalid device or charging efficiency parameters.');
  }

  // Step 1: Battery energy capacity (Wh)
  const batteryEnergyWh = (batteryCapacityMah * batteryVoltage) / 1000;

  // Step 2: Energy required for a full charge (Wh)
  const fullChargeEnergyWh = batteryEnergyWh / chargingEfficiency;

  // Step 3: Average charging power (W)
  const fullChargeTimeHours = fullChargeTimeMinutes / 60;
  const averageChargingPowerW = fullChargeEnergyWh / fullChargeTimeHours;

  let chargerValidationWarning: string | null = null;
  if (averageChargingPowerW > chargerWattage * 1.1) {
    chargerValidationWarning = `Estimated average charging power (${averageChargingPowerW.toFixed(1)} W) exceeds the charger's rated ${chargerWattage} W capacity. Verify full charge time or charger rating.`;
  }

  // Step 4: Estimated battery consumption during normal usage (Wh/hour)
  const normalConsumptionRateW = batteryEnergyWh / normalBatteryRuntimeHours;

  // Step 5: Estimated battery energy conserved (Wh)
  const hasSwitchedOffRuntime =
    typeof switchedOffRuntimeHours === 'number' &&
    Number.isFinite(switchedOffRuntimeHours) &&
    switchedOffRuntimeHours > 0;

  const switchedOffConsumptionRateW = hasSwitchedOffRuntime
    ? batteryEnergyWh / switchedOffRuntimeHours
    : 0;

  const netConsumptionRateW = Math.max(
    0,
    normalConsumptionRateW - switchedOffConsumptionRateW
  );
  const durationHours = durationMinutes / 60;
  const batteryEnergyConservedWh = netConsumptionRateW * durationHours;

  // Step 6: Estimated electricity saved (Wh & kWh)
  const electricitySavedWh = batteryEnergyConservedWh / chargingEfficiency;
  const electricitySavedKwh = electricitySavedWh / 1000;

  // Step 7: Equivalent charging time avoided (hours & minutes)
  const chargingTimeAvoidedHours =
    averageChargingPowerW > 0 ? electricitySavedWh / averageChargingPowerW : 0;
  const chargingTimeAvoidedMinutes = chargingTimeAvoidedHours * 60;

  // Step 8: Financial savings (INR)
  const moneySavedINR = Math.max(0, electricitySavedKwh * electricityRate);

  return {
    durationMinutes,
    durationHours,
    batteryEnergyWh,
    fullChargeEnergyWh,
    averageChargingPowerW,
    normalConsumptionRateW,
    switchedOffConsumptionRateW,
    assumedNegligibleSwitchedOff: !hasSwitchedOffRuntime,
    batteryEnergyConservedWh,
    electricitySavedWh,
    electricitySavedKwh,
    chargingTimeAvoidedHours,
    chargingTimeAvoidedMinutes,
    moneySavedINR,
    chargerValidationWarning,
  };
}

export function buildDeviceSnapshot(
  student: Student,
  settings: AppSettings
): DeviceSnapshot {
  const snapshot: DeviceSnapshot = {
    batteryCapacityMah: student.batteryCapacityMah,
    batteryVoltage: student.batteryVoltage || settings.defaultBatteryVoltage,
    chargerWattage: student.chargerWattage,
    fullChargeTimeMinutes: student.fullChargeTimeMinutes,
    normalBatteryRuntimeHours: student.normalBatteryRuntimeHours,
    chargingEfficiency: settings.chargingEfficiency,
  };
  if (
    typeof student.switchedOffRuntimeHours === 'number' &&
    Number.isFinite(student.switchedOffRuntimeHours) &&
    student.switchedOffRuntimeHours > 0
  ) {
    snapshot.switchedOffRuntimeHours = student.switchedOffRuntimeHours;
  }
  return snapshot;
}

export function validateStudentInput(
  input: StudentValidationInput
): string | null {
  const name = (input.name ?? '').trim();
  const phoneModel = (input.phoneModel ?? '').trim();

  if (name.length < 2 || name.length > 80) {
    return 'Full name must be between 2 and 80 characters.';
  }
  if (phoneModel.length < 2 || phoneModel.length > 100) {
    return 'Phone manufacturer and model must be between 2 and 100 characters.';
  }
  if (
    !Number.isFinite(input.batteryCapacityMah) ||
    input.batteryCapacityMah < 500 ||
    input.batteryCapacityMah > 25000
  ) {
    return 'Battery capacity must be between 500 and 25,000 mAh.';
  }
  if (
    !Number.isFinite(input.batteryVoltage) ||
    input.batteryVoltage < 2.5 ||
    input.batteryVoltage > 6.0
  ) {
    return 'Nominal battery voltage must be between 2.5 V and 6.0 V.';
  }
  if (
    !Number.isFinite(input.chargerWattage) ||
    input.chargerWattage < 1 ||
    input.chargerWattage > 300
  ) {
    return 'Charger rated power must be between 1 W and 300 W.';
  }
  if (
    !Number.isFinite(input.fullChargeTimeMinutes) ||
    input.fullChargeTimeMinutes < 5 ||
    input.fullChargeTimeMinutes > 600
  ) {
    return 'Full charge time (0% to 100%) must be between 5 and 600 minutes.';
  }
  if (
    !Number.isFinite(input.normalBatteryRuntimeHours) ||
    input.normalBatteryRuntimeHours < 1 ||
    input.normalBatteryRuntimeHours > 200
  ) {
    return 'Estimated normal battery runtime must be between 1 and 200 hours.';
  }
  if (
    input.switchedOffRuntimeHours !== undefined &&
    input.switchedOffRuntimeHours !== null
  ) {
    if (
      !Number.isFinite(input.switchedOffRuntimeHours) ||
      input.switchedOffRuntimeHours <= input.normalBatteryRuntimeHours ||
      input.switchedOffRuntimeHours > 5000
    ) {
      return 'Switched-off runtime (if provided) must exceed normal runtime and be under 5,000 hours.';
    }
  }
  return null;
}

export function validateSessionInput(
  input: SessionInputPayload,
  existingSessions: FastingSession[],
  options?: {
    ignoreSessionId?: string;
    nowMs?: number;
  }
): { error: string | null; durationMinutes: number } {
  const startMs = Date.parse(input.startTime);
  const endMs = Date.parse(input.endTime);
  const nowMs = options?.nowMs ?? Date.now();

  if (!input.studentId || !input.studentId.trim()) {
    return { error: 'Please select a registered student.', durationMinutes: 0 };
  }
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return {
      error: 'Please enter valid switch-off and switch-on dates and times.',
      durationMinutes: 0,
    };
  }
  if (endMs <= startMs) {
    return {
      error: 'Switch-on timestamp must be strictly after switch-off timestamp.',
      durationMinutes: 0,
    };
  }

  // Allow up to 60 seconds clock drift when checking future completed-session timestamps
  if (endMs > nowMs + 60_000) {
    return {
      error:
        'Completed fasting sessions cannot end in the future. Please check the switch-on date and time.',
      durationMinutes: 0,
    };
  }

  const durationMinutes = Math.round((endMs - startMs) / 60_000);
  if (durationMinutes < 1) {
    return {
      error: 'Fasting session duration must be at least 1 minute.',
      durationMinutes: 0,
    };
  }
  if (durationMinutes > 14 * 24 * 60) {
    return {
      error: 'Single fasting session cannot exceed 14 days (336 hours).',
      durationMinutes: 0,
    };
  }

  // Overlap detection for the same student
  for (const existing of existingSessions) {
    if (options?.ignoreSessionId && existing.id === options.ignoreSessionId) {
      continue;
    }
    if (existing.studentId !== input.studentId) {
      continue;
    }
    const existingStart = Date.parse(existing.startTime);
    const existingEnd = Date.parse(existing.endTime);
    if (!Number.isFinite(existingStart) || !Number.isFinite(existingEnd)) {
      continue;
    }
    // Strict overlap: [start, end) intersects [existingStart, existingEnd)
    if (startMs < existingEnd && endMs > existingStart) {
      return {
        error: `This session overlaps with an existing session for this student (${new Date(
          existingStart
        ).toLocaleString()} – ${new Date(existingEnd).toLocaleString()}).`,
        durationMinutes: 0,
      };
    }
  }

  return { error: null, durationMinutes };
}

export function validateSettingsInput(settings: Partial<AppSettings>): string | null {
  if (
    settings.electricityRate === undefined ||
    !Number.isFinite(settings.electricityRate) ||
    settings.electricityRate < 0.1 ||
    settings.electricityRate > 100
  ) {
    return 'Electricity tariff must be between ₹0.10 and ₹100 per kWh.';
  }
  if (
    settings.chargingEfficiency === undefined ||
    !Number.isFinite(settings.chargingEfficiency) ||
    settings.chargingEfficiency < 0.3 ||
    settings.chargingEfficiency > 1.0
  ) {
    return 'Charging efficiency must be between 30% (0.30) and 100% (1.00).';
  }
  if (
    settings.defaultBatteryVoltage === undefined ||
    !Number.isFinite(settings.defaultBatteryVoltage) ||
    settings.defaultBatteryVoltage < 2.5 ||
    settings.defaultBatteryVoltage > 6.0
  ) {
    return 'Default battery voltage must be between 2.5 V and 6.0 V.';
  }
  if (!settings.timezone || !settings.timezone.trim()) {
    return 'Timezone is required.';
  }
  return null;
}

export function formatCurrencyINR(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return '₹0.00';
  }
  if (amount < 1) {
    return `₹${amount.toFixed(6)}`;
  }
  if (amount < 100) {
    return `₹${amount.toFixed(4)}`;
  }
  return `₹${amount.toFixed(2)}`;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return '0m';
  }
  const rounded = Math.round(minutes);
  const days = Math.floor(rounded / (24 * 60));
  const hours = Math.floor((rounded % (24 * 60)) / 60);
  const mins = rounded % 60;
  if (days > 0) {
    return `${days}d ${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

export function formatHoursDecimal(minutes: number, decimals = 2): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return `0.${'0'.repeat(decimals)} hrs`;
  }
  return `${(minutes / 60).toFixed(decimals)} hrs`;
}

export function formatEnergyWh(wh: number): string {
  if (!Number.isFinite(wh) || wh <= 0) return '0.00 Wh';
  if (wh < 10) return `${wh.toFixed(3)} Wh`;
  return `${wh.toFixed(2)} Wh`;
}

export function formatEnergyKwh(kwh: number): string {
  if (!Number.isFinite(kwh) || kwh <= 0) return '0.000000 kWh';
  return `${kwh.toFixed(6)} kWh`;
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
