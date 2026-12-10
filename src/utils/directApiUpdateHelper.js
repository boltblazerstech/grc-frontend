export const GST_STALE_MONTHS = 1; // Legacy constant retained; GST locks until next 21st after last update
export const GST_CYCLE_DAY = 21; // GSTR-1 (10th) & GSTR-3B (21st) — next enabled on 21st after last update
export const GSTR7_STALE_MONTHS = 1; // Legacy constant retained; GSTR-7 locks until next 11th after last update
export const GSTR7_CYCLE_DAY = 11; // GSTR-7 — next enabled on 11th after last update
export const MSME_STALE_MONTHS = 6; // Legacy constant retained; MSME resets annually on 1st April (e.g. 01 Apr 2027)

export function parseBackendTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  if (!str) return null;
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Calendar-month shift matching java.time.LocalDateTime.minusMonths / plusMonths
 * (clamps day to target month length).
 */
export function shiftCalendarMonths(date, deltaMonths) {
  const year = date.getFullYear();
  const targetMonth = date.getMonth() + deltaMonths;
  const targetFirst = new Date(year, targetMonth, 1);
  const lastDayOfTargetMonth = new Date(targetFirst.getFullYear(), targetFirst.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(date.getDate(), lastDayOfTargetMonth);
  return new Date(
    targetFirst.getFullYear(),
    targetFirst.getMonth(),
    clampedDay,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );
}

export function minusCalendarMonths(date, months) {
  return shiftCalendarMonths(date, -months);
}

export function addCalendarMonths(date, months) {
  return shiftCalendarMonths(date, months);
}

/**
 * Returns true when timestamp is missing/invalid or strictly older than `months` calendar months before `now`.
 */
export function isTimestampStale(timestamp, months, now = new Date()) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) return true;
  const cutoff = minusCalendarMonths(now, months);
  return parsed.getTime() < cutoff.getTime();
}

export function getNextAprilFirstAfter(date) {
  const d = parseBackendTimestamp(date) || new Date();
  const aprilSameYear = new Date(d.getFullYear(), 3, 1, 0, 0, 0, 0);
  return d.getTime() < aprilSameYear.getTime()
    ? aprilSameYear
    : new Date(d.getFullYear() + 1, 3, 1, 0, 0, 0, 0);
}

export function formatGuardDate(date) {
  const d = parseBackendTimestamp(date);
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getNextMonthlyCycleDateAfter(date, cycleDay) {
  const d = parseBackendTimestamp(date) || new Date();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const daysInSameMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const sameMonthCycle = new Date(d.getFullYear(), d.getMonth(), Math.min(cycleDay, daysInSameMonth), 0, 0, 0, 0);
  if (dayStart.getTime() < sameMonthCycle.getTime()) {
    return sameMonthCycle;
  }
  const nextMonthFirst = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const daysInNextMonth = new Date(nextMonthFirst.getFullYear(), nextMonthFirst.getMonth() + 1, 0).getDate();
  return new Date(
    nextMonthFirst.getFullYear(),
    nextMonthFirst.getMonth(),
    Math.min(cycleDay, daysInNextMonth),
    0,
    0,
    0,
    0
  );
}

export function evaluateMonthlyCyclePillar(timestamp, cycleDay, now = new Date()) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) {
    return { due: true, nextEligibleDate: null };
  }
  const nextEligibleDate = getNextMonthlyCycleDateAfter(parsed, cycleDay);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const due = todayStart.getTime() >= nextEligibleDate.getTime();
  return { due, nextEligibleDate };
}

export function evaluateMsmeCyclePillar(timestamp, now = new Date()) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) {
    return { due: true, nextEligibleDate: null };
  }
  const nextApril = getNextAprilFirstAfter(parsed);
  const due = now.getTime() >= nextApril.getTime();
  return { due, nextEligibleDate: nextApril };
}

function getEffectivePillarTimestamps(vendor) {
  const normalizedGstStatus = (vendor?.gstStatus || '').trim().toUpperCase();
  const normalizedDataSource = (vendor?.dataSource || '').trim().toUpperCase();
  const effectiveGstTimestamp =
    vendor?.apiError === true ||
    normalizedDataSource === 'ERROR' ||
    normalizedGstStatus === 'UNKNOWN' ||
    normalizedGstStatus === 'ERROR'
      ? null
      : vendor?.lastApiSync;

  const effectiveGstr7Timestamp = vendor?.gstr7LastUpdated;

  const normalizedMsmeStatus = (vendor?.msmeStatus || '').trim().toUpperCase();
  const effectiveMsmeTimestamp =
    normalizedMsmeStatus === 'DATA_UNAVAILABLE'
      ? null
      : vendor?.msmeLastFetchedAt;

  return {
    effectiveGstTimestamp,
    effectiveGstr7Timestamp,
    effectiveMsmeTimestamp,
  };
}

