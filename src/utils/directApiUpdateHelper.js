export const GST_STALE_MONTHS = 1;
export const GSTR7_STALE_MONTHS = 1;
export const MSME_STALE_MONTHS = 12;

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
 * Calendar-month subtraction matching java.time.LocalDateTime.minusMonths (clamps day to month length).
 */
export function minusCalendarMonths(date, months) {
  const year = date.getFullYear();
  const targetMonth = date.getMonth() - months;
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

/**
 * Returns true when timestamp is missing/invalid or strictly older than `months` calendar months before `now`.
 */
export function isTimestampStale(timestamp, months, now = new Date()) {
  const parsed = parseBackendTimestamp(timestamp);
  if (!parsed) return true;
  const cutoff = minusCalendarMonths(now, months);
  return parsed.getTime() < cutoff.getTime();
}

export function evaluateVendorDirectUpdateEligibility(vendor, now = new Date()) {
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

  const gstDue = isTimestampStale(effectiveGstTimestamp, GST_STALE_MONTHS, now) || hasMissingDelayedMonths;
  const gstr7Due = isTimestampStale(effectiveGstr7Timestamp, GSTR7_STALE_MONTHS, now);
  const msmeDue = isTimestampStale(effectiveMsmeTimestamp, MSME_STALE_MONTHS, now);

  return {
    gstDue,
    gstr7Due,
    msmeDue,
    anyDue: gstDue || gstr7Due || msmeDue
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

export function mergeDirectUpdateVendorRow(row, response) {
  const updated = response?.vendor;
  if (!updated) return row;
  const g1Count = updated.delayCountGstr1 ?? row.delayCountGstr1;
  const g3Count = updated.delayCountGstr3b ?? row.delayCountGstr3b;
  const g1Months = g1Count === 0 ? '' : (updated.delayedMonthsGstr1 ?? row.delayedMonthsGstr1 ?? '');
  const g3Months = g3Count === 0 ? '' : (updated.delayedMonthsGstr3b ?? row.delayedMonthsGstr3b ?? '');

  return {
    ...row,
    ...updated,
    delayedMonthsGstr1: g1Months,
    delayedMonthsGstr3b: g3Months
  };
}

export function extractDirectUpdateError(res) {
  if (!res) return 'Direct API update failed';
  const errors = [
    res.gstStatus === 'error' ? res.gstMessage : null,
    res.gstr7Status === 'error' ? res.gstr7Message : null,
    res.msmeStatus === 'error' ? res.msmeMessage : null
  ].filter(Boolean);
  return errors[0] || 'Direct API update failed';
}
