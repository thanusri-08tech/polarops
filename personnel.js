/**
 * Personnel Management Module
 * Directory, add/edit personnel, expedition assignment management, and role-based
 * restriction of sensitive fields (email, phone, emergency contact).
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'personnel',
    title: 'Personnel Directory',
    breadcrumb: ['Operations']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'personnel', 'create');
  const canEdit = P.can(role, 'personnel', 'edit');
  const canViewSensitive = P.can(role, 'personnel', 'viewSensitive');

  let records = [];
  let expeditions = [];
  let assignments = [];
  let state = { search: '', department: '', availability: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading personnel directory...');
    try {
      const [teamRes, expRes, assignRes] = await Promise.all([
        window.sb.from('team_members').select('*').order('full_name', { ascending: true }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name'),
        window.sb.from('expedition_members').select('id, expedition_id, team_member_id, assigned_role, status')
      ]);
      if (teamRes.error) throw teamRes.error;
      records = teamRes.data || [];
      expeditions = expRes.data || [];
      assignments = assignRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.department && (r.department || '') !== state.department) return false;
      if (state.availability && String(r.availability || '').toLowerCase() !== state.availability.toLowerCase()) return false;
      if (q) {
        const hay = `${r.employee_code} ${r.full_name} ${r.designation} ${r.department} ${r.qualification}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function memberExpeditions(memberId) {
    const list = assignments.filter(a => a.team_member_id === memberId);
    if (!list.length) return 'Unassigned';
    return list.map(a => {
      const e = expeditions.find(x => x.id === a.expedition_id);
      return e ? e.expedition_code : 'Expedition';
    }).join(', ');
  }

  function render() {
    const depts = [...new Set(records.map(r => r.department).filter(Boolean))].sort();
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="per-search" class="form-control" placeholder="Search code, name, designation..." value="${U.escapeHtml(state.search)}">
            <select id="per-dept" class="form-select">
              <option value="">All Departments</option>
              ${depts.map(d => `<option value="${U.escapeHtml(d)}" ${state.department === d ? 'selected' : ''}>${U.escapeHtml(d)}</option>`).join('')}
            </select>
            <select id="per-avail" class="form-select">
              <option value="">All Availability</option>
              <option value="available" ${state.availability === 'available' ? 'selected' : ''}>Available</option>
              <option value="assigned" ${state.availability === 'assigned' ? 'selected' : ''}>Assigned</option>
              <option value="on_leave" ${state.availability === 'on_leave' ? 'selected' : ''}>On Leave</option>
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-per">+ Add Personnel</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Department</th>
                  <th>Expeditions</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.employee_code)}</strong></td>
                    <td>${U.escapeHtml(r.full_name)}</td>
                    <td>${U.escapeHtml(r.designation || '—')}</td>
                    <td>${U.escapeHtml(r.department || '—')}</td>
                    <td>${U.escapeHtml(memberExpeditions(r.id))}</td>
                    <td>${U.statusBadge(r.availability)}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Edit</button>` : ''}
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-accent btn-assign" data-id="${r.id}">Assign</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No personnel found', 'Adjust your filters or add personnel records.')}
      </div>
    `;

    document.getElementById('per-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('per-dept').addEventListener('change', (e) => { state.department = e.target.value; state.page = 1; render(); });
    document.getElementById('per-avail').addEventListener('change', (e) => { state.availability = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-per')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-assign').forEach(b => b.addEventListener('click', () => openAssignModal(b.dataset.id)));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `${r.employee_code} — ${r.full_name}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Designation</div><div class="detail-val">${U.escapeHtml(r.designation || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Department</div><div class="detail-val">${U.escapeHtml(r.department || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Qualification</div><div class="detail-val">${U.escapeHtml(r.qualification || '—')}</div></div>
          <div class="detail-item"><div class="detail-label">Availability</div><div class="detail-val">${U.statusBadge(r.availability)}</div></div>
          <div class="detail-item"><div class="detail-label">Expedition Assignments</div><div class="detail-val">${U.escapeHtml(memberExpeditions(r.id))}</div></div>
          <div class="detail-item"><div class="detail-label">Email</div><div class="detail-val">${canViewSensitive ? U.escapeHtml(r.email || '—') : '<span class="text-muted">Restricted to managers</span>'}</div></div>
          <div class="detail-item"><div class="detail-label">Phone</div><div class="detail-val">${canViewSensitive ? U.escapeHtml(r.phone || '—') : '<span class="text-muted">Restricted to managers</span>'}</div></div>
          <div class="detail-item"><div class="detail-label">Emergency Contact</div><div class="detail-val">${canViewSensitive ? U.escapeHtml(r.emergency_contact || '—') : '<span class="text-muted">Restricted to managers</span>'}</div></div>
        </div>
      `
    });
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || { employee_code: U.generateCode('EMP'), availability: 'available' };
    const overlay = U.openModal({
      title: isEdit ? `Edit Personnel: ${r.full_name}` : 'Add Personnel Member',
      size: 'md',
      bodyHtml: `
        <form id="per-form" class="form-grid">
          <div class="form-group"><label>Employee Code *</label><input type="text" id="p-code" class="form-control" required value="${U.escapeHtml(r.employee_code || '')}"></div>
          <div class="form-group"><label>Full Name *</label><input type="text" id="p-name" class="form-control" required value="${U.escapeHtml(r.full_name || '')}"></div>
          <div class="form-group"><label>Email</label><input type="email" id="p-email" class="form-control" value="${U.escapeHtml(r.email || '')}"></div>
          <div class="form-group"><label>Phone</label><input type="text" id="p-phone" class="form-control" value="${U.escapeHtml(r.phone || '')}"></div>
          <div class="form-group"><label>Designation</label><input type="text" id="p-desig" class="form-control" value="${U.escapeHtml(r.designation || '')}"></div>
          <div class="form-group"><label>Department</label><input type="text" id="p-dept" class="form-control" value="${U.escapeHtml(r.department || '')}"></div>
          <div class="form-group"><label>Qualification</label><input type="text" id="p-qual" class="form-control" value="${U.escapeHtml(r.qualification || '')}"></div>
          <div class="form-group"><label>Availability</label>
            <select id="p-avail" class="form-select">
              ${['available', 'assigned', 'on_leave', 'unavailable'].map(s => `<option value="${s}" ${r.availability === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label>Emergency Contact</label><input type="text" id="p-emerg" class="form-control" value="${U.escapeHtml(r.emergency_contact || '')}" placeholder="Name &amp; Phone"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="per-form" class="btn btn-primary" id="save-per-btn">${isEdit ? 'Update' : 'Add Personnel'}</button>
      `
    });

    overlay.querySelector('#per-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-per-btn');
      btn.disabled = true;
      const payload = {
        employee_code: document.getElementById('p-code').value.trim(),
        full_name: document.getElementById('p-name').value.trim(),
        email: document.getElementById('p-email').value.trim() || null,
        phone: document.getElementById('p-phone').value.trim() || null,
        designation: document.getElementById('p-desig').value.trim() || null,
        department: document.getElementById('p-dept').value.trim() || null,
        qualification: document.getElementById('p-qual').value.trim() || null,
        availability: document.getElementById('p-avail').value,
        emergency_contact: document.getElementById('p-emerg').value.trim() || null
      };
      try {
        const res = isEdit
          ? await window.sb.from('team_members').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('team_members').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'personnel', `${isEdit ? 'Updated' : 'Added'} personnel ${payload.employee_code}`, res.data?.id);
        U.closeModal();
        U.showToast('Personnel record saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  function openAssignModal(memberId) {
    const member = records.find(x => x.id === memberId);
    const overlay = U.openModal({
      title: `Assign ${member?.full_name || 'Personnel'} to Expedition`,
      size: 'sm',
      bodyHtml: `
        <form id="assign-form" class="form-grid">
          <div class="form-group full">
            <label>Expedition *</label>
            <select id="a-exp" class="form-select" required>
              <option value="">-- Select Expedition --</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label>Assigned Role *</label>
            <input type="text" id="a-role" class="form-control" required placeholder="e.g. Lead Glaciologist">
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="assign-form" class="btn btn-primary" id="save-assign-btn">Assign</button>
      `
    });
    overlay.querySelector('#assign-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-assign-btn');
      btn.disabled = true;
      try {
        const { error } = await window.sb.from('expedition_members').insert({
          expedition_id: document.getElementById('a-exp').value,
          team_member_id: memberId,
          assigned_role: document.getElementById('a-role').value.trim(),
          status: 'active'
        });
        if (error) throw error;
        await window.sb.from('team_members').update({ availability: 'assigned' }).eq('id', memberId);
        await U.logActivity('ASSIGN', 'personnel', `Assigned ${member?.employee_code} to expedition`, memberId);
        U.closeModal();
        U.showToast('Personnel assigned to expedition.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  await loadData();
})();
