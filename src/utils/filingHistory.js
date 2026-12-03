/**
 * Shared rolling 12-month GST / GSTR-7 filing period utilities.
 * Keeps ReturnComplianceGrid and GstCard filing history consistent without duplicating logic.
 */

export function checkMonthMatch(delayedStr, monthObj) {
    if (!delayedStr || typeof delayedStr !== 'string') return false;
    const tokens = delayedStr.split(/[,;]+/).map(t => t.trim().toLowerCase()).filter(Boolean);
    if (tokens.length === 0) return false;

    const targetName = (monthObj.name || '').toLowerCase();
    const targetYear = monthObj.year ? String(monthObj.year) : '';

    return tokens.some(token => {
        if (token.includes(targetYear) || (targetYear.length === 4 && token.includes(targetYear.slice(-2)))) {
            return token.includes(targetName) || token.startsWith(targetName.slice(0, 3));
        }
        if (!/\d{2,4}/.test(token)) {
            if (monthObj.isCurrentYear) {
                return token.includes(targetName) || token.startsWith(targetName.slice(0, 3));
            }
        }
        return false;
    });
}

export function getRolling12Months() {
    const today = new Date();
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const list = [];
    for (let i = 11; i >= 0; i--) {
        const d = new Date(curYear, curMonth - i, 1);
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
