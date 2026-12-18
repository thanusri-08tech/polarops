/**
 * Shared Utility Functions for POLAROPS
 * Formatting, escaping, toast notifications, modals, confirmation dialogs, CSV export, and audit logging.
 */
window.PolarUtils = (function () {
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
    return d.toLocaleString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function formatCurrency(amount) {
    if (amount === null || amount === undefined || amount === '') return '—';
    const num = Number(amount);
    if (Number.isNaN(num)) return escapeHtml(amount);
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
  }

  function statusBadge(status) {
    if (!status) return '<span class="badge badge-neutral">Unknown</span>';
    const s = String(status).toLowerCase();
    let cls = 'badge-neutral';
    if (['active', 'completed', 'approved', 'available', 'resolved', 'operational', 'delivered', 'good', 'excellent', 'low', 'normal', 'in_stock'].some(k => s.includes(k))) {
      cls = 'badge-success';
    }
    if (['planned', 'pending', 'requested', 'in_transit', 'in_progress', 'scheduled', 'assigned', 'medium', 'moderate', 'advisory', 'fair'].some(k => s.includes(k))) {
      cls = 'badge-info';
    }
    if (['delayed', 'maintenance', 'low_stock', 'high', 'warning', 'watch', 'poor', 'on_leave'].some(k => s.includes(k))) {
      cls = 'badge-warning';
    }
    if (['critical', 'cancelled', 'rejected', 'out_of_service', 'unavailable', 'open', 'emergency', 'severe', 'damaged', 'expired'].some(k => s.includes(k))) {
      cls = 'badge-danger';
    }
    const label = String(status).replace(/_/g, ' ');
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
  }

  function showToast(message, type = 'info', duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-msg">${escapeHtml(message)}</span>
      <button type="button" class="toast-close" aria-label="Close">&times;</button>
    `;
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);
    if (duration > 0) {
      setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => toast.remove(), 250);
      }, duration);
    }
  }

  function openModal({ title, bodyHtml, footerHtml = '', size = 'md', onOpen = null }) {
    closeModal();
    const overlay = document.createElement('div');
    overlay.id = 'polar-modal-overlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-dialog modal-${size}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${escapeHtml(title)}</h3>
          <button type="button" class="modal-close" aria-label="Close">&times;</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;
    overlay.querySelector('.modal-close').addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
    if (typeof onOpen === 'function') onOpen(overlay);
    return overlay;
  }

  function closeModal() {
    const existing = document.getElementById('polar-modal-overlay');
    if (existing) existing.remove();
  }

  function confirmDialog({ title = 'Confirm Action', message, confirmText = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      const overlay = openModal({
        title,
        size: 'sm',
        bodyHtml: `<p class="confirm-message">${escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" class="btn btn-secondary" id="confirm-cancel">Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok">${escapeHtml(confirmText)}</button>
        `
      });
      overlay.querySelector('#confirm-cancel').addEventListener('click', () => {
        closeModal();
        resolve(false);
      });
      overlay.querySelector('#confirm-ok').addEventListener('click', () => {
        closeModal();
        resolve(true);
      });
    });
  }

  function renderLoading(message = 'Loading records...') {
    return `
      <div class="state-box">
        <div class="spinner"></div>
        <p>${escapeHtml(message)}</p>
      </div>
    `;
  }

  function renderEmpty(title = 'No records found', subtitle = 'There are no matching records in the database.') {
    return `
      <div class="state-box state-empty">
        <div class="state-icon">&#10052;</div>
        <h4>${escapeHtml(title)}</h4>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    `;
  }

  function renderError(message = 'Unable to load data from Supabase.') {
    return `
      <div class="state-box state-error">
        <div class="state-icon">&#9888;</div>
        <h4>Data Access Error</h4>
        <p>${escapeHtml(message)}</p>
      </div>
    `;
  }

  function paginate(items, page, pageSize = window.POLAROPS_CONFIG.PAGE_SIZE) {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(Math.max(1, page), totalPages);
    const start = (current - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      page: current,
      totalPages,
      total
    };
  }

  function renderPagination(meta, onPageChange) {
    if (meta.totalPages <= 1) return '';
    return `
      <div class="pagination-bar">
        <span class="pagination-info">Showing page ${meta.page} of ${meta.totalPages} (${meta.total} total)</span>
        <div class="pagination-controls">
          <button type="button" class="btn btn-sm btn-secondary" data-page="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button type="button" class="btn btn-sm btn-secondary" data-page="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;
  }

  function exportToCsv(filename, headers, rows) {
    const escapeCell = (val) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      headers.map(escapeCell).join(','),
      ...rows.map(r => r.map(escapeCell).join(','))
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function logActivity(action, module, description, recordId = null) {
    try {
      const user = window.PolarAuth?.getCurrentUser?.();
      if (!user || !window.sb) return;
      await window.sb.from('activity_logs').insert({
        user_id: user.id,
        action,
        module,
        description,
        record_id: recordId ? String(recordId) : null
      });
    } catch (err) {
      console.warn('Activity log skipped:', err?.message || err);
    }
  }

  function generateCode(prefix) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const yr = new Date().getFullYear().toString().slice(-2);
    return `${prefix}-${yr}${rand}`;
  }

  return {
    escapeHtml,
    formatDate,
    formatDateTime,
    formatCurrency,
    statusBadge,
    showToast,
    openModal,
    closeModal,
    confirmDialog,
    renderLoading,
    renderEmpty,
    renderError,
    paginate,
    renderPagination,
    exportToCsv,
    logActivity,
    generateCode
  };
})();
