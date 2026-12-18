/**
 * Live Database-Driven Dashboard Module
 * Displays real statistics, Chart.js visualizations, recent activity, notifications,
 * upcoming logistics, and open emergency alerts. Zero fabricated data.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'dashboard',
    title: 'Operations Dashboard'
  });
  if (!session) return;

  const container = document.getElementById('page-content');
  const U = window.PolarUtils;
  container.innerHTML = U.renderLoading('Loading live operations telemetry...');

  try {
    const userId = session.user.id;
    const [
      expRes,
      teamRes,
      assetsRes,
      invRes,
      reqRes,
      maintRes,
      emergRes,
      logiRes,
      notifRes,
      actRes
    ] = await Promise.all([
      window.sb.from('expeditions').select('id, expedition_code, expedition_name, status, progress, start_date, region'),
      window.sb.from('team_members').select('id, availability'),
      window.sb.from('assets').select('id, condition_status, availability_status'),
      window.sb.from('inventory_items').select('id, item_name, quantity, minimum_stock, category'),
      window.sb.from('requests').select('id, request_status'),
      window.sb.from('maintenance_requests').select('id, status'),
      window.sb.from('emergency_incidents').select('id, incident_code, severity, incident_status, location_description, reported_at').order('reported_at', { ascending: false }).limit(5),
      window.sb.from('logistics').select('id, transport_code, vehicle_name, destination, departure_date, transport_status').order('departure_date', { ascending: true }).limit(5),
      window.sb.from('notifications').select('id, title, message, is_read, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
      window.sb.from('activity_logs').select('id, action, module, description, created_at').order('created_at', { ascending: false }).limit(6)
    ]);

    const expeditions = expRes.data || [];
    const personnel = teamRes.data || [];
    const assets = assetsRes.data || [];
    const inventory = invRes.data || [];
    const requests = reqRes.data || [];
    const maintenance = maintRes.data || [];
    const emergencies = emergRes.data || [];
    const logistics = logiRes.data || [];
    const notifications = notifRes.data || [];
    const activities = actRes.data || [];

    const activeExp = expeditions.filter(e => String(e.status).toLowerCase() === 'active').length;
    const completedExp = expeditions.filter(e => String(e.status).toLowerCase() === 'completed').length;
    const availAssets = assets.filter(a => String(a.availability_status).toLowerCase() === 'available').length;
    const lowStock = inventory.filter(i => Number(i.quantity || 0) <= Number(i.minimum_stock || 0)).length;
    const pendingReqs = requests.filter(r => String(r.request_status).toLowerCase() === 'pending').length;
    const openMaint = maintenance.filter(m => !['completed', 'rejected'].includes(String(m.status).toLowerCase())).length;
    const openEmerg = emergencies.filter(e => String(e.incident_status).toLowerCase() !== 'resolved').length;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Expeditions</div><div class="kpi-value">${expeditions.length}</div><div class="kpi-sub">${activeExp} active &bull; ${completedExp} completed</div></div>
        <div class="kpi-card kpi-success"><div class="kpi-label">Total Personnel</div><div class="kpi-value">${personnel.length}</div><div class="kpi-sub">Registered field &amp; base staff</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Assets</div><div class="kpi-value">${assets.length}</div><div class="kpi-sub">${availAssets} currently available</div></div>
        <div class="kpi-card ${lowStock > 0 ? 'kpi-warning' : ''}"><div class="kpi-label">Inventory Items</div><div class="kpi-value">${inventory.length}</div><div class="kpi-sub">${lowStock} low-stock alerts</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Requests</div><div class="kpi-value">${pendingReqs}</div><div class="kpi-sub">${requests.length} total requests</div></div>
        <div class="kpi-card"><div class="kpi-label">Maintenance Queue</div><div class="kpi-value">${openMaint}</div><div class="kpi-sub">${maintenance.length} total work orders</div></div>
        <div class="kpi-card ${openEmerg > 0 ? 'kpi-danger' : 'kpi-success'}"><div class="kpi-label">Open Emergencies</div><div class="kpi-value">${openEmerg}</div><div class="kpi-sub">Active safety incidents</div></div>
      </div>

      <div class="grid-3">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Expedition Status</h2></div>
          <div class="chart-wrap"><canvas id="chart-expeditions"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><h2 class="card-title">Asset Condition</h2></div>
          <div class="chart-wrap"><canvas id="chart-assets"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><h2 class="card-title">Inventory by Category</h2></div>
          <div class="chart-wrap"><canvas id="chart-inventory"></canvas></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Emergency Alerts</h2>
            <a href="emergencies.html" class="btn btn-sm btn-secondary">View All</a>
          </div>
          ${emergencies.length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Code</th><th>Severity</th><th>Location</th><th>Status</th></tr></thead>
              <tbody>
                ${emergencies.map(e => `
                  <tr>
                    <td><strong>${U.escapeHtml(e.incident_code || '—')}</strong></td>
                    <td>${U.statusBadge(e.severity)}</td>
                    <td>${U.escapeHtml(e.location_description || '—')}</td>
                    <td>${U.statusBadge(e.incident_status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          ` : U.renderEmpty('No emergency incidents', 'No emergency incidents recorded in the database.')}
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Upcoming Logistics</h2>
            <a href="logistics.html" class="btn btn-sm btn-secondary">View All</a>
          </div>
          ${logistics.length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Code</th><th>Vehicle</th><th>Destination</th><th>Departure</th><th>Status</th></tr></thead>
              <tbody>
                ${logistics.map(l => `
                  <tr>
                    <td><strong>${U.escapeHtml(l.transport_code || '—')}</strong></td>
                    <td>${U.escapeHtml(l.vehicle_name || '—')}</td>
                    <td>${U.escapeHtml(l.destination || '—')}</td>
                    <td>${U.formatDate(l.departure_date)}</td>
                    <td>${U.statusBadge(l.transport_status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          ` : U.renderEmpty('No logistics scheduled', 'No transport records found.')}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Notifications</h2>
            <a href="notifications.html" class="btn btn-sm btn-secondary">Open Inbox</a>
          </div>
          ${notifications.length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Title</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                ${notifications.map(n => `
                  <tr>
                    <td><strong>${U.escapeHtml(n.title)}</strong><div class="text-muted">${U.escapeHtml(n.message)}</div></td>
                    <td>${n.is_read ? U.statusBadge('read') : U.statusBadge('unread')}</td>
                    <td>${U.formatDateTime(n.created_at)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          ` : U.renderEmpty('No notifications', 'You have no notifications yet.')}
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Activity</h2>
            <a href="activity.html" class="btn btn-sm btn-secondary">Audit Trail</a>
          </div>
          ${activities.length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Action</th><th>Module</th><th>Description</th><th>Time</th></tr></thead>
              <tbody>
                ${activities.map(a => `
                  <tr>
                    <td>${U.statusBadge(a.action)}</td>
                    <td>${U.escapeHtml(a.module || '—')}</td>
                    <td>${U.escapeHtml(a.description || '—')}</td>
                    <td>${U.formatDateTime(a.created_at)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          ` : U.renderEmpty('No recent activity', 'System activity logs will appear here.')}
        </div>
      </div>
    `;

    renderDoughnut('chart-expeditions', groupCounts(expeditions, 'status'), ['#0ea5e9', '#059669', '#d97706', '#64748b', '#dc2626']);
    renderDoughnut('chart-assets', groupCounts(assets, 'condition_status'), ['#059669', '#0ea5e9', '#d97706', '#dc2626', '#64748b']);
    renderBar('chart-inventory', groupSums(inventory, 'category', 'quantity'));
  } catch (err) {
    container.innerHTML = U.renderError(err.message || 'Failed to load dashboard data.');
  }

  function groupCounts(rows, field) {
    const map = {};
    rows.forEach(r => {
      const k = r[field] || 'Unspecified';
      map[k] = (map[k] || 0) + 1;
    });
    return map;
  }

  function groupSums(rows, keyField, valField) {
    const map = {};
    rows.forEach(r => {
      const k = r[keyField] || 'Other';
      map[k] = (map[k] || 0) + Number(r[valField] || 0);
    });
    return map;
  }

  function renderDoughnut(canvasId, countsObj, colors) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    const labels = Object.keys(countsObj);
    const values = Object.values(countsObj);
    if (!labels.length) {
      el.parentElement.innerHTML = window.PolarUtils.renderEmpty('No data yet', 'Records will populate this chart.');
      return;
    }
    new window.Chart(el, {
      type: 'doughnut',
      data: { labels, datasets: [{ data: values, backgroundColor: colors }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });
  }

  function renderBar(canvasId, sumsObj) {
    const el = document.getElementById(canvasId);
    if (!el || !window.Chart) return;
    const labels = Object.keys(sumsObj);
    const values = Object.values(sumsObj);
    if (!labels.length) {
      el.parentElement.innerHTML = window.PolarUtils.renderEmpty('No inventory yet', 'Inventory items will populate this chart.');
      return;
    }
    new window.Chart(el, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Total Quantity', data: values, backgroundColor: '#0284c7', borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  }
})();
