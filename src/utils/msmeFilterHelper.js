/**
 * Shared MSME status classification used by both GstCard and Dashboard header filters.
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
  return getMsmeFilterStatus(gst) === filterValue;
}
