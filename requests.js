/**
 * Request Management Module
 * Submit supply/equipment/transport requests and review workflows
 * (Pending, Approved, Rejected, Completed).
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'requests',
    title: 'Resource & Supply Requests',
    breadcrumb: ['Field & Safety']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'requests', 'create');
  const canReview = P.can(role, 'requests', 'review');

  let records = [];
  let expeditions = [];
  let profiles = [];
  let state = { search: '', status: '', priority: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading requests...');
    try {
      const [rRes, eRes, pRes] = await Promise.all([
        window.sb.from('requests').select('*').order('created_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name'),
        window.sb.from('profiles').select('id, full_name, email')
      ]);
      if (rRes.error) throw rRes.error;
      records = rRes.data || [];
      expeditions = eRes.data || [];
      profiles = pRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function expLabel(id) {
    const e = expeditions.find(x => x.id === id);
    return e ? e.expedition_code : '—';
  }

  function userLabel(id) {
    const p = profiles.find(x => x.id === id);
    return p ? (p.full_name || p.email) : '—';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.status && String(r.request_status || '').toLowerCase() !== state.status.toLowerCase()) return false;
      if (state.priority && String(r.priority || '').toLowerCase() !== state.priority.toLowerCase()) return false;
      if (q) {
        const hay = `${r.request_code} ${r.request_type} ${r.item_description} ${expLabel(r.expedition_id)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="req-search" class="form-control" placeholder="Search code, type, item..." value="${U.escapeHtml(state.search)}">
            <select id="req-status" class="form-select">
              <option value="">All Statuses</option>
              ${['pending', 'approved', 'rejected', 'completed'].map(s => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <select id="req-prio" class="form-select">
              <option value="">All Priorities</option>
              ${['low', 'medium', 'high', 'critical'].map(p => `<option value="${p}" ${state.priority === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-req">+ Submit Request</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Type</th>
                  <th>Expedition</th>
                  <th>Item Description</th>
                  <th>Qty</th>
                  <th>Priority</th>
                  <th>Requester</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.request_code)}</strong></td>
                    <td>${U.escapeHtml(r.request_type || '—')}</td>
                    <td>${U.escapeHtml(expLabel(r.expedition_id))}</td>
                    <td>${U.escapeHtml(r.item_description || '—')}</td>
                    <td>${Number(r.quantity || 0)}</td>
                    <td>${U.statusBadge(r.priority)}</td>
                    <td>${U.escapeHtml(userLabel(r.requested_by))}</td>
                    <td>${U.statusBadge(r.request_status)}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>
                      ${canReview ? `<button type="button" class="btn btn-sm btn-accent btn-review" data-id="${r.id}">Review</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No requests found', 'Submit a request for supplies, equipment, or transport.')}
      </div>
    `;

    document.getElementById('req-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('req-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; render(); });
    document.getElementById('req-prio').addEventListener('change', (e) => { state.priority = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-req')?.addEventListener('click', () => openCreateModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-review').forEach(b => b.addEventListener('click', () => openReviewModal(records.find(x => x.id === b.dataset.id))));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `Request ${r.request_code}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Type</div><div class="detail-val">${U.escapeHtml(r.request_type || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Expedition</div><div class="detail-val">${U.escapeHtml(expLabel(r.expedition_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Priority</div><div class="detail-val">${U.statusBadge(r.priority)}</div></div>
          <div class="detail-item"><div class="detail-label">Status</div><div class="detail-val">${U.statusBadge(r.request_status)}</div></div>
          <div class="detail-item"><div class="detail-label">Requester</div><div class="detail-val">${U.escapeHtml(userLabel(r.requested_by))}</div></div>
          <div class="detail-item"><div class="detail-label">Created At</div><div class="detail-val">${U.formatDateTime(r.created_at)}</div></div>
          <div class="detail-item"><div class="detail-label">Reviewer</div><div class="detail-val">${U.escapeHtml(userLabel(r.reviewed_by))}</div></div>
          <div class="detail-item"><div class="detail-label">Reviewed At</div><div class="detail-val">${U.formatDateTime(r.reviewed_at)}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Item Description (Qty: ${Number(r.quantity || 0)})</div><div class="detail-val">${U.escapeHtml(r.item_description || '—')}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Review Comments</div><div class="detail-val">${U.escapeHtml(r.review_comments || '—')}</div></div>
        </div>
      `
    });
  }

  function openCreateModal() {
    const code = U.generateCode('REQ');
    const overlay = U.openModal({
      title: 'Submit New Request',
      size: 'md',
      bodyHtml: `
        <form id="req-form" class="form-grid">
          <div class="form-group"><label>Request Code *</label><input type="text" id="r-code" class="form-control" required value="${code}"></div>
          <div class="form-group"><label>Request Type *</label><input type="text" id="r-type" class="form-control" required placeholder="Supplies, Equipment, Transport, Medical"></div>
          <div class="form-group"><label>Expedition</label>
            <select id="r-exp" class="form-select">
              <option value="">-- General / Base --</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Quantity *</label><input type="number" min="1" id="r-qty" class="form-control" required value="1"></div>
          <div class="form-group full"><label>Priority *</label>
            <select id="r-prio" class="form-select" required>
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div class="form-group full"><label>Item Description *</label><textarea id="r-desc" class="form-control" required></textarea></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="req-form" class="btn btn-primary" id="save-req-btn">Submit Request</button>
      `
    });
    overlay.querySelector('#req-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-req-btn');
      btn.disabled = true;
      const payload = {
        request_code: document.getElementById('r-code').value.trim(),
        request_type: document.getElementById('r-type').value.trim(),
        expedition_id: document.getElementById('r-exp').value || null,
        quantity: Number(document.getElementById('r-qty').value),
        priority: document.getElementById('r-prio').value,
        item_description: document.getElementById('r-desc').value.trim(),
        request_status: 'pending',
        requested_by: session.user.id
      };
      try {
        const { data, error } = await window.sb.from('requests').insert(payload).select().single();
        if (error) throw error;
        await U.logActivity('CREATE', 'requests', `Submitted request ${payload.request_code}`, data?.id);
        U.closeModal();
        U.showToast('Request submitted.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  function openReviewModal(r) {
    if (!r) return;
    const overlay = U.openModal({
      title: `Review Request: ${r.request_code}`,
      size: 'sm',
      bodyHtml: `
        <form id="rev-form" class="form-grid">
          <div class="form-group full"><label>Status *</label>
            <select id="rv-status" class="form-select" required>
              ${['pending', 'approved', 'rejected', 'completed'].map(s => `<option value="${s}" ${r.request_status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label>Review Comments</label><textarea id="rv-comm" class="form-control">${U.escapeHtml(r.review_comments || '')}</textarea></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="rev-form" class="btn btn-primary" id="save-rv-btn">Save Review</button>
      `
    });
    overlay.querySelector('#rev-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-rv-btn');
      btn.disabled = true;
      const newStatus = document.getElementById('rv-status').value;
      try {
        const { error } = await window.sb.from('requests').update({
          request_status: newStatus,
          review_comments: document.getElementById('rv-comm').value.trim() || null,
          reviewed_by: session.user.id,
          reviewed_at: new Date().toISOString()
        }).eq('id', r.id);
        if (error) throw error;
        await U.logActivity('REVIEW', 'requests', `Marked request ${r.request_code} as ${newStatus}`, r.id);
        U.closeModal();
        U.showToast('Request review saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  await loadData();
})();
