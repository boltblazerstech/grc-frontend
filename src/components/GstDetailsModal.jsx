import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Edit2, AlertCircle, ChevronDown, ChevronUp, Trash2, RefreshCw, Copy, Check } from 'lucide-react';
import { apiClient } from '../api/apiClient';
import {
    getRolling12Months,
    extractDelayedPeriodKeys,
    toggleDelayedPeriodKey,
    serializeDelayedPeriodKeys
} from '../utils/filingHistory';
import { syncDelayedMonthsStore } from '../utils/directApiUpdateHelper';

const getScoreColor = (score, thresholds) => {
    if (score === null || score === undefined) return '';
    const red = thresholds?.COLOR_RED_THRESHOLD ?? 30;
    const yellow = thresholds?.COLOR_YELLOW_THRESHOLD ?? 20;
    
    if (score > red) return 'score-red';
    if (score >= yellow) return 'score-yellow';
    return 'score-green';
};

// Mappings for max score config keys based on rule names
const RULE_MAX_MAP = {
    "GST Type": "TYPE_MAX",
    "Registration Date": "REG_MAX",
    "Turnover": "TRN_MAX",
    "GSTN Status": "STS_MAX",
    "GSTR-1 Filing": "G1_MAX",
    "GSTR-3B Filing": "G3B_MAX"
};

// Simplified labels for conditions
const getConditionLabel = (ruleName, gst) => {
    switch (ruleName) {
        case "GST Type": return gst.gstType?.toLowerCase().includes('proprietor') ? 'Proprietorship' : 'Company';
        case "Registration Date": 
            if (!gst.registrationDate) return 'N/A';
            const years = new Date().getFullYear() - new Date(gst.registrationDate).getFullYear();
            return `${gst.registrationDate} (${years}+ yrs)`;
        case "Turnover": return gst.aggregateTurnover || 'N/A';
        case "GSTN Status": return gst.gstStatus || 'N/A';
        case "GSTR-1 Filing": return `${gst.delayCountGstr1 || 0} delays`;
        case "GSTR-3B Filing": return `${gst.delayCountGstr3b || 0} delays`;
        default: return '—';
    }
};

const REQUIRED_LABEL_STYLE = { color: 'var(--danger-color)', marginLeft: '2px' };

