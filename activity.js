/**
 * Activity Logs (Audit Trail) Module
 * Read-only audit log view displaying User, Action, Module, Description, Record ID, and Timestamp.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'activity',
    title: 'Activity Logs (Audit Trail)',
    breadcrumb: ['Governance']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const container = document.getElementById('page-content');
  let records = [];
  let profiles = [];
  let state = { search: '', module: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading audit logs...');
    try {
      const [aRes, pRes] = await Promise.all([
        window.sb.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(250),
        window.sb.from('profiles').select('id, full_name, email')
      ]);
      if (aRes.error) throw aRes.error;
      records = aRes.data || [];
      profiles = pRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function userLabel(id) {
    const p = profiles.find(x => x.id === id);
    return p ? (p.full_name || p.email) : (id ? String(id).slice(0, 8) : 'System');
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.module && (r.module || '') !== state.module) return false;
      if (q) {
        const hay = `${userLabel(r.user_id)} ${r.action} ${r.module} ${r.description} ${r.record_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const modules = [...new Set(records.map(r => r.module).filter(Boolean))].sort();
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page, 15);
    state.page = paged.page;

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="act-search" class="form-control" placeholder="Search user, action, description..." value="${U.escapeHtml(state.search)}">
            <select id="act-mod" class="form-select">
              <option value="">All Modules</option>
              ${modules.map(m => `<option value="${U.escapeHtml(m)}" ${state.module === m ? 'selected' : ''}>${U.escapeHtml(m)}</option>`).join('')}
            </select>
          </div>
          <span class="text-muted" style="font-size:0.82rem;">Read-Only Audit Trail</span>
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Module</th>
                  <th>Description</th>
                  <th>Record ID</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td>${U.formatDateTime(r.created_at)}</td>
                    <td>${U.escapeHtml(userLabel(r.user_id))}</td>
                    <td>${U.statusBadge(r.action)}</td>
                    <td>${U.escapeHtml(r.module || '—')}</td>
                    <td>${U.escapeHtml(r.description || '—')}</td>
                    <td><code>${U.escapeHtml(r.record_id || '—')}</code></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No activity logs', 'System audit events will appear here.')}
      </div>
    `;

    document.getElementById('act-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('act-mod').addEventListener('change', (e) => { state.module = e.target.value; state.page = 1; render(); });
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
  }

  await loadData();
})();
