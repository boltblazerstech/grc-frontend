import React, { useMemo } from 'react';
import { getRolling12Months, resolveReturnHistory } from '../utils/filingHistory';

export default function ReturnComplianceGrid({ gst, compact = false }) {
  if (!gst) return null;

  const rolling12Months = useMemo(() => getRolling12Months(), []);

  const isCancelled = (gst.gstStatus || '').toLowerCase() === 'cancelled';
  const hasGstd = gst.tdsApplicable === true && !!gst.gstdNo;
  const gstr7Status = (gst.gstr7Status || '').trim();

  const gstr1Resolved = useMemo(
    () =>
      resolveReturnHistory({
        returnType: 'GSTR-1',
        delayCount: gst.delayCountGstr1,
        delayedMonths: gst.delayedMonthsGstr1,
        isGstCancelled: isCancelled,
        months: rolling12Months
      }),
    [rolling12Months, isCancelled, gst.delayCountGstr1, gst.delayedMonthsGstr1]
  );

  const gstr3bResolved = useMemo(
    () =>
      resolveReturnHistory({
        returnType: 'GSTR-3B',
        delayCount: gst.delayCountGstr3b,
        delayedMonths: gst.delayedMonthsGstr3b,
        isGstCancelled: isCancelled,
        months: rolling12Months
      }),
    [rolling12Months, isCancelled, gst.delayCountGstr3b, gst.delayedMonthsGstr3b]
  );

  const getGstr7Status = () => {
    if (!hasGstd) return 'na';
    if (gstr7Status === 'NA' || !gstr7Status) return 'na';
    const missed = gst.gstr7MissedCount ?? 0;
    const delayed = gst.gstr7DelayCount ?? 0;
    if (gstr7Status.toLowerCase().includes('missed') || missed > 0 || gstr7Status.toLowerCase().includes('delay') || delayed > 0) {
      // Do not paint all 12 months red/orange without monthly GSTR-7 row data
      return 'unknown';
    }
    return 'on_time';
  };

  const getTileStyle = (status, customTitle) => {
    switch (status) {
      case 'on_time': // 🟢 Green
        return {
          background: '#dcfce7',
          color: '#15803d',
          border: '1px solid #86efac',
          titleText: customTitle || 'Filed on time (Regular)'
        };
      case 'delayed': // 🟠 Orange
        return {
          background: '#ffedd5',
          color: '#c2410c',
          border: '1px solid #fdba74',
          titleText: customTitle || 'Delayed Filing'
        };
      case 'missed':
      case 'missing': // 🔴 Red
        return {
          background: '#fee2e2',
          color: '#b91c1c',
          border: '1px solid #fca5a5',
          titleText: customTitle || 'Missing / Not Filed'
        };
      case 'unknown': // 🟡 Neutral / Unsynced
        return {
          background: '#fefce8',
          color: '#a16207',
          border: '1px solid #fde047',
          titleText: customTitle || 'Month-wise breakdown not synced'
        };
      case 'pending': // 🔵 Due window open
        return {
          background: '#eff6ff',
          color: '#1d4ed8',
          border: '1px solid #bfdbfe',
          titleText: customTitle || 'Due date not yet passed'
        };
      default: // ⚪ N/A
        return {
          background: '#f1f5f9',
          color: '#94a3b8',
          border: '1px solid #e2e8f0',
          titleText: customTitle || 'Not Applicable / NA'
        };
    }
  };

  const gstr7SummaryTitle =
    (gst.gstr7MissedCount ?? 0) > 0 || (gst.gstr7DelayCount ?? 0) > 0
      ? `Summary: ${gst.gstr7MissedCount ?? 0} missed, ${gst.gstr7DelayCount ?? 0} delayed (view filing history on card for per-month breakdown)`
      : undefined;

  const rows = [
    { name: 'GSTR-1', resolver: (_m, idx) => gstr1Resolved.statuses[idx]?.status || 'unknown', count: gst.delayCountGstr1 ?? 0 },
    { name: 'GSTR-3B', resolver: (_m, idx) => gstr3bResolved.statuses[idx]?.status || 'unknown', count: gst.delayCountGstr3b ?? 0 },
    { name: 'GSTR-7', resolver: () => getGstr7Status(), count: gst.gstr7DelayCount ?? 0, na: !hasGstd, customTitle: gstr7SummaryTitle }
  ];

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '10px',
        padding: compact ? '0.65rem 0.85rem' : '1rem 1.15rem',
        marginTop: '0.85rem'
      }}
    >
      {/* Title & Legend Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '0.75rem',
          borderBottom: '1px solid #f1f5f9',
          paddingBottom: '0.5rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            12-Month Filing Compliance
          </span>
          <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>
            ({rolling12Months[0]?.fullLabel} — {rolling12Months[11]?.fullLabel})
          </span>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.68rem', fontWeight: 700 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#16a34a' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#22c55e' }} />
            On Time
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#ea580c' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#f97316' }} />
            Delayed
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#dc2626' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#ef4444' }} />
            Missing
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#94a3b8' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#cbd5e1' }} />
            N/A
          </span>
        </div>
      </div>

      {/* Grid Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {rows.map(row => (
          <div
            key={row.name}
            style={{
              display: 'grid',
              gridTemplateColumns: '70px 1fr',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            {/* Return Label */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155' }}>
                {row.name}
              </span>
              <span style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 600 }}>
                {row.na ? 'Not Reg.' : `${row.count} delay${row.count === 1 ? '' : 's'}`}
              </span>
            </div>

            {/* 12 Month Blocks */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(12, 1fr)',
                gap: '0.3rem'
              }}
            >
              {rolling12Months.map((m, idx) => {
                const status = row.resolver(m, idx);
                const tile = getTileStyle(status, row.customTitle);
                return (
                  <div
                    key={m.fullLabel}
                    title={`${row.name} — ${m.fullLabel}: ${tile.titleText}`}
                    style={{
                      background: tile.background,
                      color: tile.color,
                      border: tile.border,
                      borderRadius: '5px',
                      padding: compact ? '0.2rem 0' : '0.35rem 0',
                      textAlign: 'center',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      userSelect: 'none',
                      transition: 'transform 0.15s',
                      cursor: 'default'
                    }}
                  >
                    {m.label}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
