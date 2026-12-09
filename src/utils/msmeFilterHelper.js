/**
 * Shared MSME status classification used across GstCard, Dashboard, and MasterView filters.
 * - 'registered'     => verified/active MSME ('VERIFIED' | 'YES')
 * - 'not_registered' => explicitly no MSME registration ('NO')
 * - 'not_updated'    => missing, 'DATA_UNAVAILABLE', quota-blocked, or API error
 */
export function getMsmeFilterStatus(gst) {
  const raw = (gst?.msme?.msmeStatus || '').trim().toUpperCase();
  if (raw === 'VERIFIED' || raw === 'YES') return 'registered';
  if (raw === 'NO') return 'not_registered';
  return 'not_updated';
}

export function matchesMsmeFilter(gst, filterValue) {
  if (!filterValue || filterValue === 'all') return true;
  const category = getMsmeFilterStatus(gst);
  if (filterValue === 'updated') {
    return category === 'registered' || category === 'not_registered';
  }
  return category === filterValue;
}

export function getMsmeDisplayMeta(gst) {
  const category = getMsmeFilterStatus(gst);
  const msme = gst?.msme || null;
  if (category === 'registered') {
    return {
      category,
      text: 'Registered',
      bg: '#dcfce7',
      color: '#15803d',
      border: '#bbf7d0',
      enterpriseType: msme?.enterpriseType || null,
      udyamNumber: msme?.udyamNumber || null,
    };
  }
  if (category === 'not_registered') {
    return {
      category,
      text: 'Not Registered',
      bg: '#f1f5f9',
      color: '#475569',
      border: '#cbd5e1',
      enterpriseType: null,
      udyamNumber: null,
    };
  }
  return {
    category,
    text: msme?.source === 'BLOCKED_LIMIT' ? 'Quota Reached' : 'Not Updated',
    bg: '#fef9c3',
    color: '#854d0e',
    border: '#fde047',
    enterpriseType: null,
    udyamNumber: null,
  };
}
