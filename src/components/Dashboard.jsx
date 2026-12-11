import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Plus,
  List,
  LayoutGrid,
  Edit3,
  Trash2,
  X,
  AlertCircle,
  RefreshCw,
  Eye,
  Copy,
  Check,
  CloudDownload,
  Download,
  FileText,
  Users,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Table2,
  History
} from "lucide-react";
import { apiClient } from "../api/apiClient";
import GstCard from "./GstCard";
import GstDetailsModal from "./GstDetailsModal";
import GstQuickEditRow from "./GstQuickEditRow";
import { getGstr7Display } from "../utils/gstr7Display";
import { matchesMsmeFilter, getMsmeFilterStatus } from "../utils/msmeFilterHelper";

const getScoreColor = (score, thresholds) => {
  if (score === null || score === undefined) return "";
  const red = thresholds?.COLOR_RED_THRESHOLD ?? 30;
  const yellow = thresholds?.COLOR_YELLOW_THRESHOLD ?? 20;

  if (score > red) return "score-red";
  if (score >= yellow) return "score-yellow";
  return "score-green";
};

// ── New Vendors Modal (Home Page) ─────────────────────────────────────────────────────────────

const gstStatusStyle = (status) => {
  if (status === "Active") return { bg: "#d4edda", color: "#155724" };
  if (status === "Cancelled") return { bg: "#f8d7da", color: "#721c24" };
  return { bg: "#f3f4f6", color: "#6b7280" };
};

