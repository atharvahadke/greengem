export type NavigationSection =
  | 'dashboard'
  | 'log'
  | 'students'
  | 'analytics'
  | 'leaderboard'
  | 'settings';

export type TimeRangeKey = 'today' | '7d' | 'month' | 'all' | 'custom';

export type SyncStatusState =
  | 'connected'
  | 'syncing'
  | 'saved'
  | 'failed'
  | 'unsaved';

export type AuthRole = 'none' | 'member' | 'admin';

export interface Student {
  id: string;
  name: string;
  phoneManufacturer?: string;
  phoneModel: string;
  batteryCapacityMah: number;
  batteryVoltage: number;
  chargerWattage: number;
  fullChargeTimeMinutes: number;
  normalBatteryRuntimeHours: number;
  switchedOffRuntimeHours?: number;
  avatarInitials?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DeviceSnapshot {
  batteryCapacityMah: number;
  batteryVoltage: number;
  chargerWattage: number;
  fullChargeTimeMinutes: number;
  normalBatteryRuntimeHours: number;
  switchedOffRuntimeHours?: number;
  chargingEfficiency: number;
}

export interface FastingSession {
  id: string;
  studentId: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  batteryEnergyConservedWh?: number;
  chargingTimeAvoidedMinutes?: number;
  electricitySavedWh: number;
  electricitySavedKwh: number;
  moneySavedINR: number;
  electricityRate: number;
  calculationVersion: number;
  deviceSnapshot: DeviceSnapshot;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppSettings {
  electricityRate: number;
  currency: string;
  defaultBatteryVoltage: number;
  chargingEfficiency: number;
  timezone: string;
  calculationVersion: number;
}

export interface EnergyCalculationResult {
  durationMinutes: number;
  durationHours: number;
  batteryEnergyWh: number;
  fullChargeEnergyWh: number;
  averageChargingPowerW: number;
  normalConsumptionRateW: number;
  switchedOffConsumptionRateW: number;
  assumedNegligibleSwitchedOff: boolean;
  batteryEnergyConservedWh: number;
  electricitySavedWh: number;
  electricitySavedKwh: number;
  chargingTimeAvoidedHours: number;
  chargingTimeAvoidedMinutes: number;
  moneySavedINR: number;
  chargerValidationWarning: string | null;
}

export interface GitHubSyncInfo {
  status: SyncStatusState;
  mode: 'github' | 'sandbox' | 'unconfigured';
  lastSyncedAt: string | null;
  lastCommitSha: string | null;
  lastCommitMessage: string | null;
  errorMessage: string | null;
  errorCode?: string | null;
}

export interface ClubDataPayload {
  students: Student[];
  sessions: FastingSession[];
  settings: AppSettings;
  meta: {
    mode: 'github' | 'sandbox' | 'unconfigured';
    branch?: string;
    repo?: string;
    lastSyncedAt: string;
    lastCommitSha: string | null;
    lastCommitMessage: string | null;
    errorMessage?: string | null;
    errorCode?: string | null;
  };
}

export interface StudentValidationInput {
  name: string;
  phoneManufacturer?: string;
  phoneModel: string;
  batteryCapacityMah: number;
  batteryVoltage: number;
  chargerWattage: number;
  fullChargeTimeMinutes: number;
  normalBatteryRuntimeHours: number;
  switchedOffRuntimeHours?: number;
  avatarInitials?: string;
}

export interface SessionInputPayload {
  id: string;
  studentId: string;
  startTime: string;
  endTime: string;
  notes?: string;
}
