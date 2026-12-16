export const PAYDAY_LAST = 'LAST' as const;

export const HOURLY_LEAVE_POLICY = {
  OVERTIME_FIRST: 'OVERTIME_FIRST',
  BASE_PAY: 'BASE_PAY',
} as const;
export type HourlyLeavePolicy = typeof HOURLY_LEAVE_POLICY[keyof typeof HOURLY_LEAVE_POLICY];

export type SalaryType = 'GROSS' | 'NET';
export type WorkSchedule = 'MON_FRI' | 'MON_SAT' | 'EVERY_DAY';
export type ShiftPattern = 'TWO_SHIFT' | 'THREE_SHIFT' | 'FIXED_DAY' | 'FIXED_NIGHT';
export type LeaveType = 'ANNUAL' | 'UNPAID' | 'SICK' | 'EXCUSE' | 'MATERNITY' | 'BEREAVEMENT' | 'SOCIAL' | 'HOURLY' | 'HOLIDAY';
export type ExtraIncomeType = 'BONUS' | 'TRANSPORT' | 'FOOD' | 'SOCIAL' | 'PERFORMANCE' | 'OTHER';
export type ExtraIncomeFrequency = 'MONTHLY' | 'ONCE' | 'QUARTERLY' | 'BIANNUAL' | 'ANNUAL';

export type Settings = {
  salaryMinor: number;
  salaryType: SalaryType;
  payday: string;
  besEnabled: boolean;
  besRateBp: number;
  workSchedule: WorkSchedule;
  shiftPattern: ShiftPattern;
  startDate: string | null;
  setupCompleted: boolean;
  hourlyLeavePolicy: HourlyLeavePolicy;
  /** Hafta içi fazla mesai ek yüzdesi (bp). 5000 = %50 extra → toplam 1.5×. */
  weekdayExtraBp: number;
  /** Pazar / dinlenme günü çalışma ek yüzdesi (bp). 10000 = %100 extra → toplam 2×. */
  restDayExtraBp: number;
  /** Resmî tatil çalışma ek yüzdesi (bp). 10000 = %100 extra. */
  holidayExtraBp: number;
  /** Kullanıcının girdiği yıllık izin bakiyesi (gün, eksi olabilir). null = girilmedi. */
  annualLeaveOpeningDays?: number | null;
  /** Bakiyenin girildiği tarih (YYYY-MM-DD). */
  annualLeaveOpeningAsOf?: string | null;
  /** Bakiyenin girildiği an (ISO). Bundan sonra işaretlenen izinler, tarihi geçmişte olsa da düşülür. */
  annualLeaveOpeningSetAt?: string | null;
  /** 18 yaş altı veya 50 yaş ve üstü: yıllık izin en az 20 gün. */
  annualLeaveMinimum20?: boolean;
};

export type DayEntry = {
  localDate: string;
  shiftOverrideId: string | null;
  overtimeMinutes: number;
  lateEarlyMinutes: number;
  leaveType: LeaveType | null;
  leaveHalfDay: boolean;
  leaveHours: number;
  deductOverride: boolean | null;
  note: string | null;
};

export type ExtraIncome = {
  id: string;
  type: ExtraIncomeType;
  customName: string | null;
  amountMinor: number;
  frequency: ExtraIncomeFrequency;
  firstPaymentDate: string | null;
  createdAt: string;
};

export type DayStatus = 'WORKED' | 'OFF' | 'LEAVE' | 'HOLIDAY' | 'NOT_EMPLOYED';

export type DerivedDay = {
  localDate: string;
  status: DayStatus;
  leaveType: LeaveType | null;
  leaveHalfDay: boolean;
  leaveHours: number;
  overtimeMinutes: number;
  lateEarlyMinutes: number;
  isHoliday: boolean;
  isWeekend: boolean;
  /** true: Pazar günü (tüm takvim); hafta içi oranı yerine dinlenme günü oranı uygulanır. */
  isRestDay: boolean;
  shiftTemplateId: string | null;
  shiftNominalMinutes: number;
  note: string | null;
};

export type MonthlyStatement = {
  periodStart: string;
  periodEnd: string;
  salaryType: SalaryType;
  baseSalaryMinor: number;
  workedDays: number;
  totalDays: number;
  scheduledOvertimeMinutes: number;
  manualOvertimeMinutes: number;
  overtimeMinutes: number;
  overtimeMinor: number;
  holidayBonusMinor: number;
  restDayWorkMinutes: number;
  restDayWorkMinor: number;
  holidayWorkMinutes: number;
  holidayWorkMinor: number;
  deductionMinor: number;
  extraIncomeMinor: number;
  besDeductionMinor: number;
  grossMinor: number;
  sgkWorkerMinor: number;
  unemploymentWorkerMinor: number;
  stampTaxMinor: number;
  incomeTaxMinor: number;
  netMinor: number;
  hourlyLeaveOffsetMinutes: number;
  hourlyLeaveDeductionMinor: number;
  /** Asgari ücret muafiyeti — gelir vergisi (0 when salaryType is NET). */
  incomeTaxExemptionMinor?: number;
  /** Asgari ücret muafiyeti — damga vergisi (0 when salaryType is NET). */
  stampTaxExemptionMinor?: number;
  salarySlices?: { from: string; to: string; salaryMinor: number }[];
  /** Set when employment started within this period, e.g. "16 Kasım'da başladın · 15/30 gün" */
  startDateNote?: string;
};

export type AnnualLeaveResult = {
  earnedDays: number;
  usedDays: number;
  remainingDays: number;
};