export function evaluateVendorDirectUpdateEligibility(vendor, now = new Date()) {
  const {
    effectiveGstTimestamp,
    effectiveGstr7Timestamp,
    effectiveMsmeTimestamp,
  } = getEffectivePillarTimestamps(vendor);

  const gstEval = evaluateMonthlyCyclePillar(
    effectiveGstTimestamp,
    GST_CYCLE_DAY,
    now
  );
  const gstr7Eval = evaluateMonthlyCyclePillar(
    effectiveGstr7Timestamp,
    GSTR7_CYCLE_DAY,
    now
  );
  const msmeEval = evaluateMsmeCyclePillar(effectiveMsmeTimestamp, now);

  return {
    gstDue: gstEval.due,
    gstr7Due: gstr7Eval.due,
    msmeDue: msmeEval.due,
    gstNextDate: gstEval.nextEligibleDate,
    gstr7NextDate: gstr7Eval.nextEligibleDate,
    msmeNextDate: msmeEval.nextEligibleDate,
    anyDue: gstEval.due || gstr7Eval.due || msmeEval.due,
  };
}

/**
 * Evaluates a mode-specific bulk refresh (gst | msme | gstr7) against the
 * configured cycle dates and staleness thresholds.
 */
export function planBulkRefreshGuard(vendors = [], mode, now = new Date()) {
  const seen = new Set();
  const eligibleGstins = [];
  const blockedVendors = [];
  let totalCount = 0;

  for (const vendor of vendors) {
    const gstin = (vendor?.vendorGstin || '').trim().toUpperCase();
    if (!gstin || seen.has(gstin)) continue;
    seen.add(gstin);
    totalCount += 1;

    const eligibility = evaluateVendorDirectUpdateEligibility(vendor, now);
    const isDue =
      mode === 'gst'
        ? eligibility.gstDue
        : mode === 'gstr7'
          ? eligibility.gstr7Due
          : eligibility.msmeDue;

    const nextDate =
      mode === 'gst'
        ? eligibility.gstNextDate
        : mode === 'gstr7'
          ? eligibility.gstr7NextDate
          : eligibility.msmeNextDate;

    if (isDue) {
      eligibleGstins.push(gstin);
    } else {
      blockedVendors.push({ gstin, nextEligibleDate: nextDate });
    }
  }

  let earliestNextDate = null;
  for (const item of blockedVendors) {
    if (!item.nextEligibleDate) continue;
    if (!earliestNextDate || item.nextEligibleDate.getTime() < earliestNextDate.getTime()) {
      earliestNextDate = item.nextEligibleDate;
    }
  }

  const earliestNextDateLabel = earliestNextDate ? formatGuardDate(earliestNextDate) : '';
  let blockedMessage = '';
  if (eligibleGstins.length === 0 && blockedVendors.length > 0) {
    if (mode === 'gst') {
      blockedMessage =
        `Cannot refresh GST right now — locked until the next 21st of the month after the last update. Next enabled on ${earliestNextDateLabel}.`;
    } else if (mode === 'gstr7') {
      blockedMessage =
        `Cannot refresh GSTR-7 right now — locked until the next 11th of the month after the last update. Next enabled on ${earliestNextDateLabel}.`;
    } else {
      blockedMessage =
        `Cannot refresh MSME right now — MSME status is already updated and re-enables annually on 1st April (${earliestNextDateLabel}).`;
    }
  }

  return {
    mode,
    totalCount,
    eligibleGstins,
    blockedCount: blockedVendors.length,
    earliestNextDate,
    earliestNextDateLabel,
    blockedMessage,
  };
}

export function summarizeDirectUpdatePlan(vendors = [], now = new Date()) {
  const seen = new Set();
  const targets = [];
  let totalVendors = 0;
  let gstDueCount = 0;
  let gstr7DueCount = 0;
  let msmeDueCount = 0;

  for (const vendor of vendors) {
    const gstin = (vendor?.vendorGstin || '').trim().toUpperCase();
    if (!gstin || seen.has(gstin)) continue;
    seen.add(gstin);
    totalVendors += 1;

    const eligibility = evaluateVendorDirectUpdateEligibility(vendor, now);
    if (eligibility.gstDue) gstDueCount += 1;
    if (eligibility.gstr7Due) gstr7DueCount += 1;
    if (eligibility.msmeDue) msmeDueCount += 1;
    if (eligibility.anyDue) {
      targets.push({ gstin, ...eligibility });
    }
  }

  return {
    targets,
    totalVendors,
    dueVendors: targets.length,
    skippedUpToDate: Math.max(0, totalVendors - targets.length),
    gstDueCount,
    gstr7DueCount,
    msmeDueCount
  };
}

export function syncDelayedMonthsStore(gstin, delayCountGstr1, delayedMonthsGstr1, delayCountGstr3b, delayedMonthsGstr3b) {
  if (!gstin) return;
  try {
    const nextGstr1Months = (delayCountGstr1 ?? 0) === 0 ? '' : (delayedMonthsGstr1 || '');
    const nextGstr3bMonths = (delayCountGstr3b ?? 0) === 0 ? '' : (delayedMonthsGstr3b || '');
    const stored = JSON.parse(localStorage.getItem('grc_delayed_months_store') || '{}');
    stored[gstin] = { gstr1Months: nextGstr1Months, gstr3bMonths: nextGstr3bMonths };
    localStorage.setItem('grc_delayed_months_store', JSON.stringify(stored));
  } catch {
    // Ignore storage quota or serialization failures
  }
}