const GstDetailsModal = ({ gst, onClose, onUpdate, onDelete, currentUser, thresholds, isReadOnly }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({ ...gst });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showBreakdown, setShowBreakdown] = useState(false);
    const [ruleConfig, setRuleConfig] = useState({});

    const isAdmin = currentUser?.role === 'super_admin';
    const canEdit = !!currentUser && !isReadOnly;
    const rolling12Months = useMemo(() => getRolling12Months(), []);

    const [copiedPan, setCopiedPan] = useState(false);

    const handleCopyPan = (e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(formData.panNumber);
        setCopiedPan(true);
        setTimeout(() => setCopiedPan(false), 2000);
    };

    const reloadCurrentDetails = () => (
        isAdmin
            ? apiClient.getGstDetailsAdmin(gst.gstin)
            : apiClient.getDetailByGstin(gst.gstin)
    );

    // Fetch full data and rule config on mount
    useEffect(() => {
        const loadFullData = async () => {
            setLoading(true);
            try {
                // Admin gets mobile/email via admin endpoint
                const fullGst = await reloadCurrentDetails();
                setFormData(fullGst);

                const configList = await apiClient.getRuleConfig();
                const configMap = {};
                configList.forEach(item => configMap[item.configKey] = item.configValue);
                setRuleConfig(configMap);
            } catch (err) {
                console.error("Failed to load full GST data:", err);
                setError("Partial data loaded. Some details may be missing.");
            } finally {
                setLoading(false);
            }
        };

        loadFullData();
    }, [gst.gstin]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => {
            const next = { ...prev, [name]: value };
            if (name === 'delayCountGstr1' && Number(value) === 0) {
                next.delayedMonthsGstr1 = '';
            }
            if (name === 'delayCountGstr3b' && Number(value) === 0) {
                next.delayedMonthsGstr3b = '';
            }
            return next;
        });
    };

    const handleToggleDelayedMonth = (field, periodKey) => {
        const monthsField = field === 'gstr1' ? 'delayedMonthsGstr1' : 'delayedMonthsGstr3b';
        const countField = field === 'gstr1' ? 'delayCountGstr1' : 'delayCountGstr3b';
        setFormData(prev => {
            const currentKeys = extractDelayedPeriodKeys(prev[monthsField], prev[countField], rolling12Months);
            const nextKeys = toggleDelayedPeriodKey(currentKeys, periodKey);
            const serialized = serializeDelayedPeriodKeys(nextKeys, rolling12Months);
            return {
                ...prev,
                [countField]: serialized.count,
                [monthsField]: serialized.delayedMonths
            };
        });
    };

    const handleClearDelayedMonths = (field) => {
        const monthsField = field === 'gstr1' ? 'delayedMonthsGstr1' : 'delayedMonthsGstr3b';
        const countField = field === 'gstr1' ? 'delayCountGstr1' : 'delayCountGstr3b';
        setFormData(prev => ({
            ...prev,
            [countField]: 0,
            [monthsField]: ''
        }));
    };

    const validateForm = () => {
        if (!formData.gstStatus) return 'Status is required';
        if (!formData.gstType) return 'Type is required';
        if (!formData.registrationDate) return 'Registration Date is required';
        if (formData.delayCountGstr1 === '' || formData.delayCountGstr1 === null || formData.delayCountGstr1 === undefined)
            return 'GSTR-1 Delay Count is required';
        if (formData.delayCountGstr3b === '' || formData.delayCountGstr3b === null || formData.delayCountGstr3b === undefined)
            return 'GSTR-3B Delay Count is required';
        if (!formData.aggregateTurnover) return 'Aggregate Turnover is required';
        return null;
    };

    const handleSave = async () => {
        const validationError = validateForm();
        if (validationError) { setError(validationError); return; }
        setLoading(true);
        setError('');
        try {
            const d1 = parseInt(formData.delayCountGstr1, 10);
            const d3b = parseInt(formData.delayCountGstr3b, 10);
            const payload = {
                tradeName: formData.tradeName || null,
                legalName: formData.legalName || null,
                address: formData.address || null,
                gstStatus: formData.gstStatus,
                gstType: formData.gstType,
                registrationDate: formData.registrationDate,
                aggregateTurnover: formData.aggregateTurnover,
                delayCountGstr1: d1,
                delayedMonthsGstr1: d1 === 0 ? '' : (formData.delayedMonthsGstr1 ?? null),
                delayCountGstr3b: d3b,
                delayedMonthsGstr3b: d3b === 0 ? '' : (formData.delayedMonthsGstr3b ?? null),
                updatedBy: currentUser?.name || null,
                ...(isAdmin && {
                    mobile: formData.mobile || null,
                    email: formData.email || null,
                    panNumber: formData.panNumber || null,
                    promoters: formData.promoters || null,
                }),
            };
            await apiClient.updateDetails(gst.gstin, payload);
            const updated = await reloadCurrentDetails();
            syncDelayedMonthsStore(
                gst.gstin,
                updated?.delayCountGstr1,
                updated?.delayedMonthsGstr1,
                updated?.delayCountGstr3b,
                updated?.delayedMonthsGstr3b
            );
            setFormData(updated);
            onUpdate(updated);
            setIsEditing(false);
        } catch (err) {
            setError(err.message || 'Failed to update details');
        } finally {
            setLoading(false);
        }
    };

    const handleRecalculate = async () => {
        if (isEditing) {
            await handleSave();
            return;
        }
        setLoading(true);
        setError('');
        try {
            await apiClient.recalculateDetail(gst.gstin);
            const updated = await reloadCurrentDetails();
            setFormData(updated);
            onUpdate(updated);
        } catch (err) {
            setError(err.message || 'Failed to recalculate score');
        } finally {
            setLoading(false);
        }
    };


    const handleDelete = async () => {
        if (window.confirm(`Are you sure you want to delete GSTIN: ${gst.gstin}? This cannot be undone.`)) {
            setLoading(true);
            try {
                await apiClient.deleteGstDetail(gst.gstin);
                onDelete(gst.gstin);
                onClose();
            } catch (err) {
                setError(err.message || 'Failed to delete GST record');
                setLoading(false);
            }
        }
    };

    const toInputDate = (val) => {
        if (!val) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
        try { return new Date(val).toISOString().split('T')[0]; }
        catch { return ''; }
    };

    const getMaxForRule = (ruleName) => {
        const keys = RULE_MAX_MAP[ruleName];
        if (!keys) return '—';
        if (Array.isArray(keys)) {
            return keys.reduce((sum, k) => sum + (ruleConfig[k] || 0), 0) || '—';
        }
        return ruleConfig[keys] || '—';
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <h2 style={{ margin: 0, fontSize: 'clamp(1.05rem, 4vw, 1.35rem)', wordBreak: 'break-word', minWidth: 0 }}>{gst.gstin} Details</h2>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        {currentUser?.role === 'super_admin' && (
                            <button
                                className="btn btn-sm"
                                style={{ padding: '0.4rem', color: 'var(--danger-color)', background: 'transparent', border: '1px solid var(--danger-color)' }}
                                onClick={handleDelete}
                                title="Delete GST Record"
                                disabled={loading}
                            >
                                <Trash2 size={18} />
                            </button>
                        )}
                        <button className="close-btn" onClick={onClose}><X size={24} /></button>
                    </div>
                </div>

                <div className="modal-body">
                    {error && (
                        <div style={{ color: 'var(--danger-color)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <AlertCircle size={18} /> {error}
                        </div>
                    )}

                    {formData.apiError && formData.dataSource !== 'Manual' && (
                        <div style={{ background: '#fff1f2', border: '1px solid #fda4af', borderRadius: '8px', padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <AlertCircle size={18} style={{ color: '#e11d48', flexShrink: 0, marginTop: '1px' }} />
                            <div>
                                <div style={{ fontWeight: 600, color: '#be123c', fontSize: '0.9rem' }}>API Error — Data not fetched</div>
                                <div style={{ color: '#9f1239', fontSize: '0.8rem', marginTop: '2px' }}>
                                    The Deepvue API returned an error for this GSTIN. Enter details manually using the Edit button.
                                </div>
                            </div>
                        </div>
                    )}
                    {formData.apiError && formData.dataSource === 'Manual' && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '8px', padding: '0.6rem 1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <AlertCircle size={16} style={{ color: '#d97706', flexShrink: 0 }} />
                            <div style={{ fontSize: '0.82rem', color: '#92400e' }}>
                                <strong>API Error (permanent)</strong> — Data was entered manually. This GSTIN will be skipped in bulk API refresh.
                            </div>
                        </div>
                    )}

                    {formData.dataSource && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem', fontSize: '0.82rem' }}>
                            <span style={{ color: 'var(--text-light)' }}>Data source:</span>
                            <span style={{
                                padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 700,
                                ...(formData.dataSource === 'API'     ? { background: '#dbeafe', color: '#1e40af', border: '1px solid #93c5fd' } :
                                    formData.dataSource === 'Manual'  ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' } :
                                    formData.dataSource === 'Error'   ? { background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' } :
                                                                        { background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db' })
                            }}>
                                {formData.dataSource}
                            </span>
                            {formData.lastApiSync && (
                                <span style={{ color: 'var(--text-light)' }}>
                                    Last synced: {new Date(formData.lastApiSync).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </span>
                            )}
                        </div>
                    )}

                    <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem' }}>
                        <h3 style={{ marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>GRC Score</h3>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            {(() => {
                                const displayScore = formData.grcScore ?? gst.grcScore;
                                const displayUpdatedBy = formData.updatedBy ?? gst.updatedBy;
                                const displayCalculatedAt = formData.scoreCalculatedAt ?? gst.scoreCalculatedAt;
                                return (
                                    <>
                                        <span className={`score-badge ${getScoreColor(displayScore, thresholds)}`} style={{ fontSize: '2rem', minWidth: '80px' }}>
                                            {displayScore !== null && displayScore !== undefined ? displayScore : 'N/A'}
                                        </span>
                                        <div style={{ textAlign: 'right' }}>
                                            {displayUpdatedBy && <div style={{ fontSize: '0.9rem', color: 'var(--primary-color)', fontWeight: 500 }}>Updated By: {displayUpdatedBy}</div>}
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                                                {displayCalculatedAt ? new Date(displayCalculatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Never'}
                                            </div>
                                        </div>
                                    </>
                                );
                            })()}
                        </div>
                        {canEdit && (
                            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
                                <button className="btn btn-primary" onClick={handleRecalculate} disabled={loading} style={{ flex: 1, justifyContent: 'center' }}>
                                    {loading ? <span className="spinner" style={{ width: '16px', height: '16px' }} /> : <><RefreshCw size={15} /> {isEditing ? 'Save & Recalculate' : 'Recalculate'}</>}
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                            <h3>GST Details</h3>
                            {canEdit && !isEditing && (
                                <button className="btn btn-secondary" onClick={() => { setIsEditing(true); setError(''); }} style={{ padding: '0.2rem 0.75rem' }}>
                                    <Edit2 size={14} /> Edit
                                </button>
                            )}
                        </div>

                        {isEditing ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                <div className="responsive-grid-2">
                                    <div className="input-group">
                                        <label>Status<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <select className="form-control" name="gstStatus" value={formData.gstStatus || ''} onChange={handleInputChange}>
                                            <option value="">— Select —</option>
                                            <option value="Active">Active</option>
                                            <option value="Cancelled">Cancelled</option>
                                        </select>
                                    </div>
                                    <div className="input-group">
                                        <label>Type<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <select className="form-control" name="gstType" value={formData.gstType || ''} onChange={handleInputChange}>
                                            <option value="">— Select —</option>
                                            <option value="Private Limited Company">Private</option>
                                            <option value="Public Limited Company">Public</option>
                                            <option value="Partnership">Partnership</option>
                                            <option value="Proprietorship">Proprietorship</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div className="input-group">
                                        <label>Registration Date<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <input type="date" className="form-control" name="registrationDate" value={toInputDate(formData.registrationDate)} onChange={handleInputChange} />
                                    </div>
                                    <div className="input-group">
                                        <label>Aggregate Turnover<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <input type="text" className="form-control" name="aggregateTurnover" value={formData.aggregateTurnover ?? ''} onChange={handleInputChange} placeholder="e.g. Slab: Rs. 25 Cr. to 100 Cr." />
                                    </div>
                                    <div className="input-group">
                                        <label>GSTR-1 Delay Count<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <input type="number" min="0" className="form-control" name="delayCountGstr1" value={formData.delayCountGstr1 ?? ''} onChange={handleInputChange} />
                                    </div>
                                    <div className="input-group">
                                        <label>GSTR-3B Delay Count<span style={REQUIRED_LABEL_STYLE}>*</span></label>
                                        <input type="number" min="0" className="form-control" name="delayCountGstr3b" value={formData.delayCountGstr3b ?? ''} onChange={handleInputChange} />
                                    </div>
                                </div>

                                {[
                                    { key: 'gstr1', label: 'GSTR-1 Delayed Months (as per Govt Portal)', monthsField: 'delayedMonthsGstr1', countField: 'delayCountGstr1' },
                                    { key: 'gstr3b', label: 'GSTR-3B Delayed Months (as per Govt Portal)', monthsField: 'delayedMonthsGstr3b', countField: 'delayCountGstr3b' }
                                ].map((section) => {
                                    const selectedKeys = extractDelayedPeriodKeys(formData[section.monthsField], formData[section.countField], rolling12Months);
                                    return (
                                        <div
                                            key={section.key}
                                            style={{
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '8px',
                                                padding: '0.65rem 0.75rem',
                                                background: '#f8fafc'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                                                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
                                                    {section.label}
                                                </span>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: (selectedKeys.size > 0 || Number(formData[section.countField] || 0) > 0) ? '#b45309' : '#15803d' }}>
                                                        {selectedKeys.size === 0 && Number(formData[section.countField] || 0) > 0
                                                            ? `${formData[section.countField]} delayed (months unsynced)`
                                                            : `${selectedKeys.size} delayed`}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleClearDelayedMonths(section.key)}
                                                        style={{
                                                            fontSize: '0.7rem',
                                                            fontWeight: 600,
                                                            padding: '0.15rem 0.45rem',
                                                            borderRadius: '5px',
                                                            border: '1px solid #cbd5e1',
                                                            background: '#ffffff',
                                                            color: '#475569',
                                                            cursor: 'pointer'
                                                        }}
                                                    >
                                                        Mark all on time
                                                    </button>
                                                </div>
                                            </div>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: '0.35rem' }}>
                                                {rolling12Months.map((m) => {
                                                    const isDelayed = selectedKeys.has(m.periodKey);
                                                    return (
                                                        <button
                                                            key={m.periodKey}
                                                            type="button"
                                                            onClick={() => handleToggleDelayedMonth(section.key, m.periodKey)}
                                                            style={{
                                                                padding: '0.32rem 0.4rem',
                                                                borderRadius: '6px',
                                                                fontSize: '0.72rem',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                border: isDelayed ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                                                                background: isDelayed ? '#fffbeb' : '#ffffff',
                                                                color: isDelayed ? '#b45309' : '#334155',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: '0.2rem'
                                                            }}
                                                            title={isDelayed ? 'Delayed — click to mark on time' : 'Filed on time — click to mark delayed'}
                                                        >
                                                            <span>{m.label}</span>
                                                            <span>{isDelayed ? '●' : '✓'}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}

                                <div className="input-group">
                                    <label>Trade Name</label>
                                    <input className="form-control" name="tradeName" value={formData.tradeName || ''} onChange={handleInputChange} />
                                </div>
                                <div className="input-group">
                                    <label>Legal Name</label>
                                    <input className="form-control" name="legalName" value={formData.legalName || ''} onChange={handleInputChange} />
                                </div>
                                <div className="input-group">
                                    <label>Address</label>
                                    <textarea className="form-control" name="address" value={formData.address || ''} onChange={handleInputChange} rows={2} />
                                </div>
                                {isAdmin && (
                                    <>
                                        <div style={{ gridColumn: '1 / -1', paddingTop: '0.5rem', borderTop: '1px dashed var(--border-color)', marginTop: '0.25rem' }}>
                                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--primary-color)' }}>Admin-only fields</span>
                                        </div>
                                        <div className="responsive-grid-2">
                                            <div className="input-group">
                                                <label>Mobile</label>
                                                <input className="form-control" name="mobile" value={formData.mobile || ''} onChange={handleInputChange} />
                                            </div>
                                            <div className="input-group">
                                                <label>Email</label>
                                                <input className="form-control" name="email" type="email" value={formData.email || ''} onChange={handleInputChange} />
                                            </div>
                                            <div className="input-group">
                                                <label>PAN Number</label>
                                                <input className="form-control" name="panNumber" value={formData.panNumber || ''} onChange={handleInputChange} />
                                            </div>
                                            <div className="input-group">
                                                <label>Promoters</label>
                                                <input className="form-control" name="promoters" value={formData.promoters || ''} onChange={handleInputChange} />
                                            </div>
                                        </div>
                                    </>
                                )}
                                {formData.source && (
                                    <div className="input-group" style={{ marginBottom: '1rem' }}>
                                        <label>Entry Source</label>
                                        <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-color-alt)', border: '1px solid var(--border-color)', borderRadius: '4px', color: 'var(--text-light)', fontSize: '0.9rem' }}>
                                            {formData.source}
                                        </div>
                                    </div>
                                )}
                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                    <button className="btn btn-secondary" onClick={() => setIsEditing(false)}>Cancel</button>
                                    <button className="btn btn-primary" onClick={handleSave} disabled={loading}>
                                        {loading ? <span className="spinner" style={{ width: '16px' }} /> : <><Save size={15} /> Save & Recalculate</>}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="responsive-grid-2" style={{ gap: '0.4rem 2rem' }}>
                                <div className="detail-row"><span className="detail-label">Trade Name:</span><span className="detail-value">{formData.tradeName || 'N/A'}</span></div>
                                <div className="detail-row"><span className="detail-label">Legal Name:</span><span className="detail-value">{formData.legalName || 'N/A'}</span></div>
                                <div className="detail-row"><span className="detail-label">Status:</span><span className="detail-value">{formData.gstStatus || 'N/A'}</span></div>
                                <div className="detail-row"><span className="detail-label">Type:</span><span className="detail-value">{formData.gstType || 'N/A'}</span></div>
                                <div className="detail-row"><span className="detail-label">Reg. Date:</span><span className="detail-value">{formData.registrationDate || 'N/A'}</span></div>
                                <div className="detail-row">
                                    <span className="detail-label">Turnover:</span>
                                    <span className="detail-value" title={formData.aggregateTurnover || 'N/A'}>
                                        {(formData.aggregateTurnover && formData.aggregateTurnover !== "0" && formData.aggregateTurnover !== 0)
                                            ? formData.aggregateTurnover
                                            : 'N/A'}
                                    </span>
                                </div>
                                <div className="detail-row"><span className="detail-label">GSTR-1 Delays:</span><span className="detail-value">{formData.delayCountGstr1 ?? 'N/A'}</span></div>
                                <div className="detail-row"><span className="detail-label">GSTR-3B Delays:</span><span className="detail-value">{formData.delayCountGstr3b ?? 'N/A'}</span></div>
                                {formData.panNumber && <div className="detail-row"><span className="detail-label">PAN:</span><span className="detail-value" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>{formData.panNumber}<button className="ghost-btn" onClick={handleCopyPan} title="Copy PAN" style={{ padding: '0.15rem', color: 'var(--text-light)', display: 'inline-flex', border: 'none', background: 'transparent', cursor: 'pointer' }}>{copiedPan ? <Check size={13} color="var(--success-color)" /> : <Copy size={13} />}</button></span></div>}
                                {formData.promoters && <div className="detail-row" style={{ gridColumn: '1 / -1' }}><span className="detail-label">Promoters:</span><span className="detail-value">{formData.promoters}</span></div>}
                                {isAdmin && formData.mobile && (
                                    <div className="detail-row">
                                        <span className="detail-label" style={{ color: 'var(--primary-color)' }}>Mobile (Admin):</span>
                                        <span className="detail-value">{formData.mobile}</span>
                                    </div>
                                )}
                                {isAdmin && formData.email && (
                                    <div className="detail-row">
                                        <span className="detail-label" style={{ color: 'var(--primary-color)' }}>Email (Admin):</span>
                                        <span className="detail-value">{formData.email}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="card breakdown-card" style={{ padding: 0 }}>
                        <button className="breakdown-toggle" onClick={() => setShowBreakdown(!showBreakdown)}>
                            <h3 style={{ margin: 0 }}>Score Breakdown</h3>
                            {showBreakdown ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                        </button>
                        {showBreakdown && (
                            <div className="breakdown-body" style={{ overflowX: 'auto' }}>
                                {(formData.scoreBreakdown ?? gst.scoreBreakdown) ? (
                                    <table className="breakdown-table">
                                        <thead>
                                            <tr>
                                                <th>Rule</th>
                                                <th>Context</th>
                                                <th style={{ textAlign: 'right' }}>Score</th>
                                                <th style={{ textAlign: 'right' }}>Max</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {Object.entries(formData.scoreBreakdown ?? gst.scoreBreakdown).map(([ruleName, score]) => (
                                                <tr key={ruleName}>
                                                    <td style={{ fontWeight: 500 }}>{ruleName}</td>
                                                    <td style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>{getConditionLabel(ruleName, { ...gst, ...formData })}</td>
                                                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{score}</td>
                                                    <td style={{ textAlign: 'right', color: 'var(--text-light)' }}>{getMaxForRule(ruleName)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr style={{ borderTop: '2px solid var(--border-color)' }}>
                                                <td colSpan="2" style={{ fontWeight: 'bold' }}>Total Score</td>
                                                <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formData.grcScore ?? gst.grcScore}</td>
                                                <td style={{ textAlign: 'right', fontWeight: 'bold' }}>100</td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                ) : (
                                    <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-light)' }}>
                                        No breakdown available. Please recalculate score.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default GstDetailsModal;
