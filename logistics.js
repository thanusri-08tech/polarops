/**
 * Logistics Management Module
 * Transport records, CRUD, search, type/status filtering, and detail views.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'logistics',
    title: 'Logistics & Transport',
    breadcrumb: ['Operations']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'logistics', 'create');
  const canEdit = P.can(role, 'logistics', 'edit');
  const canDelete = P.can(role, 'logistics', 'delete');

  let records = [];
  let expeditions = [];
  let state = { search: '', type: '', status: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading transport records...');
    try {
      const [lRes, eRes] = await Promise.all([
        window.sb.from('logistics').select('*').order('created_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name')
      ]);
      if (lRes.error) throw lRes.error;
      records = lRes.data || [];
      expeditions = eRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function expName(id) {
    const e = expeditions.find(x => x.id === id);
    return e ? `${e.expedition_code}` : '—';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.type && (r.transport_type || '') !== state.type) return false;
      if (state.status && String(r.transport_status || '').toLowerCase() !== state.status.toLowerCase()) return false;
      if (q) {
        const hay = `${r.transport_code} ${r.vehicle_name} ${r.registration_number} ${r.departure_location} ${r.destination} ${r.cargo_description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const types = [...new Set(records.map(r => r.transport_type).filter(Boolean))].sort();
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="log-search" class="form-control" placeholder="Search code, vehicle, route, cargo..." value="${U.escapeHtml(state.search)}">
            <select id="log-type" class="form-select">
              <option value="">All Types</option>
              ${types.map(t => `<option value="${U.escapeHtml(t)}" ${state.type === t ? 'selected' : ''}>${U.escapeHtml(t)}</option>`).join('')}
            </select>
            <select id="log-status" class="form-select">
              <option value="">All Statuses</option>
              ${['scheduled', 'in_transit', 'delivered', 'delayed', 'cancelled'].map(s => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-log">+ New Transport</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Type / Vehicle</th>
                  <th>Expedition</th>
                  <th>Route</th>
                  <th>Departure</th>
                  <th>Expected Arrival</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.transport_code)}</strong></td>
                    <td>${U.escapeHtml(r.transport_type || '—')} &bull; ${U.escapeHtml(r.vehicle_name || '—')}</td>
                    <td>${U.escapeHtml(expName(r.expedition_id))}</td>
                    <td>${U.escapeHtml(r.departure_location || '—')} &rarr; ${U.escapeHtml(r.destination || '—')}</td>
                    <td>${U.formatDate(r.departure_date)}</td>
                    <td>${U.formatDate(r.expected_arrival)}</td>
                    <td>${U.statusBadge(r.transport_status)}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Edit</button>` : ''}
                      ${canDelete ? `<button type="button" class="btn btn-sm btn-danger btn-del" data-id="${r.id}">Delete</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No transport records found', 'Create a transport manifest or adjust filters.')}
      </div>
    `;

    document.getElementById('log-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('log-type').addEventListener('change', (e) => { state.type = e.target.value; state.page = 1; render(); });
    document.getElementById('log-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-log')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteRecord(b.dataset.id)));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `Transport: ${r.transport_code}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Type &amp; Vehicle</div><div class="detail-val">${U.escapeHtml(r.transport_type)} — ${U.escapeHtml(r.vehicle_name)}</div></div>
          <div class="detail-item"><div class="detail-label">Registration No.</div><div class="detail-val">${U.escapeHtml(r.registration_number || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Expedition</div><div class="detail-val">${U.escapeHtml(expName(r.expedition_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Status</div><div class="detail-val">${U.statusBadge(r.transport_status)}</div></div>
          <div class="detail-item"><div class="detail-label">Departure</div><div class="detail-val">${U.escapeHtml(r.departure_location || '—')} (${U.formatDate(r.departure_date)})</div></div>
          <div class="detail-item"><div class="detail-label">Destination</div><div class="detail-val">${U.escapeHtml(r.destination || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Expected / Actual Arrival</div><div class="detail-val">${U.formatDate(r.expected_arrival)} / ${U.formatDate(r.actual_arrival)}</div></div>
          <div class="detail-item"><div class="detail-label">Coordinates</div><div class="detail-val">${r.latitude ?? '—'}, ${r.longitude ?? '—'}</div></div>
          <div class="detail-item"><div class="detail-label">Cargo Capacity</div><div class="detail-val">${U.escapeHtml(r.cargo_capacity || '—')}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Cargo Description</div><div class="detail-val">${U.escapeHtml(r.cargo_description || '—')}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Notes</div><div class="detail-val">${U.escapeHtml(r.notes || '—')}</div></div>
        </div>
      `
    });
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || { transport_code: U.generateCode('TRN'), transport_type: 'Icebreaker', transport_status: 'scheduled' };
    const overlay = U.openModal({
      title: isEdit ? `Edit Transport: ${r.transport_code}` : 'Create Transport Record',
      size: 'lg',
      bodyHtml: `
        <form id="log-form" class="form-grid">
          <div class="form-group"><label>Transport Code *</label><input type="text" id="l-code" class="form-control" required value="${U.escapeHtml(r.transport_code || '')}"></div>
          <div class="form-group"><label>Transport Type *</label><input type="text" id="l-type" class="form-control" required value="${U.escapeHtml(r.transport_type || '')}" placeholder="Icebreaker, Ski-Plane, Snowcat"></div>
          <div class="form-group"><label>Vehicle Name *</label><input type="text" id="l-veh" class="form-control" required value="${U.escapeHtml(r.vehicle_name || '')}"></div>
          <div class="form-group"><label>Registration Number</label><input type="text" id="l-reg" class="form-control" value="${U.escapeHtml(r.registration_number || '')}"></div>
          <div class="form-group"><label>Expedition</label>
            <select id="l-exp" class="form-select">
              <option value="">-- Unassigned --</option>
              ${expeditions.map(e => `<option value="${e.id}" ${r.expedition_id === e.id ? 'selected' : ''}>${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Status</label>
            <select id="l-status" class="form-select">
              ${['scheduled', 'in_transit', 'delivered', 'delayed', 'cancelled'].map(s => `<option value="${s}" ${r.transport_status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Departure Location *</label><input type="text" id="l-dep" class="form-control" required value="${U.escapeHtml(r.departure_location || '')}"></div>
          <div class="form-group"><label>Destination *</label><input type="text" id="l-dest" class="form-control" required value="${U.escapeHtml(r.destination || '')}"></div>
          <div class="form-group"><label>Departure Date</label><input type="date" id="l-ddate" class="form-control" value="${r.departure_date ? String(r.departure_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Expected Arrival</label><input type="date" id="l-edate" class="form-control" value="${r.expected_arrival ? String(r.expected_arrival).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Actual Arrival</label><input type="date" id="l-adate" class="form-control" value="${r.actual_arrival ? String(r.actual_arrival).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Cargo Capacity</label><input type="text" id="l-cap" class="form-control" value="${U.escapeHtml(r.cargo_capacity || '')}" placeholder="e.g. 25 Tons"></div>
          <div class="form-group"><label>Latitude</label><input type="number" step="any" id="l-lat" class="form-control" value="${r.latitude ?? ''}"></div>
          <div class="form-group"><label>Longitude</label><input type="number" step="any" id="l-lng" class="form-control" value="${r.longitude ?? ''}"></div>
          <div class="form-group full"><label>Cargo Description</label><textarea id="l-cargo" class="form-control">${U.escapeHtml(r.cargo_description || '')}</textarea></div>
          <div class="form-group full"><label>Notes</label><textarea id="l-notes" class="form-control">${U.escapeHtml(r.notes || '')}</textarea></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="log-form" class="btn btn-primary" id="save-log-btn">${isEdit ? 'Update' : 'Save Transport'}</button>
      `
    });

    overlay.querySelector('#log-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-log-btn');
      btn.disabled = true;
      const payload = {
        transport_code: document.getElementById('l-code').value.trim(),
        transport_type: document.getElementById('l-type').value.trim(),
        vehicle_name: document.getElementById('l-veh').value.trim(),
        registration_number: document.getElementById('l-reg').value.trim() || null,
        expedition_id: document.getElementById('l-exp').value || null,
        transport_status: document.getElementById('l-status').value,
        departure_location: document.getElementById('l-dep').value.trim(),
        destination: document.getElementById('l-dest').value.trim(),
        departure_date: document.getElementById('l-ddate').value || null,
        expected_arrival: document.getElementById('l-edate').value || null,
        actual_arrival: document.getElementById('l-adate').value || null,
        cargo_capacity: document.getElementById('l-cap').value.trim() || null,
        latitude: document.getElementById('l-lat').value !== '' ? Number(document.getElementById('l-lat').value) : null,
        longitude: document.getElementById('l-lng').value !== '' ? Number(document.getElementById('l-lng').value) : null,
        cargo_description: document.getElementById('l-cargo').value.trim() || null,
        notes: document.getElementById('l-notes').value.trim() || null
      };
      try {
        const res = isEdit
          ? await window.sb.from('logistics').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('logistics').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'logistics', `${isEdit ? 'Updated' : 'Created'} transport ${payload.transport_code}`, res.data?.id);
        U.closeModal();
        U.showToast('Transport record saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  async function deleteRecord(id) {
    const rec = records.find(x => x.id === id);
    const ok = await U.confirmDialog({
      title: 'Delete Transport Record',
      message: `Delete transport "${rec?.transport_code || id}"?`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from('logistics').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'logistics', `Deleted transport ${rec?.transport_code}`, id);
      U.showToast('Transport record deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
