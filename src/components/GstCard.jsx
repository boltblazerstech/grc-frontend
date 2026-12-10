import React, { useState, useEffect, useMemo } from 'react';
import {
    Copy,
    Check,
    AlertCircle,
    History,
    Building2,
    Calendar,
    User,
    ShieldCheck,
    FileText,
    Info,
    CheckCircle,
    AlertTriangle,
    XCircle,
    Trash2,
    ChevronRight,
    ChevronUp,
    ChevronDown,
    RefreshCw,
    Lock,
    Download,
    ExternalLink,
    Clock,
    HelpCircle,
    Minus,
    Edit2,
    Save,
    X
} from 'lucide-react';
import { getGstr7Display } from '../utils/gstr7Display';
import { getMsmeFilterStatus } from '../utils/msmeFilterHelper';
import { formatCoreActivity } from '../utils/coreActivityHelper';
import {
    getRolling12Months,
    resolveReturnHistory,
    extractDelayedPeriodKeys,
    toggleDelayedPeriodKey,
    serializeDelayedPeriodKeys
} from '../utils/filingHistory';
import {
    evaluateMsmeCyclePillar,
    formatGuardDate,
    syncDelayedMonthsStore
} from '../utils/directApiUpdateHelper';
import { apiClient } from '../api/apiClient';

const calculateAge = (dateString) => {
    if (!dateString) return 'N/A';
    const birthDate = new Date(dateString);
    if (Number.isNaN(birthDate.getTime())) return 'N/A';
    const today = new Date();
    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    if (months < 0 || (months === 0 && today.getDate() < birthDate.getDate())) {
        years--;
        months += 12;
    }
    if (today.getDate() < birthDate.getDate()) {
        months--;
        if (months < 0) months = 11;
    }
    if (months >= 6) years++;
    if (years <= 0) return 'New';
    return `${years} yr${years > 1 ? 's' : ''}`;
};

const formatGstType = (type) => (type ? type.trim() : 'N/A');
const formatTurnover = (t) => (!t || t === '0' || t === 0 ? 'N/A' : t);

const formatPeriod = (period) => {
    if (!period) return period;
    const parts = period.split('-');
    if (parts.length === 2) {
        const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
        return `${date.toLocaleString('default', { month: 'long' })} ${parts[0].substring(2)}`;
    }
    return period;
};

const formatApiAlertMsg = (rawMsg) => {
    if (!rawMsg) return null;
    const text = String(rawMsg).trim();
    const jsonStart = text.indexOf('{');
    if (jsonStart >= 0) {
        try {
            const parsed = JSON.parse(text.slice(jsonStart));
            const prefix = text.slice(0, jsonStart).replace(/:\s*$/, '').trim();
            const errMsg = parsed?.error?.message || parsed?.message;
            const errCode = parsed?.error_cd;
            const notBilled = parsed?.billable === 'N' ? 'not billed' : null;
            if (errMsg) {
                const details = [errCode, notBilled].filter(Boolean).join(', ');
                return `${prefix ? `${prefix}: ` : ''}${errMsg}${details ? ` (${details})` : ''}. Please retry.`;
            }
        } catch {
            // Fall through to raw string if snippet is truncated JSON
        }
    }
    return text;
};

const formatTimestamp = (ts, locale = 'en-GB') => {
    if (!ts) return 'Never';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return 'Never';
    return d.toLocaleString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).toLowerCase();
};

const getScoreInfo = (score, thresholds) => {
    if (score === null || score === undefined) {
        return { color: '#6b7280', bg: '#f3f4f6', label: 'NA', subLabel: 'Pending GSTR-7', risk: null };
    }
    const red = thresholds?.COLOR_RED_THRESHOLD ?? 30;
    const yellow = thresholds?.COLOR_YELLOW_THRESHOLD ?? 20;
    if (score > red) {
        return { color: '#dc2626', bg: '#fee2e2', label: 'High risk', subLabel: 'Needs attention', risk: 'high' };
    }
    if (score >= yellow) {
        return { color: '#d97706', bg: '#fef3c7', label: 'Moderate risk', subLabel: 'Monitor closely', risk: 'moderate' };
    }
    return { color: '#16a34a', bg: '#dcfce7', label: 'Low risk', subLabel: 'Looking good', risk: 'low' };
};

const getAlertBanner = (score, thresholds, gst) => {
    if (score === null || score === undefined) return null;
    const red = thresholds?.COLOR_RED_THRESHOLD ?? 30;
    const yellow = thresholds?.COLOR_YELLOW_THRESHOLD ?? 20;
    const d1 = gst.delayCountGstr1 || 0;
    const d3b = gst.delayCountGstr3b || 0;
    const totalDelays = d1 + d3b;

    if (score > red || totalDelays > 0) {
        let msg;
        if (d1 > 0 && d3b > 0) {
            msg = `${totalDelays} delayed filings (${d1} GSTR-1, ${d3b} GSTR-3B) in the last 12 months. Keep filing on time.`;
        } else if (d1 > 0) {
            msg = `${d1} delayed GSTR-1 filing${d1 > 1 ? 's' : ''} in the last 12 months. Keep filing on time.`;
        } else if (d3b > 0) {
            msg = `${d3b} delayed GSTR-3B filing${d3b > 1 ? 's' : ''} in the last 12 months. Keep filing on time.`;
        } else {
            msg = 'High compliance risk observed. Immediate attention needed.';
        }
        return { msg, bg: '#fef2f2', border: '#fecaca', iconColor: '#dc2626', textColor: '#991b1b', isWarn: true };
    }

    if (score >= yellow) {
        return {
            msg: 'Moderate compliance risk. Monitor filings regularly.',
            bg: '#fffbeb',
            border: '#fde68a',
            iconColor: '#d97706',
            textColor: '#92400e',
            isWarn: true
        };
    }

    return {
        msg: 'Good compliance. No delays observed. Keep filing on time.',
        bg: '#f0fdf4',
        border: '#bbf7d0',
        iconColor: '#16a34a',
        textColor: '#166534',
        isWarn: false
    };
};

const getGstr7RelevantPeriods = () => {
    const today = new Date();
    const periods = [];
    const latestDate = new Date(today.getFullYear(), today.getMonth());
    latestDate.setMonth(latestDate.getMonth() - (today.getDate() <= 11 ? 2 : 1));
    for (let i = 0; i < 12; i++) {
        const d = new Date(latestDate.getFullYear(), latestDate.getMonth() - i);
        periods.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return periods.reverse();
};

const ProfileRow = ({ label, value, isLast = false, singleLine = false, valueTitle }) => (
    <div style={{ padding: '0.5rem 0', borderBottom: isLast ? 'none' : '1px solid #f1f5f9', minWidth: 0 }}>
        <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 500, marginBottom: '0.15rem' }}>{label}</div>
        <div
            title={valueTitle}
            style={singleLine
                ? { fontSize: '0.86rem', fontWeight: 700, color: '#111827', lineHeight: 1.35, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
                : { fontSize: '0.86rem', fontWeight: 700, color: '#111827', lineHeight: 1.35, wordBreak: 'break-word' }}
        >
            {value}
        </div>
    </div>
);

