/**
 * Emergency Incident Management Module
 * Supports Low, Medium, High, and Critical severity levels, responder assignment,
 * and resolution workflows. Restricted for viewer role.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'emergencies',
    title: 'Emergency Incidents',
    breadcrumb: ['Field & Safety']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'emergencies', 'create');
  const canEdit = P.can(role, 'emergencies', 'edit');
  const canViewDetails = P.can(role, 'emergencies', 'viewDetails');

  let records = [];
  let expeditions = [];
  let profiles = [];
  let state = { search: '', severity: '', status: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading emergency incident log...');
    try {
      const [emRes, exRes, prRes] = await Promise.all([
        window.sb.from('emergency_incidents').select('*').order('reported_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name'),
        window.sb.from('profiles').select('id, full_name, email')
      ]);
      if (emRes.error) throw emRes.error;
      records = emRes.data || [];
      expeditions = exRes.data || [];
      profiles = prRes.data || [];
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
      if (state.severity && String(r.severity || '').toLowerCase() !== state.severity.toLowerCase()) return false;
      if (state.status && String(r.incident_status || '').toLowerCase() !== state.status.toLowerCase()) return false;
      if (q) {
        const hay = `${r.incident_code} ${r.incident_category} ${r.location_description} ${r.incident_description}`.toLowerCase();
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
            <input type="search" id="em-search" class="form-control" placeholder="Search code, category, location..." value="${U.escapeHtml(state.search)}">
            <select id="em-sev" class="form-select">
              <option value="">All Severities</option>
              ${['low', 'medium', 'high', 'critical'].map(s => `<option value="${s}" ${state.severity === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <select id="em-status" class="form-select">
              <option value="">All Statuses</option>
              ${['open', 'investigating', 'responding', 'resolved'].map(s => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-danger" id="btn-add-em">+ Report Incident</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Expedition</th>
                  <th>Category</th>
                  <th>Severity</th>
                  <th>Location</th>
                  <th>Reported</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.incident_code)}</strong></td>
                    <td>${U.escapeHtml(expLabel(r.expedition_id))}</td>
                    <td>${U.escapeHtml(r.incident_category || '—')}</td>
                    <td>${U.statusBadge(r.severity)}</td>
                    <td>${U.escapeHtml(r.location_description || '—')}</td>
                    <td>${U.formatDateTime(r.reported_at)}</td>
                    <td>${U.statusBadge(r.incident_status)}</td>
                    <td class="actions-cell">
                      ${canViewDetails ? `<button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>` : '<span class="text-muted">Restricted</span>'}
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-accent btn-edit" data-id="${r.id}">Respond</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No emergency incidents', 'No incidents match your current filter.')}
      </div>
    `;

    document.getElementById('em-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('em-sev').addEventListener('change', (e) => { state.severity = e.target.value; state.page = 1; render(); });
    document.getElementById('em-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-em')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `Incident ${r.incident_code}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Category</div><div class="detail-val">${U.escapeHtml(r.incident_category || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Severity</div><div class="detail-val">${U.statusBadge(r.severity)}</div></div>
          <div class="detail-item"><div class="detail-label">Status</div><div class="detail-val">${U.statusBadge(r.incident_status)}</div></div>
          <div class="detail-item"><div class="detail-label">Expedition</div><div class="detail-val">${U.escapeHtml(expLabel(r.expedition_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Location</div><div class="detail-val">${U.escapeHtml(r.location_description || '—')} (${r.latitude ?? '—'}, ${r.longitude ?? '—'})</div></div>
          <div class="detail-item"><div class="detail-label">Reporter</div><div class="detail-val">${U.escapeHtml(userLabel(r.reported_by))}</div></div>
          <div class="detail-item"><div class="detail-label">Assigned Responder</div><div class="detail-val">${U.escapeHtml(userLabel(r.assigned_responder))}</div></div>
          <div class="detail-item"><div class="detail-label">Reported / Resolved</div><div class="detail-val">${U.formatDateTime(r.reported_at)} / ${U.formatDateTime(r.resolved_at)}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Description</div><div class="detail-val">${U.escapeHtml(r.incident_description || '—')}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Resolution Details</div><div class="detail-val">${U.escapeHtml(r.resolution_details || 'Pending resolution')}</div></div>
        </div>
      `
    });
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || { incident_code: U.generateCode('INC'), severity: 'medium', incident_status: 'open' };
    const overlay = U.openModal({
      title: isEdit ? `Update Incident: ${r.incident_code}` : 'Report Emergency Incident',
      size: 'lg',
      bodyHtml: `
        <form id="em-form" class="form-grid">
          <div class="form-group"><label>Incident Code *</label><input type="text" id="e-code" class="form-control" required value="${U.escapeHtml(r.incident_code || '')}"></div>
          <div class="form-group"><label>Expedition</label>
            <select id="e-exp" class="form-select">
              <option value="">-- Select Expedition --</option>
              ${expeditions.map(e => `<option value="${e.id}" ${r.expedition_id === e.id ? 'selected' : ''}>${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Category *</label><input type="text" id="e-cat" class="form-control" required value="${U.escapeHtml(r.incident_category || '')}" placeholder="Medical, Weather, Equipment, Crevasse"></div>
          <div class="form-group"><label>Severity *</label>
            <select id="e-sev" class="form-select" required>
              ${['low', 'medium', 'high', 'critical'].map(s => `<option value="${s}" ${r.severity === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Location Description *</label><input type="text" id="e-loc" class="form-control" required value="${U.escapeHtml(r.location_description || '')}"></div>
          <div class="form-group"><label>Status</label>
            <select id="e-status" class="form-select" ${!canEdit ? 'disabled' : ''}>
              ${['open', 'investigating', 'responding', 'resolved'].map(s => `<option value="${s}" ${r.incident_status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Latitude</label><input type="number" step="any" id="e-lat" class="form-control" value="${r.latitude ?? ''}"></div>
          <div class="form-group"><label>Longitude</label><input type="number" step="any" id="e-lng" class="form-control" value="${r.longitude ?? ''}"></div>
          ${canEdit ? `
            <div class="form-group full"><label>Assigned Responder</label>
              <select id="e-resp" class="form-select">
                <option value="">-- Unassigned --</option>
                ${profiles.map(p => `<option value="${p.id}" ${r.assigned_responder === p.id ? 'selected' : ''}>${U.escapeHtml(p.full_name || p.email)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
          <div class="form-group full"><label>Incident Description *</label><textarea id="e-desc" class="form-control" required>${U.escapeHtml(r.incident_description || '')}</textarea></div>
          ${isEdit && canEdit ? `<div class="form-group full"><label>Resolution Details</label><textarea id="e-res" class="form-control">${U.escapeHtml(r.resolution_details || '')}</textarea></div>` : ''}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="em-form" class="btn btn-danger" id="save-em-btn">${isEdit ? 'Update Incident' : 'Submit Emergency Report'}</button>
      `
    });

    overlay.querySelector('#em-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-em-btn');
      btn.disabled = true;
      const newStatus = canEdit ? document.getElementById('e-status').value : 'open';
      const payload = {
        incident_code: document.getElementById('e-code').value.trim(),
        expedition_id: document.getElementById('e-exp').value || null,
        incident_category: document.getElementById('e-cat').value.trim(),
        severity: document.getElementById('e-sev').value,
        location_description: document.getElementById('e-loc').value.trim(),
        incident_status: newStatus,
        latitude: document.getElementById('e-lat').value !== '' ? Number(document.getElementById('e-lat').value) : null,
        longitude: document.getElementById('e-lng').value !== '' ? Number(document.getElementById('e-lng').value) : null,
        incident_description: document.getElementById('e-desc').value.trim()
      };
      if (!isEdit) {
        payload.reported_by = session.user.id;
        payload.reported_at = new Date().toISOString();
      }
      if (canEdit) {
        payload.assigned_responder = document.getElementById('e-resp')?.value || null;
        if (isEdit) payload.resolution_details = document.getElementById('e-res')?.value.trim() || null;
        if (newStatus === 'resolved' && !r.resolved_at) payload.resolved_at = new Date().toISOString();
      }
      try {
        const res = isEdit
          ? await window.sb.from('emergency_incidents').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('emergency_incidents').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'REPORT', 'emergencies', `${isEdit ? 'Updated' : 'Reported'} emergency ${payload.incident_code}`, res.data?.id);
        U.closeModal();
        U.showToast('Emergency incident saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  await loadData();
})();
