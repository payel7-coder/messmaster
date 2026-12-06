import { Boarder, Deposit, DailyMealLog, BazaarCost, MiscellaneousCosts, CustomFixedBill, StandardFixedBillKey, MessSettings, MonthReport, BoarderSummary, SpecialMeal, MealBreakdown, BoarderExtraBill } from './types';

export interface BillingPeriod {
  month: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  extendedDays: number;     // Days extended into the next calendar month (0..7)
  shiftedStartDays: number; // Days shifted forward because previous month extended (0..7)
  isExtended: boolean;
  isShiftedStart: boolean;
}

/**
 * Adds (or subtracts) calendar days to a YYYY-MM-DD string using pure UTC arithmetic.
 */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Returns the previous YYYY-MM month string.
 */
export function getPrevYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const dt = new Date(Date.UTC(y, m - 2, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Returns the next YYYY-MM month string.
 */
export function getNextYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const dt = new Date(Date.UTC(y, m, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Computes the effective billing period [startDate..endDate] for a YYYY-MM month,
 * accounting for extended days on this month and any shifted start caused by the previous month extending.
 */
export function getBillingPeriod(
  yearMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): BillingPeriod {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) {
    return {
      month: yearMonth,
      startDate: `${yearMonth}-01`,
      endDate: `${yearMonth}-28`,
      extendedDays: 0,
      shiftedStartDays: 0,
      isExtended: false,
      isShiftedStart: false,
    };
  }
  const calDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const rawExt = Number(settings?.extendedMonths?.[yearMonth] || 0);
  const extendedDays = Math.max(0, Math.min(7, Math.floor(isNaN(rawExt) ? 0 : rawExt)));
  const prevMonth = getPrevYearMonth(yearMonth);
  const rawShift = Number(settings?.extendedMonths?.[prevMonth] || 0);
  const shiftedStartDays = Math.max(0, Math.min(7, Math.floor(isNaN(rawShift) ? 0 : rawShift)));

  let startDate = addDaysIso(`${yearMonth}-01`, shiftedStartDays);
  const endDate = addDaysIso(`${yearMonth}-${String(calDays).padStart(2, '0')}`, extendedDays);
  if (startDate > endDate) {
    startDate = `${yearMonth}-01`;
  }

  return {
    month: yearMonth,
    startDate,
    endDate,
    extendedDays,
    shiftedStartDays,
    isExtended: extendedDays > 0,
    isShiftedStart: shiftedStartDays > 0,
  };
}

/**
 * Checks if a YYYY-MM-DD date string belongs to the active YYYY-MM billing period.
 */
export function isSameMonth(
  dateStr: string,
  activeMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): boolean {
  if (!dateStr) return false;
  const period = getBillingPeriod(activeMonth, settings);
  if (!period.isExtended && !period.isShiftedStart) {
    return dateStr.startsWith(activeMonth);
  }
  return dateStr >= period.startDate && dateStr <= period.endDate;
}

/**
 * Checks if an individual boarder extra bill belongs to the active billing period,
 * preventing spillover date double-counting across extended/shifted months.
 */
export function isExtraBillInMonth(
  eb: BoarderExtraBill,
  activeMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): boolean {
  if (eb.date) {
    return isSameMonth(eb.date, activeMonth, settings);
  }
  return eb.month === activeMonth;
}

/**
 * Calculates the complete financial and meal report for the mess for a specific month.
 * Special feast / special meals are excluded from the regular daily meal rate, and their
 * cost is distributed strictly among the participating members who ate that meal.
 */
export function calculateReport(
  boarders: Boarder[],
  deposits: Deposit[],
  mealLogs: DailyMealLog[],
  bazaarCosts: BazaarCost[],
  miscCosts: MiscellaneousCosts,
  settings: MessSettings,
  specialMeals?: SpecialMeal[]
): MonthReport {
  const activeMonth = settings.currentMonth;
  const period = getBillingPeriod(activeMonth, settings);
  const activeBoarders = boarders.filter(b => b.isActive);
  const activeBoarderIds = new Set(activeBoarders.map(b => b.id));

  // Identify special meals active in this month's billing period
  const monthSpecialMeals = (specialMeals || settings.specialMeals || []).filter(sm =>
    isSameMonth(sm.date, activeMonth, settings)
  );
  const specialBazaarIds = new Set(
    monthSpecialMeals.map(sm => sm.bazaarCostId).filter(Boolean) as string[]
  );

  // 1. Filter and Sum Regular Bazaar Costs (Excluding Special Feast Meals)
  const filteredBazaar = bazaarCosts.filter(c => isSameMonth(c.date, activeMonth, settings));
  const regularBazaar = filteredBazaar.filter(c => !c.isSpecialMeal && !specialBazaarIds.has(c.id));
  const totalBazaarCost = regularBazaar.reduce((sum, item) => sum + item.amount, 0);

  // Total special meals / feast cost for the month
  const totalSpecialMealCost = Number(
    monthSpecialMeals.reduce((sum, sm) => sum + (sm.totalCost || 0), 0).toFixed(2)
  );

  // Identify individual boarder extra bills / fines active in this month's billing period
  const monthExtraBills: BoarderExtraBill[] = (settings.boarderExtraBills || []).filter(eb =>
    isExtraBillInMonth(eb, activeMonth, settings)
  );

  // 2. Filter and Sum Meals
  const filteredMeals = mealLogs.filter(log => isSameMonth(log.date, activeMonth, settings));
  
  // Calculate total meals of all active boarders
  let totalMeals = 0;
  const boarderMealCounts: Record<string, number> = {};
  
  // Initialize
  boarders.forEach(b => {
    boarderMealCounts[b.id] = 0;
  });

  filteredMeals.forEach(log => {
    Object.entries(log.meals).forEach(([boarderId, count]) => {
      // Only count meals for boarders that exist
      if (boarderMealCounts[boarderId] !== undefined) {
        boarderMealCounts[boarderId] += count;
        // Only add to total meals if the boarder is currently active in calculations
        if (activeBoarderIds.has(boarderId)) {
          totalMeals += count;
        }
      }
    });
  });

  // 3. Calculate Regular Meal Rate (Taka per meal) - strictly using regular bazaar costs
  const mealRate = totalMeals > 0 ? Number((totalBazaarCost / totalMeals).toFixed(4)) : 0;

  // 4. Calculate Shared Fixed Costs
  const customBillsTotal = (miscCosts.customBills || []).reduce(
    (sum, bill) => sum + (Number(bill.amount) || 0),
    0
  );

  const totalFixedCost = 
    miscCosts.cookerBill + 
    miscCosts.utilityBill + 
    miscCosts.gasBill + 
    miscCosts.wifiBill + 
    miscCosts.houseRent + 
    miscCosts.otherCosts + 
    customBillsTotal;

  const fixedCostShare = activeBoarders.length > 0 ? Number((totalFixedCost / activeBoarders.length).toFixed(2)) : 0;

  // 5. Filter and Sum Deposits (including Due Payments & Surplus Refunds)
  const filteredDeposits = deposits.filter(d => isSameMonth(d.date, activeMonth, settings));
  const boarderDeposits: Record<string, number> = {};
  const boarderRegularDeposits: Record<string, number> = {};
  const boarderDuePaid: Record<string, number> = {};
  const boarderSurplusRefunded: Record<string, number> = {};

  boarders.forEach(b => {
    boarderDeposits[b.id] = 0;
    boarderRegularDeposits[b.id] = 0;
    boarderDuePaid[b.id] = 0;
    boarderSurplusRefunded[b.id] = 0;
  });

  filteredDeposits.forEach(d => {
    if (boarderDeposits[d.boarderId] !== undefined) {
      const amt = Number(d.amount) || 0;
      boarderDeposits[d.boarderId] += amt;
      if (d.settlementType === 'due_payment') {
        boarderDuePaid[d.boarderId] += Math.abs(amt);
      } else if (d.settlementType === 'surplus_refund') {
        boarderSurplusRefunded[d.boarderId] += Math.abs(amt);
      } else {
        boarderRegularDeposits[d.boarderId] += amt;
      }
    }
  });

  const totalDeposits = Number(filteredDeposits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0).toFixed(2));

  // 6. Build Individual Summaries with Special Meal Distribution & Settlement Status
  const boardersReport: BoarderSummary[] = boarders.map(b => {
    const isBoarderActive = b.isActive;
    const meals = boarderMealCounts[b.id] || 0;
    
    // Regular meal cost
    const mealCost = isBoarderActive ? Number((meals * mealRate).toFixed(2)) : 0;
    const share = isBoarderActive ? fixedCostShare : 0;

    // Distribute special meal costs ONLY among boarders who participated
    let boarderSpecialMealShare = 0;
    monthSpecialMeals.forEach(sm => {
      if (sm.participantIds.includes(b.id)) {
        const participantCount = sm.participantIds.length;
        const individualShare = sm.customShares?.[b.id] !== undefined
          ? sm.customShares[b.id]
          : (participantCount > 0 ? (sm.totalCost / participantCount) : 0);
        boarderSpecialMealShare += individualShare;
      }
    });

    const specialMealCost = Number(boarderSpecialMealShare.toFixed(2));

    // Sum individual extra bills / fines assigned strictly to this boarder
    const extraBillCost = Number(
      monthExtraBills
        .filter(eb => eb.boarderId === b.id)
        .reduce((sum, eb) => sum + (Number(eb.amount) || 0), 0)
        .toFixed(2)
    );

    const totalCost = Number((mealCost + share + specialMealCost + extraBillCost).toFixed(2));
    const totalDep = Number((boarderDeposits[b.id] || 0).toFixed(2));
    const regularDeposit = Number((boarderRegularDeposits[b.id] || 0).toFixed(2));
    const duePaidAmount = Number((boarderDuePaid[b.id] || 0).toFixed(2));
    const surplusRefundedAmount = Number((boarderSurplusRefunded[b.id] || 0).toFixed(2));
    const rawBalance = Number((totalDep - totalCost).toFixed(2));
    const balance = Math.abs(rawBalance) < 0.01 ? 0 : rawBalance;

    let settlementStatus: BoarderSummary['settlementStatus'] = 'none';
    if (balance === 0 && duePaidAmount > 0 && surplusRefundedAmount === 0) {
      settlementStatus = 'due_settled';
    } else if (balance === 0 && surplusRefundedAmount > 0 && duePaidAmount === 0) {
      settlementStatus = 'surplus_settled';
    } else if (balance === 0 && (duePaidAmount > 0 || surplusRefundedAmount > 0)) {
      settlementStatus = 'settled';
    } else if (balance < 0 && duePaidAmount > 0) {
      settlementStatus = 'partial_due';
    } else if (balance > 0 && surplusRefundedAmount > 0) {
      settlementStatus = 'partial_surplus';
    }

    return {
      boarderId: b.id,
      boarderName: b.name,
      roomNo: b.roomNo,
      totalMeals: meals,
      mealCost,
      fixedCostShare: share,
      specialMealCost,
      extraBillCost,
      totalCost,
      totalDeposit: totalDep,
      balance,
      regularDeposit,
      duePaidAmount,
      surplusRefundedAmount,
      settlementStatus,
    };
  });

  const totalExtraBills = Number(
    boardersReport.reduce((sum, r) => sum + (r.extraBillCost || 0), 0).toFixed(2)
  );

  return {
    month: activeMonth,
    periodStart: period.startDate,
    periodEnd: period.endDate,
    extendedDays: period.extendedDays,
    shiftedStartDays: period.shiftedStartDays,
    totalMeals: Number(totalMeals.toFixed(1)),
    totalBazaarCost,
    totalSpecialMealCost,
    totalExtraBills,
    mealRate,
    totalFixedCost,
    totalDeposits,
    boardersReport,
    specialMeals: monthSpecialMeals,
    extraBills: monthExtraBills,
  };
}

/**
 * Gets all dates for a given month's billing period (YYYY-MM),
 * honoring extended days into the next month and shifted starts from the previous month.
 */
export function getDatesInMonth(
  yearMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): string[] {
  const { startDate, endDate } = getBillingPeriod(yearMonth, settings);
  const dates: string[] = [];
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 45) {
    dates.push(cur);
    cur = addDaysIso(cur, 1);
    guard++;
  }
  return dates;
}

/**
 * Formats a compact day label for grids/sheets.
 * Standard days render as "1".."31", while spillover next-month days render as "1/12", "2/12".
 */
export function formatBillingDayHeader(dateStr: string, activeMonth: string): string {
  const dayNum = parseInt(dateStr.slice(8, 10), 10);
  if (isNaN(dayNum)) return dateStr;
  if (dateStr.startsWith(activeMonth)) {
    return String(dayNum);
  }
  const monthNum = parseInt(dateStr.slice(5, 7), 10);
  return isNaN(monthNum) ? String(dayNum) : `${dayNum}/${monthNum}`;
}

/**
 * Formats YYYY-MM-DD concisely in UTC as "Dec 1".
 */
export function formatShortMonthDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Formats a date to a readable string (e.g. "06 Jul 2026")
 */
export function formatReadableDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = y && m && d ? new Date(Date.UTC(y, m - 1, d)) : new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Format month string (e.g. "2026-07" -> "July 2026")
 */
export function formatReadableMonth(yearMonth: string): string {
  try {
    const [year, month] = yearMonth.split('-');
    const date = new Date(Date.UTC(parseInt(year, 10), parseInt(month, 10) - 1, 1));
    return date.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return yearMonth;
  }
}

/**
 * Formats month label along with any active extension/shift annotation,
 * e.g. "November 2026 (+1d · till Dec 1)" or "December 2026 (from Dec 2)".
 */
export function formatReadableMonthWithPeriod(
  yearMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): string {
  const base = formatReadableMonth(yearMonth);
  const period = getBillingPeriod(yearMonth, settings);
  if (!period.isExtended && !period.isShiftedStart) {
    return base;
  }
  if (period.isExtended && !period.isShiftedStart) {
    return `${base} (+${period.extendedDays}d · till ${formatShortMonthDay(period.endDate)})`;
  }
  if (!period.isExtended && period.isShiftedStart) {
    return `${base} (from ${formatShortMonthDay(period.startDate)})`;
  }
  return `${base} (${formatShortMonthDay(period.startDate)}–${formatShortMonthDay(period.endDate)}, +${period.extendedDays}d)`;
}

/**
 * Resolves a boarder's slot breakdown (breakfast, lunch, dinner) for a day.
 * Uses explicit `mealBreakdown` when available, and gracefully infers slots for legacy numeric logs.
 */
export function getBoarderMealBreakdown(log: DailyMealLog | undefined, boarderId: string): MealBreakdown {
  const explicit = log?.mealBreakdown?.[boarderId];
  if (explicit) {
    return {
      breakfast: Math.max(0, Number(explicit.breakfast) || 0),
      lunch: Math.max(0, Number(explicit.lunch) || 0),
      dinner: Math.max(0, Number(explicit.dinner) || 0),
    };
  }

  const total = Math.max(0, Number(log?.meals?.[boarderId]) || 0);
  if (total === 0) {
    return { breakfast: 0, lunch: 0, dinner: 0 };
  }

  const rem = Number((total % 1).toFixed(2));
  const hasHalf = rem >= 0.45 && rem <= 0.55;
  const breakfast = hasHalf ? 0.5 : 0;
  const remaining = Number((total - breakfast).toFixed(2));
  const lunch = remaining >= 1 ? 1 : remaining;
  const dinner = Number(Math.max(0, remaining - lunch).toFixed(2));

  return { breakfast, lunch, dinner };
}

/**
 * Determines whether a boarder ate breakfast on a given daily log.
 * Checks explicit `mealBreakdown[boarderId].breakfast > 0` first (supports 2+ breakfasts such as 1.0),
 * falling back to the legacy `.5` remainder rule for older logs without slot breakdown.
 */
export function didBoarderEatBreakfast(log: DailyMealLog | undefined, boarderId: string): boolean {
  if (!log) return false;

  const explicit = log.mealBreakdown?.[boarderId];
  if (explicit !== undefined) {
    return (Number(explicit.breakfast) || 0) > 0;
  }

  const mealCount = Number(log.meals?.[boarderId]) || 0;
  if (mealCount <= 0) return false;
  const rem = Number((mealCount % 1).toFixed(2));
  return rem >= 0.45 && rem <= 0.55;
}

/**
 * Returns the breakfast meal units for a boarder on a given day (e.g., 0, 0.5, 1.0 for 2x breakfast).
 */
export function getBreakfastMealCount(log: DailyMealLog | undefined, boarderId: string): number {
  if (!log) return 0;

  const explicit = log.mealBreakdown?.[boarderId];
  if (explicit !== undefined) {
    return Math.max(0, Number(explicit.breakfast) || 0);
  }

  const mealCount = Number(log.meals?.[boarderId]) || 0;
  if (mealCount <= 0) return 0;
  const rem = Number((mealCount % 1).toFixed(2));
  return rem >= 0.45 && rem <= 0.55 ? 0.5 : 0;
}

/**
 * Sorts boarders naturally by room number (e.g. "9", "Room 101", "102", "201-B"),
 * placing boarders without a room number at the end, and breaking ties by name.
 */
export function compareBoardersByRoom(a: Boarder, b: Boarder): number {
  const rawA = (a.roomNo || '').trim();
  const rawB = (b.roomNo || '').trim();

  if (!rawA && !rawB) return a.name.localeCompare(b.name);
  if (!rawA) return 1;
  if (!rawB) return -1;

  const normA = rawA.replace(/^room\s*[-:#.]?\s*/i, '');
  const normB = rawB.replace(/^room\s*[-:#.]?\s*/i, '');

  const normCmp = normA.localeCompare(normB, undefined, { numeric: true, sensitivity: 'base' });
  if (normCmp !== 0) return normCmp;

  const rawCmp = rawA.localeCompare(rawB, undefined, { numeric: true, sensitivity: 'base' });
  if (rawCmp !== 0) return rawCmp;

  return a.name.localeCompare(b.name);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Removes a specific boarder's breakfast fine tag(s) from a DailyMealLog note
 * when that meal fine is undone/revoked.
 */
export function stripBreakfastFineFromNote(
  note: string | undefined,
  boarderName: string,
  fineMeals?: number
): string | undefined {
  if (!note || !note.trim()) return undefined;

  let next = note;
  const trimmedName = boarderName.trim();
  const escapedName = escapeRegExp(trimmedName);

  if (trimmedName) {
    // 1. Remove single-fine tag: [Breakfast Fine: +2m for John]
    if (fineMeals !== undefined) {
      const exactSingleRegex = new RegExp(
        `\\[Breakfast Fine:\\s*\\+?${escapeRegExp(String(fineMeals))}(?:\\.0+)?m\\s+for\\s+${escapedName}\\]`,
        'gi'
      );
      next = next.replace(exactSingleRegex, '');
    }
    const anySingleForBoarderRegex = new RegExp(
      `\\[Breakfast Fine:\\s*\\+?\\d+(?:\\.\\d+)?m\\s+for\\s+${escapedName}\\]`,
      'gi'
    );
    next = next.replace(anySingleForBoarderRegex, '');

    // 2. Remove entry from batch-fine tag: [Breakfast Fines: +2m (John), +1.5m (Jane)]
    next = next.replace(/\[Breakfast Fines:\s*([^\]]*)\]/gi, (_match, inner: string) => {
      const entries = inner
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const remaining = entries.filter((entry) => {
        const boarderEntryMatch = entry.match(/^\+?\d+(?:\.\d+)?m\s*\((.+)\)$/i);
        if (!boarderEntryMatch) return true;
        return boarderEntryMatch[1].trim().toLowerCase() !== trimmedName.toLowerCase();
      });

      return remaining.length > 0 ? `[Breakfast Fines: ${remaining.join(', ')}]` : '';
    });
  }

  const cleaned = next.replace(/\s{2,}/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Returns the cleaned display note for Meal Sheet PDF / preview, stripping any
 * breakfast fine note tags whose fine record is no longer active on that date.
 */
export function getMealSheetDisplayNote(
  note: string | undefined,
  dateStr: string,
  settings?: MessSettings,
  boarders?: Boarder[]
): string | undefined {
  if (!note || !note.trim()) return undefined;
  if (!settings) return note.trim();

  const activeFinesOnDate = (settings.breakfastFines || []).filter(
    (f) => f.dateApplied === dateStr
  );
  const activeFinedNames = new Set(
    activeFinesOnDate
      .map((f) => boarders?.find((b) => b.id === f.boarderId)?.name?.trim().toLowerCase())
      .filter((name): name is string => Boolean(name))
  );

  let next = note;

  // Strip orphaned single-fine tags
  next = next.replace(
    /\[Breakfast Fine:\s*\+?\d+(?:\.\d+)?m\s+for\s+([^\]]+)\]/gi,
    (fullMatch, rawName: string) => {
      const name = rawName.trim().toLowerCase();
      return activeFinedNames.has(name) ? fullMatch : '';
    }
  );

  // Strip orphaned entries inside batch-fine tags
  next = next.replace(/\[Breakfast Fines:\s*([^\]]*)\]/gi, (_fullMatch, inner: string) => {
    const entries = inner
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const remaining = entries.filter((entry) => {
      const boarderEntryMatch = entry.match(/^\+?\d+(?:\.\d+)?m\s*\((.+)\)$/i);
      if (!boarderEntryMatch) return true;
      return activeFinedNames.has(boarderEntryMatch[1].trim().toLowerCase());
    });

    return remaining.length > 0 ? `[Breakfast Fines: ${remaining.join(', ')}]` : '';
  });

  const cleaned = next.replace(/\s{2,}/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

const STANDARD_FIXED_BILL_KEYS: StandardFixedBillKey[] = [
  'cookerBill',
  'utilityBill',
  'gasBill',
  'wifiBill',
  'houseRent',
  'otherCosts',
];

/**
 * Returns the cash amount already paid for a standard fixed bill (supports partial payments and legacy boolean flag).
 */
export function getStandardFixedBillPaidAmount(
  miscCosts: MiscellaneousCosts,
  field: StandardFixedBillKey
): number {
  const total = Math.max(0, Number(miscCosts[field]) || 0);
  const explicit = miscCosts.paidAmounts?.[field];
  if (typeof explicit === 'number' && !isNaN(explicit)) {
    return Math.min(total, Math.max(0, explicit));
  }
  return miscCosts.paidFromCash?.[field] ? total : 0;
}

/**
 * Returns the cash amount already paid for a custom fixed bill (supports partial payments and legacy boolean flag).
 */
export function getCustomFixedBillPaidAmount(bill: CustomFixedBill): number {
  const total = Math.max(0, Number(bill.amount) || 0);
  if (typeof bill.paidAmount === 'number' && !isNaN(bill.paidAmount)) {
    return Math.min(total, Math.max(0, bill.paidAmount));
  }
  return bill.paidFromCash ? total : 0;
}

/**
 * Total fixed bills cash disbursed from mess cash in hand across standard and custom bills.
 */
export function getTotalFixedBillsPaidFromCash(miscCosts: MiscellaneousCosts): number {
  const stdPaid = STANDARD_FIXED_BILL_KEYS.reduce(
    (sum, key) => sum + getStandardFixedBillPaidAmount(miscCosts, key),
    0
  );
  const customPaid = (miscCosts.customBills || []).reduce(
    (sum, bill) => sum + getCustomFixedBillPaidAmount(bill),
    0
  );
  return stdPaid + customPaid;
}

/**
 * Total remaining unpaid due across all shared fixed bills.
 */
export function getTotalFixedBillsDue(miscCosts: MiscellaneousCosts): number {
  const stdTotal = STANDARD_FIXED_BILL_KEYS.reduce(
    (sum, key) => sum + Math.max(0, Number(miscCosts[key]) || 0),
    0
  );
  const customTotal = (miscCosts.customBills || []).reduce(
    (sum, bill) => sum + Math.max(0, Number(bill.amount) || 0),
    0
  );
  return Math.max(0, (stdTotal + customTotal) - getTotalFixedBillsPaidFromCash(miscCosts));
}

/**
 * Returns the best default YYYY-MM-DD settlement date inside the active billing period.
 */
export function getSettlementDateForMonth(
  yearMonth: string,
  settings?: Pick<MessSettings, 'extendedMonths'>
): string {
  const today = new Date().toISOString().split('T')[0];
  if (isSameMonth(today, yearMonth, settings)) {
    return today;
  }
  return getBillingPeriod(yearMonth, settings).endDate;
}

