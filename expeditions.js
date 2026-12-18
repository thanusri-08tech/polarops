/**
 * Expedition Management Module
 * Full CRUD, search, region/status filtering, sorting, pagination, and rich detail view
 * showing associated personnel, assets, logistics, inventory, and weather records.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'expeditions',
    title: 'Expeditions',
    breadcrumb: ['Operations']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  let records = [];
  let managers = [];
  let state = { search: '', region: '', status: '', sortCol: 'start_date', sortDir: 'desc', page: 1 };

  const canCreate = P.can(role, 'expeditions', 'create');
  const canEdit = P.can(role, 'expeditions', 'edit');
  const canDelete = P.can(role, 'expeditions', 'delete');

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading expeditions...');
    try {
      const [expRes, profRes] = await Promise.all([
        window.sb.from('expeditions').select('*').order('created_at', { ascending: false }),
        window.sb.from('profiles').select('id, full_name, email')
      ]);
      if (expRes.error) throw expRes.error;
      records = expRes.data || [];
      managers = profRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function managerName(id) {
    const m = managers.find(p => p.id === id);
    return m ? (m.full_name || m.email) : 'Unassigned';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records
      .filter(r => {
        if (state.region && String(r.region || '').toLowerCase() !== state.region.toLowerCase()) return false;
        if (state.status && String(r.status || '').toLowerCase() !== state.status.toLowerCase()) return false;
        if (q) {
          const hay = `${r.expedition_code} ${r.expedition_name} ${r.destination} ${r.research_station} ${r.region}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[state.sortCol] ?? '';
        const bv = b[state.sortCol] ?? '';
        const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
        return state.sortDir === 'asc' ? cmp : -cmp;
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
            <input type="search" id="exp-search" class="form-control" placeholder="Search code, name, station..." value="${U.escapeHtml(state.search)}">
            <select id="exp-region" class="form-select">
              <option value="">All Regions</option>
              <option value="Arctic" ${state.region === 'Arctic' ? 'selected' : ''}>Arctic</option>
              <option value="Antarctic" ${state.region === 'Antarctic' ? 'selected' : ''}>Antarctic</option>
            </select>
            <select id="exp-status" class="form-select">
              <option value="">All Statuses</option>
              <option value="planned" ${state.status === 'planned' ? 'selected' : ''}>Planned</option>
              <option value="active" ${state.status === 'active' ? 'selected' : ''}>Active</option>
              <option value="completed" ${state.status === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="on_hold" ${state.status === 'on_hold' ? 'selected' : ''}>On Hold</option>
              <option value="cancelled" ${state.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-exp">+ New Expedition</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="sortable" data-sort="expedition_code">Code</th>
                  <th class="sortable" data-sort="expedition_name">Expedition</th>
                  <th class="sortable" data-sort="region">Region</th>
                  <th>Station / Destination</th>
                  <th>Manager</th>
                  <th class="sortable" data-sort="start_date">Dates</th>
                  <th class="sortable" data-sort="progress">Progress</th>
                  <th class="sortable" data-sort="status">Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.expedition_code)}</strong></td>
                    <td>${U.escapeHtml(r.expedition_name)}</td>
                    <td>${U.escapeHtml(r.region || '—')}</td>
                    <td>${U.escapeHtml(r.research_station || r.destination || '—')}</td>
                    <td>${U.escapeHtml(managerName(r.manager_id))}</td>
                    <td>${U.formatDate(r.start_date)} – ${U.formatDate(r.end_date)}</td>
                    <td>${Number(r.progress || 0)}%</td>
                    <td>${U.statusBadge(r.status)}</td>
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
        ` : U.renderEmpty('No expeditions found', 'Adjust your filters or create a new expedition.')}
      </div>
    `;

    document.getElementById('exp-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('exp-region').addEventListener('change', (e) => { state.region = e.target.value; state.page = 1; render(); });
    document.getElementById('exp-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-exp')?.addEventListener('click', () => openFormModal());

    container.querySelectorAll('th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (state.sortCol === col) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortCol = col; state.sortDir = 'asc'; }
        render();
      });
    });

    container.querySelectorAll('[data-page]').forEach(btn => {
      btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); });
    });

    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteRecord(b.dataset.id)));
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || {
      expedition_code: U.generateCode('EXP'),
      region: 'Arctic',
      status: 'planned',
      progress: 0
    };

    const overlay = U.openModal({
      title: isEdit ? `Edit Expedition: ${r.expedition_code}` : 'Create New Expedition',
      size: 'lg',
      bodyHtml: `
        <form id="exp-form" class="form-grid">
          <div class="form-group">
            <label>Expedition Code *</label>
            <input type="text" id="f-code" class="form-control" required value="${U.escapeHtml(r.expedition_code || '')}">
          </div>
          <div class="form-group">
            <label>Expedition Name *</label>
            <input type="text" id="f-name" class="form-control" required value="${U.escapeHtml(r.expedition_name || '')}">
          </div>
          <div class="form-group">
            <label>Region *</label>
            <select id="f-region" class="form-select" required>
              <option value="Arctic" ${r.region === 'Arctic' ? 'selected' : ''}>Arctic</option>
              <option value="Antarctic" ${r.region === 'Antarctic' ? 'selected' : ''}>Antarctic</option>
            </select>
          </div>
          <div class="form-group">
            <label>Destination</label>
            <input type="text" id="f-dest" class="form-control" value="${U.escapeHtml(r.destination || '')}">
          </div>
          <div class="form-group">
            <label>Research Station</label>
            <input type="text" id="f-station" class="form-control" value="${U.escapeHtml(r.research_station || '')}">
          </div>
          <div class="form-group">
            <label>Expedition Manager</label>
            <select id="f-manager" class="form-select">
              <option value="">-- Unassigned --</option>
              ${managers.map(m => `<option value="${m.id}" ${r.manager_id === m.id ? 'selected' : ''}>${U.escapeHtml(m.full_name || m.email)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Start Date</label>
            <input type="date" id="f-start" class="form-control" value="${r.start_date ? String(r.start_date).slice(0, 10) : ''}">
          </div>
          <div class="form-group">
            <label>End Date</label>
            <input type="date" id="f-end" class="form-control" value="${r.end_date ? String(r.end_date).slice(0, 10) : ''}">
          </div>
          <div class="form-group">
            <label>Status</label>
            <select id="f-status" class="form-select">
              ${['planned', 'active', 'completed', 'on_hold', 'cancelled'].map(s => `<option value="${s}" ${r.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Progress (%)</label>
            <input type="number" id="f-progress" class="form-control" min="0" max="100" value="${Number(r.progress || 0)}">
          </div>
          <div class="form-group">
            <label>Latitude</label>
            <input type="number" step="any" id="f-lat" class="form-control" value="${r.latitude ?? ''}" placeholder="e.g. 78.2232">
          </div>
          <div class="form-group">
            <label>Longitude</label>
            <input type="number" step="any" id="f-lng" class="form-control" value="${r.longitude ?? ''}" placeholder="e.g. 15.6267">
          </div>
          <div class="form-group full">
            <label>Objectives</label>
            <textarea id="f-obj" class="form-control">${U.escapeHtml(r.objectives || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="exp-form" class="btn btn-primary" id="save-exp-btn">${isEdit ? 'Update Expedition' : 'Create Expedition'}</button>
      `
    });

    overlay.querySelector('#exp-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-exp-btn');
      btn.disabled = true;
      const payload = {
        expedition_code: document.getElementById('f-code').value.trim(),
        expedition_name: document.getElementById('f-name').value.trim(),
        region: document.getElementById('f-region').value,
        destination: document.getElementById('f-dest').value.trim() || null,
        research_station: document.getElementById('f-station').value.trim() || null,
        manager_id: document.getElementById('f-manager').value || null,
        start_date: document.getElementById('f-start').value || null,
        end_date: document.getElementById('f-end').value || null,
        status: document.getElementById('f-status').value,
        progress: Number(document.getElementById('f-progress').value || 0),
        latitude: document.getElementById('f-lat').value !== '' ? Number(document.getElementById('f-lat').value) : null,
        longitude: document.getElementById('f-lng').value !== '' ? Number(document.getElementById('f-lng').value) : null,
        objectives: document.getElementById('f-obj').value.trim() || null
      };

      try {
        const res = isEdit
          ? await window.sb.from('expeditions').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('expeditions').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'expeditions', `${isEdit ? 'Updated' : 'Created'} expedition ${payload.expedition_code}`, res.data?.id);
        U.closeModal();
        U.showToast(`Expedition ${isEdit ? 'updated' : 'created'} successfully.`, 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message || 'Operation failed.', 'danger');
        btn.disabled = false;
      }
    });
  }

  async function openDetailsModal(id) {
    const exp = records.find(x => x.id === id);
    if (!exp) return;

    const overlay = U.openModal({
      title: `${exp.expedition_code} — ${exp.expedition_name}`,
      size: 'lg',
      bodyHtml: U.renderLoading('Loading associated expedition records...')
    });

    try {
      const [membersRes, assetsRes, logiRes, invRes, weatherRes] = await Promise.all([
        window.sb.from('expedition_members').select('id, assigned_role, status, team_members(full_name, designation)').eq('expedition_id', id),
        window.sb.from('assets').select('asset_code, asset_name, category, availability_status').eq('expedition_id', id),
        window.sb.from('logistics').select('transport_code, vehicle_name, transport_status, departure_date').eq('expedition_id', id),
        window.sb.from('inventory_items').select('item_code, item_name, quantity, unit').eq('expedition_id', id),
        window.sb.from('weather_records').select('location_name, temperature, weather_condition, alert_level, recorded_at').eq('expedition_id', id).order('recorded_at', { ascending: false }).limit(5)
      ]);

      const members = membersRes.data || [];
      const assets = assetsRes.data || [];
      const logistics = logiRes.data || [];
      const inventory = invRes.data || [];
      const weather = weatherRes.data || [];

      overlay.querySelector('.modal-body').innerHTML = `
        <div class="detail-grid mb-2">
          <div class="detail-item"><div class="detail-label">Region</div><div class="detail-val">${U.escapeHtml(exp.region || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Status &amp; Progress</div><div class="detail-val">${U.statusBadge(exp.status)} (${Number(exp.progress || 0)}%)</div></div>
          <div class="detail-item"><div class="detail-label">Station / Destination</div><div class="detail-val">${U.escapeHtml(exp.research_station || '—')} / ${U.escapeHtml(exp.destination || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Manager</div><div class="detail-val">${U.escapeHtml(managerName(exp.manager_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Schedule</div><div class="detail-val">${U.formatDate(exp.start_date)} to ${U.formatDate(exp.end_date)}</div></div>
          <div class="detail-item"><div class="detail-label">Coordinates</div><div class="detail-val">${exp.latitude ?? '—'}, ${exp.longitude ?? '—'}</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Objectives</div><div class="detail-val">${U.escapeHtml(exp.objectives || 'None specified')}</div></div>
        </div>

        <h4 class="mt-2">Assigned Personnel (${members.length})</h4>
        <p class="text-muted">${members.length ? members.map(m => `${U.escapeHtml(m.team_members?.full_name || 'Member')} (${U.escapeHtml(m.assigned_role || m.status || 'Assigned')})`).join(', ') : 'No personnel assigned.'}</p>

        <h4 class="mt-2">Assigned Assets (${assets.length})</h4>
        <p class="text-muted">${assets.length ? assets.map(a => `${U.escapeHtml(a.asset_code)}: ${U.escapeHtml(a.asset_name)}`).join(' | ') : 'No assets assigned.'}</p>

        <h4 class="mt-2">Logistics (${logistics.length}) &bull; Inventory (${inventory.length}) &bull; Weather (${weather.length})</h4>
        <p class="text-muted">
          Logistics: ${logistics.length ? logistics.map(l => `${U.escapeHtml(l.transport_code)} (${U.escapeHtml(l.transport_status)})`).join(', ') : 'None'}<br>
          Inventory: ${inventory.length ? inventory.map(i => `${U.escapeHtml(i.item_name)}: ${i.quantity} ${U.escapeHtml(i.unit || '')}`).join(', ') : 'None'}<br>
          Recent Weather: ${weather.length ? weather.map(w => `${U.escapeHtml(w.location_name || 'Station')}: ${w.temperature ?? '—'}°C (${U.escapeHtml(w.weather_condition || '—')})`).join(' | ') : 'No observations'}
        </p>
      `;
    } catch (err) {
      overlay.querySelector('.modal-body').innerHTML = U.renderError(err.message);
    }
  }

  async function deleteRecord(id) {
    const exp = records.find(x => x.id === id);
    const ok = await U.confirmDialog({
      title: 'Delete Expedition',
      message: `Are you sure you want to delete expedition "${exp?.expedition_name || id}"? This action cannot be undone.`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from('expeditions').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'expeditions', `Deleted expedition ${exp?.expedition_code}`, id);
      U.showToast('Expedition deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message || 'Could not delete expedition.', 'danger');
    }
  }

  await loadData();
})();
