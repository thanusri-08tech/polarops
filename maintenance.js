/**
 * Maintenance Management Module
 * Supports Requested, Approved, In Progress, Completed, and Rejected workflows.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'maintenance',
    title: 'Maintenance Requests',
    breadcrumb: ['Field & Safety']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'maintenance', 'create');
  const canEdit = P.can(role, 'maintenance', 'edit');
  const canDelete = P.can(role, 'maintenance', 'delete');

  let records = [];
  let assets = [];
  let personnel = [];
  let state = { search: '', status: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading maintenance work orders...');
    try {
      const [mRes, aRes, pRes] = await Promise.all([
        window.sb.from('maintenance_requests').select('*').order('created_at', { ascending: false }),
        window.sb.from('assets').select('id, asset_code, asset_name'),
        window.sb.from('team_members').select('id, full_name, employee_code')
      ]);
      if (mRes.error) throw mRes.error;
      records = mRes.data || [];
      assets = aRes.data || [];
      personnel = pRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function assetLabel(id) {
    const a = assets.find(x => x.id === id);
    return a ? `${a.asset_code} — ${a.asset_name}` : '—';
  }

  function techLabel(id) {
    const p = personnel.find(x => x.id === id);
    return p ? p.full_name : 'Unassigned';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.status && String(r.status || '').toLowerCase() !== state.status.toLowerCase()) return false;
      if (q) {
        const hay = `${r.maintenance_code} ${assetLabel(r.asset_id)} ${r.issue_description} ${r.maintenance_type}`.toLowerCase();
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
            <input type="search" id="mnt-search" class="form-control" placeholder="Search code, asset, issue..." value="${U.escapeHtml(state.search)}">
            <select id="mnt-status" class="form-select">
              <option value="">All Statuses</option>
              ${['requested', 'approved', 'in_progress', 'completed', 'rejected'].map(s => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-mnt">+ New Request</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Asset</th>
                  <th>Type</th>
                  <th>Technician</th>
                  <th>Scheduled</th>
                  <th>Cost</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.maintenance_code || '—')}</strong></td>
                    <td>${U.escapeHtml(assetLabel(r.asset_id))}</td>
                    <td>${U.escapeHtml(r.maintenance_type || '—')}</td>
                    <td>${U.escapeHtml(techLabel(r.technician_id))}</td>
                    <td>${U.formatDate(r.scheduled_date)}</td>
                    <td>${U.formatCurrency(r.repair_cost)}</td>
                    <td>${U.statusBadge(r.status)}</td>
                    <td class="actions-cell">
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Manage</button>` : `<button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">View</button>`}
                      ${canDelete ? `<button type="button" class="btn btn-sm btn-danger btn-del" data-id="${r.id}">Delete</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No maintenance requests', 'Submit a maintenance work order when equipment needs service.')}
      </div>
    `;

    document.getElementById('mnt-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('mnt-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-mnt')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id), true)));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteRecord(b.dataset.id)));
  }

  function openFormModal(existing = null, readOnly = false) {
    const isEdit = Boolean(existing);
    const r = existing || { maintenance_code: U.generateCode('MNT'), maintenance_type: 'preventive', status: 'requested' };
    const overlay = U.openModal({
      title: readOnly ? `Work Order: ${r.maintenance_code}` : (isEdit ? `Manage Maintenance: ${r.maintenance_code}` : 'New Maintenance Request'),
      size: 'md',
      bodyHtml: `
        <form id="mnt-form" class="form-grid">
          <div class="form-group"><label>Request Code *</label><input type="text" id="m-code" class="form-control" required ${readOnly ? 'disabled' : ''} value="${U.escapeHtml(r.maintenance_code || '')}"></div>
          <div class="form-group"><label>Asset *</label>
            <select id="m-asset" class="form-select" required ${readOnly ? 'disabled' : ''}>
              <option value="">-- Select Asset --</option>
              ${assets.map(a => `<option value="${a.id}" ${r.asset_id === a.id ? 'selected' : ''}>${U.escapeHtml(a.asset_code)} — ${U.escapeHtml(a.asset_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Maintenance Type</label>
            <select id="m-type" class="form-select" ${readOnly ? 'disabled' : ''}>
              ${['preventive', 'corrective', 'emergency', 'inspection'].map(t => `<option value="${t}" ${r.maintenance_type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Technician</label>
            <select id="m-tech" class="form-select" ${readOnly || !canEdit ? 'disabled' : ''}>
              <option value="">-- Unassigned --</option>
              ${personnel.map(p => `<option value="${p.id}" ${r.technician_id === p.id ? 'selected' : ''}>${U.escapeHtml(p.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Scheduled Date</label><input type="date" id="m-sdate" class="form-control" ${readOnly || !canEdit ? 'disabled' : ''} value="${r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Completion Date</label><input type="date" id="m-cdate" class="form-control" ${readOnly || !canEdit ? 'disabled' : ''} value="${r.completion_date ? String(r.completion_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Repair Cost (USD)</label><input type="number" step="0.01" id="m-cost" class="form-control" ${readOnly || !canEdit ? 'disabled' : ''} value="${r.repair_cost ?? ''}"></div>
          <div class="form-group"><label>Status</label>
            <select id="m-status" class="form-select" ${readOnly || !canEdit ? 'disabled' : ''}>
              ${['requested', 'approved', 'in_progress', 'completed', 'rejected'].map(s => `<option value="${s}" ${r.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label>Issue Description *</label><textarea id="m-issue" class="form-control" required ${readOnly ? 'disabled' : ''}>${U.escapeHtml(r.issue_description || '')}</textarea></div>
          <div class="form-group full"><label>Notes</label><textarea id="m-notes" class="form-control" ${readOnly ? 'disabled' : ''}>${U.escapeHtml(r.notes || '')}</textarea></div>
        </form>
      `,
      footerHtml: readOnly
        ? '<button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Close</button>'
        : `<button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button><button type="submit" form="mnt-form" class="btn btn-primary" id="save-mnt-btn">${isEdit ? 'Update' : 'Submit Request'}</button>`
    });

    if (!readOnly) {
      overlay.querySelector('#mnt-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = overlay.querySelector('#save-mnt-btn');
        btn.disabled = true;
        const payload = {
          maintenance_code: document.getElementById('m-code').value.trim(),
          asset_id: document.getElementById('m-asset').value,
          maintenance_type: document.getElementById('m-type').value,
          technician_id: document.getElementById('m-tech').value || null,
          scheduled_date: document.getElementById('m-sdate').value || null,
          completion_date: document.getElementById('m-cdate').value || null,
          repair_cost: document.getElementById('m-cost').value !== '' ? Number(document.getElementById('m-cost').value) : null,
          status: canEdit ? document.getElementById('m-status').value : 'requested',
          issue_description: document.getElementById('m-issue').value.trim(),
          notes: document.getElementById('m-notes').value.trim() || null
        };
        if (!isEdit) payload.requested_by = session.user.id;
        try {
          const res = isEdit
            ? await window.sb.from('maintenance_requests').update(payload).eq('id', r.id).select().single()
            : await window.sb.from('maintenance_requests').insert(payload).select().single();
          if (res.error) throw res.error;
          await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'maintenance', `${isEdit ? 'Updated' : 'Submitted'} maintenance ${payload.maintenance_code}`, res.data?.id);
          U.closeModal();
          U.showToast('Maintenance request saved.', 'success');
          await loadData();
        } catch (err) {
          U.showToast(err.message, 'danger');
          btn.disabled = false;
        }
      });
    }
  }

  async function deleteRecord(id) {
    const rec = records.find(x => x.id === id);
    const ok = await U.confirmDialog({ title: 'Delete Maintenance Request', message: `Delete ${rec?.maintenance_code || id}?`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      const { error } = await window.sb.from('maintenance_requests').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'maintenance', `Deleted maintenance ${rec?.maintenance_code}`, id);
      U.showToast('Maintenance request deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