const DelaySummaryRow = ({ title, count, monthsNotSynced = false, onOpenHistory }) => {
    const num = count ?? 0;
    const isZero = num === 0;
    const isOne = num === 1;
    const color = isZero ? '#15803d' : isOne ? '#b45309' : '#dc2626';
    const boxBg = isZero ? 'rgba(255,255,255,0.75)' : isOne ? '#fef2f2' : '#fee2e2';
    const boxBorder = isZero ? '#bbf7d0' : '#fecaca';
    const label = isZero ? 'No delay' : isOne ? '1 return delayed' : `${num} returns delayed`;

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpenHistory}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenHistory(e); }}
            title={`View ${title} 12-month history`}
            style={{
                padding: '0.6rem 0',
                borderBottom: '1px solid rgba(22, 163, 74, 0.14)',
                cursor: 'pointer'
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>{title}</span>
                {monthsNotSynced && (
                    <span
                        title="Month-wise breakdown is missing on this older sync — Refresh from API to sync exact months"
                        style={{
                            fontSize: '0.62rem',
                            fontWeight: 700,
                            color: '#92400e',
                            background: '#fef3c7',
                            border: '1px solid #fde68a',
                            borderRadius: '4px',
                            padding: '0.05rem 0.35rem'
                        }}
                    >
                        Months unsynced
                    </span>
                )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <span
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minWidth: '28px',
                            height: '24px',
                            padding: '0 0.4rem',
                            borderRadius: '6px',
                            background: boxBg,
                            border: `1px solid ${boxBorder}`,
                            color: isZero ? '#15803d' : '#b91c1c',
                            fontSize: '0.8rem',
                            fontWeight: 800
                        }}
                    >
                        {num}
                    </span>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: isZero ? '#15803d' : color }}>
                        {label}
                    </span>
                </div>
                <ChevronRight size={14} color="#64748b" style={{ flexShrink: 0 }} />
            </div>
        </div>
    );
};

