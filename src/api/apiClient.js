const _BACKEND = (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
    ? 'http://localhost:8080'
    : 'https://grc-backend-135177300761.asia-south1.run.app';
const API_BASE_URL = `${_BACKEND}/api/grc`;
const API_USER_URL = `${_BACKEND}/api/users`;
const API_CLIENTS_URL = `${_BACKEND}/api/admin/clients`;
const API_INVOICE_URL = `${_BACKEND}/api/admin/invoices`;
const API_HITS_URL = `${_BACKEND}/api/admin/api-hits`;

let _cachedDetails = null;
let _detailsInFlight = null;

export function clearDetailsCache() {
    _cachedDetails = null;
}

// ── Client Logo Removal Persistence Helpers ─────────────────────────────
export function getRemovedLogos() {
    try {
        const raw = localStorage.getItem('grc_removed_client_logos');
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

export function markLogoRemoved(gstin) {
    if (!gstin) return;
    const clean = gstin.trim().toUpperCase();
    try {
        const current = getRemovedLogos();
        if (!current.includes(clean)) {
            localStorage.setItem('grc_removed_client_logos', JSON.stringify([...current, clean]));
        }
    } catch (e) {
        console.warn('Could not save removed logo GSTIN to localStorage:', e);
    }
}

export function unmarkLogoRemoved(gstin) {
    if (!gstin) return;
    const clean = gstin.trim().toUpperCase();
    try {
        const current = getRemovedLogos();
        localStorage.setItem('grc_removed_client_logos', JSON.stringify(current.filter(g => g !== clean)));
    } catch (e) {
        console.warn('Could not unmark removed logo GSTIN from localStorage:', e);
    }
}

export function isLogoRemoved(gstin) {
    if (!gstin) return false;
    const clean = gstin.trim().toUpperCase();
    return getRemovedLogos().includes(clean);
}

export const apiClient = {
    clearCache() {
        _cachedDetails = null;
    },

    getCachedDetailsSync() {
        return Array.isArray(_cachedDetails) && _cachedDetails.length > 0 ? _cachedDetails : null;
    },

    async getDetails(force = false) {
        if (!force && _cachedDetails && Array.isArray(_cachedDetails) && _cachedDetails.length > 0) {
            return _cachedDetails;
        }
        if (_detailsInFlight) {
            return _detailsInFlight;
        }
        const cacheBuster = force ? `?_t=${Date.now()}` : '';
        _detailsInFlight = fetch(`${API_BASE_URL}/details${cacheBuster}`, {
            headers: force ? {
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0'
            } : undefined
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Failed to fetch details');
                const data = await response.json();
                _cachedDetails = data;
                return data;
            })
            .finally(() => {
                _detailsInFlight = null;
            });
        return _detailsInFlight;
    },

    async getDetailByGstin(gstin) {
        const response = await fetch(`${API_BASE_URL}/details/${gstin}`);
        if (!response.ok) throw new Error('Failed to fetch detail for GSTIN');
        return response.json();
    },

    async calculateScore(gstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/calculate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gstin })
        });
        if (!response.ok) throw new Error('Failed to calculate score');
        _cachedDetails = null;
        return response.json();
    },

    async recalculateDetail(gstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/recalculate/${gstin}`, {
            method: 'POST'
        });
        if (!response.ok) throw new Error('Failed to recalculate score');
        _cachedDetails = null;
        return response.json();
    },

    async recalculateAll() {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/recalculate-all`, {
            method: 'POST'
        });
        if (!response.ok) throw new Error('Failed to recalculate all scores');
        _cachedDetails = null;
        return response.text();
    },

    async updateDetails(gstin, data) {
        _cachedDetails = null;
        const savedUser = localStorage.getItem('grc_user');
        const userName = savedUser ? JSON.parse(savedUser).name : 'Unknown';

        const response = await fetch(`${API_BASE_URL}/details/${gstin}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...data, updatedBy: userName })
        });
        if (!response.ok) throw new Error('Failed to update details');
        _cachedDetails = null;
        return response.json();
    },

    async overrideScore(gstin, newScore) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/score/${gstin}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ newScore })
        });
        if (!response.ok) throw new Error('Failed to override score');
        _cachedDetails = null;
        return response.json();
    },

    async fetchGstDetails(gstins) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/fetch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gstins })
        });
        if (!response.ok) throw new Error('Failed to fetch new GST details');
        _cachedDetails = null;
        return response.text();
    },

    async deleteGstDetail(gstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/details/${gstin}`, {
            method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to delete GST detail');
        _cachedDetails = null;
        return response.text();
    },

    async cleanupGarbageRecords() {
        const response = await fetch(`${API_BASE_URL}/cleanup-garbage`, {
            method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to cleanup garbage records');
        return response.text();
    },

    // User Management
    async loginUser(identifier, password) {
        const response = await fetch(`${API_USER_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password })
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Login failed');
        }
        return response.json();
    },

    async getUserById(userId) {
        const response = await fetch(`${API_USER_URL}/${userId}`);
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to fetch user');
        }
        return response.json();
    },

    async getUsers() {
        const response = await fetch(API_USER_URL);
        if (!response.ok) throw new Error('Failed to fetch users');
        return response.json();
    },

    async createUser(request, creatorRole) {
        const response = await fetch(`${API_USER_URL}/create`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Role': creatorRole
            },
            body: JSON.stringify(request)
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to create user');
        }
        return response.json();
    },

    async changePassword(userId, currentPassword, newPassword) {
        const response = await fetch(`${API_USER_URL}/${userId}/password`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword, newPassword })
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to change password');
        }
        return response.text();
    },

    async updateUser(userId, request, creatorRole) {
        const response = await fetch(`${API_USER_URL}/${userId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Role': creatorRole
            },
            body: JSON.stringify(request)
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to update user');
        }
        return response.json();
    },

    async deleteUser(userId, creatorRole) {
        const response = await fetch(`${API_USER_URL}/${userId}`, {
            method: 'DELETE',
            headers: {
                'Role': creatorRole
            }
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to delete user');
        }
        return response.text();
    },

    async getRuleConfig() {
        const response = await fetch(`${API_BASE_URL}/rule-config`);
        if (!response.ok) throw new Error('Failed to fetch rule config');
        return response.json();
    },

    async updateRuleConfig(payload) {
        const response = await fetch(`${API_BASE_URL}/rule-config`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error('Failed to update rule config');
        return response.json();
    },

    async getGstDetailsAdmin(gstin) {
        const response = await fetch(`${API_BASE_URL}/details/${gstin}/admin`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch admin detail for GSTIN');
        return response.json();
    },

    async refreshGstFromApi(gstins = [], updatedBy = null) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/admin/refresh`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Role': 'super_admin'
            },
            body: JSON.stringify({ gstins, updatedBy })
        });
        if (!response.ok) {
            const err = await response.text();
            throw new Error(err || 'Failed to refresh GST data from API');
        }
        _cachedDetails = null;
        return response.json();
    },

    async refreshSingleGstin(gstin, updatedBy = null) {
        _cachedDetails = null;
        const qs = updatedBy ? `?updatedBy=${encodeURIComponent(updatedBy)}` : '';
        const response = await fetch(`${API_BASE_URL}/gstin/${encodeURIComponent(gstin)}/refresh${qs}`, {
            method: 'POST'
        });
        if (!response.ok) {
            let errMsg = `Failed to refresh GST details for ${gstin}`;
            try {
                const data = await response.json();
                if (data?.message) errMsg = data.message;
                else if (data?.error) errMsg = data.error;
            } catch {
                const text = await response.text().catch(() => '');
                if (text) errMsg = text;
            }
            throw new Error(errMsg);
        }
        _cachedDetails = null;
        return response.json();
    },

    async directApiUpdateVendor(gstin, updatedBy = null) {
        _cachedDetails = null;
        const qs = updatedBy ? `?updatedBy=${encodeURIComponent(updatedBy)}` : '';
        const response = await fetch(`${API_BASE_URL}/admin/direct-update/${encodeURIComponent(gstin)}${qs}`, {
            method: 'POST',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) {
            let errMsg = `Failed direct API update for ${gstin}`;
            try {
                const data = await response.json();
                if (data?.message) errMsg = data.message;
                else if (data?.error) errMsg = data.error;
            } catch {
                const text = await response.text().catch(() => '');
                if (text) errMsg = text;
            }
            throw new Error(errMsg);
        }
        return response.json();
    },

    // ── GSTR-7 Management Endpoints ──────────────────────────────────────────

    async getPanGstr7Data() {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/pans`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch PAN GSTR-7 data');
        return response.json();
    },

    async assignCategoryToPan(pan, categoryId) {
        const savedUser = localStorage.getItem('grc_user');
        const userName = savedUser ? JSON.parse(savedUser).name : 'Unknown';

        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Role': 'super_admin'
            },
            body: JSON.stringify({ pan, categoryId, updatedBy: userName })
        });
        if (!response.ok) throw new Error('Failed to assign category');
        return response.json();
    },

    async setTdsApplicable(pan, isApplicable) {
        const savedUser = localStorage.getItem('grc_user');
        const userName = savedUser ? JSON.parse(savedUser).name : 'Unknown';

        const response = await fetch(`${API_BASE_URL}/admin/gstr7/tds/${pan}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Role': 'super_admin'
            },
            body: JSON.stringify({ isApplicable, updatedBy: userName })
        });
        if (!response.ok) {
            let msg = 'Failed to set TDS status';
            try { const b = await response.json(); msg = b.details || b.message || msg; } catch {}
            throw new Error(msg);
        }
        return response.json();
    },

    async markUnmarkGstd(gstin, gstdNo) {
        const queryParam = gstdNo ? `?gstdNo=${encodeURIComponent(gstdNo)}` : '';
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/gstd/${gstin}${queryParam}`, {
            method: 'PUT',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to mark/unmark TDS no');
        return response.json();
    },

    async updateGstr7Status(gstin, status, delayCount, missedCount) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/status/${gstin}`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json', 
                'Role': 'super_admin'
            },
            body: JSON.stringify({ status, delayCount, missedCount })
        });
        if (!response.ok) throw new Error('Failed to update GSTR-7 status');
        return response.json();
    },

    async syncGstr7Filing(gstin) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/sync/${gstin}`, {
            method: 'POST',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) {
            const errText = await response.text();
            throw new Error(errText || 'Failed to auto-fetch GSTR-7');
        }
        return response.json();
    },

    async refreshGstr7FromApi(gstin, updatedBy) {
        const qs = updatedBy ? `?updatedBy=${encodeURIComponent(updatedBy)}` : '';
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/refresh/${gstin}${qs}`, {
            method: 'POST',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) {
            let errMsg = 'Failed to refresh GSTR-7 compliance from API';
            try {
                const errData = await response.json();
                if (errData?.message) errMsg = errData.message;
            } catch {
                const text = await response.text();
                if (text) errMsg = text;
            }
            throw new Error(errMsg);
        }
        clearDetailsCache();
        return response.json();
    },

    // HSN Categories
    async getHsnCategories() {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn-categories`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch HSN categories');
        return response.json();
    },

    async addHsnCategory(name, description) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn-categories`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Role': 'super_admin' },
            body: JSON.stringify({ name, description })
        });
        if (!response.ok) throw new Error('Failed to add HSN category');
        return response.json();
    },

    async deleteHsnCategory(id) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn-categories/${id}`, {
            method: 'DELETE',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to delete HSN category');
    },

    async addCodeToCategory(categoryId, hsnCode, description) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn-categories/${categoryId}/codes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Role': 'super_admin' },
            body: JSON.stringify({ hsnCode, description })
        });
        if (!response.ok) throw new Error('Failed to add HSN code');
        return response.json();
    },

    async removeCodeFromCategory(categoryId, hsnCode) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/hsn-categories/${categoryId}/codes/${hsnCode}`, {
            method: 'DELETE',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to remove HSN code');
    },

    // GSTR-7 Filing History (AI-powered)
    async parseGstr7Filing(gstin, tableText) {
        const savedUser = localStorage.getItem('grc_user');
        const userRole = savedUser ? JSON.parse(savedUser).role : 'user';
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/parse-filing`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Role': userRole },
            body: JSON.stringify({ gstin, tableText })
        });
        if (!response.ok) {
            const msg = await response.text();
            throw new Error(msg || 'AI parsing failed');
        }
        return response.json();
    },

    async parseAndSaveGstr7FilingAsync(gstin, tableText) {
        const savedUser = localStorage.getItem('grc_user');
        const userRole = savedUser ? JSON.parse(savedUser).role : 'user';
        const userName = savedUser ? JSON.parse(savedUser).name : 'Unknown';

        const response = await fetch(`${API_BASE_URL}/admin/gstr7/parse-save-async`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json', 
                'Role': userRole,
                'Username': userName
            },
            body: JSON.stringify({ gstin, tableText })
        });
        if (!response.ok) {
            const msg = await response.text();
            throw new Error(msg || 'Failed to start async parsing');
        }
        return response.json();
    },

    async saveGstr7Filing(gstin, records) {
        const savedUser = localStorage.getItem('grc_user');
        const userRole = savedUser ? JSON.parse(savedUser).role : 'user';
        const userName = savedUser ? JSON.parse(savedUser).name : 'Unknown';

        const response = await fetch(`${API_BASE_URL}/admin/gstr7/save-filing`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json', 
                'Role': userRole,
                'Username': userName
            },
            body: JSON.stringify({ gstin, records })
        });
        if (!response.ok) {
            const msg = await response.text();
            throw new Error(msg || 'Failed to save filing data');
        }
        return response.json();
    },

    async getGstr7FilingDetails(gstin) {
        const savedUser = localStorage.getItem('grc_user');
        const userRole = savedUser ? JSON.parse(savedUser).role : 'user';
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/filing-details/${gstin}`, {
            headers: { 'Role': userRole }
        });
        if (!response.ok) throw new Error('Failed to fetch filing details');
        return response.json();
    },

    async getAllGstr7FilingDetails() {
        const savedUser = localStorage.getItem('grc_user');
        const userRole = savedUser ? JSON.parse(savedUser).role : 'user';
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/filing-details-all`, {
            headers: { 'Role': userRole }
        });
        if (!response.ok) throw new Error('Failed to fetch all filing details');
        return response.json();
    },

    async getPendingReviews() {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/reviews`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch pending reviews');
        return response.json();
    },

    async getReviewsForGstin(gstin) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/reviews`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) return [];
        const all = await response.json();
        return all.filter(r => r.gstin === gstin);
    },

    async approveReview(id, records) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/reviews/${id}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Role': 'super_admin' },
            body: JSON.stringify({ records })
        });
        if (!response.ok) throw new Error('Failed to approve review');
    },

    async rejectReview(id) {
        const response = await fetch(`${API_BASE_URL}/admin/gstr7/reviews/${id}/reject`, {
            method: 'DELETE',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to reject review');
    },

    async getNewVendors(limit = 50) {
        const response = await fetch(`${API_BASE_URL}/admin/new-vendors?limit=${limit}`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch new vendors');
        return response.json();
    },

    // ── Trash Management Endpoints ──────────────────────────────────────────

    async trashGstin(gstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/admin/trash/${gstin}`, {
            method: 'POST',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to move GSTIN to trash');
        _cachedDetails = null;
        return response.text();
    },

    async restoreGstin(gstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_BASE_URL}/admin/trash/${gstin}/restore`, {
            method: 'POST',
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to restore GSTIN from trash');
        _cachedDetails = null;
        return response.text();
    },

    async getTrashedGstins() {
        const response = await fetch(`${API_BASE_URL}/admin/trash`, {
            headers: { 'Role': 'super_admin' }
        });
        if (!response.ok) throw new Error('Failed to fetch trashed GSTINs');
        return response.json();
    },

    // ── MSME Endpoints (DB-First + 50/day RPACPC cap) ─────────────────────

    async getMsmeByGstin(gstin, { manual = false, forceRefresh = false } = {}) {
        const params = new URLSearchParams();
        if (manual) params.set('manual', 'true');
        if (forceRefresh) params.set('forceRefresh', 'true');
        const qs = params.toString();
        const response = await fetch(`${_BACKEND}/api/v1/msme/${gstin}${qs ? `?${qs}` : ''}`);
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const err = new Error(data?.message || 'Failed to fetch MSME details');
            err.data = data;
            throw err;
        }
        _cachedDetails = null;
        return data;
    },

    async refreshMsmeByGstin(gstin, forceRefresh = false) {
        const response = await fetch(`${_BACKEND}/api/v1/msme/refresh/${gstin}?forceRefresh=${Boolean(forceRefresh)}`, {
            method: 'POST'
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const err = new Error(data?.message || 'Failed to refresh MSME details');
            err.data = data;
            throw err;
        }
        _cachedDetails = null;
        return data;
    },

    getMsmeCertificatePdfUrl(gstin) {
        const cleanGstin = String(gstin || '').trim().toUpperCase();
        return cleanGstin ? `${_BACKEND}/api/v1/msme/${encodeURIComponent(cleanGstin)}/certificate-pdf` : null;
    },

    async fetchMsmeCertificatePdfBlob(gstin) {
        const cleanGstin = String(gstin || '').trim().toUpperCase();
        if (!cleanGstin) return null;
        const response = await fetch(`${_BACKEND}/api/v1/msme/${encodeURIComponent(cleanGstin)}/certificate-pdf`, {
            method: 'GET'
        });
        if (response.status === 404) {
            return null;
        }
        if (!response.ok) {
            const data = await response.json().catch(() => null);
            throw new Error(data?.message || 'Failed to download MSME certificate PDF');
        }
        return await response.blob();
    },

    // ── Client-Vendor Mapping Endpoints (Part 2) ─────────────────────────────

    async getClients() {
        const response = await fetch(API_CLIENTS_URL);
        if (!response.ok) throw new Error('Failed to fetch clients');
        const list = await response.json();
        if (Array.isArray(list)) {
            return list.map(c => {
                if (c.clientGstin && isLogoRemoved(c.clientGstin)) {
                    return { ...c, hasLogo: false, logoUrl: null };
                }
                return c;
            });
        }
        return list;
    },

    async getClientById(id) {
        const response = await fetch(`${API_CLIENTS_URL}/${id}`);
        if (!response.ok) throw new Error('Failed to fetch client');
        return response.json();
    },

    async createClient(data) {
        const response = await fetch(API_CLIENTS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            let msg = 'Failed to create client';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async updateClient(id, data) {
        const response = await fetch(`${API_CLIENTS_URL}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            let msg = 'Failed to update client';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async deleteClient(id) {
        const response = await fetch(`${API_CLIENTS_URL}/${id}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            let msg = 'Failed to delete client';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async uploadClientLogo(clientId, file) {
        const formData = new FormData();
        formData.append('file', file);
        const response = await fetch(`${API_CLIENTS_URL}/${clientId}/logo`, {
            method: 'POST',
            body: formData
        });
        if (!response.ok) {
            let msg = 'Failed to upload client logo';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        const data = await response.json();
        if (data?.clientGstin) {
            unmarkLogoRemoved(data.clientGstin);
        }
        return data;
    },

    getClientLogoUrl(clientId) {
        return `${API_CLIENTS_URL}/${clientId}/logo`;
    },

    getClientLogoByGstinUrl(gstin) {
        if (!gstin) return '';
        return `${API_CLIENTS_URL}/logo/by-gstin/${encodeURIComponent(gstin.trim().toUpperCase())}`;
    },

    async getClientLogoInfoByGstin(gstin) {
        if (!gstin || gstin.trim().length < 5) return { hasLogo: false, gstin, logoUrl: null };
        const clean = gstin.trim().toUpperCase();

        // If explicitly removed by user, immediately treat as no logo
        if (isLogoRemoved(clean)) {
            return { hasLogo: false, gstin: clean, logoUrl: null };
        }

        // 1. Check live clients list (guaranteed active on backend)
        try {
            const clients = await this.getClients();
            if (Array.isArray(clients)) {
                const matched = clients.find(c => c.clientGstin && c.clientGstin.toUpperCase() === clean);
                if (matched && matched.hasLogo) {
                    return {
                        hasLogo: true,
                        gstin: clean,
                        clientId: matched.id,
                        clientName: matched.clientName,
                        logoUrl: this.getClientLogoUrl(matched.id)
                    };
                }
            }
        } catch (e) {
            console.warn('Clients query for logo notice:', e);
        }

        // 2. Check dedicated endpoint if available
        try {
            const response = await fetch(`${API_CLIENTS_URL}/logo-info/by-gstin/${encodeURIComponent(clean)}`);
            if (response.ok) {
                return await response.json();
            }
        } catch {
            // ignore unmapped endpoint on old deployments
        }

        return { hasLogo: false, gstin: clean, logoUrl: null };
    },

    async uploadClientLogoByGstin(gstin, file, clientName = '') {
        if (!gstin) throw new Error('Customer GSTIN is required to map logo.');
        const clean = gstin.trim().toUpperCase();
        unmarkLogoRemoved(clean);

        // 1. Resolve client by GSTIN from live clients list
        let targetClientId = null;
        try {
            const clients = await this.getClients();
            if (Array.isArray(clients)) {
                const matched = clients.find(c => c.clientGstin && c.clientGstin.toUpperCase() === clean);
                if (matched) {
                    targetClientId = matched.id;
                }
            }
        } catch (e) {
            console.warn('Clients list query before upload notice:', e);
        }

        // 2. If client does not exist, create client record
        if (!targetClientId) {
            try {
                const created = await this.createClient({
                    clientGstin: clean,
                    clientName: clientName || clean
                });
                targetClientId = created?.id;
            } catch (createErr) {
                console.warn('Client auto-create notice:', createErr);
            }
        }

        // 3. Upload to client ID (guaranteed working endpoint on Cloud Run)
        if (targetClientId) {
            await this.uploadClientLogo(targetClientId, file);
            return {
                hasLogo: true,
                gstin: clean,
                clientId: targetClientId,
                logoUrl: this.getClientLogoUrl(targetClientId)
            };
        }

        // 4. Fallback to /logo/by-gstin/
        const formData = new FormData();
        formData.append('file', file);
        if (clientName) formData.append('clientName', clientName);
        const response = await fetch(`${API_CLIENTS_URL}/logo/by-gstin/${encodeURIComponent(clean)}`, {
            method: 'POST',
            body: formData
        });
        if (!response.ok) {
            let msg = 'Failed to upload client logo for GSTIN';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async deleteClientLogo(clientId, gstin) {
        const clean = gstin ? gstin.trim().toUpperCase() : null;
        if (clean) markLogoRemoved(clean);

        let targetId = clientId;
        if (!targetId && clean) {
            try {
                const clients = await this.getClients();
                if (Array.isArray(clients)) {
                    const matched = clients.find(c => c.clientGstin && c.clientGstin.toUpperCase() === clean);
                    if (matched) targetId = matched.id;
                }
            } catch {}
        }

        if (targetId && !clean) {
            try {
                const clients = await this.getClients();
                const matched = clients.find(c => c.id === targetId);
                if (matched?.clientGstin) markLogoRemoved(matched.clientGstin);
            } catch {}
        }

        // 1. Try backend DELETE /{id}/logo
        if (targetId) {
            try {
                await fetch(`${API_CLIENTS_URL}/${targetId}/logo`, { method: 'DELETE' });
            } catch (e) {
                console.warn('Backend DELETE client logo notice:', e);
            }
        }

        // 2. Try backend DELETE /logo/by-gstin/{gstin}
        if (clean) {
            try {
                await fetch(`${API_CLIENTS_URL}/logo/by-gstin/${encodeURIComponent(clean)}`, { method: 'DELETE' });
            } catch (e) {
                console.warn('Backend DELETE logo by gstin notice:', e);
            }
        }

        return { success: true };
    },

    async getClientVendors(clientId, options = {}) {
        const response = await fetch(`${API_CLIENTS_URL}/${clientId}/vendors`, options);
        if (!response.ok) throw new Error('Failed to fetch mapped vendors');
        return response.json();
    },

    async getAllMappedVendors(options = {}) {
        const response = await fetch(`${API_CLIENTS_URL}/all-vendors`, options);
        if (!response.ok) throw new Error('Failed to fetch all mapped vendors');
        return response.json();
    },

    async getAssignedVendors() {
        const response = await fetch(`${API_CLIENTS_URL}/assigned-vendors`);
        if (!response.ok) throw new Error('Failed to fetch assigned vendors list');
        return response.json();
    },

    async mapVendors(clientId, vendorGstins) {
        return this.mapVendorsToClient(clientId, vendorGstins);
    },

    async mapVendorsToClient(clientId, vendorGstins) {
        _cachedDetails = null;
        const response = await fetch(`${API_CLIENTS_URL}/${clientId}/vendors`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vendorGstins })
        });
        if (!response.ok) {
            let msg = 'Failed to map vendors';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        _cachedDetails = null;
        return response.json();
    },

    async replaceClientVendors(clientId, vendorGstins) {
        _cachedDetails = null;
        const response = await fetch(`${API_CLIENTS_URL}/${clientId}/vendors`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vendorGstins })
        });
        if (!response.ok) {
            let msg = 'Failed to replace client vendors';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        _cachedDetails = null;
        return response.json();
    },

    async unmapVendor(clientId, vendorGstin) {
        return this.unmapVendorFromClient(clientId, vendorGstin);
    },

    async unmapVendorFromClient(clientId, vendorGstin) {
        _cachedDetails = null;
        const response = await fetch(`${API_CLIENTS_URL}/${clientId}/vendors/${encodeURIComponent(vendorGstin)}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            let msg = 'Failed to unmap vendor';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async bulkImportClients(data) {
        const response = await fetch(`${API_CLIENTS_URL}/bulk-import`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            let msg = 'Failed to import sheet data';
            try {
                const b = await response.json();
                msg = b.details || b.message || b.error || msg;
            } catch {
                msg = (await response.text()) || msg;
            }
            throw new Error(msg);
        }
        return response.json();
    },

    async searchCompanies(query) {
        if (!query || query.trim().length < 2) return [];
        const clean = query.trim().toLowerCase();

        // 1. Try backend search endpoint
        try {
            const response = await fetch(`${API_CLIENTS_URL}/search-companies?query=${encodeURIComponent(query.trim())}`);
            if (response.ok) {
                const data = await response.json();
                if (Array.isArray(data) && data.length > 0) {
                    return data;
                }
            }
        } catch (e) {
            console.warn('Backend search endpoint unavailable, using dataset fallback:', e);
        }

        // 2. Reliable Fallback: Search in-memory / loaded details + clients
        try {
            const results = [];
            const seenGstin = new Set();

            // Check clients if available
            try {
                const cResp = await fetch(`${API_CLIENTS_URL}`);
                if (cResp.ok) {
                    const clients = await cResp.json();
                    if (Array.isArray(clients)) {
                        for (const c of clients) {
                            const nameMatch = c.clientName && c.clientName.toLowerCase().includes(clean);
                            const gstinMatch = c.clientGstin && c.clientGstin.toLowerCase().includes(clean);
                            if (nameMatch || gstinMatch) {
                                results.push({
                                    gstin: c.clientGstin || '',
                                    name: c.clientName || '',
                                    tradeName: c.clientName || '',
                                    legalName: c.clientName || '',
                                    address: '',
                                    gstType: '',
                                    source: 'Client'
                                });
                                if (c.clientGstin) seenGstin.add(c.clientGstin.toLowerCase());
                            }
                        }
                    }
                }
            } catch {}

            // Check loaded/cached gst_details
            if (!_cachedDetails) {
                const resp = await fetch(`${API_BASE_URL}/details`);
                if (resp.ok) {
                    _cachedDetails = await resp.json();
                }
            }
            if (Array.isArray(_cachedDetails)) {
                for (const g of _cachedDetails) {
                    if (g.gstin && seenGstin.has(g.gstin.toLowerCase())) continue;
                    const gstinMatch = g.gstin && g.gstin.toLowerCase().includes(clean);
                    const tradeMatch = g.tradeName && g.tradeName.toLowerCase().includes(clean);
                    const legalMatch = g.legalName && g.legalName.toLowerCase().includes(clean);
                    if (gstinMatch || tradeMatch || legalMatch) {
                        results.push({
                            gstin: g.gstin,
                            name: g.tradeName || g.legalName || g.gstin,
                            tradeName: g.tradeName,
                            legalName: g.legalName,
                            address: g.address || '',
                            gstType: g.gstType || '',
                            source: 'Database'
                        });
                        if (g.gstin) seenGstin.add(g.gstin.toLowerCase());
                        if (results.length >= 25) break;
                    }
                }
            }
            return results;
        } catch (err) {
            console.error('Local fallback search error:', err);
        }

        return [];
    },

    formatCompanyCode(companyName) {
        if (!companyName || !companyName.trim()) return 'Company00';
        let cleaned = companyName.trim();
        if (cleaned.toLowerCase().startsWith('m/s.')) cleaned = cleaned.substring(4).trim();
        else if (cleaned.toLowerCase().startsWith('m/s ')) cleaned = cleaned.substring(4).trim();
        else if (cleaned.toLowerCase().startsWith('m/s')) cleaned = cleaned.substring(3).trim();
        cleaned = cleaned.replace(/[^a-zA-Z0-9]/g, '');
        if (!cleaned) cleaned = 'Company';
        if (cleaned.length < 9) {
            return cleaned.padEnd(9, '0');
        }
        return cleaned.substring(0, 9);
    },

    async getNextInvoiceNumber(companyName, month, year) {
        // 1. Try Backend API
        try {
            const resp = await fetch(
                `${API_INVOICE_URL}/next-number?companyName=${encodeURIComponent(companyName || '')}&month=${month}&year=${year}`
            );
            if (resp.ok) {
                const data = await resp.json();
                if (data && data.invoiceNumber) {
                    return data.invoiceNumber;
                }
            }
        } catch (e) {
            console.warn('Backend next-number unavailable, using client fallback:', e);
        }

        // 2. Client-side local fallback
        const companyCode = this.formatCompanyCode(companyName);
        const mStr = String(Math.max(1, Math.min(12, Number(month) || 1))).padStart(2, '0');
        const yStr = String(Math.abs(Number(year) || 26) % 100).padStart(2, '0');
        const base = `${companyCode}/${mStr}/${yStr}`;

        let saved = [];
        try {
            saved = JSON.parse(localStorage.getItem('grc_recorded_invoices') || '[]');
        } catch {}

        const set = new Set(Array.isArray(saved) ? saved : []);
        if (!set.has(base)) {
            return base;
        }

        let counter = 2;
        while (set.has(`${base}/${counter}`)) {
            counter++;
        }
        return `${base}/${counter}`;
    },

    async recordInvoice(invoiceData, companyName, month, year) {
        if (!invoiceData) return;
        const invoiceNumber = typeof invoiceData === 'string' ? invoiceData : (invoiceData.invoiceNo || invoiceData.invoiceNumber);
        if (!invoiceNumber) return;

        const payload = typeof invoiceData === 'object' ? {
            ...invoiceData,
            invoiceNumber,
            companyName: invoiceData.customerName || companyName,
            billingMonth: month || invoiceData.billingMonth,
            billingYear: year || invoiceData.billingYear,
            jsonData: JSON.stringify(invoiceData)
        } : {
            invoiceNumber,
            companyName,
            billingMonth: month,
            billingYear: year
        };

        // Always save to local fallback cache
        try {
            let saved = JSON.parse(localStorage.getItem('grc_recent_invoices') || '[]');
            if (!Array.isArray(saved)) saved = [];
            saved = saved.filter(x => (x.invoiceNumber || x.invoiceNo) !== invoiceNumber);
            saved.unshift({
                ...payload,
                createdAt: new Date().toISOString()
            });
            localStorage.setItem('grc_recent_invoices', JSON.stringify(saved.slice(0, 50)));

            let recordedNums = JSON.parse(localStorage.getItem('grc_recorded_invoices') || '[]');
            if (!Array.isArray(recordedNums)) recordedNums = [];
            if (!recordedNums.includes(invoiceNumber)) {
                recordedNums.push(invoiceNumber);
                localStorage.setItem('grc_recorded_invoices', JSON.stringify(recordedNums));
            }
        } catch {}

        // Send to backend
        try {
            await fetch(`${API_INVOICE_URL}/record`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        } catch (e) {
            console.warn('Backend record invoice failed:', e);
        }
    },

    async getRecentInvoices() {
        try {
            const resp = await fetch(`${API_INVOICE_URL}/recent`);
            if (resp.ok) {
                const data = await resp.json();
                if (Array.isArray(data) && data.length > 0) {
                    localStorage.setItem('grc_recent_invoices', JSON.stringify(data));
                    return data;
                }
            }
        } catch (e) {
            console.warn('Backend getRecentInvoices unavailable, using local cache:', e);
        }

        try {
            return JSON.parse(localStorage.getItem('grc_recent_invoices') || '[]');
        } catch {
            return [];
        }
    },

    async getAllInvoiceNumbers() {
        try {
            const resp = await fetch(`${API_INVOICE_URL}/all`);
            if (resp.ok) return await resp.json();
        } catch {}
        try {
            return JSON.parse(localStorage.getItem('grc_recorded_invoices') || '[]');
        } catch {
            return [];
        }
    },

    async getDailyApiHitStats({ days = 30, fromDate = '', toDate = '', apiType = '', recentLimit = 50 } = {}) {
        const params = new URLSearchParams();
        if (days) params.set('days', String(days));
        if (fromDate) params.set('fromDate', fromDate);
        if (toDate) params.set('toDate', toDate);
        if (apiType && apiType !== 'ALL') params.set('apiType', apiType);
        if (recentLimit) params.set('recentLimit', String(recentLimit));
        const response = await fetch(`${API_HITS_URL}/daily?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Failed to fetch daily API hit stats (HTTP ${response.status})`);
        }
        return response.json();
    },

    async getApiHitLogsByDate({ date = '', apiType = '', limit = 100 } = {}) {
        const params = new URLSearchParams();
        if (date) params.set('date', date);
        if (apiType && apiType !== 'ALL') params.set('apiType', apiType);
        if (limit) params.set('limit', String(limit));
        const response = await fetch(`${API_HITS_URL}/recent?${params.toString()}`);
        if (!response.ok) {
            throw new Error(`Failed to fetch recent API hit logs (HTTP ${response.status})`);
        }
        return response.json();
    }
};
