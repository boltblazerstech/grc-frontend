import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Table2, RefreshCw, Lock, Loader2, CheckCircle2, XCircle, Search, ArrowUp, ArrowDown, ArrowUpDown, CloudDownload, Copy, Check, Trash2, ShieldCheck } from "lucide-react";
import { apiClient } from "../api/apiClient";
import { getGstr7Display } from "../utils/gstr7Display";
import { matchesMsmeFilter, getMsmeDisplayMeta } from "../utils/msmeFilterHelper";
import { evaluateMsmeCyclePillar, formatGuardDate } from "../utils/directApiUpdateHelper";
import GstDetailsModal from "./GstDetailsModal";

const REFRESH_ICON_RESET_MS = 3000;

const DATE_TIME_OPTS = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
};

// Matches the "Last Updated" formatting used in the grid view (GstCard).
const formatGstLastUpdated = (value) => {
  if (!value) return "N/A";
  return new Date(value).toLocaleString("en-IN", DATE_TIME_OPTS).toLowerCase();
};

// Matches the GSTR-7 "Last Updated" formatting used in the grid view (GstCard).
const formatGstr7LastUpdated = (value) => {
  if (!value) return "N/A";
  return new Date(value).toLocaleString("en-GB", DATE_TIME_OPTS);
};

const SORT_FIELD_KEYS = {
  gstLastUpdated: "scoreCalculatedAt",
  gstr7LastUpdated: "gstr7LastUpdated",
};

const GSTR7_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "toBeUpdated", label: "To Be Updated" },
  { value: "notRegistered", label: "Not Registered" },
  { value: "registered", label: "Registered" },
  { value: "others", label: "Others" },
];

const MSME_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "updated", label: "Updated" },
  { value: "not_updated", label: "Not Updated" },
  { value: "registered", label: "Registered" },
];

// Buckets a company into one of the GSTR7 filter categories using the same
// text getGstr7Display renders in the "GSTR7 No" column.
const getGstr7Category = (c) => {
  const text = getGstr7Display(c).gstr7.text;
  if (text === "To Be Updated") return "toBeUpdated";
  if (text === "Not Registered" || text === "NA") return "notRegistered";
  if (text === "Registered") return "registered";
  return "others";
};

