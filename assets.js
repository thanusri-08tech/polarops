/**
 * Asset Management Module
 * Full CRUD, search, category/condition/availability filtering, asset assignment & return workflows.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'assets',
    title: 'Asset Management',
    breadcrumb: ['Operations']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'assets', 'create');
  const canEdit = P.can(role, 'assets', 'edit');
  const canDelete = P.can(role, 'assets', 'delete');
  const canAssign = P.can(role, 'assets', 'assign');

  let records = [];
  let expeditions = [];
  let personnel = [];
  let state = { search: '', category: '', availability: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading assets...');
    try {
      const [aRes, eRes, pRes] = await Promise.all([
        window.sb.from('assets').select('*').order('created_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name'),
        window.sb.from('team_members').select('id, full_name, employee_code')
      ]);
      if (aRes.error) throw aRes.error;
      records = aRes.data || [];
      expeditions = eRes.data || [];
      personnel = pRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function expLabel(id) {
    const e = expeditions.find(x => x.id === id);
    return e ? `${e.expedition_code}` : '—';
  }

  function personLabel(id) {
    const p = personnel.find(x => x.id === id);
    return p ? p.full_name : '—';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.category && (r.category || '') !== state.category) return false;
      if (state.availability && String(r.availability_status || '').toLowerCase() !== state.availability.toLowerCase()) return false;
      if (q) {
        const hay = `${r.asset_code} ${r.asset_name} ${r.category} ${r.manufacturer} ${r.model} ${r.serial_number} ${r.current_location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const cats = [...new Set(records.map(r => r.category).filter(Boolean))].sort();
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="ast-search" class="form-control" placeholder="Search code, name, serial, location..." value="${U.escapeHtml(state.search)}">
            <select id="ast-cat" class="form-select">
              <option value="">All Categories</option>
              ${cats.map(c => `<option value="${U.escapeHtml(c)}" ${state.category === c ? 'selected' : ''}>${U.escapeHtml(c)}</option>`).join('')}
            </select>
            <select id="ast-avail" class="form-select">
              <option value="">All Availability</option>
              <option value="available" ${state.availability === 'available' ? 'selected' : ''}>Available</option>
              <option value="assigned" ${state.availability === 'assigned' ? 'selected' : ''}>Assigned</option>
              <option value="maintenance" ${state.availability === 'maintenance' ? 'selected' : ''}>Maintenance</option>
              <option value="retired" ${state.availability === 'retired' ? 'selected' : ''}>Retired</option>
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-ast">+ Add Asset</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Asset Name</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Condition</th>
                  <th>Availability</th>
                  <th>Expedition / Holder</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.asset_code)}</strong></td>
                    <td>${U.escapeHtml(r.asset_name)}</td>
                    <td>${U.escapeHtml(r.category || '—')}</td>
                    <td>${U.escapeHtml(r.current_location || '—')}</td>
                    <td>${U.statusBadge(r.condition_status)}</td>
                    <td>${U.statusBadge(r.availability_status)}</td>
                    <td>${U.escapeHtml(expLabel(r.expedition_id))} / ${U.escapeHtml(personLabel(r.assigned_to))}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Edit</button>` : ''}
                      ${canAssign && r.availability_status === 'available' ? `<button type="button" class="btn btn-sm btn-accent btn-assign" data-id="${r.id}">Assign</button>` : ''}
                      ${canAssign && r.availability_status === 'assigned' ? `<button type="button" class="btn btn-sm btn-secondary btn-return" data-id="${r.id}">Return</button>` : ''}
                      ${canDelete ? `<button type="button" class="btn btn-sm btn-danger btn-del" data-id="${r.id}">Delete</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No assets found', 'Adjust filters or register a new asset.')}
      </div>
    `;

    document.getElementById('ast-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('ast-cat').addEventListener('change', (e) => { state.category = e.target.value; state.page = 1; render(); });
    document.getElementById('ast-avail').addEventListener('change', (e) => { state.availability = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-ast')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-assign').forEach(b => b.addEventListener('click', () => openAssignModal(b.dataset.id)));
    container.querySelectorAll('.btn-return').forEach(b => b.addEventListener('click', () => returnAsset(b.dataset.id)));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteAsset(b.dataset.id)));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `${r.asset_code} — ${r.asset_name}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Category</div><div class="detail-val">${U.escapeHtml(r.category || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Manufacturer / Model</div><div class="detail-val">${U.escapeHtml(r.manufacturer || '—')} / ${U.escapeHtml(r.model || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Serial Number</div><div class="detail-val">${U.escapeHtml(r.serial_number || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Purchase Date &amp; Cost</div><div class="detail-val">${U.formatDate(r.purchase_date)} (${U.formatCurrency(r.purchase_cost)})</div></div>
          <div class="detail-item"><div class="detail-label">Current Location</div><div class="detail-val">${U.escapeHtml(r.current_location || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Coordinates</div><div class="detail-val">${r.latitude ?? '—'}, ${r.longitude ?? '—'}</div></div>
          <div class="detail-item"><div class="detail-label">Condition</div><div class="detail-val">${U.statusBadge(r.condition_status)}</div></div>
          <div class="detail-item"><div class="detail-label">Availability</div><div class="detail-val">${U.statusBadge(r.availability_status)}</div></div>
          <div class="detail-item"><div class="detail-label">Last Maintenance</div><div class="detail-val">${U.formatDate(r.last_maintenance_date)}</div></div>
          <div class="detail-item"><div class="detail-label">Next Maintenance</div><div class="detail-val">${U.formatDate(r.next_maintenance_date)}</div></div>
          <div class="detail-item"><div class="detail-label">Expedition</div><div class="detail-val">${U.escapeHtml(expLabel(r.expedition_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Assigned Personnel</div><div class="detail-val">${U.escapeHtml(personLabel(r.assigned_to))}</div></div>
        </div>
      `
    });
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || { asset_code: U.generateCode('AST'), condition_status: 'good', availability_status: 'available' };
    const overlay = U.openModal({
      title: isEdit ? `Edit Asset: ${r.asset_code}` : 'Register New Asset',
      size: 'lg',
      bodyHtml: `
        <form id="ast-form" class="form-grid">
          <div class="form-group"><label>Asset Code *</label><input type="text" id="a-code" class="form-control" required value="${U.escapeHtml(r.asset_code || '')}"></div>
          <div class="form-group"><label>Asset Name *</label><input type="text" id="a-name" class="form-control" required value="${U.escapeHtml(r.asset_name || '')}"></div>
          <div class="form-group"><label>Category *</label><input type="text" id="a-cat" class="form-control" required value="${U.escapeHtml(r.category || '')}" placeholder="e.g. Vehicle, Sensor, Comms"></div>
          <div class="form-group"><label>Manufacturer</label><input type="text" id="a-mfg" class="form-control" value="${U.escapeHtml(r.manufacturer || '')}"></div>
          <div class="form-group"><label>Model</label><input type="text" id="a-model" class="form-control" value="${U.escapeHtml(r.model || '')}"></div>
          <div class="form-group"><label>Serial Number</label><input type="text" id="a-serial" class="form-control" value="${U.escapeHtml(r.serial_number || '')}"></div>
          <div class="form-group"><label>Purchase Date</label><input type="date" id="a-pdate" class="form-control" value="${r.purchase_date ? String(r.purchase_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Purchase Cost (USD)</label><input type="number" step="0.01" id="a-pcost" class="form-control" value="${r.purchase_cost ?? ''}"></div>
          <div class="form-group"><label>Current Location</label><input type="text" id="a-loc" class="form-control" value="${U.escapeHtml(r.current_location || '')}"></div>
          <div class="form-group"><label>Condition</label>
            <select id="a-cond" class="form-select">
              ${['excellent', 'good', 'fair', 'poor', 'damaged'].map(s => `<option value="${s}" ${r.condition_status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Availability</label>
            <select id="a-avail" class="form-select">
              ${['available', 'assigned', 'maintenance', 'retired'].map(s => `<option value="${s}" ${r.availability_status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Last Maintenance Date</label><input type="date" id="a-lmaint" class="form-control" value="${r.last_maintenance_date ? String(r.last_maintenance_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Next Maintenance Date</label><input type="date" id="a-nmaint" class="form-control" value="${r.next_maintenance_date ? String(r.next_maintenance_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Latitude</label><input type="number" step="any" id="a-lat" class="form-control" value="${r.latitude ?? ''}"></div>
          <div class="form-group"><label>Longitude</label><input type="number" step="any" id="a-lng" class="form-control" value="${r.longitude ?? ''}"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="ast-form" class="btn btn-primary" id="save-ast-btn">${isEdit ? 'Update Asset' : 'Save Asset'}</button>
      `
    });

    overlay.querySelector('#ast-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-ast-btn');
      btn.disabled = true;
      const payload = {
        asset_code: document.getElementById('a-code').value.trim(),
        asset_name: document.getElementById('a-name').value.trim(),
        category: document.getElementById('a-cat').value.trim(),
        manufacturer: document.getElementById('a-mfg').value.trim() || null,
        model: document.getElementById('a-model').value.trim() || null,
        serial_number: document.getElementById('a-serial').value.trim() || null,
        purchase_date: document.getElementById('a-pdate').value || null,
        purchase_cost: document.getElementById('a-pcost').value !== '' ? Number(document.getElementById('a-pcost').value) : null,
        current_location: document.getElementById('a-loc').value.trim() || null,
        condition_status: document.getElementById('a-cond').value,
        availability_status: document.getElementById('a-avail').value,
        last_maintenance_date: document.getElementById('a-lmaint').value || null,
        next_maintenance_date: document.getElementById('a-nmaint').value || null,
        latitude: document.getElementById('a-lat').value !== '' ? Number(document.getElementById('a-lat').value) : null,
        longitude: document.getElementById('a-lng').value !== '' ? Number(document.getElementById('a-lng').value) : null
      };
      try {
        const res = isEdit
          ? await window.sb.from('assets').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('assets').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'assets', `${isEdit ? 'Updated' : 'Created'} asset ${payload.asset_code}`, res.data?.id);
        U.closeModal();
        U.showToast('Asset saved successfully.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  function openAssignModal(assetId) {
    const asset = records.find(x => x.id === assetId);
    const overlay = U.openModal({
      title: `Assign Asset: ${asset?.asset_code || ''}`,
      size: 'sm',
      bodyHtml: `
        <form id="ast-assign-form" class="form-grid">
          <div class="form-group full">
            <label>Expedition</label>
            <select id="as-exp" class="form-select">
              <option value="">-- Optional Expedition --</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label>Personnel *</label>
            <select id="as-per" class="form-select" required>
              <option value="">-- Select Personnel --</option>
              ${personnel.map(p => `<option value="${p.id}">${U.escapeHtml(p.employee_code)} — ${U.escapeHtml(p.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label>Notes</label>
            <textarea id="as-notes" class="form-control"></textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="ast-assign-form" class="btn btn-primary" id="save-as-btn">Assign Asset</button>
      `
    });
    overlay.querySelector('#ast-assign-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-as-btn');
      btn.disabled = true;
      const expId = document.getElementById('as-exp').value || null;
      const memberId = document.getElementById('as-per').value;
      const notes = document.getElementById('as-notes').value.trim() || null;
      try {
        const { error: logErr } = await window.sb.from('asset_assignments').insert({
          asset_id: assetId,
          expedition_id: expId,
          team_member_id: memberId,
          assigned_date: new Date().toISOString().slice(0, 10),
          assignment_status: 'active',
          notes
        });
        if (logErr) throw logErr;
        const { error: updErr } = await window.sb.from('assets').update({
          expedition_id: expId,
          assigned_to: memberId,
          availability_status: 'assigned'
        }).eq('id', assetId);
        if (updErr) throw updErr;
        await U.logActivity('ASSIGN', 'assets', `Assigned asset ${asset?.asset_code}`, assetId);
        U.closeModal();
        U.showToast('Asset assigned.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  async function returnAsset(assetId) {
    const asset = records.find(x => x.id === assetId);
    const ok = await U.confirmDialog({
      title: 'Return Asset',
      message: `Mark asset ${asset?.asset_code} as returned and available?`,
      confirmText: 'Confirm Return'
    });
    if (!ok) return;
    try {
      await window.sb.from('asset_assignments')
        .update({ assignment_status: 'returned', returned_date: new Date().toISOString().slice(0, 10) })
        .eq('asset_id', assetId)
        .eq('assignment_status', 'active');
      const { error } = await window.sb.from('assets').update({
        expedition_id: null,
        assigned_to: null,
        availability_status: 'available'
      }).eq('id', assetId);
      if (error) throw error;
      await U.logActivity('RETURN', 'assets', `Returned asset ${asset?.asset_code}`, assetId);
      U.showToast('Asset returned to available pool.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  async function deleteAsset(id) {
    const asset = records.find(x => x.id === id);
    const ok = await U.confirmDialog({
      title: 'Delete Asset',
      message: `Delete asset "${asset?.asset_name || id}"?`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from('assets').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'assets', `Deleted asset ${asset?.asset_code}`, id);
      U.showToast('Asset deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
