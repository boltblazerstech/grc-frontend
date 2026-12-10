import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, AlertCircle, Activity, Building2, FileSearch, ShieldCheck, ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/apiClient';

const API_TYPE_META = {
    MSME_UPDATE: {
        label: 'MSME Update',
        endpoint: 'bv008',
        bg: 'rgba(124, 58, 237, 0.10)',
        color: '#6d28d9',
        border: 'rgba(124, 58, 237, 0.25)',
    },
    GST_TO_COMPANY: {
        label: 'GST to Company',
        endpoint: 'bv010 / Deepvue',
        bg: 'rgba(37, 99, 235, 0.10)',
        color: '#1d4ed8',
        border: 'rgba(37, 99, 235, 0.25)',
    },
    PAN_TO_GST: {
        label: 'PAN to GST',
        endpoint: 'bv012',
        bg: 'rgba(5, 150, 105, 0.10)',
        color: '#047857',
        border: 'rgba(5, 150, 105, 0.25)',
    },
};

const PRESETS = [
    { label: 'Today', days: 1 },
    { label: 'Last 7 Days', days: 7 },
    { label: 'Last 30 Days', days: 30 },
    { label: 'Last 90 Days', days: 90 },
];

const IST_TIMEZONE = 'Asia/Kolkata';

const formatDateLabel = (isoDate) => {
    if (!isoDate) return '—';
    const d = new Date(`${isoDate}T00:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', {
        timeZone: IST_TIMEZONE,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const formatTimeLabel = (isoTimestamp) => {
    if (!isoTimestamp) return '—';
    const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoTimestamp);
    const normalized = hasOffset ? isoTimestamp : `${isoTimestamp}+05:30`;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return isoTimestamp;
    return d.toLocaleString('en-IN', {
        timeZone: IST_TIMEZONE,
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
};

const getTodayIstIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: IST_TIMEZONE }).format(new Date());

export const ApiHitLogsContent = ({ currentUser, isStandalonePage = false }) => {
    const navigate = useNavigate();
    const [days, setDays] = useState(30);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [apiTypeFilter, setApiTypeFilter] = useState('ALL');
    const [selectedDate, setSelectedDate] = useState('');
    const [stats, setStats] = useState(null);
    const [dayLogs, setDayLogs] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadingLogs, setLoadingLogs] = useState(false);
    const [error, setError] = useState('');

    const loadStats = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const data = await apiClient.getDailyApiHitStats({
                days,
                fromDate,
                toDate,
                apiType: apiTypeFilter,
                recentLimit: 50,
            });
            setStats(data);
        } catch (err) {
            setError(err.message || 'Failed to load API hit logs');
        } finally {
            setLoading(false);
        }
    }, [days, fromDate, toDate, apiTypeFilter]);

    useEffect(() => {
        if (!isStandalonePage || currentUser?.role === 'super_admin') {
            loadStats();
        }
    }, [loadStats, isStandalonePage, currentUser]);

    const handleInspectDate = async (dateStr) => {
        if (selectedDate === dateStr) {
            setSelectedDate('');
            setDayLogs(null);
            return;
        }
        setSelectedDate(dateStr);
        setLoadingLogs(true);
        try {
            const rows = await apiClient.getApiHitLogsByDate({
                date: dateStr,
                apiType: apiTypeFilter,
                limit: 100,
            });
            setDayLogs(rows);
        } catch (err) {
            setError(err.message || 'Failed to load logs for selected date');
        } finally {
            setLoadingLogs(false);
        }
    };

    const handlePresetClick = (presetDays) => {
        setFromDate('');
        setToDate('');
        setSelectedDate('');
        setDayLogs(null);
        setDays(presetDays);
    };

    if (isStandalonePage && currentUser?.role !== 'super_admin') {
        return (
            <div className="p-4" style={{ color: 'var(--text-color)' }}>
                Access denied. Super Admin access is required to view External API Hit Logs.
            </div>
        );
    }

    const today = stats?.today || {};
    const totals = stats?.periodTotals || {};
    const dailyRows = stats?.dailyRows || [];
    const visibleLogs = selectedDate ? (dayLogs || []) : (stats?.recentLogs || []);
    const todayIso = stats?.today?.date || getTodayIstIso();

    const summaryCards = [
        {
            key: 'MSME_UPDATE',
            title: 'MSME Update API',
            sub: 'RPACPC bv008',
            todayCount: today.msmeHits ?? 0,
            rangeCount: totals.msmeHits ?? 0,
            icon: <ShieldCheck size={18} color="#6d28d9" />,
            accent: '#6d28d9',
            bg: 'rgba(124, 58, 237, 0.08)',
        },
        {
            key: 'GST_TO_COMPANY',
            title: 'GST to Company API',
            sub: 'RPACPC bv010 / Deepvue',
            todayCount: today.gstToCompanyHits ?? 0,
            rangeCount: totals.gstToCompanyHits ?? 0,
            icon: <Building2 size={18} color="#1d4ed8" />,
            accent: '#1d4ed8',
            bg: 'rgba(37, 99, 235, 0.08)',
        },
        {
            key: 'PAN_TO_GST',
            title: 'PAN to GST API',
            sub: 'RPACPC bv012',
            todayCount: today.panToGstHits ?? 0,
            rangeCount: totals.panToGstHits ?? 0,
            icon: <FileSearch size={18} color="#047857" />,
            accent: '#047857',
            bg: 'rgba(5, 150, 105, 0.08)',
        },
        {
            key: 'TOTAL',
            title: 'Total API Hits',
            sub: `Success: ${totals.successHits ?? 0} | Failed: ${totals.failedHits ?? 0}`,
            todayCount: today.totalHits ?? 0,
            rangeCount: totals.totalHits ?? 0,
            icon: <Activity size={18} color="#0f172a" />,
            accent: '#0f172a',
            bg: 'rgba(15, 23, 42, 0.06)',
        },
    ];

    return (
        <div className={isStandalonePage ? 'admin-container page-shell-padded' : ''} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {isStandalonePage && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <button className="btn btn-secondary" onClick={() => navigate('/')} style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}>
                            <ArrowLeft size={15} /> Back
                        </button>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text-color)' }}>Daily External API Hit Logs</h2>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-light)' }}>
                                Day-wise audit counts across MSME Update, GST to Company, and PAN to GST APIs
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Controls Bar */}
            <div className="card" style={{ padding: '0.85rem 1rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {PRESETS.map(p => {
                        const active = !fromDate && !toDate && days === p.days;
                        return (
                            <button
                                key={p.days}
                                type="button"
                                className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => handlePresetClick(p.days)}
                                style={{ padding: '0.32rem 0.7rem', fontSize: '0.8rem' }}
                            >
                                {p.label}
                            </button>
                        );
                    })}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                        type="date"
                        className="form-control"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        title="From Date"
                        style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem', width: 'auto' }}
                    />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>to</span>
                    <input
                        type="date"
                        className="form-control"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        title="To Date"
                        style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem', width: 'auto' }}
                    />
                    <select
                        className="form-control"
                        value={apiTypeFilter}
                        onChange={(e) => {
                            setApiTypeFilter(e.target.value);
                            setSelectedDate('');
                            setDayLogs(null);
                        }}
                        style={{ padding: '0.32rem 0.6rem', fontSize: '0.8rem', width: 'auto' }}
                    >
                        <option value="ALL">All 3 APIs</option>
                        <option value="MSME_UPDATE">MSME Update (bv008)</option>
                        <option value="GST_TO_COMPANY">GST to Company (bv010)</option>
                        <option value="PAN_TO_GST">PAN to GST (bv012)</option>
                    </select>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={loadStats}
                        disabled={loading}
                        style={{ padding: '0.34rem 0.75rem', fontSize: '0.8rem', gap: '0.35rem' }}
                    >
                        <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div style={{ color: 'var(--danger-color)', background: 'rgba(239,68,68,0.08)', padding: '0.65rem 0.9rem', borderRadius: '8px', display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.88rem' }}>
                    <AlertCircle size={16} /> {error}
                </div>
            )}

            {/* KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.75rem' }}>
                {summaryCards.map(card => (
                    <div
                        key={card.key}
                        className="card"
                        style={{
                            padding: '0.9rem 1rem',
                            background: card.bg,
                            border: '1px solid var(--border-color)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.35rem',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: card.accent }}>{card.title}</span>
                            {card.icon}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '0.15rem' }}>
                            <div>
                                <span style={{ fontSize: '1.55rem', fontWeight: 800, color: card.accent }}>{card.todayCount}</span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', marginLeft: '6px' }}>today</span>
                            </div>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-color)' }}>
                                {card.rangeCount} in range
                            </div>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>{card.sub}</div>
                    </div>
                ))}
            </div>

            {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '2.5rem' }}>
                    <span className="spinner" style={{ width: '30px', height: '30px', borderWidth: '3px' }} />
                </div>
            ) : (
                <>
                    {/* Date-wise Table */}
                    <div className="card" style={{ padding: '0', overflow: 'hidden' }}>
                        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                                Day-wise API Hit Breakdown
                            </h3>
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>
                                {stats?.fromDate && stats?.toDate ? `${formatDateLabel(stats.fromDate)} – ${formatDateLabel(stats.toDate)}` : ''} • Click any date row to view its call logs
                            </span>
                        </div>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                                <thead>
                                    <tr style={{ background: 'rgba(15, 23, 42, 0.03)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                                        <th style={{ padding: '0.65rem 0.9rem' }}>Date</th>
                                        <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#6d28d9' }}>MSME Update (bv008)</th>
                                        <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#1d4ed8' }}>GST to Company (bv010)</th>
                                        <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#047857' }}>PAN to GST (bv012)</th>
                                        <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Total Hits</th>
                                        <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Success / Failed</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {dailyRows.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-light)' }}>
                                                No external API hits recorded in this date range yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        dailyRows.map(row => {
                                            const isToday = row.date === todayIso;
                                            const isSelected = selectedDate === row.date;
                                            return (
                                                <tr
                                                    key={row.date}
                                                    onClick={() => handleInspectDate(row.date)}
                                                    style={{
                                                        cursor: 'pointer',
                                                        borderBottom: '1px solid var(--border-color)',
                                                        background: isSelected
                                                            ? 'rgba(124, 58, 237, 0.08)'
                                                            : isToday
                                                                ? 'rgba(37, 99, 235, 0.04)'
                                                                : 'transparent',
                                                    }}
                                                >
                                                    <td style={{ padding: '0.6rem 0.9rem', fontWeight: isToday || isSelected ? 700 : 500 }}>
                                                        {formatDateLabel(row.date)}
                                                        {isToday && (
                                                            <span style={{ marginLeft: '8px', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', background: '#dbeafe', color: '#1d4ed8', fontWeight: 700 }}>
                                                                Today
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontWeight: 600, color: row.msmeHits > 0 ? '#6d28d9' : 'var(--text-light)' }}>
                                                        {row.msmeHits}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontWeight: 600, color: row.gstToCompanyHits > 0 ? '#1d4ed8' : 'var(--text-light)' }}>
                                                        {row.gstToCompanyHits}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontWeight: 600, color: row.panToGstHits > 0 ? '#047857' : 'var(--text-light)' }}>
                                                        {row.panToGstHits}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontWeight: 700 }}>
                                                        {row.totalHits}
                                                    </td>
                                                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontSize: '0.8rem' }}>
                                                        <span style={{ color: '#15803d', fontWeight: 600 }}>{row.successHits} ok</span>
                                                        {row.failedHits > 0 && (
                                                            <span style={{ color: '#dc2626', fontWeight: 600, marginLeft: '8px' }}>{row.failedHits} fail</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                                {dailyRows.length > 0 && (
                                    <tfoot>
                                        <tr style={{ background: 'rgba(15, 23, 42, 0.04)', fontWeight: 700 }}>
                                            <td style={{ padding: '0.65rem 0.9rem' }}>Total ({dailyRows.length} days)</td>
                                            <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#6d28d9' }}>{totals.msmeHits ?? 0}</td>
                                            <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#1d4ed8' }}>{totals.gstToCompanyHits ?? 0}</td>
                                            <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right', color: '#047857' }}>{totals.panToGstHits ?? 0}</td>
                                            <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>{totals.totalHits ?? 0}</td>
                                            <td style={{ padding: '0.65rem 0.9rem', textAlign: 'right', fontSize: '0.8rem' }}>
                                                <span style={{ color: '#15803d' }}>{totals.successHits ?? 0} ok</span>
                                                {(totals.failedHits ?? 0) > 0 && (
                                                    <span style={{ color: '#dc2626', marginLeft: '8px' }}>{totals.failedHits} fail</span>
                                                )}
                                            </td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </div>

                    {/* Recent Call Audit Log */}
                    <div className="card" style={{ padding: '0', overflow: 'hidden' }}>
                        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                                {selectedDate ? `API Calls on ${formatDateLabel(selectedDate)}` : 'Recent Outbound API Calls'}
                            </h3>
                            {selectedDate && (
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => { setSelectedDate(''); setDayLogs(null); }}
                                    style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }}
                                >
                                    Show All Recent
                                </button>
                            )}
                        </div>
                        {loadingLogs ? (
                            <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
                                <span className="spinner" style={{ width: '24px', height: '24px' }} />
                            </div>
                        ) : (
                            <div style={{ overflowX: 'auto', maxHeight: '300px', overflowY: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                    <thead>
                                        <tr style={{ background: 'rgba(15, 23, 42, 0.03)', borderBottom: '1px solid var(--border-color)', textAlign: 'left', position: 'sticky', top: 0 }}>
                                            <th style={{ padding: '0.55rem 0.85rem' }}>Timestamp (IST)</th>
                                            <th style={{ padding: '0.55rem 0.85rem' }}>API</th>
                                            <th style={{ padding: '0.55rem 0.85rem' }}>Provider</th>
                                            <th style={{ padding: '0.55rem 0.85rem' }}>GSTIN / PAN</th>
                                            <th style={{ padding: '0.55rem 0.85rem' }}>Status</th>
                                            <th style={{ padding: '0.55rem 0.85rem', textAlign: 'right' }}>Latency</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visibleLogs.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-light)' }}>
                                                    No individual API call records found for this filter.
                                                </td>
                                            </tr>
                                        ) : (
                                            visibleLogs.map(log => {
                                                const meta = API_TYPE_META[log.apiType] || {
                                                    label: log.apiType,
                                                    bg: 'rgba(100,116,139,0.1)',
                                                    color: '#475569',
                                                    border: 'rgba(100,116,139,0.2)',
                                                };
                                                return (
                                                    <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                                        <td style={{ padding: '0.5rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-light)' }}>
                                                            {formatTimeLabel(log.calledAt)}
                                                        </td>
                                                        <td style={{ padding: '0.5rem 0.85rem' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '2px 8px',
                                                                borderRadius: '999px',
                                                                fontSize: '0.73rem',
                                                                fontWeight: 700,
                                                                background: meta.bg,
                                                                color: meta.color,
                                                                border: `1px solid ${meta.border}`,
                                                            }}>
                                                                {meta.label}
                                                            </span>
                                                        </td>
                                                        <td style={{ padding: '0.5rem 0.85rem', fontWeight: 600 }}>
                                                            {log.provider}
                                                            {log.endpoint ? <span style={{ color: 'var(--text-light)', fontWeight: 400 }}> ({log.endpoint})</span> : ''}
                                                        </td>
                                                        <td style={{ padding: '0.5rem 0.85rem', fontFamily: 'monospace', fontWeight: 600 }}>
                                                            {log.identifier || '—'}
                                                        </td>
                                                        <td style={{ padding: '0.5rem 0.85rem' }}>
                                                            {log.success ? (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#15803d', fontWeight: 600 }}>
                                                                    <CheckCircle2 size={13} /> OK {log.httpStatus ? `(${log.httpStatus})` : ''}
                                                                </span>
                                                            ) : (
                                                                <span title={log.errorMessage || 'Failed'} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#dc2626', fontWeight: 600 }}>
                                                                    <XCircle size={13} /> Fail {log.httpStatus ? `(${log.httpStatus})` : ''}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td style={{ padding: '0.5rem 0.85rem', textAlign: 'right', color: 'var(--text-light)', whiteSpace: 'nowrap' }}>
                                                            {log.latencyMs != null ? `${log.latencyMs} ms` : '—'}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default ApiHitLogsContent;