const MasterView = ({ currentUser }) => {
  const navigate = useNavigate();
  const isSuperAdmin = currentUser?.role === "super_admin";
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionBanner, setActionBanner] = useState(null); // { type: 'success' | 'error', message }
  const [refreshStatus, setRefreshStatus] = useState({}); // { [gstin]: 'loading' | 'success' | 'error' }
  const [gstr7RefreshStatus, setGstr7RefreshStatus] = useState({});
  const [msmeRefreshStatus, setMsmeRefreshStatus] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [gstr7Filter, setGstr7Filter] = useState("all");
  const [msmeFilter, setMsmeFilter] = useState("all");
  const [sortField, setSortField] = useState("gstLastUpdated"); // 'gstLastUpdated' | 'gstr7LastUpdated'
  const [sortDirection, setSortDirection] = useState("desc"); // 'asc' | 'desc'
  const [showRefreshPanel, setShowRefreshPanel] = useState(false);
  const [refreshMode, setRefreshMode] = useState("gst"); // 'gst' | 'gstr7'
  const [selectedGstins, setSelectedGstins] = useState(new Set());
  const [isBulkRefreshing, setIsBulkRefreshing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [bulkRefreshResult, setBulkRefreshResult] = useState(null);
  const [selectedGst, setSelectedGst] = useState(null);
  const [thresholds, setThresholds] = useState({});
  const [copiedValue, setCopiedValue] = useState(null);

  const handleCopy = (value) => {
    navigator.clipboard.writeText(value);
    setCopiedValue(value);
    setTimeout(() => setCopiedValue(null), 2000);
  };

  const fetchCompanies = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getDetails();
      setCompanies(data || []);
    } catch (err) {
      setError(err.message || "Failed to fetch companies.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCompanies();
    apiClient
      .getRuleConfig()
      .then((config) => {
        const configMap = {};
        config.forEach((item) => (configMap[item.configKey] = item.configValue));
        setThresholds(configMap);
      })
      .catch(() => {});
  }, [fetchCompanies]);

  const handleUpdateItemInList = (updatedItem) => {
    setCompanies((prev) =>
      prev.map((item) => (item.gstin === updatedItem.gstin ? updatedItem : item))
    );
    if (selectedGst && selectedGst.gstin === updatedItem.gstin) {
      const { _openModal, ...cleanItem } = updatedItem;
      setSelectedGst(cleanItem);
    }
  };

  const handleDeleteGstin = (deletedGstin) => {
    setCompanies((prev) => prev.filter((item) => item.gstin !== deletedGstin));
  };

  const sortedCompanies = useMemo(() => {
    const fieldKey = SORT_FIELD_KEYS[sortField];
    const dir = sortDirection === "asc" ? 1 : -1;
    return [...companies].sort((a, b) => {
      const aTime = a[fieldKey] ? new Date(a[fieldKey]).getTime() : -Infinity;
      const bTime = b[fieldKey] ? new Date(b[fieldKey]).getTime() : -Infinity;
      return (aTime - bTime) * dir;
    });
  }, [companies, sortField, sortDirection]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  };

  const isInvalidName = (s) => {
    if (!s) return true;
    const t = String(s).trim().toLowerCase();
    return t === "" || t === "na" || t === "n/a" || t === "null" || t === "none" || t === "-" || t === "undefined";
  };

  const getCompanyDisplayName = (c) => {
    if (!c) return "N/A";
    const trade = !isInvalidName(c.tradeName) ? c.tradeName.trim() : null;
    const legal = !isInvalidName(c.legalName) ? c.legalName.trim() : null;
    return trade || legal || c.gstin || "N/A";
  };

  const filteredCompanies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedCompanies.filter((c) => {
      if (gstr7Filter !== "all" && getGstr7Category(c) !== gstr7Filter) return false;
      if (msmeFilter !== "all" && !matchesMsmeFilter(c, msmeFilter)) return false;
      if (!q) return true;
      const pan = c.panNumber || (c.gstin ? c.gstin.substring(2, 12) : "");
      return (
        c.tradeName?.toLowerCase().includes(q) ||
        c.legalName?.toLowerCase().includes(q) ||
        c.gstin?.toLowerCase().includes(q) ||
        pan.toLowerCase().includes(q) ||
        c.gstdNo?.toLowerCase().includes(q) ||
        c.msme?.udyamNumber?.toLowerCase().includes(q) ||
        c.msme?.enterpriseType?.toLowerCase().includes(q)
      );
    });
  }, [sortedCompanies, searchTerm, gstr7Filter, msmeFilter]);

  const allSelectableGstins = useMemo(
    () =>
      filteredCompanies
        .filter((c) => (refreshMode === "gstr7" ? Boolean(c.gstin) : !c.apiError))
        .map((c) => c.gstin),
    [filteredCompanies, refreshMode]
  );
  const allSelected =
    allSelectableGstins.length > 0 &&
    allSelectableGstins.every((g) => selectedGstins.has(g));
  const someSelected = allSelectableGstins.some((g) => selectedGstins.has(g));

  const handleToggleGstin = (gstin) => {
    setSelectedGstins((prev) => {
      const next = new Set(prev);
      if (next.has(gstin)) next.delete(gstin);
      else next.add(gstin);
      return next;
    });
  };

  const handleSelectAll = (checked) => {
    setSelectedGstins(checked ? new Set(allSelectableGstins) : new Set());
  };

  const patchCompanyRow = (gstin, updater) => {
    const clean = (gstin || "").trim().toUpperCase();
    setCompanies((prev) =>
      prev.map((row) => ((row.gstin || "").trim().toUpperCase() === clean ? updater(row) : row))
    );
  };

  const triggerRowRefresh = async (gstin, setStatusMap, work, errorPrefix) => {
    setStatusMap((prev) => ({ ...prev, [gstin]: "loading" }));
    setActionBanner(null);
    try {
      await work();
      setStatusMap((prev) => ({ ...prev, [gstin]: "success" }));
    } catch (err) {
      setStatusMap((prev) => ({ ...prev, [gstin]: "error" }));
      setActionBanner({
        type: "error",
        message: `${errorPrefix} (${gstin}): ${err?.message || "Update failed"}`,
      });
    }
    setTimeout(() => {
      setStatusMap((prev) => {
        const next = { ...prev };
        delete next[gstin];
        return next;
      });
    }, REFRESH_ICON_RESET_MS);
  };

  const handleBulkRefresh = async () => {
    if (selectedGstins.size === 0) return;
    const targets = [...selectedGstins];
    setIsBulkRefreshing(true);
    setBulkRefreshResult(null);
    setActionBanner(null);
    try {
      if (refreshMode === "gstr7") {
        const actor = currentUser?.name || "Admin";
        const resultMap = {};
        let idx = 0;
        setBulkProgress({ done: 0, total: targets.length });
        const worker = async () => {
          while (idx < targets.length) {
            const cur = targets[idx++];
            try {
              const updated = await apiClient.refreshGstr7FromApi(cur, actor);
              patchCompanyRow(cur, (row) => ({ ...row, ...updated, gstin: row.gstin }));
              resultMap[cur] = updated?.gstdNo
                ? `Updated (${updated.gstdNo})`
                : updated?.tdsApplicable === false
                  ? "Marked Not Registered (NA)"
                  : "refreshed";
            } catch (err) {
              resultMap[cur] = `Error: ${err?.message || "GSTR-7 refresh failed"}`;
            } finally {
              setBulkProgress((prev) => ({ ...prev, done: prev.done + 1 }));
            }
          }
        };
        const concurrency = Math.min(3, targets.length);
        await Promise.all(Array.from({ length: concurrency }, () => worker()));
        setBulkRefreshResult(resultMap);
        setSelectedGstins(new Set());
        await fetchCompanies(true);
      } else {
        const result = await apiClient.refreshGstFromApi(targets, currentUser?.name);
        setBulkRefreshResult(result);
        setSelectedGstins(new Set());
        await fetchCompanies(true);
      }
    } catch (err) {
      setBulkRefreshResult({ error: err.message || "Refresh failed" });
    } finally {
      setIsBulkRefreshing(false);
    }
  };

  const handleRefresh = (gstin) =>
    triggerRowRefresh(
      gstin,
      setRefreshStatus,
      async () => {
        await apiClient.refreshGstFromApi([gstin], currentUser?.name);
        await fetchCompanies(true);
      },
      "GST refresh failed"
    );

  const handleRefreshGstr7 = (gstin) =>
    triggerRowRefresh(
      gstin,
      setGstr7RefreshStatus,
      async () => {
        const updated = await apiClient.refreshGstr7FromApi(gstin, currentUser?.name || "Admin");
        patchCompanyRow(gstin, (row) => ({ ...row, ...updated, gstin: row.gstin }));
        await fetchCompanies(true);
      },
      "GSTR-7 update failed"
    );

  const handleRefreshMsme = (gstin, forceRefresh) =>
    triggerRowRefresh(
      gstin,
      setMsmeRefreshStatus,
      async () => {
        const res = await apiClient.refreshMsmeByGstin(gstin, forceRefresh);
        if (res?.source === "BLOCKED_LIMIT" || res?.source === "API_ERROR") {
          throw new Error(res.message || "MSME lookup failed");
        }
        patchCompanyRow(gstin, (row) => ({ ...row, msme: res }));
      },
      "MSME lookup failed"
    );

  const getRefreshButtonAppearance = (status, idleTitle) => {
    if (status === "loading") {
      return {
        icon: <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />,
        color: "#2563eb",
        title: "Updating...",
      };
    }
    if (status === "success") {
      return {
        icon: <CheckCircle2 size={14} />,
        color: "var(--success-color)",
        title: "Updated successfully",
      };
    }
    if (status === "error") {
      return {
        icon: <XCircle size={14} />,
        color: "#dc2626",
        title: "Update failed",
      };
    }
    return {
      icon: <RefreshCw size={14} />,
      color: "var(--text-light)",
      title: idleTitle,
    };
  };

  const handleTrash = async (gstin) => {
    if (window.confirm(`Are you sure you want to move GSTIN ${gstin} to trash?`)) {
      try {
        await apiClient.trashGstin(gstin);
        await fetchCompanies(true);
      } catch (err) {
        alert(err.message || 'Failed to move to trash');
      }
    }
  };

  return (
    <div style={{ padding: "1.5rem" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          marginBottom: "1.5rem",
        }}
      >
        <button
          className="btn btn-secondary"
          onClick={() => navigate("/")}
          style={{ display: "flex", alignItems: "center", gap: "6px" }}
        >
          <ArrowLeft size={16} /> Back
        </button>
        <h2
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            margin: 0,
          }}
        >
          <Table2 size={20} /> Master View
        </h2>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: "1rem" }}>
          {error}
        </div>
      )}

      {actionBanner && (
        <div
          className={`alert ${actionBanner.type === "error" ? "alert-danger" : "alert-success"}`}
          style={{ marginBottom: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}
        >
          <span>{actionBanner.message}</span>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setActionBanner(null)}
            style={{ border: "none", background: "transparent", color: "inherit", fontWeight: 700, cursor: "pointer" }}
          >
            ✕
          </button>
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "0.75rem",
          marginBottom: "1rem",
        }}
      >
        <div className="search-bar" style={{ flex: "1 1 220px", minWidth: 0, maxWidth: "360px", width: "100%" }}>
          <div style={{ position: "relative", width: "100%" }}>
            <Search
              size={18}
              style={{
                position: "absolute",
                left: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-light)",
              }}
            />
            <input
              type="text"
              className="form-control"
              placeholder="Search by name, GSTN, PAN, GSTR7 or Udyam..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: "2.5rem" }}
            />
          </div>
        </div>

        {isSuperAdmin && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              className="btn btn-secondary"
              onClick={() => {
                if (showRefreshPanel && refreshMode === "gst") {
                  setShowRefreshPanel(false);
                } else {
                  setRefreshMode("gst");
                  setSelectedGstins(new Set());
                  setBulkRefreshResult(null);
                  setShowRefreshPanel(true);
                }
              }}
              style={{
                whiteSpace: "nowrap",
                borderColor: showRefreshPanel && refreshMode === "gst" ? "#2563eb" : "#3b82f6",
                color: "#1d4ed8",
                background: showRefreshPanel && refreshMode === "gst" ? "#dbeafe" : "",
              }}
            >
              <CloudDownload size={16} />{" "}
              {showRefreshPanel && refreshMode === "gst" ? "Cancel GST Refresh" : "Refresh from API"}
            </button>

            <button
              className="btn btn-secondary"
              onClick={() => {
                if (showRefreshPanel && refreshMode === "gstr7") {
                  setShowRefreshPanel(false);
                } else {
                  setRefreshMode("gstr7");
                  setSelectedGstins(new Set());
                  setBulkRefreshResult(null);
                  setShowRefreshPanel(true);
                }
              }}
              style={{
                whiteSpace: "nowrap",
                borderColor: showRefreshPanel && refreshMode === "gstr7" ? "#7c3aed" : "#a78bfa",
                color: "#6d28d9",
                background: showRefreshPanel && refreshMode === "gstr7" ? "#ede9fe" : "#f5f3ff",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <ShieldCheck size={16} />{" "}
              {showRefreshPanel && refreshMode === "gstr7" ? "Cancel GSTR7 Update" : "Update GSTR7 from API"}
            </button>
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "0.75rem 1.25rem",
          marginBottom: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748b", letterSpacing: "0.5px" }}>
            GSTR7
          </span>
          <div className="view-toggle" style={{ width: "fit-content", maxWidth: "100%", flexWrap: "wrap" }}>
            {GSTR7_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`view-toggle-btn ${gstr7Filter === opt.value ? "active" : ""}`}
                onClick={() => setGstr7Filter(opt.value)}
                style={{ padding: "0.45rem 0.75rem", flex: "0 1 auto" }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748b", letterSpacing: "0.5px" }}>
            MSME
          </span>
          <div className="view-toggle" style={{ width: "fit-content", maxWidth: "100%", flexWrap: "wrap" }}>
            {MSME_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`view-toggle-btn ${msmeFilter === opt.value ? "active" : ""}`}
                onClick={() => setMsmeFilter(opt.value)}
                style={{ padding: "0.45rem 0.75rem", flex: "0 1 auto" }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {(gstr7Filter !== "all" || msmeFilter !== "all" || searchTerm.trim()) && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "#475569",
                background: "#e2e8f0",
                padding: "0.2rem 0.6rem",
                borderRadius: "999px",
              }}
            >
              {filteredCompanies.length} found
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setGstr7Filter("all");
                setMsmeFilter("all");
              }}
              style={{
                fontSize: "0.74rem",
                fontWeight: 600,
                color: "#ef4444",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "6px",
                padding: "0.22rem 0.55rem",
                cursor: "pointer",
              }}
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {showRefreshPanel && isSuperAdmin && (
        <div
          style={{
            marginBottom: "1rem",
            padding: "0.6rem 1rem",
            border: `1px solid ${refreshMode === "gstr7" ? "#c4b5fd" : "#93c5fd"}`,
            background: refreshMode === "gstr7" ? "#f5f3ff" : "#eff6ff",
            borderRadius: "8px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "1rem",
          }}
        >
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              cursor: "pointer",
              fontWeight: 600,
              color: refreshMode === "gstr7" ? "#5b21b6" : "#1e40af",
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
              disabled={isBulkRefreshing}
              style={{ width: "16px", height: "16px", cursor: "pointer" }}
            />
            {refreshMode === "gstr7" ? "Select All Filtered" : "Select All Non-Error"}
            <span style={{ fontWeight: 400, color: refreshMode === "gstr7" ? "#7c3aed" : "#3b82f6" }}>
              ({allSelectableGstins.length})
            </span>
          </label>

          <span style={{ color: refreshMode === "gstr7" ? "#5b21b6" : "#1e40af", fontSize: "0.85rem" }}>
            <strong>{selectedGstins.size}</strong> selected
          </span>

          <button
            className="btn btn-primary"
            onClick={handleBulkRefresh}
            disabled={isBulkRefreshing || selectedGstins.size === 0}
            style={{
              background: refreshMode === "gstr7" ? "#7c3aed" : "#2563eb",
              borderColor: refreshMode === "gstr7" ? "#7c3aed" : "#2563eb",
              padding: "0.35rem 0.9rem",
              fontSize: "0.85rem",
            }}
          >
            {isBulkRefreshing ? (
              <>
                <span className="spinner" style={{ width: "13px", height: "13px" }} />{" "}
                {refreshMode === "gstr7"
                  ? `Updating GSTR7 (${bulkProgress.done}/${bulkProgress.total})...`
                  : "Refreshing..."}
              </>
            ) : (
              <>
                {refreshMode === "gstr7" ? <ShieldCheck size={14} /> : <CloudDownload size={14} />}{" "}
                {refreshMode === "gstr7" ? "Update GSTR7 " : "Refresh "}
                {selectedGstins.size > 0 ? `${selectedGstins.size} Selected` : ""}
              </>
            )}
          </button>

          <span style={{ fontSize: "0.75rem", color: refreshMode === "gstr7" ? "#7c3aed" : "#3b82f6", fontStyle: "italic" }}>
            {refreshMode === "gstr7"
              ? "Check rows below to fetch/update GSTR-7 via RPACPC API (bv012/bv010)"
              : "Check rows below to select · Error GSTINs are disabled"}
          </span>

          {bulkRefreshResult && (
            <div
              style={{
                width: "100%",
                marginTop: "0.25rem",
                maxHeight: "180px",
                overflowY: "auto",
                fontSize: "0.8rem",
              }}
            >
              {bulkRefreshResult.error ? (
                <span style={{ color: "#dc2626" }}>{bulkRefreshResult.error}</span>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: refreshMode === "gstr7" ? "#ede9fe" : "#dbeafe" }}>
                      <th style={{ padding: "0.25rem 0.5rem", textAlign: "left" }}>GSTIN</th>
                      <th style={{ padding: "0.25rem 0.5rem", textAlign: "left" }}>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(bulkRefreshResult).map(([gstin, result]) => {
                      const isOk = result === "refreshed" || String(result).startsWith("Updated") || String(result).startsWith("Marked");
                      return (
                        <tr key={gstin} style={{ borderBottom: "1px solid #bfdbfe" }}>
                          <td style={{ padding: "0.2rem 0.5rem", fontFamily: "monospace" }}>
                            {gstin}
                          </td>
                          <td
                            style={{
                              padding: "0.2rem 0.5rem",
                              color: isOk ? "#16a34a" : "#dc2626",
                            }}
                          >
                            {result}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div
          style={{ display: "flex", justifyContent: "center", padding: "3rem" }}
        >
          <div className="spinner"></div>
        </div>
      ) : (
        <div
          className="gst-table-wrapper card"
          style={{ padding: 0, overflowX: "auto" }}
        >
          <table className="gst-table" style={{ minWidth: "1040px" }}>
            <thead>
              <tr>
                {showRefreshPanel && (
                  <th style={{ width: "36px", textAlign: "center" }}></th>
                )}
                <th>S.No</th>
                <th>Company Name</th>
                <th>GSTN</th>
                <th>PAN</th>
                <th>GSTR7 No</th>
                <th>MSME Status</th>
                <th
                  onClick={() => handleSort("gstLastUpdated")}
                  style={{ cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}
                  title="Sort by GST last updated"
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    GST Last Updated
                    {sortField === "gstLastUpdated" ? (
                      sortDirection === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                    ) : (
                      <ArrowUpDown size={13} style={{ opacity: 0.4 }} />
                    )}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("gstr7LastUpdated")}
                  style={{ cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}
                  title="Sort by GSTR7 last updated"
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    GSTR7 Last Updated
                    {sortField === "gstr7LastUpdated" ? (
                      sortDirection === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                    ) : (
                      <ArrowUpDown size={13} style={{ opacity: 0.4 }} />
                    )}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCompanies.length === 0 ? (
                <tr>
                  <td colSpan={showRefreshPanel ? 9 : 8} style={{ textAlign: "center", padding: "2rem" }}>
                    {searchTerm ? "No matching companies found." : "No companies found."}
                  </td>
                </tr>
              ) : (
                filteredCompanies.map((c, index) => {
                  const pan = c.panNumber || (c.gstin ? c.gstin.substring(2, 12) : "N/A");
                  const status = refreshStatus[c.gstin];
                  const gstr7RowStatus = gstr7RefreshStatus[c.gstin];
                  const msmeRowStatus = msmeRefreshStatus[c.gstin];
                  const gstr7 = getGstr7Display(c).gstr7;
                  const gstr7HasValue = getGstr7Category(c) === "others";
                  const msmeMeta = getMsmeDisplayMeta(c);

                  const msmeLastFetchedAt = c.msme?.lastFetchedAt || null;
                  const msmeCycle = evaluateMsmeCyclePillar(msmeLastFetchedAt);
                  const isMsmeLockedUntilApril =
                    msmeMeta.category !== "not_updated" && Boolean(msmeLastFetchedAt) && !msmeCycle.due;
                  const msmeNextUnlockLabel =
                    isMsmeLockedUntilApril && msmeCycle.nextEligibleDate
                      ? formatGuardDate(msmeCycle.nextEligibleDate)
                      : "";

                  const gstRefreshUi = getRefreshButtonAppearance(status, "Refresh GST from API");
                  const gstr7RefreshUi = getRefreshButtonAppearance(gstr7RowStatus, "Update GSTR-7 via RPACPC API");
                  const msmeRefreshUi = getRefreshButtonAppearance(
                    msmeRowStatus,
                    isMsmeLockedUntilApril
                      ? `Locked — Next enabled on ${msmeNextUnlockLabel} (Annual 1st April cycle)`
                      : msmeMeta.category === "not_updated"
                        ? "Check MSME status from API"
                        : "Refresh MSME status from API"
                  );

                  const isRowCheckboxDisabled =
                    refreshMode === "gstr7" ? isBulkRefreshing : (!!c.apiError || isBulkRefreshing);

                  return (
                    <tr
                      key={c.gstin}
                      className="gst-table-row"
                      style={
                        showRefreshPanel && selectedGstins.has(c.gstin)
                          ? { background: refreshMode === "gstr7" ? "#f5f3ff" : "#eff6ff" }
                          : {}
                      }
                    >
                      {showRefreshPanel && (
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={selectedGstins.has(c.gstin)}
                            onChange={() => handleToggleGstin(c.gstin)}
                            disabled={isRowCheckboxDisabled}
                            title={refreshMode === "gst" && c.apiError ? "API error — select manually" : ""}
                            style={{
                              width: "15px",
                              height: "15px",
                              cursor: isRowCheckboxDisabled ? "not-allowed" : "pointer",
                              opacity: isRowCheckboxDisabled ? 0.4 : 1,
                            }}
                          />
                        </td>
                      )}
                      <td className="row-num">{index + 1}</td>
                      <td>{getCompanyDisplayName(c)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                          }}
                        >
                          <span
                            onClick={() => setSelectedGst(c)}
                            style={{ cursor: "pointer", textDecoration: "underline" }}
                            title="View GSTN details"
                          >
                            {c.gstin}
                          </span>
                          <button
                            className="ghost-btn"
                            onClick={() => handleCopy(c.gstin)}
                            title="Copy GSTIN"
                            style={{
                              padding: "0.2rem",
                              border: "none",
                              background: "transparent",
                              color:
                                copiedValue === c.gstin
                                  ? "var(--success-color)"
                                  : "var(--text-light)",
                              display: "inline-flex",
                            }}
                          >
                            {copiedValue === c.gstin ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                          <button
                            className="ghost-btn"
                            onClick={() => handleRefresh(c.gstin)}
                            disabled={!!status}
                            title={gstRefreshUi.title}
                            style={{
                              padding: "0.2rem",
                              border: "none",
                              background: "transparent",
                              color: gstRefreshUi.color,
                              display: "inline-flex",
                            }}
                          >
                            {gstRefreshUi.icon}
                          </button>
                          {isSuperAdmin && (
                            <button
                              className="ghost-btn"
                              onClick={() => handleTrash(c.gstin)}
                              title="Move to Trash"
                              style={{
                                padding: "0.2rem",
                                border: "none",
                                background: "transparent",
                                color: "#ef4444",
                                display: "inline-flex",
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <span>{pan}</span>
                          <button
                            className="ghost-btn"
                            onClick={() => handleCopy(pan)}
                            title="Copy PAN"
                            style={{
                              padding: "0.2rem",
                              border: "none",
                              background: "transparent",
                              color: copiedValue === pan ? "var(--success-color)" : "var(--text-light)",
                              display: "inline-flex",
                            }}
                          >
                            {copiedValue === pan ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </div>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <span
                            onClick={() =>
                              navigate(
                                gstr7HasValue
                                  ? `/grc/gstr7/${c.gstin}?import=1`
                                  : `/grc/gstr7/${c.gstin}`
                              )
                            }
                            style={{
                              display: "inline-block",
                              padding: "0.15rem 0.5rem",
                              borderRadius: "4px",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                              background: gstr7.bg,
                              color: gstr7.color,
                              border: `1px solid ${gstr7.border}`,
                            }}
                            title="Click to open manual GSTR-7 entry"
                          >
                            {gstr7.text}
                          </span>
                          {gstr7HasValue && (
                            <button
                              className="ghost-btn"
                              onClick={() => handleCopy(gstr7.text)}
                              title="Copy GSTR7 No"
                              style={{
                                padding: "0.2rem",
                                border: "none",
                                background: "transparent",
                                color:
                                  copiedValue === gstr7.text
                                    ? "var(--success-color)"
                                    : "var(--text-light)",
                                display: "inline-flex",
                              }}
                            >
                              {copiedValue === gstr7.text ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => handleRefreshGstr7(c.gstin)}
                              disabled={!!gstr7RowStatus}
                              title={gstr7RefreshUi.title}
                              style={{
                                padding: "0.2rem",
                                border: "none",
                                background: "transparent",
                                color: gstr7RowStatus ? gstr7RefreshUi.color : "#6d28d9",
                                display: "inline-flex",
                                cursor: gstr7RowStatus ? "wait" : "pointer",
                              }}
                            >
                              {gstr7RefreshUi.icon}
                            </button>
                          )}
                        </div>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <span
                            title={
                              msmeMeta.udyamNumber
                                ? `Udyam: ${msmeMeta.udyamNumber}${msmeMeta.enterpriseType ? ` • Category: ${msmeMeta.enterpriseType}` : ""}`
                                : `MSME Status: ${msmeMeta.text}`
                            }
                            style={{
                              display: "inline-block",
                              padding: "0.15rem 0.5rem",
                              borderRadius: "4px",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              background: msmeMeta.bg,
                              color: msmeMeta.color,
                              border: `1px solid ${msmeMeta.border}`,
                            }}
                          >
                            {msmeMeta.text}
                          </span>
                          {msmeMeta.enterpriseType && (
                            <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#475569" }}>
                              {msmeMeta.enterpriseType}
                            </span>
                          )}
                          {isSuperAdmin && (
                            <span
                              className={`lock-tooltip-wrap ${isMsmeLockedUntilApril ? "is-locked" : ""}`}
                              title={msmeRefreshUi.title}
                            >
                              <button
                                type="button"
                                className="ghost-btn"
                                onClick={() => {
                                  if (!isMsmeLockedUntilApril) {
                                    handleRefreshMsme(c.gstin, msmeMeta.category !== "not_updated");
                                  }
                                }}
                                disabled={!!msmeRowStatus || isMsmeLockedUntilApril}
                                title={msmeRefreshUi.title}
                                style={{
                                  padding: "0.2rem",
                                  border: "none",
                                  background: "transparent",
                                  color: isMsmeLockedUntilApril ? "#64748b" : msmeRefreshUi.color,
                                  opacity: isMsmeLockedUntilApril ? 0.72 : 1,
                                  display: "inline-flex",
                                  cursor: isMsmeLockedUntilApril ? "not-allowed" : msmeRowStatus ? "wait" : "pointer",
                                }}
                              >
                                {isMsmeLockedUntilApril && !msmeRowStatus ? <Lock size={13} /> : msmeRefreshUi.icon}
                              </button>
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{formatGstLastUpdated(c.scoreCalculatedAt)}</td>
                      <td>{formatGstr7LastUpdated(c.gstr7LastUpdated)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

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
    </div>
  );
};

export default MasterView;