const GstCard = ({ gst: gstProp, onClick, onUpdate, isNew, isFirstFetch, thresholds, isStandalone }) => {
    const [copied, setCopied] = useState(false);
    const [copiedPan, setCopiedPan] = useState(false);
    const [copiedGstr7, setCopiedGstr7] = useState(false);
    const [copiedUdyam, setCopiedUdyam] = useState(false);

    const [gstOverride, setGstOverride] = useState(null);
    const [gstr7Override, setGstr7Override] = useState(null);
    const [gstr7SyncLoading, setGstr7SyncLoading] = useState(false);
    const [gstr7SyncMsg, setGstr7SyncMsg] = useState(null);
    const gst = useMemo(
        () => ({ ...gstProp, ...(gstOverride || {}), ...(gstr7Override || {}) }),
        [gstProp, gstOverride, gstr7Override]
    );

    const hasGstd = gst.tdsApplicable === true && !!gst.gstdNo;
    const hasFilingData = hasGstd && !!gst.gstr7Status && gst.gstr7Status.trim() !== 'NA';

    const [showHistory, setShowHistory] = useState(false);
    const [activeHistoryTab, setActiveHistoryTab] = useState('GSTR-1');
    const [gstr7History, setGstr7History] = useState(null);
    const [gstr7Loading, setGstr7Loading] = useState(false);
    const [gstr7Error, setGstr7Error] = useState(false);

    const [isEditingFilings, setIsEditingFilings] = useState(false);
    const [draftGstr1Keys, setDraftGstr1Keys] = useState(() => new Set());
    const [draftGstr3bKeys, setDraftGstr3bKeys] = useState(() => new Set());
    const [gstr1Touched, setGstr1Touched] = useState(false);
    const [gstr3bTouched, setGstr3bTouched] = useState(false);
    const [portalSaving, setPortalSaving] = useState(false);
    const [portalMsg, setPortalMsg] = useState(null);

    const [msmeOverride, setMsmeOverride] = useState(null);
    const [msmeLoading, setMsmeLoading] = useState(false);
    const [msmePdfLoading, setMsmePdfLoading] = useState(false);
    const [msmeActionMsg, setMsmeActionMsg] = useState(null);

    useEffect(() => {
        setMsmeOverride(null);
        setMsmeLoading(false);
        setMsmePdfLoading(false);
        setMsmeActionMsg(null);
        setGstOverride(null);
        setGstr7Override(null);
        setGstr7SyncMsg(null);
        setGstr7History(null);
        setGstr7Error(false);
        setIsEditingFilings(false);
        setPortalMsg(null);
    }, [gstProp.gstin, gstProp.lastApiSync, gstProp.gstr7LastUpdated, gstProp.msme?.lastFetchedAt]);

    const rolling12Months = useMemo(() => getRolling12Months(), []);

    useEffect(() => {
        if (!showHistory || activeHistoryTab !== 'GSTR-7' || !hasGstd || gstr7History !== null || gstr7Loading) {
            return;
        }
        setGstr7Loading(true);
        setGstr7Error(false);
        apiClient
            .getGstr7FilingDetails(gst.gstin)
            .then((data) => {
                if (!data || data.length === 0) {
                    setGstr7History([]);
                    return;
                }
                const periods = getGstr7RelevantPeriods();
                const map = {};
                data.forEach((item) => {
                    map[item.returnPeriod] = item;
                });
                const earliest = data.reduce(
                    (min, p) => (p.returnPeriod < min ? p.returnPeriod : min),
                    data[0].returnPeriod
                );
                const full = periods.map((period) => {
                    if (map[period]) return map[period];
                    if (earliest && period < earliest) {
                        return { returnPeriod: period, status: 'NA', dateOfFiling: null };
                    }
                    return { returnPeriod: period, status: 'Missed', dateOfFiling: null };
                });
                setGstr7History(full);
            })
            .catch(() => setGstr7Error(true))
            .finally(() => setGstr7Loading(false));
    }, [showHistory, activeHistoryTab, hasGstd, gst.gstin, gstr7History, gstr7Loading]);

    const handleCopy = (e, text, setter) => {
        e.stopPropagation();
        if (!text) return;
        navigator.clipboard.writeText(text);
        setter(true);
        setTimeout(() => setter(false), 1800);
    };

    const handleTrash = async (e) => {
        e.stopPropagation();
        if (window.confirm(`Are you sure you want to move GSTIN ${gst.gstin} to trash?`)) {
            try {
                await apiClient.trashGstin(gst.gstin);
                window.location.reload();
            } catch (err) {
                alert(err.message || 'Failed to move to trash');
            }
        }
    };

    const handleCheckMsme = async (e) => {
        e.stopPropagation();
        if (msmeLoading || isMsmeLockedUntilApril || !gst.gstin) return;
        setMsmeLoading(true);
        setMsmeActionMsg(null);
        try {
            // Manual click uses the manual refresh endpoint (bypasses auto cap).
            // Unchecked cards check DB first (forceRefresh=false); already-checked cards force a fresh RPACPC fetch.
            const shouldForceRefresh = isMsmeRegistered || isMsmeNotRegistered;
            const res = await apiClient.refreshMsmeByGstin(gst.gstin, shouldForceRefresh);
            setMsmeOverride(res);
            if (res?.source === 'BLOCKED_LIMIT' || res?.source === 'API_ERROR') {
                setMsmeActionMsg(res.message);
            } else if (onUpdate && res) {
                onUpdate({ gstin: gst.gstin, scoreCalculatedAt: gst.scoreCalculatedAt ?? null, msme: res });
            }
        } catch (err) {
            if (err.data) setMsmeOverride(err.data);
            setMsmeActionMsg(err.message || 'Could not fetch MSME details');
        } finally {
            setMsmeLoading(false);
        }
    };

    const handleDownloadMsmeCertificate = async (e) => {
        e.stopPropagation();
        if (msmePdfLoading || !gst.gstin || !isMsmeRegistered) return;
        setMsmePdfLoading(true);
        setMsmeActionMsg(null);
        try {
            const pdfBlob = await apiClient.fetchMsmeCertificatePdfBlob(gst.gstin);
            const filename = `MSME-Certificate-${gst.gstin}.pdf`;
            if (pdfBlob) {
                const url = URL.createObjectURL(pdfBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                return;
            }

            // Fallback Udyam summary PDF when stored DB record lacks raw RPACPC base64 PDF
            const { default: jsPDF } = await import('jspdf');
            const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
            doc.setFillColor(22, 163, 74);
            doc.rect(0, 0, 595, 68, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(17);
            doc.text('MSME / UDYAM REGISTRATION CERTIFICATE', 40, 38);
            doc.setFontSize(10);
            doc.text('Ministry of MSME Record Summary (Cached Portal Extract)', 40, 55);

            doc.setTextColor(15, 23, 42);
            const rows = [
                ['Enterprise Name', msme?.enterpriseName || gst.tradeName || gst.legalName || 'N/A'],
                ['GSTIN', gst.gstin],
                ['PAN Number', panValue],
                ['Udyam Registration No.', msme?.udyamNumber || 'N/A'],
                ['MSME Status', msmePill.text],
                ['Enterprise Category', msme?.enterpriseType || 'N/A'],
                ['Last Year Category', msme?.lastYearEnterpriseType || 'N/A'],
                ['Organisation Type', msme?.organizationType || 'N/A'],
                ['Major Activity', msme?.majorActivity || 'N/A'],
                ['Date of Incorporation', msme?.dateOfIncorporation || 'N/A'],
                ['Date of Udyam Registration', msme?.dateOfUdyamRegistration || 'N/A'],
                ['Location / State', [msme?.district, msme?.state, msme?.pincode].filter(Boolean).join(', ') || 'N/A'],
                ['DIC / MSME-DI', [msme?.dic, msme?.msmeDi].filter(Boolean).join(' / ') || 'N/A']
            ];

            let y = 104;
            rows.forEach(([label, val], idx) => {
                if (idx % 2 === 0) {
                    doc.setFillColor(248, 250, 252);
                    doc.rect(36, y - 14, 523, 24, 'F');
                }
                doc.setFont(undefined, 'bold');
                doc.setFontSize(10);
                doc.setTextColor(71, 85, 105);
                doc.text(label, 44, y);
                doc.setFont(undefined, 'normal');
                doc.setTextColor(15, 23, 42);
                doc.text(String(val), 220, y, { maxWidth: 330 });
                y += 26;
            });

            doc.save(filename);
        } catch (err) {
            setMsmeActionMsg(err?.message || 'Could not download MSME certificate PDF');
        } finally {
            setMsmePdfLoading(false);
        }
    };

    const handleRefreshGstr7 = async (e) => {
        e.stopPropagation();
        if (gstr7SyncLoading || !gst.gstin) return;
        setGstr7SyncLoading(true);
        setGstr7SyncMsg(null);
        try {
            const updated = await apiClient.refreshGstr7FromApi(gst.gstin, currentUser?.name);
            setGstr7Override(updated);
            setGstr7History(null);
            setGstr7Error(false);
            if (onUpdate) onUpdate(updated);
        } catch (err) {
            setGstr7SyncMsg(err.message || 'Failed to refresh GSTR-7 from RPACPC');
        } finally {
            setGstr7SyncLoading(false);
        }
    };

    const openHistoryTab = (e, tab) => {
        if (e) e.stopPropagation();
        if (showHistory && activeHistoryTab === tab) {
            setShowHistory(false);
        } else {
            setActiveHistoryTab(tab);
            setShowHistory(true);
        }
    };

    const savedUser = localStorage.getItem('grc_user');
    const currentUser = savedUser ? JSON.parse(savedUser) : null;
    const isSuperAdmin = currentUser && currentUser.role === 'super_admin';
    const canEditFilings = Boolean(currentUser) && !isStandalone;

    const handleStartGovtPortalEdit = (e, preferredTab = null) => {
        if (e) e.stopPropagation();
        if (!canEditFilings) return;
        setDraftGstr1Keys(extractDelayedPeriodKeys(gst.delayedMonthsGstr1, gst.delayCountGstr1, rolling12Months));
        setDraftGstr3bKeys(extractDelayedPeriodKeys(gst.delayedMonthsGstr3b, gst.delayCountGstr3b, rolling12Months));
        setGstr1Touched(false);
        setGstr3bTouched(false);
        setPortalMsg(null);
        if (preferredTab) {
            setActiveHistoryTab(preferredTab);
        } else if (activeHistoryTab === 'GSTR-7') {
            setActiveHistoryTab('GSTR-3B');
        }
        setShowHistory(true);
        setIsEditingFilings(true);
    };

    const handleCancelGovtPortalEdit = (e) => {
        if (e) e.stopPropagation();
        setIsEditingFilings(false);
        setGstr1Touched(false);
        setGstr3bTouched(false);
        setPortalMsg(null);
    };

    const handleToggleDraftMonth = (periodKey) => {
        if (!isEditingFilings) return;
        if (activeHistoryTab === 'GSTR-1') {
            setGstr1Touched(true);
            setDraftGstr1Keys((prev) => toggleDelayedPeriodKey(prev, periodKey));
        } else if (activeHistoryTab === 'GSTR-3B') {
            setGstr3bTouched(true);
            setDraftGstr3bKeys((prev) => toggleDelayedPeriodKey(prev, periodKey));
        }
    };

    const handleMarkAllOnTime = (e) => {
        if (e) e.stopPropagation();
        if (activeHistoryTab === 'GSTR-1') {
            setGstr1Touched(true);
            setDraftGstr1Keys(new Set());
        } else if (activeHistoryTab === 'GSTR-3B') {
            setGstr3bTouched(true);
            setDraftGstr3bKeys(new Set());
        }
    };

    const handleSaveGovtPortalEdit = async (e) => {
        if (e) e.stopPropagation();
        if (portalSaving || !gst.gstin) return;
        setPortalSaving(true);
        setPortalMsg(null);
        const g1 = serializeDelayedPeriodKeys(draftGstr1Keys, rolling12Months);
        const g3b = serializeDelayedPeriodKeys(draftGstr3bKeys, rolling12Months);
        const payload = {
            delayCountGstr1: gstr1Touched ? g1.count : (gst.delayCountGstr1 ?? 0),
            delayedMonthsGstr1: gstr1Touched ? g1.delayedMonths : (gst.delayedMonthsGstr1 ?? null),
            delayCountGstr3b: gstr3bTouched ? g3b.count : (gst.delayCountGstr3b ?? 0),
            delayedMonthsGstr3b: gstr3bTouched ? g3b.delayedMonths : (gst.delayedMonthsGstr3b ?? null),
            updatedBy: currentUser?.name || null
        };
        try {
            const updated = await apiClient.updateDetails(gst.gstin, payload);
            syncDelayedMonthsStore(
                gst.gstin,
                updated?.delayCountGstr1 ?? payload.delayCountGstr1,
                updated?.delayedMonthsGstr1 ?? payload.delayedMonthsGstr1,
                updated?.delayCountGstr3b ?? payload.delayCountGstr3b,
                updated?.delayedMonthsGstr3b ?? payload.delayedMonthsGstr3b
            );
            setGstOverride(updated);
            setIsEditingFilings(false);
            setGstr1Touched(false);
            setGstr3bTouched(false);
            setPortalMsg({
                type: 'success',
                text: 'Updated GSTR-1 & GSTR-3B as per Govt Portal and recalculated GRC score.'
            });
            if (onUpdate) onUpdate(updated);
        } catch (err) {
            setPortalMsg({
                type: 'error',
                text: err?.message || 'Failed to update GSTR-1 & GSTR-3B details'
            });
        } finally {
            setPortalSaving(false);
        }
    };

    const panValue = gst.panNumber || (gst.gstin ? gst.gstin.substring(2, 12) : 'N/A');
    const scoreInfo = getScoreInfo(gst.grcScore, thresholds);
    const alertBanner = getAlertBanner(gst.grcScore, thresholds, gst);
    const gstr7Display = getGstr7Display(gst);

    // MSME state (Database-only on load -> ₹0 external API spend)
    const msme = msmeOverride || gst.msme || null;
    const msmeCategory = getMsmeFilterStatus({ msme });
    const isMsmeRegistered = msmeCategory === 'registered';
    const isMsmeNotRegistered = msmeCategory === 'not_registered';
    const msmeCycle = evaluateMsmeCyclePillar(msme?.lastFetchedAt);
    const isMsmeLockedUntilApril = (isMsmeRegistered || isMsmeNotRegistered) && Boolean(msme?.lastFetchedAt) && !msmeCycle.due;
    const msmeNextUnlockLabel = isMsmeLockedUntilApril && msmeCycle.nextEligibleDate ? formatGuardDate(msmeCycle.nextEligibleDate) : '';

    let msmePill = { text: 'Not checked', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    if (isMsmeRegistered) {
        msmePill = { text: 'Registered', bg: '#dcfce7', color: '#15803d', border: '#bbf7d0' };
    } else if (isMsmeNotRegistered) {
        msmePill = { text: 'Not registered', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    } else if (msme?.source === 'BLOCKED_LIMIT') {
        msmePill = { text: 'Quota reached', bg: '#fef3c7', color: '#92400e', border: '#fde68a' };
    }

    const isGstCancelled = (gst.gstStatus || '').toLowerCase() === 'cancelled';
    const gstComplianceBg = isGstCancelled
        ? 'linear-gradient(180deg, #fef2f2 0%, #fff5f5 100%)'
        : 'linear-gradient(180deg, #dcfce7 0%, #effdf4 100%)';

    const renderStatusSquare = (status) => {
        if (status === 'on_time') {
            return (
                <span
                    title="Filed on time"
                    style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        border: '1.5px solid #22c55e',
                        background: '#f0fdf4',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#16a34a'
                    }}
                >
                    <Check size={12} strokeWidth={2.75} />
                </span>
            );
        }
        if (status === 'delayed') {
            return (
                <span
                    title="Delayed filing"
                    style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        border: '1.5px solid #f59e0b',
                        background: '#fffbeb',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d97706'
                    }}
                >
                    <Clock size={12} strokeWidth={2.5} />
                </span>
            );
        }
        if (status === 'missed') {
            return (
                <span
                    title="Missed filing"
                    style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        border: '1.5px solid #ef4444',
                        background: '#fef2f2',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#dc2626'
                    }}
                >
                    <XCircle size={12} strokeWidth={2.5} />
                </span>
            );
        }
        if (status === 'unknown') {
            return (
                <span
                    title="Month-wise breakdown not synced yet — Refresh from API"
                    style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        border: '1.5px solid #fcd34d',
                        background: '#fefce8',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#b45309'
                    }}
                >
                    <HelpCircle size={12} strokeWidth={2.4} />
                </span>
            );
        }
        if (status === 'pending') {
            return (
                <span
                    title="Due date not yet passed"
                    style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        border: '1.5px solid #bfdbfe',
                        background: '#eff6ff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#2563eb'
                    }}
                >
                    <Minus size={12} strokeWidth={2.5} />
                </span>
            );
        }
        return (
            <span
                title="Not Applicable"
                style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: '#94a3b8'
                }}
            >
                NA
            </span>
        );
    };

    const gstr1Resolved = useMemo(
        () =>
            resolveReturnHistory({
                returnType: 'GSTR-1',
                delayCount: gst.delayCountGstr1,
                delayedMonths: gst.delayedMonthsGstr1,
                isGstCancelled,
                months: rolling12Months
            }),
        [rolling12Months, isGstCancelled, gst.delayCountGstr1, gst.delayedMonthsGstr1]
    );

    const gstr3bResolved = useMemo(
        () =>
            resolveReturnHistory({
                returnType: 'GSTR-3B',
                delayCount: gst.delayCountGstr3b,
                delayedMonths: gst.delayedMonthsGstr3b,
                isGstCancelled,
                months: rolling12Months
            }),
        [rolling12Months, isGstCancelled, gst.delayCountGstr3b, gst.delayedMonthsGstr3b]
    );

    const gstr7MonthStatuses = useMemo(() => {
        if (!gstr7History || gstr7History.length === 0) return [];
        return gstr7History.map((item) => {
            const [year, month] = (item.returnPeriod || '').split('-');
            const d = year && month ? new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1) : null;
            const label = d ? d.toLocaleString('default', { month: 'short' }) : item.returnPeriod;
            let status = 'na';
            if (item.status === 'Regular without delay') status = 'on_time';
            else if (item.status === 'Regular with Delay') status = 'delayed';
            else if (item.status === 'Missed') status = 'missed';

            let filedOn = '-';
            if (item.dateOfFiling) {
                const raw = String(item.dateOfFiling).split('T')[0];
                const isoParts = raw.split('-');
                if (isoParts.length === 3) {
                    filedOn = `${isoParts[2].padStart(2, '0')}/${isoParts[1].padStart(2, '0')}`;
                } else {
                    const parsed = new Date(item.dateOfFiling);
                    if (!Number.isNaN(parsed.getTime())) {
                        filedOn = `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}`;
                    }
                }
            }
            return { label, year: year || '', status, filedOn };
        });
    }, [gstr7History]);

    const activeMonthCols = useMemo(() => {
        if (isEditingFilings && (activeHistoryTab === 'GSTR-1' || activeHistoryTab === 'GSTR-3B')) {
            const isUnsyncedUntouched = activeHistoryTab === 'GSTR-1'
                ? (!gstr1Touched && gstr1Resolved.hasMissingMonths)
                : (!gstr3bTouched && gstr3bResolved.hasMissingMonths);
            const draftKeys = activeHistoryTab === 'GSTR-1' ? draftGstr1Keys : draftGstr3bKeys;
            return rolling12Months.map((m) => ({
                label: m.name,
                year: String(m.year),
                fullLabel: m.fullLabel,
                periodKey: m.periodKey,
                status: isUnsyncedUntouched ? 'unknown' : (draftKeys.has(m.periodKey) ? 'delayed' : 'on_time')
            }));
        }
        if (activeHistoryTab === 'GSTR-1') return gstr1Resolved.statuses;
        if (activeHistoryTab === 'GSTR-3B') return gstr3bResolved.statuses;
        return gstr7MonthStatuses;
    }, [
        isEditingFilings,
        activeHistoryTab,
        gstr1Touched,
        gstr3bTouched,
        gstr1Resolved.hasMissingMonths,
        gstr3bResolved.hasMissingMonths,
        draftGstr1Keys,
        draftGstr3bKeys,
        rolling12Months,
        gstr1Resolved.statuses,
        gstr3bResolved.statuses,
        gstr7MonthStatuses
    ]);

    const gstr7MismatchNote = useMemo(() => {
        if (!hasGstd || !gstr7History) return null;
        if (gstr7History.length === 0) {
            if (hasFilingData || (gst.gstr7DelayCount ?? 0) > 0 || (gst.gstr7MissedCount ?? 0) > 0) {
                return `GSTR-7 summary reports ${gstr7Display.status.text}, but monthly rows are not synced yet. Click 'Refresh GSTR-7' above to load filing dates.`;
            }
            return null;
        }
        const rowDelayed = gstr7MonthStatuses.filter(c => c.status === 'delayed').length;
        const rowMissed = gstr7MonthStatuses.filter(c => c.status === 'missed').length;
        const sumDelayed = gst.gstr7DelayCount ?? 0;
        const sumMissed = gst.gstr7MissedCount ?? 0;
        if (hasFilingData && (rowDelayed !== sumDelayed || rowMissed !== sumMissed)) {
            return `GSTR-7 monthly rows (${rowMissed} missed, ${rowDelayed} delayed) differ from summary (${sumMissed} missed, ${sumDelayed} delayed). Click 'Refresh GSTR-7' to re-sync.`;
        }
        return null;
    }, [hasGstd, gstr7History, gstr7MonthStatuses, hasFilingData, gst.gstr7DelayCount, gst.gstr7MissedCount, gstr7Display.status.text]);

    const activeMismatchNote =
        activeHistoryTab === 'GSTR-1'
            ? gstr1Resolved.mismatchNote
            : activeHistoryTab === 'GSTR-3B'
            ? gstr3bResolved.mismatchNote
            : gstr7MismatchNote;

    return (
        <div
            className={`card gst-card ${isFirstFetch ? 'first-fetch-item' : isNew ? 'new-item' : ''}`}
            style={{
                position: 'relative',
                padding: 0,
                overflow: 'hidden',
                border: gst.apiError ? '1px solid #fca5a5' : '1px solid #e5e7eb',
                borderRadius: '14px',
                backgroundColor: 'white',
                boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'default'
            }}
        >
            {/* ── HEADER ── */}
            <div
                style={{
                    padding: '1rem 1.1rem 0.85rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '1rem',
                    flexWrap: 'wrap'
                }}
            >
                <div style={{ display: 'flex', gap: '0.75rem', flex: '1 1 200px', minWidth: 0, alignItems: 'flex-start' }}>
                    <div
                        style={{
                            width: '40px',
                            height: '40px',
                            background: '#eff6ff',
                            border: '1px solid #dbeafe',
                            borderRadius: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                        }}
                    >
                        <Building2 size={19} color="#3b82f6" />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#111827', lineHeight: 1.25, marginBottom: '0.25rem', wordBreak: 'break-word' }}>
                            {gst.tradeName || gst.legalName || 'N/A'}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
                                GSTIN: {gst.gstin}
                                <button
                                    onClick={(e) => handleCopy(e, gst.gstin, setCopied)}
                                    title="Copy GSTIN"
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem', display: 'inline-flex', color: '#94a3b8' }}
                                >
                                    {copied ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                                </button>
                            </span>
                            <span className="gstin-pan-sep">|</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
                                PAN: {panValue}
                                <button
                                    onClick={(e) => handleCopy(e, panValue, setCopiedPan)}
                                    title="Copy PAN"
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem', display: 'inline-flex', color: '#94a3b8' }}
                                >
                                    {copiedPan ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                                </button>
                            </span>
                            {isFirstFetch && (
                                <span style={{ background: '#7c3aed', color: 'white', fontSize: '0.6rem', fontWeight: 800, padding: '0.08rem 0.35rem', borderRadius: '4px' }}>
                                    NEW
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            {gst.dataSource && (
                                <span
                                    style={{
                                        background: gst.dataSource === 'API' ? '#dbeafe' : '#fef3c7',
                                        color: gst.dataSource === 'API' ? '#1d4ed8' : '#92400e',
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        padding: '0.15rem 0.45rem',
                                        borderRadius: '5px'
                                    }}
                                >
                                    {gst.dataSource.toUpperCase()}
                                </span>
                            )}
                            {gst.gstdNo && (
                                <span
                                    style={{
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        border: '1px solid #bfdbfe',
                                        padding: '0.12rem 0.45rem',
                                        borderRadius: '5px',
                                        fontSize: '0.66rem',
                                        fontWeight: 700
                                    }}
                                >
                                    TDS: {gst.gstdNo}
                                </span>
                            )}
                            <button
                                onClick={(e) => { e.stopPropagation(); onClick(gst); }}
                                style={{
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '5px',
                                    cursor: 'pointer',
                                    padding: '0.14rem 0.5rem',
                                    color: '#334155',
                                    fontSize: '0.66rem',
                                    fontWeight: 700
                                }}
                            >
                                View details
                            </button>
                            {!isStandalone && (
                                <a
                                    href={`/vendor-report/${gst.gstin}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title="Open unique Vendor Assessment Report"
                                    style={{
                                        background: '#f5f3ff',
                                        border: '1px solid #ddd6fe',
                                        borderRadius: '5px',
                                        padding: '0.14rem 0.5rem',
                                        color: '#6d28d9',
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.22rem',
                                        textDecoration: 'none'
                                    }}
                                >
                                    Report <ExternalLink size={10} />
                                </a>
                            )}
                            {!isStandalone && isSuperAdmin && (
                                <button
                                    onClick={handleTrash}
                                    title="Move to Trash"
                                    style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: '5px',
                                        cursor: 'pointer',
                                        padding: '0.14rem 0.5rem',
                                        color: '#dc2626',
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.22rem'
                                    }}
                                >
                                    <Trash2 size={10} /> Trash
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Risk Score Box */}
                <div
                    style={{
                        flexShrink: 0,
                        background: 'white',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        padding: '0.55rem 0.85rem',
                        minWidth: '170px',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem', marginBottom: '0.45rem' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b' }}>Compliance risk score</span>
                        <span title="Risk score out of 100 based on 7 compliance rules (lower score = lower risk)" style={{ display: 'inline-flex' }}>
                            <Info size={12} color="#94a3b8" />
                        </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <div
                            style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '50%',
                                background: scoreInfo.color,
                                color: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: '1.1rem',
                                boxShadow: `0 3px 8px ${scoreInfo.color}35`
                            }}
                        >
                            {gst.grcScore ?? '—'}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                            <span style={{ fontSize: '0.88rem', fontWeight: 800, color: scoreInfo.color }}>{scoreInfo.label}</span>
                            <span style={{ fontSize: '0.68rem', fontWeight: 500, color: '#64748b' }}>{scoreInfo.subLabel}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── DEDICATED MSME BANNER STRIP ── */}
            <div
                style={{
                    margin: '0 1.1rem 0.9rem',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem 1.1rem' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                                <FileText size={14} color="#64748b" />
                                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1e293b' }}>MSME</span>
                                <span
                                    style={{
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        padding: '0.12rem 0.55rem',
                                        borderRadius: '6px',
                                        background: msmePill.bg,
                                        color: msmePill.color,
                                        border: `1px solid ${msmePill.border}`
                                    }}
                                >
                                    {msmePill.text}
                                </span>
                            </div>

                            {msme?.udyamNumber && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', color: '#64748b' }}>
                                    <span>Udyam no.</span>
                                    <strong style={{ color: '#0f172a', fontWeight: 700 }}>{msme.udyamNumber}</strong>
                                    <button
                                        onClick={(e) => handleCopy(e, msme.udyamNumber, setCopiedUdyam)}
                                        title="Copy Udyam number"
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem', display: 'inline-flex', color: '#94a3b8' }}
                                    >
                                        {copiedUdyam ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                                    </button>
                                </div>
                            )}

                            {msme?.enterpriseType && (
                                <div
                                    style={{ fontSize: '0.76rem', color: '#64748b' }}
                                    title={msme.classificationYear ? `Classification year ${msme.classificationYear}` : undefined}
                                >
                                    <span>Category </span>
                                    <strong style={{ color: '#0f172a', fontWeight: 700 }}>{msme.enterpriseType}</strong>
                                </div>
                            )}

                            {(msme?.lastYearEnterpriseType || (isMsmeRegistered && msme?.enterpriseType)) && (
                                <div
                                    style={{ fontSize: '0.76rem', color: '#64748b' }}
                                    title={msme.lastYearEnterpriseType
                                        ? `Last year category${msme.lastYearClassificationYear ? ` (${msme.lastYearClassificationYear})` : ''}${msme.lastYearDataYear ? ` • Data year ${msme.lastYearDataYear}` : ''}`
                                        : 'No prior year classification found in Udyam record'}
                                >
                                    <span>Last year category </span>
                                    <strong style={{ color: msme.lastYearEnterpriseType ? '#0f172a' : '#64748b', fontWeight: 700 }}>
                                        {msme.lastYearEnterpriseType || 'N/A'}
                                    </strong>
                                    {msme.lastYearEnterpriseType && msme.lastYearClassificationYear && (
                                        <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}> ({msme.lastYearClassificationYear})</span>
                                    )}
                                </div>
                            )}
                        </div>

                        {(msme?.dateOfUdyamRegistration || isMsmeRegistered || (isMsmeNotRegistered && msme?.lastFetchedAt) || msmeNextUnlockLabel) && (
                            <div style={{ marginTop: '0.32rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem 0.65rem', fontSize: '0.73rem', color: '#64748b' }}>
                                {msme?.dateOfUdyamRegistration && (
                                    <span>
                                        Registered on <strong style={{ color: '#0f172a', fontWeight: 700 }}>{msme.dateOfUdyamRegistration}</strong>
                                    </span>
                                )}
                                {!msme?.dateOfUdyamRegistration && isMsmeRegistered && (
                                    <span>
                                        Udyam status verified {msme?.lastFetchedAt ? `• ${formatTimestamp(msme.lastFetchedAt)}` : ''}
                                    </span>
                                )}
                                {isMsmeNotRegistered && msme?.lastFetchedAt && (
                                    <span>
                                        MSME checked • {formatTimestamp(msme.lastFetchedAt)}
                                    </span>
                                )}
                                {msmeNextUnlockLabel && (
                                    <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                        • Next MSME refresh on <strong style={{ color: '#0f172a', fontWeight: 700 }}>{msmeNextUnlockLabel}</strong>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {((!isStandalone && isSuperAdmin) || isMsmeRegistered) && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.32rem', flexShrink: 0, marginLeft: 'auto' }}>
                            {!isStandalone && isSuperAdmin && (() => {
                                const msmeBtnTitle = isMsmeLockedUntilApril
                                    ? `Locked — Next enabled on ${msmeNextUnlockLabel} (Annual 1st April cycle)`
                                    : isMsmeRegistered || isMsmeNotRegistered
                                        ? 'Refresh MSME status manually from RPACPC'
                                        : 'Check MSME status manually (Database-First, bypasses auto quota)';
                                return (
                                    <span
                                        className={`lock-tooltip-wrap tip-right ${isMsmeLockedUntilApril ? 'is-locked' : ''}`}
                                        data-lock-tip={isMsmeLockedUntilApril ? msmeBtnTitle : undefined}
                                        title={msmeBtnTitle}
                                    >
                                        <button
                                            type="button"
                                            onClick={handleCheckMsme}
                                            disabled={msmeLoading || isMsmeLockedUntilApril}
                                            title={msmeBtnTitle}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '0.3rem',
                                                padding: '0.18rem 0.55rem',
                                                borderRadius: '6px',
                                                border: isMsmeLockedUntilApril ? '1px solid #cbd5e1' : '1px solid #bfdbfe',
                                                background: isMsmeLockedUntilApril ? '#f1f5f9' : '#eff6ff',
                                                color: isMsmeLockedUntilApril ? '#64748b' : '#1d4ed8',
                                                fontSize: '0.68rem',
                                                fontWeight: 700,
                                                opacity: isMsmeLockedUntilApril ? 0.8 : 1,
                                                cursor: msmeLoading ? 'wait' : isMsmeLockedUntilApril ? 'not-allowed' : 'pointer'
                                            }}
                                        >
                                            {isMsmeLockedUntilApril ? <Lock size={11} /> : <RefreshCw size={11} />}
                                            {msmeLoading ? 'Checking...' : 'Check MSME'}
                                        </button>
                                    </span>
                                );
                            })()}

                            {isMsmeRegistered && (
                                <button
                                    type="button"
                                    onClick={handleDownloadMsmeCertificate}
                                    disabled={msmePdfLoading}
                                    title="Save MSME Udyam Registration Certificate (PDF)"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                        padding: '0.18rem 0.55rem',
                                        borderRadius: '6px',
                                        border: '1px solid #86efac',
                                        background: '#f0fdf4',
                                        color: '#15803d',
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        cursor: msmePdfLoading ? 'wait' : 'pointer'
                                    }}
                                >
                                    <Download size={11} />
                                    {msmePdfLoading ? 'Generating PDF...' : 'MSME Certificate'}
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {msmeActionMsg && (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.7rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '0.35rem 0.55rem', fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                        {formatApiAlertMsg(msmeActionMsg)}
                    </div>
                )}
            </div>

            {/* ── 3-COLUMN BODY ── */}
            <div className="gst-card-cols" style={{ borderTop: '1px solid #f1f5f9' }}>
                {/* Column 1: VENDOR PROFILE */}
                <div className="gst-card-col" style={{ padding: '0.85rem 1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem', paddingBottom: '0.45rem', borderBottom: '1px solid #f1f5f9' }}>
                        <User size={14} color="#2563eb" />
                        <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#2563eb', letterSpacing: '0.4px' }}>VENDOR PROFILE</span>
                    </div>
                    <ProfileRow label="Business age" value={calculateAge(gst.registrationDate)} />
                    <ProfileRow label="GST type" value={formatGstType(gst.gstType)} />
                    <ProfileRow label="Aggregate turnover" value={formatTurnover(gst.aggregateTurnover)} />
                    <ProfileRow label="Aadhaar verification status" value={gst.aadhaarValidation || 'N/A'} />
                    <ProfileRow
                        label="Core activity"
                        value={formatCoreActivity(gst.coreActivity, { fallback: 'N/A' })}
                        valueTitle={gst.coreActivity || 'N/A'}
                        singleLine
                        isLast
                    />
                </div>

                {/* Column 2: GST COMPLIANCE (Green Highlight Panel) */}
                <div
                    className="gst-card-col"
                    style={{
                        padding: '0.85rem 1rem',
                        background: gstComplianceBg
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', marginBottom: '0.5rem', paddingBottom: '0.45rem', borderBottom: '1px solid rgba(22, 163, 74, 0.16)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <ShieldCheck size={14} color="#15803d" />
                            <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#15803d', letterSpacing: '0.4px' }}>GST COMPLIANCE</span>
                        </div>
                        {canEditFilings && !isGstCancelled && (
                            <button
                                type="button"
                                onClick={(e) => handleStartGovtPortalEdit(e, activeHistoryTab === 'GSTR-1' ? 'GSTR-1' : 'GSTR-3B')}
                                title="Update GSTR-1 & GSTR-3B month-by-month as per Govt GST Portal"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.26rem',
                                    padding: '0.14rem 0.5rem',
                                    borderRadius: '6px',
                                    border: '1px solid #86efac',
                                    background: '#ffffff',
                                    color: '#15803d',
                                    fontSize: '0.66rem',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                <Edit2 size={10} />
                                Edit Portal
                            </button>
                        )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid rgba(22, 163, 74, 0.14)' }}>
                        <span style={{ fontSize: '0.74rem', color: '#1e293b', fontWeight: 600 }}>GST status</span>
                        <span
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                background: 'white',
                                padding: '0.18rem 0.6rem',
                                borderRadius: '999px',
                                border: `1px solid ${isGstCancelled ? '#fecaca' : '#bbf7d0'}`,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                color: isGstCancelled ? '#b91c1c' : '#166534'
                            }}
                        >
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isGstCancelled ? '#dc2626' : '#16a34a' }} />
                            {gst.gstStatus || 'N/A'}
                        </span>
                    </div>

                    <DelaySummaryRow
                        title="GSTR-1 filing delay"
                        count={gst.delayCountGstr1 ?? 0}
                        monthsNotSynced={gstr1Resolved.hasMissingMonths}
                        onOpenHistory={(e) => openHistoryTab(e, 'GSTR-1')}
                    />

                    <DelaySummaryRow
                        title="GSTR-3B filing delay"
                        count={gst.delayCountGstr3b ?? 0}
                        monthsNotSynced={gstr3bResolved.hasMissingMonths}
                        onOpenHistory={(e) => openHistoryTab(e, 'GSTR-3B')}
                    />

                    <div style={{ paddingTop: '0.55rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', color: '#475569', fontWeight: 500 }}>
                            <History size={12} color="#64748b" />
                            <span>Last updated</span>
                        </div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', marginTop: '0.1rem' }}>
                            {formatTimestamp(gst.lastApiSync || gst.scoreCalculatedAt)}
                        </div>
                    </div>
                </div>

                {/* Column 3: GSTR-7 COMPLIANCE */}
                <div className="gst-card-col-last" style={{ padding: '0.85rem 1rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', marginBottom: '0.5rem', paddingBottom: '0.45rem', borderBottom: '1px solid #f1f5f9' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <FileText size={14} color="#4f46e5" />
                                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#4f46e5', letterSpacing: '0.4px' }}>GSTR-7 COMPLIANCE</span>
                            </div>
                            {!isStandalone && isSuperAdmin && (
                                <button
                                    onClick={handleRefreshGstr7}
                                    disabled={gstr7SyncLoading}
                                    title={hasGstd
                                        ? 'Directly fetch latest GSTR-7 filing updates via GSTN API (skips PAN-to-GST lookup)'
                                        : 'Manually fetch GSTR-7 TDS GSTIN (bv012) & status (bv010) from RPACPC API'}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.28rem',
                                        padding: '0.14rem 0.5rem',
                                        borderRadius: '6px',
                                        border: '1px solid #c7d2fe',
                                        background: '#eef2ff',
                                        color: '#4338ca',
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        cursor: gstr7SyncLoading ? 'wait' : 'pointer'
                                    }}
                                >
                                    <RefreshCw size={10} className={gstr7SyncLoading ? 'spin' : ''} />
                                    {gstr7SyncLoading ? 'Checking...' : 'Refresh GSTR-7'}
                                </button>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0', borderBottom: '1px solid #f1f5f9' }}>
                            <span style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }}>GSTR 7</span>
                            {hasGstd ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 700, color: '#0369a1' }}>
                                    {gst.gstdNo}
                                    <button
                                        onClick={(e) => handleCopy(e, gst.gstdNo, setCopiedGstr7)}
                                        title="Copy GSTR-7 No."
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem', display: 'inline-flex', color: '#94a3b8' }}
                                    >
                                        {copiedGstr7 ? <Check size={11} color="#16a34a" /> : <Copy size={11} />}
                                    </button>
                                </span>
                            ) : (
                                <span
                                    style={{
                                        background: gstr7Display.gstr7.bg,
                                        color: gstr7Display.gstr7.color,
                                        padding: '0.12rem 0.5rem',
                                        borderRadius: '6px',
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        border: `1px solid ${gstr7Display.gstr7.border}`
                                    }}
                                >
                                    {gstr7Display.gstr7.text}
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0', borderBottom: '1px solid #f1f5f9' }}>
                            <span style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }}>Status</span>
                            <span
                                style={{
                                    background: gstr7Display.status.bg,
                                    color: gstr7Display.status.color,
                                    padding: '0.15rem 0.55rem',
                                    borderRadius: '999px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    border: `1px solid ${gstr7Display.status.border}`,
                                    textAlign: 'right'
                                }}
                            >
                                {gstr7Display.status.text}
                            </span>
                        </div>

                        {hasFilingData && (
                            <>
                                <div style={{ display: 'flex', gap: '2rem', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                                    <div>
                                        <div style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Missed</div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 800, color: (!gst.gstr7MissedCount || gst.gstr7MissedCount === 0) ? '#16a34a' : '#dc2626' }}>
                                            {gst.gstr7MissedCount || 0}
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Delayed</div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 800, color: (!gst.gstr7DelayCount || gst.gstr7DelayCount === 0) ? '#16a34a' : '#d97706' }}>
                                            {gst.gstr7DelayCount || 0}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ padding: '0.45rem 0', borderBottom: '1px solid #f1f5f9' }}>
                                    <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 500 }}>Last filled month</div>
                                    <div style={{ fontSize: '0.8rem', color: '#0f172a', fontWeight: 700, marginTop: '0.1rem' }}>
                                        {gst.gstr7LastReturnPeriod ? formatPeriod(gst.gstr7LastReturnPeriod) : 'N/A'}
                                    </div>
                                </div>
                            </>
                        )}

                        {(hasFilingData || gst.gstr7LastUpdated) && (
                            <div style={{ padding: '0.45rem 0' }}>
                                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 500 }}>Last updated</div>
                                <div style={{ fontSize: '0.78rem', color: '#0f172a', fontWeight: 700, marginTop: '0.1rem' }}>
                                    {formatTimestamp(gst.gstr7LastUpdated)}
                                </div>
                            </div>
                        )}

                        {gstr7SyncMsg && (
                            <div style={{ marginTop: '0.45rem', fontSize: '0.7rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '0.35rem 0.55rem', fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere', lineHeight: 1.35 }}>
                                {formatApiAlertMsg(gstr7SyncMsg)}
                            </div>
                        )}
                    </div>

                    <button
                        onClick={(e) => openHistoryTab(e, hasGstd ? 'GSTR-7' : 'GSTR-1')}
                        style={{
                            marginTop: '0.65rem',
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.6rem',
                            borderRadius: '8px',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            fontFamily: 'inherit',
                            border: '1px solid #cbd5e1',
                            background: showHistory ? '#f8fafc' : 'white',
                            color: '#1e293b',
                            cursor: 'pointer'
                        }}
                    >
                        {showHistory ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        {showHistory ? 'Hide filing history' : 'View filing history'}
                    </button>
                </div>
            </div>

            {/* ── INLINE EXPANDABLE 12-MONTH FILING HISTORY PANEL ── */}
            {showHistory && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        borderTop: '1px solid #e2e8f0',
                        padding: '0.9rem 1.1rem',
                        background: '#ffffff'
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.6rem',
                            marginBottom: '0.75rem'
                        }}
                    >
                        <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0f172a' }}>
                            {activeHistoryTab} filing history{' '}
                            <span style={{ fontWeight: 500, color: '#64748b', fontSize: '0.8rem' }}>(last 12 months)</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {canEditFilings && !isGstCancelled && activeHistoryTab !== 'GSTR-7' && !isEditingFilings && (
                                <button
                                    type="button"
                                    onClick={(e) => handleStartGovtPortalEdit(e, activeHistoryTab)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                        padding: '0.32rem 0.7rem',
                                        borderRadius: '7px',
                                        fontSize: '0.73rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                        border: '1px solid #86efac',
                                        background: '#f0fdf4',
                                        color: '#15803d',
                                        marginRight: '0.2rem'
                                    }}
                                    title="Select exact delayed / on-time months as per Govt GST Portal"
                                >
                                    <Edit2 size={12} />
                                    Update as per Govt Portal
                                </button>
                            )}
                            {['GSTR-1', 'GSTR-3B', 'GSTR-7'].map((tab) => {
                                const isActive = activeHistoryTab === tab;
                                return (
                                    <button
                                        key={tab}
                                        onClick={(e) => { e.stopPropagation(); setActiveHistoryTab(tab); }}
                                        style={{
                                            padding: '0.32rem 0.7rem',
                                            borderRadius: '7px',
                                            fontSize: '0.74rem',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            fontFamily: 'inherit',
                                            border: isActive ? '1px solid #0f172a' : '1px solid #e2e8f0',
                                            background: isActive ? '#ffffff' : '#f8fafc',
                                            color: isActive ? '#0f172a' : '#475569'
                                        }}
                                    >
                                        {tab}
                                    </button>
                                );
                            })}
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowHistory(false); setIsEditingFilings(false); }}
                                title="Collapse filing history"
                                style={{
                                    padding: '0.3rem',
                                    borderRadius: '6px',
                                    border: '1px solid #e2e8f0',
                                    background: 'white',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    color: '#64748b'
                                }}
                            >
                                <ChevronUp size={14} />
                            </button>
                        </div>
                    </div>

                    {isEditingFilings && activeHistoryTab !== 'GSTR-7' && (
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '0.6rem',
                                padding: '0.6rem 0.75rem',
                                marginBottom: '0.7rem',
                                borderRadius: '8px',
                                border: '1px solid #86efac',
                                background: '#f0fdf4'
                            }}
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#14532d' }}>
                                    Govt Portal Mode — Click any month below to toggle On time (✓) or Delayed (🕒).
                                </span>
                                <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#166534' }}>
                                    Draft Delays: GSTR-1 ({!gstr1Touched && gstr1Resolved.hasMissingMonths ? `${gst.delayCountGstr1 ?? 0} unsynced` : draftGstr1Keys.size}) • GSTR-3B ({!gstr3bTouched && gstr3bResolved.hasMissingMonths ? `${gst.delayCountGstr3b ?? 0} unsynced` : draftGstr3bKeys.size})
                                </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    onClick={handleMarkAllOnTime}
                                    disabled={portalSaving}
                                    style={{
                                        padding: '0.3rem 0.65rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                        background: '#ffffff',
                                        color: '#334155',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        cursor: portalSaving ? 'wait' : 'pointer',
                                        fontFamily: 'inherit'
                                    }}
                                >
                                    Mark all {activeHistoryTab} on time
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCancelGovtPortalEdit}
                                    disabled={portalSaving}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem',
                                        padding: '0.3rem 0.65rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                        background: '#ffffff',
                                        color: '#475569',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        cursor: portalSaving ? 'wait' : 'pointer',
                                        fontFamily: 'inherit'
                                    }}
                                >
                                    <X size={12} /> Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveGovtPortalEdit}
                                    disabled={portalSaving}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                        padding: '0.32rem 0.75rem',
                                        borderRadius: '6px',
                                        border: '1px solid #15803d',
                                        background: '#16a34a',
                                        color: '#ffffff',
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                        cursor: portalSaving ? 'wait' : 'pointer',
                                        fontFamily: 'inherit'
                                    }}
                                >
                                    <Save size={12} />
                                    {portalSaving ? 'Saving...' : 'Save & Recalculate'}
                                </button>
                            </div>
                        </div>
                    )}

                    {portalMsg && (
                        <div
                            style={{
                                marginBottom: '0.65rem',
                                padding: '0.45rem 0.7rem',
                                borderRadius: '7px',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                border: portalMsg.type === 'success' ? '1px solid #bbf7d0' : '1px solid #fecaca',
                                background: portalMsg.type === 'success' ? '#f0fdf4' : '#fef2f2',
                                color: portalMsg.type === 'success' ? '#166534' : '#b91c1c'
                            }}
                        >
                            {portalMsg.text}
                        </div>
                    )}

                    {activeHistoryTab === 'GSTR-7' && !hasGstd ? (
                        <div style={{ padding: '0.9rem', borderRadius: '8px', border: '1px dashed #cbd5e1', background: '#f8fafc', fontSize: '0.78rem', color: '#64748b', textAlign: 'center' }}>
                            GSTR-7 filing history is only available once TDS applicability & GSTD number are linked for this vendor.
                        </div>
                    ) : activeHistoryTab === 'GSTR-7' && gstr7Loading ? (
                        <div style={{ textAlign: 'center', padding: '1.25rem' }}>
                            <span className="spinner" />
                        </div>
                    ) : activeHistoryTab === 'GSTR-7' && gstr7Error ? (
                        <div style={{ textAlign: 'center', padding: '0.9rem', color: '#dc2626', fontSize: '0.78rem' }}>
                            Failed to load GSTR-7 filing history.
                        </div>
                    ) : activeHistoryTab === 'GSTR-7' && activeMonthCols.length === 0 ? (
                        <div style={{ padding: '0.9rem', borderRadius: '8px', border: '1px dashed #fde68a', background: '#fffbeb', fontSize: '0.78rem', color: '#92400e', textAlign: 'center' }}>
                            {gstr7MismatchNote || 'No monthly GSTR-7 filing history has been imported yet for this vendor.'}
                        </div>
                    ) : (
                        <>
                            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                                <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.74rem' }}>
                                    <thead>
                                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                            <th style={{ textAlign: 'left', padding: '0.55rem 0.75rem', color: '#475569', fontWeight: 700, borderRight: '1px solid #e2e8f0', minWidth: '72px' }}>
                                                Month
                                            </th>
                                            {activeMonthCols.map((col, idx) => (
                                                <th key={idx} style={{ padding: '0.45rem 0.4rem', fontWeight: 700, color: '#0f172a', borderRight: idx < activeMonthCols.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                                                    <div>{col.label}</div>
                                                    <div style={{ fontSize: '0.64rem', fontWeight: 500, color: '#64748b' }}>{col.year}</div>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr style={{ borderBottom: activeHistoryTab === 'GSTR-7' ? '1px solid #f1f5f9' : 'none' }}>
                                            <td style={{ textAlign: 'left', padding: '0.6rem 0.75rem', color: '#475569', fontWeight: 600, background: '#f8fafc', borderRight: '1px solid #e2e8f0' }}>
                                                Status
                                            </td>
                                            {activeMonthCols.map((col, idx) => (
                                                <td key={col.periodKey || idx} style={{ padding: isEditingFilings && activeHistoryTab !== 'GSTR-7' ? '0.45rem 0.25rem' : '0.6rem 0.4rem', borderRight: idx < activeMonthCols.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                                                    {isEditingFilings && activeHistoryTab !== 'GSTR-7' ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleToggleDraftMonth(col.periodKey);
                                                            }}
                                                            title={`${col.fullLabel}: ${col.status === 'delayed' ? 'Delayed (click to mark On time)' : 'On time (click to mark Delayed)'}`}
                                                            aria-label={`Toggle ${col.fullLabel} status`}
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                padding: '4px 6px',
                                                                borderRadius: '7px',
                                                                border: col.status === 'delayed' ? '1.5px dashed #f59e0b' : '1.5px dashed #22c55e',
                                                                background: col.status === 'delayed' ? '#fef3c7' : '#dcfce7',
                                                                cursor: 'pointer',
                                                                transition: 'transform 0.1s ease'
                                                            }}
                                                        >
                                                            {renderStatusSquare(col.status)}
                                                        </button>
                                                    ) : (
                                                        renderStatusSquare(col.status)
                                                    )}
                                                </td>
                                            ))}
                                        </tr>
                                        {activeHistoryTab === 'GSTR-7' && (
                                            <tr>
                                                <td style={{ textAlign: 'left', padding: '0.45rem 0.75rem', color: '#475569', fontWeight: 600, background: '#f8fafc', borderRight: '1px solid #e2e8f0' }}>
                                                    Filed on
                                                </td>
                                                {activeMonthCols.map((col, idx) => (
                                                    <td key={idx} style={{ padding: '0.45rem 0.4rem', color: '#64748b', fontSize: '0.68rem', borderRight: idx < activeMonthCols.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                                                        {col.filedOn || '-'}
                                                    </td>
                                                ))}
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap', marginTop: '0.55rem', fontSize: '0.72rem', color: '#475569' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    {renderStatusSquare('on_time')} Filed on time
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    {renderStatusSquare('delayed')} Delayed
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    {renderStatusSquare('missed')} Missed
                                </span>
                                {activeMonthCols.some(c => c.status === 'unknown') && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                        {renderStatusSquare('unknown')} History not synced
                                    </span>
                                )}
                                {activeMonthCols.some(c => c.status === 'pending') && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                        {renderStatusSquare('pending')} Not yet due
                                    </span>
                                )}
                            </div>
                            {!isEditingFilings && activeMismatchNote && (
                                <div style={{ marginTop: '0.5rem', fontSize: '0.72rem', color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '0.4rem 0.6rem' }}>
                                    {activeMismatchNote}
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* ── FOOTER ALERT BANNER ── */}
            {alertBanner && (
                <div
                    style={{
                        background: alertBanner.bg,
                        borderTop: `1px solid ${alertBanner.border}`,
                        padding: '0.55rem 1.1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                    }}
                >
                    {alertBanner.isWarn ? (
                        <AlertCircle size={14} color={alertBanner.iconColor} style={{ flexShrink: 0 }} />
                    ) : (
                        <CheckCircle size={14} color={alertBanner.iconColor} style={{ flexShrink: 0 }} />
                    )}
                    <span style={{ fontSize: '0.76rem', color: alertBanner.textColor, fontWeight: 500, lineHeight: 1.35 }}>
                        {alertBanner.msg}
                    </span>
                </div>
            )}
        </div>
    );
};

export default React.memo(GstCard);
