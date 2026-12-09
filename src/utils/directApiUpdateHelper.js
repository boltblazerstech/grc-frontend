export const GST_STALE_MONTHS = 1;
export const GST_CYCLE_DAY = 21; // GSTR-1 (10th) & GSTR-3B (21st) — complete GST cycle starts on 21st
export const GSTR7_STALE_MONTHS = 1;
export const GSTR7_CYCLE_DAY = 11; // GSTR-7 updates on/after 11th of each month
export const MSME_STALE_MONTHS = 6; // > 6 months & annual 1st April reset (e.g. 01 Apr 2027)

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

export function evaluateMonthlyCyclePillar(timestamp, staleMonths, cycleDay, now = new Date(), missingDelayedMonths = false) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) {
    return { due: true, nextEligibleDate: null };
  }
  const cycleReached = now.getDate() >= cycleDay;
  const pastAge = isTimestampStale(parsed, staleMonths, now);
  const due = cycleReached && (pastAge || missingDelayedMonths);

  const minByAge = addCalendarMonths(parsed, staleMonths);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const candidate = minByAge.getTime() > todayStart.getTime() ? minByAge : todayStart;
  const nextEligibleDate = candidate.getDate() >= cycleDay
    ? candidate
    : new Date(candidate.getFullYear(), candidate.getMonth(), cycleDay);

  return { due, nextEligibleDate };
}

export function evaluateMsmeCyclePillar(timestamp, now = new Date()) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) {
    return { due: true, nextEligibleDate: null };
  }
  const pastAge = isTimestampStale(parsed, MSME_STALE_MONTHS, now);
  const nextApril = getNextAprilFirstAfter(parsed);
  const pastAprilCycle = now.getTime() >= nextApril.getTime();
  const due = pastAge && pastAprilCycle;

  const minByAge = addCalendarMonths(parsed, MSME_STALE_MONTHS);
  const nextEligibleDate = new Date(Math.max(minByAge.getTime(), nextApril.getTime()));
  return { due, nextEligibleDate };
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

  const normalizedSource = (vendor?.source || '').trim().toUpperCase();
  const hasMissingDelayedMonths =
    normalizedDataSource !== 'MANUAL' &&
    normalizedSource !== 'MANUAL' &&
    (((Number(vendor?.delayCountGstr1) || 0) > 0 && !(vendor?.delayedMonthsGstr1 || '').trim()) ||
      ((Number(vendor?.delayCountGstr3b) || 0) > 0 && !(vendor?.delayedMonthsGstr3b || '').trim()));

  return {
    effectiveGstTimestamp,
    effectiveGstr7Timestamp,
    effectiveMsmeTimestamp,
    hasMissingDelayedMonths,
  };
}

export function evaluateVendorDirectUpdateEligibility(vendor, now = new Date()) {
  const {
    effectiveGstTimestamp,
    effectiveGstr7Timestamp,
    effectiveMsmeTimestamp,
    hasMissingDelayedMonths,
  } = getEffectivePillarTimestamps(vendor);

  const gstEval = evaluateMonthlyCyclePillar(
    effectiveGstTimestamp,
    GST_STALE_MONTHS,
    GST_CYCLE_DAY,
    now,
    hasMissingDelayedMonths
  );
  const gstr7Eval = evaluateMonthlyCyclePillar(
    effectiveGstr7Timestamp,
    GSTR7_STALE_MONTHS,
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
        `Cannot refresh GST right now — GSTR-1 updates after the 10th and GSTR-3B after the 21st of every month, and only when the last update was more than 1 month ago. You can refresh after ${earliestNextDateLabel}.`;
    } else if (mode === 'gstr7') {
      blockedMessage =
        `Cannot refresh GSTR-7 right now — GSTR-7 updates after the 11th of every month, and only when the last update was more than 1 month ago. You can refresh after ${earliestNextDateLabel}.`;
    } else {
      blockedMessage =
        `Cannot refresh MSME right now — MSME status updates only more than 6 months after the last update and after the 1st April annual reset (01 Apr 2027). You can refresh after ${earliestNextDateLabel}.`;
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