const NewVendorsModal = ({ onClose, onSelectGstin, onOpenGstr7 }) => {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [copiedGstins, setCopiedGstins] = useState({});

  const handleCopy = (e, gstin) => {
    e.stopPropagation();
    navigator.clipboard.writeText(gstin);
    setCopiedGstins((prev) => ({ ...prev, [gstin]: true }));
    setTimeout(() => setCopiedGstins((prev) => ({ ...prev, [gstin]: false })), 2000);
  };

  useEffect(() => {
    apiClient
      .getNewVendors(100)
      .then(setVendors)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const fmtDate = (iso) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return iso;
    }
  };

  const filtered = vendors.filter(
    (v) => {
      if (!search) return true;
      const q = search.toLowerCase();
      const pan = v.panNumber || (v.gstin ? v.gstin.substring(2, 12) : "");
      return (
        v.gstin?.toLowerCase().includes(q) ||
        pan.toLowerCase().includes(q) ||
        v.companyName?.toLowerCase().includes(q)
      );
    }
  );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "white",
          borderRadius: "14px",
          width: "100%",
          maxWidth: "860px",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: "1.25rem 1.5rem",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "linear-gradient(135deg, #f0f7ff, #f8f9fa)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <Users size={20} color="var(--primary-color)" />
            <h3 style={{ margin: 0, color: "var(--primary-color)" }}>
              New Vendors
            </h3>
            {!loading && (
              <span
                style={{
                  background: "var(--primary-color)",
                  color: "white",
                  borderRadius: "12px",
                  padding: "0.1rem 0.55rem",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                }}
              >
                {filtered.length}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--text-light)",
              padding: "0.2rem",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Search */}
        <div
          style={{
            padding: "0.85rem 1.5rem",
            borderBottom: "1px solid var(--border-color)",
          }}
        >
          <input
            type="text"
            placeholder="Search by PAN or company name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-control"
            style={{ fontSize: "0.85rem" }}
            autoFocus
          />
        </div>

        {/* Body */}
        <div style={{ overflowY: "auto", flex: 1 }}>
          {loading ? (
            <div style={{ padding: "3rem", textAlign: "center" }}>
              <div className="spinner" style={{ margin: "0 auto" }} />
            </div>
          ) : error ? (
            <div
              style={{ padding: "2rem", color: "#721c24", textAlign: "center" }}
            >
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div
              style={{
                padding: "3rem",
                textAlign: "center",
                color: "var(--text-light)",
              }}
            >
              No vendors found.
            </div>
          ) : (
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.83rem",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#f8f9fa",
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                  }}
                >
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                      width: "36px",
                    }}
                  >
                    #
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    PAN
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    Company Name
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    Added On
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    GST Status
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    GSTR 7
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    Status
                  </th>
                  <th
                    style={{
                      padding: "0.6rem 0.85rem",
                      textAlign: "left",
                      borderBottom: "2px solid var(--border-color)",
                      color: "var(--text-light)",
                      fontSize: "0.72rem",
                      textTransform: "uppercase",
                    }}
                  >
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v, i) => {
                  const gstr7Display = getGstr7Display(v);
                  const gstStyle = gstStatusStyle(v.gstStatus);
                  const pan = v.panNumber || (v.gstin ? v.gstin.substring(2, 12) : "");
                  return (
                    <tr
                      key={v.gstin}
                      style={{
                        borderBottom: "1px solid #f0f0f0",
                        background: i % 2 === 0 ? "white" : "#fafcfd",
                        cursor: "pointer",
                        transition: "background 0.15s",
                      }}
                      onClick={() => onSelectGstin && onSelectGstin(v.gstin)}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#eff6ff")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = i % 2 === 0 ? "white" : "#fafcfd")}
                    >
                      <td
                        style={{
                          padding: "0.55rem 0.85rem",
                          color: "var(--text-light)",
                          fontSize: "0.75rem",
                        }}
                      >
                        {i + 1}
                      </td>
                      <td
                        style={{
                          padding: "0.55rem 0.85rem",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onOpenGstr7 && pan) {
                                onOpenGstr7(pan);
                              }
                            }}
                            title={`Jump to GSTR-7 Master for PAN: ${pan}`}
                            style={{
                              fontFamily: "'Roboto Mono', monospace",
                              fontWeight: 600,
                              color: "var(--primary-color)",
                              fontSize: "0.8rem",
                              cursor: "pointer",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.textDecoration = "underline";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.textDecoration = "none";
                            }}
                          >
                            {pan}
                          </span>
                          <button
                            onClick={(e) => handleCopy(e, pan)}
                            title="Copy PAN"
                            style={{ background: "none", border: "none", cursor: "pointer", padding: "0.1rem", color: "var(--text-light)", display: "inline-flex", flexShrink: 0 }}
                          >
                            {copiedGstins[pan] ? <Check size={12} color="var(--success-color)" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "0.55rem 0.85rem",
                          maxWidth: "200px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={v.companyName}
                      >
                        {v.companyName || (
                          <span
                            style={{
                              color: "var(--text-light)",
                              fontStyle: "italic",
                            }}
                          >
                            N/A
                          </span>
                        )}
                      </td>
                      <td
                        style={{
                          padding: "0.55rem 0.85rem",
                          color: "var(--text-light)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {fmtDate(v.createdAt)}
                      </td>
                      <td style={{ padding: "0.55rem 0.85rem" }}>
                        <span
                          style={{
                            background: gstStyle.bg,
                            color: gstStyle.color,
                            padding: "0.15rem 0.5rem",
                            borderRadius: "4px",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                          }}
                        >
                          {v.gstStatus || "—"}
                        </span>
                      </td>
                      <td style={{ padding: "0.55rem 0.85rem" }}>
                        <span
                          style={{
                            background: gstr7Display.gstr7.bg,
                            color: gstr7Display.gstr7.color,
                            padding: "0.15rem 0.5rem",
                            borderRadius: "4px",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            border: `1px solid ${gstr7Display.gstr7.border}`
                          }}
                        >
                          {gstr7Display.gstr7.text}
                        </span>
                      </td>
                      <td style={{ padding: "0.55rem 0.85rem" }}>
                        <span
                          style={{
                            background: gstr7Display.status.bg,
                            color: gstr7Display.status.color,
                            padding: "0.15rem 0.5rem",
                            borderRadius: "4px",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            border: `1px solid ${gstr7Display.status.border}`
                          }}
                        >
                          {gstr7Display.status.text}
                        </span>
                      </td>
                      <td style={{ padding: "0.55rem 0.85rem" }}>
                        <span
                          style={{
                            background:
                              v.dataSource === "API"
                                ? "#dbeafe"
                                : v.dataSource === "Manual"
                                  ? "#fef3c7"
                                  : "#f3f4f6",
                            color:
                              v.dataSource === "API"
                                ? "#1e40af"
                                : v.dataSource === "Manual"
                                  ? "#92400e"
                                  : "#6b7280",
                            padding: "0.12rem 0.45rem",
                            borderRadius: "4px",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                          }}
                        >
                          {v.dataSource || "—"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Parse aggregate_turnover string → numeric value in Crore.
 * Returns null for unparseable / NA values.
 */
const parseTurnoverToCrore = (raw) => {
  if (!raw || raw.trim() === '' || raw.trim().toUpperCase() === 'NA') return null;
  const s = raw.trim().toLowerCase();

  // 'below X cr' → X
  const belowCr = s.match(/below\s+([\d.]+)\s*cr/);
  if (belowCr) return parseFloat(belowCr[1]);

  // 'X cr and above' / '500 cr. and above' → X (very large)
  const aboveCr = s.match(/([\d.]+)\s*cr.*above/);
  if (aboveCr) return parseFloat(aboveCr[1]);

  // Range like '1.5 cr. to 5 cr.' or 'rs. 5 cr. to 25 cr.' → take upper bound
  const crRange = s.match(/([\d.]+)\s*cr[^\d]*to\s*([\d.]+)\s*cr/);
  if (crRange) return parseFloat(crRange[2]);

  // '0 to 40 lakhs' / 'rs. 0 to 40 lakhs' → upper in lakhs ÷ 100
  const lakhsRange = s.match(/to\s*([\d.]+)\s*lakh/);
  if (lakhsRange) return parseFloat(lakhsRange[1]) / 100;

  // '40 lakhs to 1.5 cr.' → upper bound in cr
  const lakhToCr = s.match(/lakh.*to\s*([\d.]+)\s*cr/);
  if (lakhToCr) return parseFloat(lakhToCr[1]);

  // Single plain number → already in crore
  const plain = s.match(/^[\d.]+$/);
  if (plain) return parseFloat(s);

  return null;
};

const Dashboard = ({ forceRefreshFlag, currentUser, onOpenGstr7 }) => {
  const navigate = useNavigate();
  const [gstList, setGstList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState(currentUser ? "edit" : "grid"); // 'edit', 'list', or 'grid' (Guest defaults to grid)
  const [thresholds, setThresholds] = useState({});

  // Search and Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [scoreFilter, setScoreFilter] = useState("all"); // 'all', 'good', 'okay', 'watch'
  const [sourceFilter, setSourceFilter] = useState("all"); // 'all', 'api', 'manual', 'error'
  const [turnoverFilter, setTurnoverFilter] = useState("all"); // 'all', 'below5'
  const [msmeFilter, setMsmeFilter] = useState("all"); // 'all', 'registered', 'not_registered', 'not_updated'
  const [sortBy, setSortBy] = useState("latest"); // 'latest', 'oldest', 'score_desc', 'score_asc', 'name_asc'

  // ── Last 6 GST numbers searched history (persistent in localStorage) ──
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      const saved = localStorage.getItem('grc_landing_recent_gstins');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const addRecentSearch = useCallback((gstin, companyName) => {
    if (!gstin || gstin.trim().length < 5) return;
    const cleanGstin = gstin.trim().toUpperCase();
    const cleanCompany = (companyName || '').trim();

    setRecentSearches(prev => {
      const existing = prev.find(item => item.gstin === cleanGstin);
      const company = (cleanCompany && cleanCompany !== 'N/A') ? cleanCompany : (existing?.companyName || 'N/A');
      const filtered = prev.filter(item => item.gstin !== cleanGstin);
      const updated = [{ gstin: cleanGstin, companyName: company }, ...filtered].slice(0, 6);
      try {
        localStorage.setItem('grc_landing_recent_gstins', JSON.stringify(updated));
      } catch (e) {
        console.error("Could not save recent search history", e);
      }
      return updated;
    });
  }, []);

  // Synchronize company names and seed initial recent searches if empty
  useEffect(() => {
    if (gstList && gstList.length > 0) {
      setRecentSearches(prev => {
        let changed = false;
        const enriched = prev.map(item => {
          if (!item.companyName || item.companyName === 'N/A' || item.companyName === 'Unknown Company') {
            const found = gstList.find(g => g.gstin?.toUpperCase() === item.gstin?.toUpperCase());
            if (found) {
              const name = found.tradeName || found.legalName || '';
              if (name) {
                changed = true;
                return { ...item, companyName: name };
              }
            }
          }
          return item;
        });

        if (enriched.length === 0 && gstList.length > 0) {
          const initial = gstList.slice(0, 6).map(g => ({
            gstin: g.gstin?.toUpperCase(),
            companyName: g.tradeName || g.legalName || 'N/A'
          }));
          try {
            localStorage.setItem('grc_landing_recent_gstins', JSON.stringify(initial));
          } catch {}
          return initial;
        }

        if (changed) {
          try {
            localStorage.setItem('grc_landing_recent_gstins', JSON.stringify(enriched));
          } catch {}
          return enriched;
        }
        return prev;
      });
    }
  }, [gstList]);

  // Capture search history as user searches
  useEffect(() => {
    if (!searchTerm || searchTerm.trim().length < 3) return;
    const clean = searchTerm.trim().toUpperCase();
    const timer = setTimeout(() => {
      const matched = gstList.find(
        (g) =>
          g.gstin?.toUpperCase() === clean ||
          g.gstin?.toUpperCase().includes(clean) ||
          (g.tradeName && g.tradeName.toUpperCase().includes(clean)) ||
          (g.legalName && g.legalName.toUpperCase().includes(clean))
      );
      if (matched) {
        addRecentSearch(matched.gstin, matched.tradeName || matched.legalName);
      } else if (clean.length === 15) {
        addRecentSearch(clean, 'N/A');
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [searchTerm, gstList, addRecentSearch]);

  // New GST Feature
  const [showFetchModal, setShowFetchModal] = useState(false);
  const [copiedGstin, setCopiedGstin] = useState(null);
  const [newGstInput, setNewGstInput] = useState("");
  const [isFetchingNew, setIsFetchingNew] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [existingGstMatch, setExistingGstMatch] = useState(null);
  const [recentlyAdded, setRecentlyAdded] = useState(new Set());

  // Modal state
  const [selectedGst, setSelectedGst] = useState(null);

  // Toast Notification state
  const [toast, setToast] = useState(null); // { message, type: 'success' | 'error' | 'info' }

  const showToast = useCallback((message, type = "success", duration = 4500) => {
    setToast({ message, type });
    if (duration > 0) {
      setTimeout(() => {
        setToast((curr) => (curr?.message === message ? null : curr));
      }, duration);
    }
  }, []);

  const handleGstInputChange = (val) => {
    const upper = val.toUpperCase();
    setNewGstInput(upper);
    setFetchError("");
    const trimmed = upper.trim();
    if (trimmed.length === 15) {
      const match = gstList.find(
        (g) => g.gstin && g.gstin.trim().toUpperCase() === trimmed
      );
      if (match) {
        setExistingGstMatch(match);
        return;
      }
    }
    setExistingGstMatch(null);
  };

  const handleOpenExistingFromModal = (match) => {
    const target = match || existingGstMatch;
    if (!target) return;
    setShowFetchModal(false);
    setExistingGstMatch(null);
    setNewGstInput("");
    const tVal = parseTurnoverToCrore(target.aggregateTurnover);
    if (turnoverFilter === "below5" && tVal !== null && tVal > 5) {
      setTurnoverFilter("all");
    }
    setSearchTerm(target.gstin);
    handleOpenVendorModal(target);
    showToast(`Showing details for ${target.tradeName || target.legalName || target.gstin}`, "info", 4000);
  };

  const handleOpenVendorModal = (gst) => {
    if (gst) {
      addRecentSearch(gst.gstin, gst.tradeName || gst.legalName);
    }
    setSelectedGst(gst);
  };

  // Admin refresh state
  const [showRefreshPanel, setShowRefreshPanel] = useState(false);
  const [selectedGstins, setSelectedGstins] = useState(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshResult, setRefreshResult] = useState(null);
  const [showNewVendors, setShowNewVendors] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 30;

  const handleCopy = (gstin) => {
    navigator.clipboard.writeText(gstin);
    setCopiedGstin(gstin);
    setTimeout(() => setCopiedGstin(null), 2000);
  };

  const lastAutoSyncRef = useRef(0);
  const autoSyncBusyRef = useRef(false);
  const fetchInFlightRef = useRef(false);

  const fetchDashboardData = useCallback(async ({ silent = false } = {}) => {
    const cached = !silent && apiClient.getCachedDetailsSync ? apiClient.getCachedDetailsSync() : null;
    if (cached && cached.length > 0) {
      setGstList(cached);
      setLoading(false);
      silent = true;
    }

    fetchInFlightRef.current = true;
    try {
      if (!silent) setLoading(true);
      const [data, config] = await Promise.all([
        apiClient.getDetails(true),
        apiClient.getRuleConfig(),
      ]);
      const scored = data.filter(g => g.grcScore !== null && g.grcScore !== undefined);
      if (!silent) {
        console.log('[Dashboard] total GSTINs:', data.length, '| with score:', scored.length, '| sample scored:', scored.slice(0,3).map(g => g.gstin + '=' + g.grcScore));
      }
      setGstList(data);

      const configMap = {};
      config.forEach((item) => (configMap[item.configKey] = item.configValue));
      setThresholds(configMap);

      setError(null);
      lastAutoSyncRef.current = Date.now();
    } catch (err) {
      if (!silent) {
        setError(err.message || "Failed to connect to backend.");
      }
    } finally {
      fetchInFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  const currentUserId = currentUser?.id ?? null;
  const currentUserRole = currentUser?.role ?? null;

  useEffect(() => {
    if (forceRefreshFlag > 0 && apiClient.clearCache) {
      apiClient.clearCache();
    }
    fetchDashboardData();
    // If logged out, force grid view and reset search & filters (controls are hidden until login)
    if (!currentUserId) {
      setViewMode("grid");
      setCurrentPage(1);
      setSearchTerm("");
      setScoreFilter("all");
      setTurnoverFilter("all");
      setSourceFilter("all");
      setMsmeFilter("all");
      setSortBy("latest");
    }
  }, [forceRefreshFlag, currentUserId, currentUserRole, fetchDashboardData]);

  // Keep Dashboard synced automatically with newly received ScrapDMS GSTINs without manual refresh clicks
  useEffect(() => {
    autoSyncBusyRef.current = isFetchingNew || isRefreshing || isExporting || Boolean(selectedGst);
  }, [isFetchingNew, isRefreshing, isExporting, selectedGst]);

  useEffect(() => {
    const syncIfIdle = (minGapMs) => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (autoSyncBusyRef.current || fetchInFlightRef.current) return;
      if (lastAutoSyncRef.current === 0 || Date.now() - lastAutoSyncRef.current < minGapMs) return;
      fetchDashboardData({ silent: true });
    };

    const handleVisibleOrFocus = () => syncIfIdle(10000);
    const intervalId = setInterval(() => syncIfIdle(25000), 30000);

    window.addEventListener("focus", handleVisibleOrFocus);
    document.addEventListener("visibilitychange", handleVisibleOrFocus);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibleOrFocus);
      document.removeEventListener("visibilitychange", handleVisibleOrFocus);
    };
  }, [fetchDashboardData]);

  const handleFetchNewGst = async (e) => {
    e.preventDefault();
    setFetchError("");
    setExistingGstMatch(null);
    if (!newGstInput.trim()) {
      setFetchError("Please enter at least one GSTIN.");
      return;
    }

    const gstins = newGstInput
      .split(",")
      .map((s) => s.trim().toUpperCase())
      // Remove empty strings and obvious placeholders like "0"
      .filter((s) => s && s !== "0");
    if (gstins.length === 0) return;

    // GST Validation Regex
    const gstRegex =
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;
    const invalidGstins = gstins.filter((g) => !gstRegex.test(g));

    if (invalidGstins.length > 0) {
      const msg = `Invalid GSTIN format: ${invalidGstins.join(", ")}`;
      setFetchError(msg);
      showToast(msg, "error", 4500);
      return;
    }

    // Check if GSTIN already exists in system to prevent duplicate API hits
    if (gstins.length === 1) {
      const existing = gstList.find(
        (g) => g.gstin && g.gstin.trim().toUpperCase() === gstins[0]
      );
      if (existing) {
        setExistingGstMatch(existing);
        showToast(`ℹ️ GSTIN ${existing.gstin} already exists in database.`, "info", 4500);
        return; // Halt: already exists in system
      }
    } else {
      const match = gstList.find((g) =>
        gstins.includes(g.gstin?.trim().toUpperCase())
      );
      if (match && gstins.length === 1) {
        setExistingGstMatch(match);
        showToast(`ℹ️ GSTIN ${match.gstin} already exists in database.`, "info", 4500);
        return;
      }
    }

    setIsFetchingNew(true);
    showToast(`Fetching live GST details for ${gstins.join(", ")}...`, "info", 0);
    try {
      if (apiClient.clearCache) apiClient.clearCache();
      await apiClient.fetchGstDetails(gstins);
      if (apiClient.clearCache) apiClient.clearCache();

      const newSet = new Set(recentlyAdded);
      gstins.forEach((g) => newSet.add(g));
      setRecentlyAdded(newSet);
      setNewGstInput("");
      setShowFetchModal(false);
      setExistingGstMatch(null);

      // Fetch fresh data immediately with cache busting
      const [freshData, config] = await Promise.all([
        apiClient.getDetails(true),
        apiClient.getRuleConfig(),
      ]);
      setGstList(freshData);
      const configMap = {};
      config.forEach((item) => (configMap[item.configKey] = item.configValue));
      setThresholds(configMap);

      if (gstins.length === 1) {
        const targetGstin = gstins[0].trim().toUpperCase();
        let saved = freshData.find((g) => g.gstin && g.gstin.trim().toUpperCase() === targetGstin);
        if (!saved) {
          try {
            saved = await apiClient.getDetailByGstin(targetGstin);
            if (saved && saved.gstin) {
              setGstList((prev) => [
                saved,
                ...prev.filter((g) => g.gstin?.trim().toUpperCase() !== targetGstin),
              ]);
            }
          } catch (e) {
            console.warn("Direct lookup fallback error:", e);
          }
        }
        if (saved) {
          if (saved.apiError) {
            showToast(
              `⚠️ Record created, but GST API returned error/no data (${saved.source || "Upstream Error"}).`,
              "warning",
              7000,
            );
          } else {
            const name = saved.tradeName || saved.legalName || saved.gstin;
            showToast(`✅ Successfully fetched: ${name} (${saved.gstin})`, "success", 5000);
          }
          // Automatically clear filters and set search term to targetGstin so it's immediately highlighted and visible!
          setTurnoverFilter("all");
          setSourceFilter("all");
          setScoreFilter("all");
          setMsmeFilter("all");
          setSearchTerm(targetGstin);
          handleOpenVendorModal(saved);
        } else {
          showToast(`✅ Processed GSTIN: ${targetGstin}`, "success", 4000);
          setSearchTerm(targetGstin);
        }
      } else {
        showToast(`✅ Processed ${gstins.length} GSTINs.`, "success", 4000);
      }
    } catch (err) {
      const errMsg = err.message || "Failed to fetch GST details from API.";
      setFetchError(errMsg);
      showToast(`❌ ${errMsg}`, "error", 6000);
    } finally {
      setIsFetchingNew(false);
    }
  };

  const handleUpdateItemInList = (updatedItem) => {
    if (!updatedItem || !updatedItem.gstin) return;
    const cleanGstin = updatedItem.gstin.trim().toUpperCase();
    if (apiClient.clearCache) apiClient.clearCache();

    const enriched = {
      ...updatedItem,
      scoreCalculatedAt:
        updatedItem.scoreCalculatedAt !== undefined
          ? updatedItem.scoreCalculatedAt
          : new Date().toISOString(),
    };

    setGstList((prev) => {
      const idx = prev.findIndex(
        (item) => item.gstin && item.gstin.trim().toUpperCase() === cleanGstin
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...enriched, gstin: copy[idx].gstin };
        return copy;
      } else {
        return [enriched, ...prev];
      }
    });

    // If modal should be opened or if it is already open for this item, update it
    if (
      updatedItem._openModal ||
      (selectedGst && selectedGst.gstin && selectedGst.gstin.trim().toUpperCase() === cleanGstin)
    ) {
      const { _openModal, ...cleanItem } = enriched;
      setSelectedGst(cleanItem);
    }
  };

  const handleDeleteGstin = (deletedGstin) => {
    setGstList((prev) => prev.filter((item) => item.gstin !== deletedGstin));
  };

  const handleRecalculateAll = async () => {
    if (!window.confirm("Recalculate all GRC scores? This may take a moment."))
      return;

    setLoading(true);
    try {
      await apiClient.recalculateAll();
      await fetchDashboardData();
    } catch (err) {
      setError(err.message || "Failed to recalculate all scores");
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      // Fetch all GSTR-7 filing details in one call (grouped by GSTIN)
      let filingMap = {};
      try {
        filingMap = await apiClient.getAllGstr7FilingDetails();
      } catch {
        // If the user doesn't have access or API fails, proceed without filing data
        filingMap = {};
      }

      // Build the list of last 12 relevant months (same logic as backend)
      const today = new Date();
      const day = today.getDate();
      let latestYear, latestMonth;
      if (day <= 11) {
        // Up to month-2
        latestMonth = today.getMonth() - 1; // getMonth() is 0-indexed
        latestYear = today.getFullYear();
        if (latestMonth < 0) { latestMonth += 12; latestYear -= 1; }
      } else {
        // Up to month-1
        latestMonth = today.getMonth();
        latestYear = today.getFullYear();
        if (latestMonth < 0) { latestMonth += 12; latestYear -= 1; }
      }

      // Generate 12 months from latest going backwards
      const months = [];
      let y = latestYear, m = latestMonth;
      for (let i = 0; i < 12; i++) {
        const mm = String(m + 1).padStart(2, "0"); // 1-indexed for display
        months.push(`${y}-${mm}`);
        m--;
        if (m < 0) { m = 11; y--; }
      }

      const monthLabels = months.map((period) => {
        const [yr, mo] = period.split("-");
        const d = new Date(parseInt(yr), parseInt(mo) - 1, 1);
        return d.toLocaleString("en-IN", { month: "short", year: "numeric" });
      });

      const resolveMsmePdfUrl = (rawGstin) => {
        if (typeof apiClient?.getMsmeCertificatePdfUrl === "function") {
          return apiClient.getMsmeCertificatePdfUrl(rawGstin);
        }
        const clean = String(rawGstin || "").trim().toUpperCase();
        if (!clean) return null;
        const backendBase =
          typeof window !== "undefined" &&
          (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
            ? "http://localhost:8080"
            : "https://grc-backend-135177300761.asia-south1.run.app";
        return `${backendBase}/api/v1/msme/${encodeURIComponent(clean)}/certificate-pdf`;
      };

      const pdfMetaByRow = [];
      const exportData = processedList.map((gst) => {
        const gstr7Display = getGstr7Display(gst);
        const msme = gst.msme || null;
        const msmeCat = getMsmeFilterStatus(gst);
        const msmeStatusLabel =
          msmeCat === "registered"
            ? "Registered"
            : msmeCat === "not_registered"
              ? "Not Registered"
              : msme?.source === "BLOCKED_LIMIT"
                ? "Quota Reached"
                : "Not Checked";
        const currentClassification = msme?.enterpriseType
          ? (msme.classificationYear ? `${msme.enterpriseType} (${msme.classificationYear})` : msme.enterpriseType)
          : "N/A";
        const fallbackHistory = [
          currentClassification !== "N/A" ? currentClassification : null,
          msme?.lastYearEnterpriseType
            ? `${msme.lastYearClassificationYear ? `${msme.lastYearClassificationYear}: ` : "Previous Year: "}${msme.lastYearEnterpriseType}`
            : null,
        ].filter(Boolean);
        const classificationHistoryText =
          Array.isArray(msme?.enterpriseClassificationHistory) && msme.enterpriseClassificationHistory.length > 0
            ? msme.enterpriseClassificationHistory.join(" | ")
            : fallbackHistory.length > 0
              ? fallbackHistory.join(" | ")
              : "N/A";
        const nicCodesText =
          Array.isArray(msme?.nicBusinessActivityCodes) && msme.nicBusinessActivityCodes.length > 0
            ? msme.nicBusinessActivityCodes.join(" ; ")
            : (msme?.majorActivity || "N/A");
        const pdfUrl = msme?.hasCertificatePdf ? resolveMsmePdfUrl(gst.gstin) : null;
        pdfMetaByRow.push(pdfUrl);

        const row = {
          gstin: gst.gstin,
          pan_number: gst.panNumber || "N/A",
          trade_name: gst.tradeName || "N/A",
          legal_name: gst.legalName || "N/A",
          gst_type: gst.gstType || "N/A",
          gst_status: gst.gstStatus || "N/A",
          registration_date: gst.registrationDate || "N/A",
          address: gst.address || "N/A",
          email: gst.email || "N/A",
          mobile: gst.mobile || "N/A",
          promoters: gst.promoters || "N/A",
          core_activity: gst.coreActivity || "N/A",
          aadhaar_verification_status: gst.aadhaarValidation || "N/A",
          aggregate_turnover: gst.aggregateTurnover || "N/A",
          delay_count_gstr1:
            gst.delayCountGstr1 != null ? gst.delayCountGstr1 : "N/A",
          delay_count_gstr3b:
            gst.delayCountGstr3b != null ? gst.delayCountGstr3b : "N/A",
          score:
            gst.grcScore !== null && gst.grcScore !== undefined
              ? gst.grcScore
              : "N/A",
          calculated_at: gst.scoreCalculatedAt
            ? new Date(gst.scoreCalculatedAt).toLocaleString("en-IN")
            : "N/A",
          source: gst.source || "N/A",
          data_source: gst.dataSource || "N/A",
          api_error: gst.apiError != null ? gst.apiError.toString() : "N/A",
          created_at: gst.createdAt
            ? new Date(gst.createdAt).toLocaleString("en-IN")
            : "N/A",
          last_api_sync: gst.lastApiSync
            ? new Date(gst.lastApiSync).toLocaleString("en-IN")
            : "N/A",
          updated_by: gst.updatedBy || "N/A",
          // ── GSTR-7 Fields ──
          tds_applicable:
            gst.tdsApplicable === true ? "Yes" : gst.tdsApplicable === false ? "No" : "Not Set",
          hsn_category: gst.categoryName || "N/A",
          gstr7: gstr7Display.gstr7.text,
          status: gstr7Display.status.text,
          gstr7_delay_count:
            gst.gstr7DelayCount != null ? gst.gstr7DelayCount : "N/A",
          gstr7_missed_count:
            gst.gstr7MissedCount != null ? gst.gstr7MissedCount : "N/A",
          gstr7_last_updated:
            gst.gstr7LastUpdated ? new Date(gst.gstr7LastUpdated).toLocaleString("en-IN") : "N/A",
          // ── MSME Fields ──
          msme_registration_status: msmeStatusLabel,
          udyam_registration_number: msme?.udyamNumber || "N/A",
          msme_enterprise_classification: currentClassification,
          msme_classification_5yr_history: classificationHistoryText,
          msme_nic_business_activity_codes: nicCodesText,
          udyam_certificate_pdf: pdfUrl ? "Download PDF" : "Not Available",
        };

        // Add monthly filing columns
        const filings = filingMap[gst.gstin] || [];
        const filingByPeriod = {};
        filings.forEach((f) => {
          filingByPeriod[f.returnPeriod] = f.dateOfFiling || null;
        });

        months.forEach((period, idx) => {
          const colName = `filing_${monthLabels[idx].replace(/ /g, "_")}`;
          row[colName] = filingByPeriod[period] || "N/A";
        });

        return row;
      });

      const XLSX = await import("xlsx");
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      if (exportData.length > 0) {
        const pdfColIdx = Object.keys(exportData[0]).indexOf("udyam_certificate_pdf");
        if (pdfColIdx >= 0) {
          pdfMetaByRow.forEach((pdfUrl, rowIdx) => {
            if (!pdfUrl) return;
            const addr = XLSX.utils.encode_cell({ r: rowIdx + 1, c: pdfColIdx });
            if (worksheet[addr]) {
              worksheet[addr].l = {
                Target: pdfUrl,
                Tooltip: `Download Udyam Certificate PDF (${exportData[rowIdx].gstin})`,
              };
            }
          });
        }
      }
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "GRC Details");
      XLSX.writeFile(workbook, "GRC_Details.xlsx");
    } catch (err) {
      alert("Export failed: " + (err.message || "Unknown error"));
    } finally {
      setIsExporting(false);
    }
  };

  const processedList = useMemo(() => {
    let list = [...gstList];

    const getLatestTimestamp = (g) => {
      const raw = g.createdAt || g.lastApiSync || g.scoreCalculatedAt || g.gstr7LastUpdated;
      if (!raw) return 0;
      const t = new Date(raw).getTime();
      return isNaN(t) ? 0 : t;
    };

    // If user is actively searching, search takes full priority across all records
    // without being blocked by toolbar filters (Turnover, Watchlist, Source, etc.)
    if (searchTerm && searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      list = list.filter((g) => {
        const pan = g.panNumber || (g.gstin ? g.gstin.substring(2, 12) : "");
        const trade = (g.tradeName || "").toLowerCase();
        const legal = (g.legalName || "").toLowerCase();
        const gstinStr = (g.gstin || "").toLowerCase();
        const panStr = pan.toLowerCase();
        const address = (g.address || "").toLowerCase();
        return (
          gstinStr.includes(term) ||
          trade.includes(term) ||
          legal.includes(term) ||
          panStr.includes(term) ||
          address.includes(term)
        );
      });

      return list.sort((a, b) => {
        const timeA = getLatestTimestamp(a);
        const timeB = getLatestTimestamp(b);
        if (timeA && timeB && timeA !== timeB) return timeB - timeA;
        return a.gstin.localeCompare(b.gstin);
      });
    }

    if (scoreFilter !== "all") {
      const redThreshold = thresholds?.COLOR_RED_THRESHOLD ?? 30;
      const yellowThreshold = thresholds?.COLOR_YELLOW_THRESHOLD ?? 20;

      list = list.filter((g) => {
        if (g.grcScore === null || g.grcScore === undefined) return false;
        if (scoreFilter === "watch") return g.grcScore > redThreshold;
        if (scoreFilter === "okay")
          return g.grcScore >= yellowThreshold && g.grcScore <= redThreshold;
        if (scoreFilter === "good") return g.grcScore < yellowThreshold;
        return true;
      });
    }

    if (sourceFilter !== "all") {
      list = list.filter((g) => {
        if (sourceFilter === "api")
          return g.dataSource === "API" && !g.apiError;
        if (sourceFilter === "manual") return g.dataSource === "Manual";
        if (sourceFilter === "error") return g.apiError === true;
        return true;
      });
    }

    if (msmeFilter !== "all") {
      list = list.filter((g) => matchesMsmeFilter(g, msmeFilter));
    }

    if (turnoverFilter === "below5") {
      list = list.filter((g) => {
        const val = parseTurnoverToCrore(g.aggregateTurnover);
        // Include NA (null) and values <= 5 Cr
        return val === null || val <= 5;
      });
      // When turnover filter is active, sort by turnover ascending (NA last)
      return list.sort((a, b) => {
        const aVal = parseTurnoverToCrore(a.aggregateTurnover);
        const bVal = parseTurnoverToCrore(b.aggregateTurnover);
        if (aVal === null && bVal === null) return a.gstin.localeCompare(b.gstin);
        if (aVal === null) return 1;  // NA goes last
        if (bVal === null) return -1;
        return aVal - bVal;
      });
    }

    return list.sort((a, b) => {
      if (sortBy === "oldest") {
        const timeA = getLatestTimestamp(a);
        const timeB = getLatestTimestamp(b);
        if (timeA && timeB && timeA !== timeB) return timeA - timeB;
        if (timeA && !timeB) return -1;
        if (!timeA && timeB) return 1;
        return a.gstin.localeCompare(b.gstin);
      }

      if (sortBy === "score_desc") {
        const sA = a.grcScore !== null && a.grcScore !== undefined ? a.grcScore : -1;
        const sB = b.grcScore !== null && b.grcScore !== undefined ? b.grcScore : -1;
        if (sA !== sB) return sB - sA;
        return a.gstin.localeCompare(b.gstin);
      }

      if (sortBy === "score_asc") {
        const sA = a.grcScore !== null && a.grcScore !== undefined ? a.grcScore : 999999;
        const sB = b.grcScore !== null && b.grcScore !== undefined ? b.grcScore : 999999;
        if (sA !== sB) return sA - sB;
        return a.gstin.localeCompare(b.gstin);
      }

      if (sortBy === "name_asc") {
        const nameA = (a.tradeName || a.legalName || a.gstin || "").toLowerCase();
        const nameB = (b.tradeName || b.legalName || b.gstin || "").toLowerCase();
        return nameA.localeCompare(nameB);
      }

      // Default: 'latest' (Newest Added / Synced First)
      const timeA = getLatestTimestamp(a);
      const timeB = getLatestTimestamp(b);
      if (timeA && timeB && timeA !== timeB) {
        return timeB - timeA;
      }
      if (timeA && !timeB) return -1;
      if (!timeA && timeB) return 1;
      return a.gstin.localeCompare(b.gstin);
    });
  }, [gstList, searchTerm, scoreFilter, sourceFilter, turnoverFilter, msmeFilter, sortBy, thresholds]);

  const handleAdminRefresh = async () => {
    if (selectedGstins.size === 0) return;
    setIsRefreshing(true);
    setRefreshResult(null);
    try {
      const result = await apiClient.refreshGstFromApi(
        [...selectedGstins],
        currentUser?.name,
      );
      setRefreshResult(result);
      setSelectedGstins(new Set());
      await fetchDashboardData();
    } catch (err) {
      setRefreshResult({ error: err.message || "Refresh failed" });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleGstin = (gstin) => {
    setSelectedGstins((prev) => {
      const next = new Set(prev);
      if (next.has(gstin)) next.delete(gstin);
      else next.add(gstin);
      return next;
    });
  };

  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedGstins(new Set(allSelectableGstins));
    } else {
      setSelectedGstins(new Set());
    }
  };

  // pendingList = no real data yet (old dummy stubs OR api error with no manual entry)
  // normalList  = has real data (api success OR manual entry — even if apiError is still flagged)
  const pendingList = useMemo(
    () =>
      processedList.filter(
        (g) =>
          g.updatedBy === "Dummy" ||
          (g.apiError === true && g.dataSource !== "Manual"),
      ),
    [processedList],
  );
  const normalList = useMemo(
    () =>
      processedList.filter(
        (g) => {
          if (searchTerm) return true; // If actively searching, show all matched items, even pending/error ones
          if (g.tradeName || g.legalName) return true; // If company details exist, always display!
          return g.updatedBy !== "Dummy" && !(g.apiError === true && g.dataSource !== "Manual");
        }
      ),
    [processedList, searchTerm],
  );

  // Reset pagination only when search or filter criteria change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, scoreFilter, sourceFilter, turnoverFilter, msmeFilter]);

  // Derived paginated lists
  const paginatedNormalList = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return normalList.slice(startIndex, startIndex + itemsPerPage);
  }, [normalList, currentPage]);

  const totalPages = Math.ceil(normalList.length / itemsPerPage);

  // Only non-error GSTINs from both lists are selectable
  const allSelectableGstins = useMemo(
    () =>
      [...normalList, ...pendingList]
        .filter((g) => !g.apiError)
        .map((g) => g.gstin),
    [normalList, pendingList],
  );

  const allSelected =
    allSelectableGstins.length > 0 &&
    allSelectableGstins.every((g) => selectedGstins.has(g));
  const someSelected = allSelectableGstins.some((g) => selectedGstins.has(g));

  if (loading && gstList.length === 0) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "50vh",
        }}
      >
        <div
          className="spinner"
          style={{ width: "40px", height: "40px", borderWidth: "4px" }}
        ></div>
      </div>
    );
  }

  return (
    <div>
      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "24px",
            right: "24px",
            zIndex: 999999,
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            padding: "0.85rem 1.25rem",
            borderRadius: "10px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
            backgroundColor:
              toast.type === "error"
                ? "#fef2f2"
                : toast.type === "info"
                ? "#eff6ff"
                : "#f0fdf4",
            border:
              toast.type === "error"
                ? "1px solid #fecaca"
                : toast.type === "info"
                ? "1px solid #bfdbfe"
                : "1px solid #bbf7d0",
            color:
              toast.type === "error"
                ? "#991b1b"
                : toast.type === "info"
                ? "#1e40af"
                : "#166534",
            fontSize: "0.9rem",
            fontWeight: 600,
            maxWidth: "440px",
          }}
        >
          {toast.type === "error" ? (
            <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0 }} />
          ) : toast.type === "info" ? (
            <AlertCircle size={20} color="#2563eb" style={{ flexShrink: 0 }} />
          ) : (
            <Check size={20} color="#16a34a" style={{ flexShrink: 0 }} />
          )}
          <span style={{ flex: 1, lineHeight: "1.4" }}>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
              padding: "0.2rem",
              opacity: 0.7,
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {error && (
        <div
          className="card"
          style={{
            backgroundColor: "var(--danger-color)",
            color: "white",
            marginBottom: "2rem",
          }}
        >
          {error}
        </div>
      )}

      {currentUser && (
        <div
          className="dashboard-header card"
          style={{
            padding: "0.85rem 1rem",
            marginBottom: "1rem",
            borderRadius: "12px",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: "0.65rem",
            minWidth: 0,
            maxWidth: "100%",
          }}
        >
          {/* ── Row 1: Search Bar + Primary Actions + View Switcher ── */}
          <div
            style={{
              display: "flex",
              gap: "0.6rem",
              alignItems: "center",
              flexWrap: "wrap",
              width: "100%",
              minWidth: 0,
            }}
          >
            <div style={{ flex: "1 1 220px", minWidth: 0, width: "100%", position: "relative" }}>
              <Search
                size={16}
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#64748b",
                  pointerEvents: "none",
                }}
              />
              <input
                type="text"
                className="form-control"
                placeholder="Search by GSTIN, Company Name, PAN or Address..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchTerm.trim()) {
                    const clean = searchTerm.trim().toUpperCase();
                    const matched = gstList.find(
                      (g) =>
                        g.gstin?.toUpperCase() === clean ||
                        g.gstin?.toUpperCase().includes(clean) ||
                        (g.tradeName && g.tradeName.toUpperCase().includes(clean)) ||
                        (g.legalName && g.legalName.toUpperCase().includes(clean))
                    );
                    if (matched) {
                      addRecentSearch(matched.gstin, matched.tradeName || matched.legalName);
                    } else if (clean.length === 15) {
                      addRecentSearch(clean, "N/A");
                    }
                  }
                }}
                style={{
                  paddingLeft: "2.35rem",
                  paddingRight: searchTerm ? "2.1rem" : "0.85rem",
                  width: "100%",
                  height: "38px",
                  fontSize: "0.9rem",
                  borderRadius: "9px",
                  background: "#f8fafc",
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  title="Clear search"
                  style={{
                    position: "absolute",
                    right: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "#94a3b8",
                    padding: "2px",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowFetchModal(true);
                  setFetchError("");
                  setNewGstInput("");
                }}
                style={{
                  height: "38px",
                  padding: "0 0.9rem",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  borderRadius: "9px",
                  whiteSpace: "nowrap",
                }}
              >
                <Plus size={16} /> Fetch New GST
              </button>
              <button
                className="btn btn-secondary"
                onClick={handleExportExcel}
                disabled={isExporting}
                style={{
                  height: "38px",
                  padding: "0 0.8rem",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  borderRadius: "9px",
                  whiteSpace: "nowrap",
                  borderColor: "#86efac",
                  color: "#047857",
                  background: "#ecfdf5",
                  opacity: isExporting ? 0.7 : 1,
                }}
              >
                <Download size={15} /> {isExporting ? "Exporting..." : "Export Excel"}
              </button>
              <div className="view-toggle" style={{ flexShrink: 0, height: "38px", borderRadius: "9px" }}>
                <button
                  className={`view-toggle-btn ${viewMode === "edit" ? "active" : ""}`}
                  onClick={() => setViewMode("edit")}
                  title="Quick Edit View"
                  disabled={showRefreshPanel}
                >
                  <Edit3 size={16} />
                </button>
                <button
                  className={`view-toggle-btn ${viewMode === "list" ? "active" : ""}`}
                  onClick={() => setViewMode("list")}
                  title="List View"
                  disabled={showRefreshPanel}
                >
                  <List size={16} />
                </button>
                <button
                  className={`view-toggle-btn ${viewMode === "grid" ? "active" : ""}`}
                  onClick={() => setViewMode("grid")}
                  title="Card View"
                  disabled={showRefreshPanel}
                >
                  <LayoutGrid size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* ── Row 2: Compact Utilities & Admin Workspace Views ── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              flexWrap: "wrap",
              paddingTop: "0.55rem",
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
              <button
                className="btn btn-secondary"
                onClick={handleRecalculateAll}
                disabled={loading}
                style={{
                  height: "31px",
                  padding: "0 0.75rem",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  borderRadius: "7px",
                  whiteSpace: "nowrap",
                  borderColor: "#cbd5e1",
                  color: "#334155",
                  background: "#ffffff",
                }}
              >
                <RefreshCw size={14} className={loading ? "spin" : ""} /> Recalculate All
              </button>
              {currentUser?.role === "super_admin" && (
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    if (!showRefreshPanel) {
                      setViewMode("list");
                      setSelectedGstins(new Set());
                      setRefreshResult(null);
                    }
                    setShowRefreshPanel((p) => !p);
                  }}
                  style={{
                    height: "31px",
                    padding: "0 0.75rem",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    borderRadius: "7px",
                    whiteSpace: "nowrap",
                    borderColor: showRefreshPanel ? "#2563eb" : "#bfdbfe",
                    color: "#1d4ed8",
                    background: showRefreshPanel ? "#dbeafe" : "#eff6ff",
                  }}
                >
                  <CloudDownload size={14} /> {showRefreshPanel ? "Cancel Refresh" : "Refresh from API"}
                </button>
              )}
            </div>

            {currentUser?.role === "super_admin" && (
              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                {[
                  { label: "New Vendors", icon: Users, color: "#0284c7", bg: "#e0f2fe", border: "#bae6fd", onClick: () => setShowNewVendors(true) },
                  { label: "GSTR-7 Master", icon: ShieldCheck, color: "#6d28d9", bg: "#f3e8ff", border: "#ddd6fe", onClick: () => onOpenGstr7() },
                  { label: "Master View", icon: Table2, color: "#0f766e", bg: "#ccfbf1", border: "#99f6e4", onClick: () => navigate("/grc/master-view") },
                ].map(({ label, icon: IconComp, color, bg, border, onClick }) => (
                  <button
                    key={label}
                    onClick={onClick}
                    className="btn"
                    style={{
                      height: "31px",
                      padding: "0 0.75rem",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      borderRadius: "7px",
                      whiteSpace: "nowrap",
                      background: bg,
                      color,
                      border: `1px solid ${border}`,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                    }}
                  >
                    <IconComp size={14} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── Row 3: Organized Segmented Filter & Sort Bar ── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "0.55rem 0.9rem",
              padding: "0.55rem 0.75rem",
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "9px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.55rem 0.95rem" }}>
              {[
                {
                  key: "score",
                  label: "SCORE",
                  value: scoreFilter,
                  onChange: setScoreFilter,
                  options: [
                    { id: "all", label: "All", activeBg: "#00bfff", activeColor: "#ffffff" },
                    { id: "watch", label: ">30 Watch", dot: "var(--danger-color)", activeBg: "#fee2e2", activeColor: "#b91c1c" },
                    { id: "okay", label: "20–30 Okay", dot: "var(--warning-color)", activeBg: "#fef3c7", activeColor: "#92400e" },
                    { id: "good", label: "<20 Good", dot: "var(--success-color)", activeBg: "#dcfce7", activeColor: "#15803d" },
                  ],
                },
                {
                  key: "turnover",
                  label: "TURNOVER",
                  value: turnoverFilter,
                  onChange: setTurnoverFilter,
                  options: [
                    { id: "all", label: "All", activeBg: "#00bfff", activeColor: "#ffffff" },
                    { id: "below5", label: "₹ ≤ 5 Cr", activeBg: "#ede9fe", activeColor: "#6d28d9" },
                  ],
                },
                {
                  key: "source",
                  label: "SOURCE",
                  value: sourceFilter,
                  onChange: setSourceFilter,
                  options: [
                    { id: "all", label: "All", activeBg: "#00bfff", activeColor: "#ffffff" },
                    { id: "api", label: "API", activeBg: "#dbeafe", activeColor: "#1e40af" },
                    { id: "manual", label: "Manual", activeBg: "#ffedd5", activeColor: "#9a3412" },
                    { id: "error", label: "Errors", activeBg: "#fee2e2", activeColor: "#b91c1c" },
                  ],
                },
                {
                  key: "msme",
                  label: "MSME",
                  value: msmeFilter,
                  onChange: setMsmeFilter,
                  options: [
                    { id: "all", label: "All", activeBg: "#00bfff", activeColor: "#ffffff" },
                    { id: "registered", label: "Registered", dot: "#16a34a", activeBg: "#dcfce7", activeColor: "#15803d" },
                    { id: "not_registered", label: "Not Registered", dot: "#64748b", activeBg: "#e2e8f0", activeColor: "#334155" },
                    { id: "not_updated", label: "Not Updated", dot: "#d97706", activeBg: "#fef3c7", activeColor: "#92400e" },
                  ],
                },
              ].map((group) => (
                <div key={group.key} style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.68rem", fontWeight: 800, color: "#64748b", letterSpacing: "0.5px" }}>
                    {group.label}
                  </span>
                  <div style={{ display: "inline-flex", flexWrap: "wrap", maxWidth: "100%", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "2px", gap: "2px" }}>
                    {group.options.map((opt) => {
                      const active = group.value === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => group.onChange(opt.id !== "all" && active ? "all" : opt.id)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.35rem",
                            padding: "0.25rem 0.55rem",
                            borderRadius: "6px",
                            border: "none",
                            background: active ? opt.activeBg : "transparent",
                            color: active ? opt.activeColor : "#475569",
                            fontSize: "0.76rem",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {opt.dot && (
                            <span style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: opt.dot, flexShrink: 0 }} />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Right: Active Summary + Reset + Sort */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginLeft: "auto" }}>
              {(searchTerm.trim() || scoreFilter !== "all" || turnoverFilter !== "all" || sourceFilter !== "all" || msmeFilter !== "all") && (
                <>
                  <span
                    style={{
                      fontSize: "0.74rem",
                      fontWeight: 600,
                      color: "#475569",
                      background: "#e2e8f0",
                      padding: "0.2rem 0.55rem",
                      borderRadius: "999px",
                    }}
                  >
                    {processedList.length} found
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setScoreFilter("all");
                      setTurnoverFilter("all");
                      setSourceFilter("all");
                      setMsmeFilter("all");
                    }}
                    style={{
                      fontSize: "0.74rem",
                      fontWeight: 600,
                      color: "#ef4444",
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      borderRadius: "6px",
                      padding: "0.22rem 0.5rem",
                    }}
                  >
                    Reset
                  </button>
                </>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <span style={{ fontSize: "0.68rem", fontWeight: 800, color: "#64748b", letterSpacing: "0.5px" }}>
                  SORT
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="form-control"
                  style={{
                    width: "auto",
                    minWidth: "175px",
                    height: "30px",
                    padding: "0.15rem 0.6rem",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    borderRadius: "7px",
                    border: "1px solid #e2e8f0",
                    backgroundColor: "#ffffff",
                    color: "var(--text-dark)",
                  }}
                >
                  <option value="latest">✨ Latest Added (Newest)</option>
                  <option value="oldest">⏳ Oldest Added</option>
                  <option value="score_desc">📈 Score: High → Low</option>
                  <option value="score_asc">📉 Score: Low → High</option>
                  <option value="name_asc">🔤 Name: A → Z</option>
                </select>
              </div>
            </div>
          </div>

          {/* ── Row 4: Compact Recent Searches Strip ── */}
          {recentSearches && recentSearches.length > 0 && (
            <div
              className="recent-searches-row"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.45rem",
                overflowX: "auto",
                width: "100%",
                minWidth: 0,
                paddingTop: "0.45rem",
                borderTop: "1px solid #f1f5f9",
                scrollbarWidth: "none",
                msOverflowStyle: "none",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "0.68rem",
                  fontWeight: 800,
                  color: "#64748b",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                <History size={13} color="#7c3aed" />
                <span>Recent</span>
              </div>

              {recentSearches.slice(0, 6).map((item) => {
                const isSelected = searchTerm && searchTerm.trim().toUpperCase() === item.gstin;
                return (
                  <button
                    key={item.gstin}
                    type="button"
                    onClick={() => {
                      setSearchTerm(item.gstin);
                      addRecentSearch(item.gstin, item.companyName);
                    }}
                    title={`Filter by ${item.gstin} (${item.companyName || "N/A"})`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      padding: "0.26rem 0.6rem",
                      borderRadius: "7px",
                      border: isSelected ? "1.5px solid #7c3aed" : "1px solid #e2e8f0",
                      background: isSelected ? "#f5f3ff" : "#f8fafc",
                      cursor: "pointer",
                      textAlign: "left",
                      flexShrink: 0,
                      maxWidth: "230px",
                      transition: "all 0.15s ease",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.borderColor = "#c4b5fd";
                        e.currentTarget.style.background = "#faf5ff";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.borderColor = "#e2e8f0";
                        e.currentTarget.style.background = "#f8fafc";
                      }
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        color: isSelected ? "#7c3aed" : "#0f172a",
                        fontFamily: "monospace, monospace",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.gstin}
                    </span>
                    <span
                      style={{
                        fontSize: "0.67rem",
                        fontWeight: 500,
                        color: "#64748b",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: "105px",
                      }}
                    >
                      {item.companyName || "N/A"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div style={{ marginTop: "0.5rem" }}>

        {/* Admin Refresh — sticky action bar */}
        {showRefreshPanel && currentUser?.role === "super_admin" && (
          <div
            style={{
              marginBottom: "1rem",
              padding: "0.6rem 1rem",
              border: "1px solid #93c5fd",
              background: "#eff6ff",
              borderRadius: "8px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "1rem",
            }}
          >
            {/* Select All */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                cursor: "pointer",
                fontWeight: 600,
                color: "#1e40af",
                fontSize: "0.88rem",
                userSelect: "none",
              }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected && !allSelected;
                }}
                onChange={(e) => handleSelectAll(e.target.checked)}
                disabled={isRefreshing}
                style={{ width: "16px", height: "16px", cursor: "pointer" }}
              />
              Select All Non-Error
              <span style={{ fontWeight: 400, color: "#3b82f6" }}>
                ({allSelectableGstins.length})
              </span>
            </label>

            <span style={{ color: "#1e40af", fontSize: "0.85rem" }}>
              <strong>{selectedGstins.size}</strong> selected
            </span>

            <button
              className="btn btn-primary"
              onClick={handleAdminRefresh}
              disabled={isRefreshing || selectedGstins.size === 0}
              style={{
                background: "#2563eb",
                borderColor: "#2563eb",
                padding: "0.35rem 0.9rem",
                fontSize: "0.85rem",
              }}
            >
              {isRefreshing ? (
                <>
                  <span
                    className="spinner"
                    style={{ width: "13px", height: "13px" }}
                  />{" "}
                  Refreshing...
                </>
              ) : (
                <>
                  <CloudDownload size={14} /> Refresh{" "}
                  {selectedGstins.size > 0
                    ? `${selectedGstins.size} Selected`
                    : ""}
                </>
              )}
            </button>

            <span
              style={{
                fontSize: "0.75rem",
                color: "#3b82f6",
                fontStyle: "italic",
              }}
            >
              Check rows below to select · Error GSTINs are disabled
            </span>

            {refreshResult && (
              <div
                style={{
                  width: "100%",
                  marginTop: "0.25rem",
                  maxHeight: "180px",
                  overflowY: "auto",
                  fontSize: "0.8rem",
                }}
              >
                {refreshResult.error ? (
                  <span style={{ color: "#dc2626" }}>
                    {refreshResult.error}
                  </span>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "#dbeafe" }}>
                        <th
                          style={{
                            padding: "0.25rem 0.5rem",
                            textAlign: "left",
                          }}
                        >
                          GSTIN
                        </th>
                        <th
                          style={{
                            padding: "0.25rem 0.5rem",
                            textAlign: "left",
                          }}
                        >
                          Result
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(refreshResult).map(([gstin, result]) => (
                        <tr
                          key={gstin}
                          style={{ borderBottom: "1px solid #bfdbfe" }}
                        >
                          <td
                            style={{
                              padding: "0.2rem 0.5rem",
                              fontFamily: "monospace",
                            }}
                          >
                            {gstin}
                          </td>
                          <td
                            style={{
                              padding: "0.2rem 0.5rem",
                              color:
                                result === "refreshed" ? "#16a34a" : "#dc2626",
                            }}
                          >
                            {result}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}

        {/* Pending / Error Score Section */}
        {pendingList.length > 0 && viewMode !== "grid" && (
          <div style={{ marginBottom: "1.5rem" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.6rem",
                background: "linear-gradient(135deg, #7c3a00 0%, #3d1f00 100%)",
                border: "1px solid #f97316",
                borderRadius: "8px 8px 0 0",
                padding: "0.65rem 1rem",
              }}
            >
              <AlertCircle
                size={18}
                style={{ color: "#f97316", flexShrink: 0 }}
              />
              <span
                style={{
                  color: "#fed7aa",
                  fontWeight: 600,
                  fontSize: "0.95rem",
                }}
              >
                Pending / Error GSTs ({pendingList.length}) — Data not yet
                available
              </span>
            </div>

            {viewMode === "list" ? (
              <div
                className="gst-table-wrapper card"
                style={{
                  padding: 0,
                  overflowX: "auto",
                  borderRadius: "0 0 8px 8px",
                  border: "1px solid #f97316",
                  borderTop: "none",
                }}
              >
                <table className="gst-table" style={{ minWidth: "700px" }}>
                  <thead style={{ background: "rgba(249,115,22,0.12)" }}>
                    <tr>
                      {showRefreshPanel && (
                        <th style={{ width: "36px", textAlign: "center" }}></th>
                      )}
                      <th style={{ width: "40px" }}>#</th>
                      <th>GSTIN</th>
                      <th>Trade Name</th>
                      <th style={{ textAlign: "center", width: "100px" }}>
                        Score
                      </th>
                      <th>Last Updated On</th>
                      <th>Last Updated By</th>
                      <th style={{ textAlign: "center" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingList.map((gst, index) => (
                      <tr
                        key={gst.gstin}
                        style={{ background: "rgba(249,115,22,0.05)" }}
                      >
                        {showRefreshPanel && (
                          <td style={{ textAlign: "center" }}>
                            <input
                              type="checkbox"
                              checked={selectedGstins.has(gst.gstin)}
                              onChange={() => handleToggleGstin(gst.gstin)}
                              disabled={!!gst.apiError || isRefreshing}
                              title={
                                gst.apiError
                                  ? "API error — enter data manually to enable"
                                  : ""
                              }
                              style={{
                                width: "15px",
                                height: "15px",
                                cursor: gst.apiError
                                  ? "not-allowed"
                                  : "pointer",
                                opacity: gst.apiError ? 0.4 : 1,
                              }}
                            />
                          </td>
                        )}
                        <td
                          style={{
                            color: "var(--text-light)",
                            fontWeight: 500,
                            textAlign: "center",
                          }}
                        >
                          {index + 1}
                        </td>
                        <td
                          className="gstin-cell"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "0.5rem",
                            }}
                          >
                            {gst.gstin}
                            <button
                              className="ghost-btn"
                              onClick={() => handleCopy(gst.gstin)}
                              title="Copy GSTIN"
                              style={{
                                padding: "0.2rem",
                                color:
                                  copiedGstin === gst.gstin
                                    ? "var(--success-color)"
                                    : "var(--text-light)",
                              }}
                            >
                              {copiedGstin === gst.gstin ? (
                                <Check size={14} />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                        </td>
                        <td>{gst.tradeName || gst.legalName || "N/A"}</td>
                        <td style={{ textAlign: "center" }}>
                          <span
                            className={`score-badge score-badge-sm ${getScoreColor(gst.grcScore, thresholds)}`}
                            style={{ margin: "0 auto" }}
                          >
                            {gst.grcScore ?? "-"}
                          </span>
                        </td>
                        <td style={{ color: "var(--text-light)" }}>
                          {gst.scoreCalculatedAt
                            ? new Date(gst.scoreCalculatedAt).toLocaleString(
                                "en-IN",
                                {
                                  timeZone: "Asia/Kolkata",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                },
                              )
                            : "Never"}
                        </td>
                        <td
                          style={{
                            color: "var(--primary-color)",
                            fontWeight: 500,
                          }}
                        >
                          {gst.updatedBy || "-"}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button
                            className="btn btn-sm btn-secondary"
                            onClick={() => handleOpenVendorModal(gst)}
                            title="View Details"
                            style={{ padding: "0.3rem" }}
                          >
                            <Eye size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : viewMode === "grid" ? (
              <div
                className="gst-grid"
                style={{
                  border: "1px solid #f97316",
                  borderTop: "none",
                  borderRadius: "0 0 8px 8px",
                  padding: "1.25rem",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 270px), 1fr))",
                  gap: "1rem",
                }}
              >
                {pendingList.map((gst, index) => (
                  <div
                    key={gst.gstin}
                    style={{
                      background: "rgba(249,115,22,0.05)",
                      border: "1px solid rgba(249,115,22,0.3)",
                      borderRadius: "12px",
                      padding: "0.85rem 1rem",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.6rem",
                      boxShadow: "0 2px 4px rgba(249,115,22,0.1)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: "0.6rem",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            color: "#f97316",
                            fontWeight: 600,
                            fontSize: "0.8rem",
                          }}
                        >
                          #{index + 1}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: "1.05rem",
                            color: "#fed7aa",
                            letterSpacing: "0.5px",
                          }}
                        >
                          {gst.gstin}
                        </span>
                        {gst.apiError && (
                          <span
                            style={{
                              background: "#fee2e2",
                              color: "#991b1b",
                              fontSize: "0.6rem",
                              fontWeight: 700,
                              padding: "0.1rem 0.35rem",
                              borderRadius: "3px",
                              border: "1px solid #fca5a5",
                            }}
                          >
                            API Error
                          </span>
                        )}
                      </div>
                      <div
                        className={`score-badge ${getScoreColor(gst.grcScore, thresholds)}`}
                        style={{
                          fontSize: "1rem",
                          fontWeight: 700,
                          padding: "0.2rem 0.6rem",
                          minWidth: "36px",
                          textAlign: "center",
                        }}
                      >
                        {gst.grcScore ?? "-"}
                      </div>
                    </div>

                    <div
                      style={{
                        height: "1px",
                        background: "rgba(249,115,22,0.2)",
                      }}
                    ></div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1.2fr 1fr",
                        gap: "0.4rem 0.5rem",
                        fontSize: "0.8rem",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          paddingRight: "0.5rem",
                        }}
                      >
                        <span style={{ color: "#fdba74", opacity: 0.9 }}>
                          Status:
                        </span>
                        <span style={{ color: "#fed7aa", fontWeight: 600 }}>
                          {gst.gstStatus || "N/A"}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        <span style={{ color: "#fdba74", opacity: 0.9 }}>
                          Age:
                        </span>
                        <span style={{ color: "#fed7aa", fontWeight: 600 }}>
                          {gst.registrationDate ? "Pending" : "N/A"}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          paddingRight: "0.5rem",
                        }}
                      >
                        <span style={{ color: "#fdba74", opacity: 0.9 }}>
                          Type:
                        </span>
                        <span style={{ color: "#fed7aa", fontWeight: 600 }}>
                          {gst.gstType ? gst.gstType.split(" ")[0] : "N/A"}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        {/* Empty to balance grid */}
                      </div>
                      <div
                        style={{
                          gridColumn: "span 2",
                          display: "flex",
                          justifyContent: "space-between",
                          marginTop: "0.2rem",
                        }}
                      >
                        <span
                          style={{
                            color: "#fdba74",
                            opacity: 0.9,
                            minWidth: "65px",
                          }}
                        >
                          Turnover:
                        </span>
                        <span
                          style={{
                            color: "#fed7aa",
                            fontWeight: 600,
                            textAlign: "right",
                          }}
                        >
                          {!gst.aggregateTurnover ||
                          gst.aggregateTurnover === "0" ||
                          gst.aggregateTurnover === 0
                            ? "N/A"
                            : gst.aggregateTurnover}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: "0.4rem",
                        borderTop: "1px dashed rgba(249,115,22,0.3)",
                        paddingTop: "0.4rem",
                        fontSize: "0.7rem",
                        color: "#fed7aa",
                        opacity: 0.8,
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>Updated:</span>
                      <span>
                        {gst.scoreCalculatedAt
                          ? new Date(gst.scoreCalculatedAt).toLocaleString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                          : "N/A"}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: "0.4rem",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "#fdba74",
                          opacity: 0.7,
                          fontStyle: "italic",
                        }}
                      >
                        Details Pending
                      </span>
                      <button
                        className="btn btn-sm"
                        onClick={() => handleOpenVendorModal(gst)}
                        style={{
                          padding: "0.25rem 0.5rem",
                          background: "transparent",
                          border: "1px solid rgba(249,115,22,0.4)",
                          color: "#fed7aa",
                          fontSize: "0.75rem",
                          borderRadius: "4px",
                        }}
                      >
                        <Eye size={14} style={{ marginRight: "4px" }} /> View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  border: "1px solid #f97316",
                  borderTop: "none",
                  borderRadius: "0 0 8px 8px",
                  padding: "1rem",
                }}
              >
                {pendingList.map((gst, index) => (
                  <div
                    key={gst.gstin}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                    }}
                  >
                    {showRefreshPanel && (
                      <input
                        type="checkbox"
                        checked={selectedGstins.has(gst.gstin)}
                        onChange={() => handleToggleGstin(gst.gstin)}
                        disabled={!!gst.apiError || isRefreshing}
                        title={
                          gst.apiError
                            ? "API error — enter data manually to enable"
                            : ""
                        }
                        style={{
                          width: "15px",
                          height: "15px",
                          flexShrink: 0,
                          cursor: gst.apiError ? "not-allowed" : "pointer",
                          opacity: gst.apiError ? 0.4 : 1,
                        }}
                      />
                    )}
                    <div style={{ flex: 1 }}>
                      <GstQuickEditRow
                        index={index + 1}
                        gst={gst}
                        getScoreColor={(score) =>
                          getScoreColor(score, thresholds)
                        }
                        onUpdate={handleUpdateItemInList}
                        currentUser={currentUser}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {viewMode === "list" ? (
          <div
            className="gst-table-wrapper card"
            style={{
              padding: 0,
              overflowX: "auto",
              WebkitOverflowScrolling: "touch",
              width: "100%",
            }}
          >
            <table className="gst-table" style={{ minWidth: "700px" }}>
              <thead>
                <tr>
                  {showRefreshPanel && (
                    <th style={{ width: "36px", textAlign: "center" }}></th>
                  )}
                  <th style={{ width: "40px" }}>#</th>
                  <th>GSTIN</th>
                  <th>Trade Name</th>
                  <th style={{ textAlign: "center" }}>GRC Score</th>
                  <th>Last Updated On</th>
                  <th>Last Updated By</th>
                  <th style={{ textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedNormalList.length > 0 ? (
                  paginatedNormalList.map((gst, index) => (
                    <tr
                      key={gst.gstin}
                      className={`gst-table-row ${recentlyAdded.has(gst.gstin) ? "new-item" : ""}`}
                      style={
                        showRefreshPanel && selectedGstins.has(gst.gstin)
                          ? { background: "#eff6ff" }
                          : {}
                      }
                    >
                      {showRefreshPanel && (
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={selectedGstins.has(gst.gstin)}
                            onChange={() => handleToggleGstin(gst.gstin)}
                            disabled={!!gst.apiError || isRefreshing}
                            title={
                              gst.apiError ? "API error — select manually" : ""
                            }
                            style={{
                              width: "15px",
                              height: "15px",
                              cursor: gst.apiError ? "not-allowed" : "pointer",
                              opacity: gst.apiError ? 0.4 : 1,
                            }}
                          />
                        </td>
                      )}
                      <td
                        style={{
                          color: "var(--text-light)",
                          fontWeight: 500,
                          textAlign: "center",
                        }}
                      >
                        {(currentPage - 1) * itemsPerPage + index + 1}
                      </td>
                      <td
                        className="gstin-cell"
                        style={{ whiteSpace: "nowrap" }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                            flexWrap: "wrap",
                          }}
                        >
                          {gst.gstin}
                          <button
                            className="ghost-btn"
                            onClick={() => handleCopy(gst.gstin)}
                            title="Copy GSTIN"
                            style={{
                              padding: "0.2rem",
                              color:
                                copiedGstin === gst.gstin
                                  ? "var(--success-color)"
                                  : "var(--text-light)",
                            }}
                          >
                            {copiedGstin === gst.gstin ? (
                              <Check size={14} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                          {gst.apiError && (
                            <span
                              style={{
                                background: "#fee2e2",
                                color: "#991b1b",
                                border: "1px solid #fca5a5",
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                padding: "0.1rem 0.4rem",
                                borderRadius: "4px",
                              }}
                              title="API failed"
                            >
                              Error (API)
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{gst.tradeName || gst.legalName || "N/A"}</td>
                      <td style={{ textAlign: "center" }}>
                        <span
                          className={`score-badge score-badge-sm ${getScoreColor(gst.grcScore, thresholds)}`}
                          style={{ margin: "0 auto" }}
                        >
                          {gst.grcScore ?? "-"}
                        </span>
                      </td>
                      <td>
                        {gst.scoreCalculatedAt
                          ? new Date(gst.scoreCalculatedAt).toLocaleString(
                              "en-IN",
                              {
                                timeZone: "Asia/Kolkata",
                                hour: "2-digit",
                                minute: "2-digit",
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              },
                            )
                          : "Never"}
                      </td>
                      <td>{gst.updatedBy || "-"}</td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => handleOpenVendorModal(gst)}
                          title="View Details"
                          style={{ padding: "0.3rem" }}
                        >
                          <Eye size={18} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={showRefreshPanel ? 8 : 7}
                      style={{
                        textAlign: "center",
                        padding: "2rem",
                        color: "var(--text-light)",
                      }}
                    >
                      {processedList.length === 0
                        ? "No GST numbers found matching your criteria."
                        : "All entries have pending scores."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : viewMode === "grid" ? (
          <div className="gst-grid">
            {paginatedNormalList.length > 0 ? (
              paginatedNormalList.map((gst, index) => (
                <div key={gst.gstin} style={{ position: "relative" }}>
                  {showRefreshPanel && (
                    <input
                      type="checkbox"
                      checked={selectedGstins.has(gst.gstin)}
                      onChange={() => handleToggleGstin(gst.gstin)}
                      disabled={!!gst.apiError || isRefreshing}
                      title={gst.apiError ? "API error — select manually" : ""}
                      style={{
                        position: "absolute",
                        top: "10px",
                        left: "10px",
                        zIndex: 10,
                        width: "16px",
                        height: "16px",
                        cursor: gst.apiError ? "not-allowed" : "pointer",
                        opacity: gst.apiError ? 0.4 : 1,
                      }}
                    />
                  )}
                  <GstCard
                    gst={gst}
                    index={(currentPage - 1) * itemsPerPage + index + 1}
                    isNew={recentlyAdded.has(gst.gstin)}
                    isFirstFetch={false}
                    onUpdate={handleUpdateItemInList}
                    onClick={
                      showRefreshPanel
                        ? () => handleToggleGstin(gst.gstin)
                        : setSelectedGst
                    }
                    thresholds={thresholds}
                  />
                </div>
              ))
            ) : (
              <div
                style={{
                  gridColumn: "1 / -1",
                  textAlign: "center",
                  padding: "3rem",
                  color: "var(--text-light)",
                }}
              >
                <p>No GST numbers found matching your criteria.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="gst-quick-edit-list">
            {paginatedNormalList.length > 0 ? (
              paginatedNormalList.map((gst, index) => (
                <div
                  key={gst.gstin}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  {showRefreshPanel && (
                    <input
                      type="checkbox"
                      checked={selectedGstins.has(gst.gstin)}
                      onChange={() => handleToggleGstin(gst.gstin)}
                      disabled={!!gst.apiError || isRefreshing}
                      title={gst.apiError ? "API error — select manually" : ""}
                      style={{
                        width: "15px",
                        height: "15px",
                        flexShrink: 0,
                        cursor: gst.apiError ? "not-allowed" : "pointer",
                        opacity: gst.apiError ? 0.4 : 1,
                      }}
                    />
                  )}
                  <div style={{ flex: 1 }}>
                    <GstQuickEditRow
                      index={(currentPage - 1) * itemsPerPage + index + 1}
                      gst={gst}
                      getScoreColor={(score) =>
                        getScoreColor(score, thresholds)
                      }
                      onUpdate={handleUpdateItemInList}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div
                className="card"
                style={{
                  textAlign: "center",
                  padding: "3rem",
                  color: "var(--text-light)",
                }}
              >
                <p>No GST numbers found matching your criteria.</p>
              </div>
            )}
          </div>
        )}

        {currentUser && totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "1rem", marginTop: "2rem", padding: "1rem" }}>
            <button 
              className="btn btn-secondary btn-sm"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}
            >
              <ChevronLeft size={16} /> Previous
            </button>
            <span style={{ fontSize: "0.9rem", color: "var(--text-light)" }}>
              Page <span style={{ fontWeight: "600", color: "var(--text-color)" }}>{currentPage}</span> of {totalPages}
            </span>
            <button 
              className="btn btn-secondary btn-sm"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {selectedGst && (
        <GstDetailsModal
          gst={selectedGst}
          onClose={() => setSelectedGst(null)}
          onUpdate={handleUpdateItemInList}
          onDelete={handleDeleteGstin}
          currentUser={currentUser}
          thresholds={thresholds}
        />
      )}

      {showFetchModal && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!isFetchingNew) {
              setShowFetchModal(false);
              setFetchError("");
              setExistingGstMatch(null);
            }
          }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "500px" }}
          >
            <div className="modal-header">
              <h2>Fetch New GST Details</h2>
              <button
                className="close-btn"
                onClick={() => {
                  if (!isFetchingNew) {
                    setShowFetchModal(false);
                    setFetchError("");
                    setExistingGstMatch(null);
                  }
                }}
              >
                <X size={24} />
              </button>
            </div>
            <div className="modal-body">
              {existingGstMatch && (
                <div
                  style={{
                    backgroundColor: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    borderRadius: "8px",
                    padding: "1rem",
                    marginBottom: "1.25rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      color: "#1e40af",
                      fontWeight: 700,
                      fontSize: "0.95rem",
                      marginBottom: "0.4rem",
                    }}
                  >
                    <AlertCircle size={20} color="#2563eb" style={{ flexShrink: 0 }} />
                    GST details already exist in our system!
                  </div>
                  <div style={{ fontSize: "0.86rem", color: "#334155", marginBottom: "0.85rem", lineHeight: "1.4" }}>
                    Company: <strong>{existingGstMatch.tradeName || existingGstMatch.legalName || "N/A"}</strong>
                    <br />
                    GSTIN: <strong>{existingGstMatch.gstin}</strong>
                    {existingGstMatch.grcScore !== null && existingGstMatch.grcScore !== undefined && (
                      <span> • GRC Score: <strong>{existingGstMatch.grcScore}</strong></span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{
                        padding: "0.45rem 1rem",
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.4rem",
                      }}
                      onClick={() => handleOpenExistingFromModal(existingGstMatch)}
                    >
                      <Eye size={16} /> Show Details
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: "0.45rem 0.8rem", fontSize: "0.85rem" }}
                      onClick={() => setExistingGstMatch(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {fetchError && (
                <div
                  style={{
                    color: "white",
                    backgroundColor: "var(--danger-color)",
                    padding: "0.75rem",
                    borderRadius: "4px",
                    marginBottom: "1rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    fontSize: "0.9rem",
                  }}
                >
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />{" "}
                  {fetchError}
                </div>
              )}
              <form onSubmit={handleFetchNewGst}>
                <div className="input-group" style={{ marginBottom: "1.5rem" }}>
                  <label
                    style={{
                      marginBottom: "0.5rem",
                      display: "block",
                      fontWeight: "500",
                    }}
                  >
                    Enter GSTIN (comma separated for multiple):
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 06ACUPK1294L2ZZ"
                    value={newGstInput}
                    onChange={(e) => handleGstInputChange(e.target.value)}
                    autoFocus
                  />
                  <small
                    style={{
                      color: "var(--text-light)",
                      display: "block",
                      marginTop: "0.5rem",
                    }}
                  >
                    Must be a valid 15-character GST number.
                  </small>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "0.5rem",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowFetchModal(false);
                      setFetchError("");
                      setExistingGstMatch(null);
                    }}
                    disabled={isFetchingNew}
                  >
                    Cancel
                  </button>
                  {existingGstMatch ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleOpenExistingFromModal(existingGstMatch)}
                      style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                    >
                      <Eye size={16} /> Show Existing Details
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={isFetchingNew || !newGstInput.trim()}
                    >
                      {isFetchingNew ? (
                        <span
                          className="spinner"
                          style={{ width: "16px", height: "16px" }}
                        ></span>
                      ) : (
                        "Fetch & Save"
                      )}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showNewVendors && (
        <NewVendorsModal
          onClose={() => setShowNewVendors(false)}
          onSelectGstin={(gstin) => {
            setShowNewVendors(false);
            const gst = gstList.find((g) => g.gstin === gstin);
            if (gst) setSelectedGst(gst);
          }}
          onOpenGstr7={(pan) => {
            setShowNewVendors(false);
            onOpenGstr7 && onOpenGstr7(pan);
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
