/**
 * Shared rolling 12-month GST / GSTR-7 filing period utilities.
 * Keeps ReturnComplianceGrid, GstCard, and Gstr7Timeline aligned to the same
 * 12 completed/due-date-eligible months as backend GstFetchService / Gstr7FilingService.
 */

export function checkMonthMatch(delayedStr, monthObj) {
    if (!delayedStr || typeof delayedStr !== 'string') return false;
    const tokens = delayedStr.split(/[,;]+/).map(t => t.trim().toLowerCase()).filter(Boolean);
    if (tokens.length === 0) return false;

    const targetName = (monthObj.name || '').toLowerCase();
    const targetPrefix = targetName.slice(0, 3);
    const targetYear = monthObj.year ? String(monthObj.year) : '';

    return tokens.some(token => {
        if (token.includes(targetYear) || (targetYear.length === 4 && token.includes(targetYear.slice(-2)))) {
            return token.includes(targetName) || token.startsWith(targetPrefix);
        }
        if (!/\d{2,4}/.test(token)) {
            if (monthObj.isCurrentYear) {
                return token.includes(targetName) || token.startsWith(targetPrefix);
            }
        }
        return false;
    });
}

/**
 * Returns the 12 completed/evaluated calendar months matching backend due-date evaluation:
 * - Days 1-11: ends at month-2 (e.g. Dec 5 -> Nov '25 .. Oct '26)
 * - Day 12+: ends at month-1 (e.g. Dec 15 -> Dec '25 .. Nov '26)
 */
export function getRolling12Months(referenceDate = new Date()) {
    const curYear = referenceDate.getFullYear();
    const curMonth = referenceDate.getMonth();
    const monthsBack = referenceDate.getDate() <= 11 ? 2 : 1;
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const latestEvaluated = new Date(curYear, curMonth - monthsBack, 1);
    const list = [];
    for (let i = 11; i >= 0; i--) {
        const d = new Date(latestEvaluated.getFullYear(), latestEvaluated.getMonth() - i, 1);
        const y = d.getFullYear();
        const mIdx = d.getMonth();
        const name = monthNames[mIdx];
        const isCurrentYear = y === curYear;
        list.push({
            name,
            year: y,
            monthIndex: mIdx,
            isCurrentYear,
            label: isCurrentYear ? name : `${name} '${String(y).slice(-2)}`,
            fullLabel: `${name} ${y}`,
            periodKey: `${y}-${String(mIdx + 1).padStart(2, '0')}`
        });
    }
    return list;
}

function isReturnDueDateOpen(returnType, monthObj, referenceDate) {
    if (!monthObj) return false;
    const dueDay = returnType === 'GSTR-1'
        ? 11
        : (monthObj.monthIndex === 8 ? 25 : 21); // September GSTR-3B special case: 25 Oct
    const dueDate = new Date(monthObj.year, monthObj.monthIndex + 1, dueDay, 23, 59, 59, 999);
    return referenceDate <= dueDate;
}

/**
 * Resolves 12-month cell statuses and mismatch metadata for GSTR-1 / GSTR-3B
 * without ever rendering 12 green "Filed on time" ticks when delayCount > 0 lacks month names.
 */
export function resolveReturnHistory({
    returnType,
    delayCount,
    delayedMonths,
    isGstCancelled = false,
    months,
    referenceDate = new Date()
}) {
    const periodList = months || getRolling12Months(referenceDate);
    const numericCount = (delayCount === null || delayCount === undefined || delayCount === '')
        ? null
        : Number(delayCount);
    const trimmedMonths = (delayedMonths || '').trim();
    const hasValidCount = numericCount !== null && !Number.isNaN(numericCount);
    const hasMissingMonths = !isGstCancelled && hasValidCount && numericCount > 0 && !trimmedMonths;

    const statuses = periodList.map((m) => {
        if (isGstCancelled) {
            return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status: 'missed' };
        }
        if (!hasValidCount) {
            return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status: 'unknown' };
        }
        if (numericCount === 0) {
            const status = isReturnDueDateOpen(returnType, m, referenceDate) ? 'pending' : 'on_time';
            return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status };
        }
        if (hasMissingMonths) {
            return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status: 'unknown' };
        }
        if (checkMonthMatch(trimmedMonths, m)) {
            return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status: 'delayed' };
        }
        const status = isReturnDueDateOpen(returnType, m, referenceDate) ? 'pending' : 'on_time';
        return { label: m.name, year: String(m.year), fullLabel: m.fullLabel, periodKey: m.periodKey, status };
    });

    const matchedCount = statuses.filter(s => s.status === 'delayed').length;
    const rawTokens = trimmedMonths
        ? trimmedMonths.split(/[,;]+/).map(t => t.trim()).filter(Boolean)
        : [];

    let mismatchNote = null;
    if (hasMissingMonths) {
        mismatchNote = `${returnType} shows ${numericCount} delayed return(s), but month names are not stored on this older sync. Use Refresh from API to sync accurate filing dates.`;
    } else if (!isGstCancelled && hasValidCount && numericCount > 0 && rawTokens.length > 0 && matchedCount !== numericCount) {
        if (rawTokens.length !== numericCount) {
            mismatchNote = `${returnType} delay count (${numericCount}) differs from stored delayed months (${rawTokens.length}: ${trimmedMonths}). Refresh from API to re-align.`;
        } else {
            mismatchNote = `${returnType} records ${numericCount} delay(s) across ${trimmedMonths}, with ${matchedCount} in this 12-month window.`;
        }
    }

    return { statuses, mismatchNote, hasMissingMonths };
}

export function extractDelayedPeriodKeys(delayedMonthsStr, delayCount, months = getRolling12Months()) {
    const keys = new Set();
    const numericCount = (delayCount === null || delayCount === undefined || delayCount === '')
        ? null
        : Number(delayCount);
    if (numericCount === 0 || !delayedMonthsStr || typeof delayedMonthsStr !== 'string') {
        return keys;
    }
    for (const m of months) {
        if (checkMonthMatch(delayedMonthsStr, m)) {
            keys.add(m.periodKey);
        }
    }
    return keys;
}

export function toggleDelayedPeriodKey(selectedKeys, periodKey) {
    const next = new Set(selectedKeys);
    if (next.has(periodKey)) {
        next.delete(periodKey);
    } else {
        next.add(periodKey);
    }
    return next;
}

export function serializeDelayedPeriodKeys(selectedKeys, months = getRolling12Months()) {
    const matched = months.filter(m => selectedKeys && selectedKeys.has(m.periodKey));
    return {
        count: matched.length,
        delayedMonths: matched.map(m => m.fullLabel).join(', ')
    };
}
