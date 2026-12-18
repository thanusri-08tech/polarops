/**
 * Reports & Analytics Module
 * Covers Expedition, Personnel, Asset, Inventory, Logistics, Maintenance, and Emergency reports.
 * Includes date/expedition/status filters, Chart.js chart, summary stats, CSV export, and printable layout.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'reports',
    title: 'Reports & Analytics',
    breadcrumb: ['Overview']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const container = document.getElementById('page-content');
  let chartInstance = null;
  let expeditions = [];

  const REPORT_CONFIGS = {
    expeditions: {
      label: 'Expedition Report',
      table: 'expeditions',
      dateField: 'start_date',
      statusField: 'status',
      hasExpedition: false,
      groupField: 'status',
      columns: ['expedition_code', 'expedition_name', 'region', 'research_station', 'start_date', 'end_date', 'progress', 'status']
    },
    personnel: {
      label: 'Personnel Report',
      table: 'team_members',
      dateField: 'created_at',
      statusField: 'availability',
      hasExpedition: false,
      groupField: 'department',
      columns: ['employee_code', 'full_name', 'designation', 'department', 'qualification', 'availability']
    },
    assets: {
      label: 'Asset Report',
      table: 'assets',
      dateField: 'created_at',
      statusField: 'availability_status',
      hasExpedition: true,
      groupField: 'category',
      columns: ['asset_code', 'asset_name', 'category', 'current_location', 'condition_status', 'availability_status', 'purchase_cost']
    },
    inventory: {
      label: 'Inventory Report',
      table: 'inventory_items',
      dateField: 'created_at',
      statusField: null,
      hasExpedition: true,
      groupField: 'category',
      columns: ['item_code', 'item_name', 'category', 'quantity', 'minimum_stock', 'unit', 'storage_location', 'expiry_date']
    },
    logistics: {
      label: 'Logistics Report',
      table: 'logistics',
      dateField: 'departure_date',
      statusField: 'transport_status',
      hasExpedition: true,
      groupField: 'transport_status',
      columns: ['transport_code', 'transport_type', 'vehicle_name', 'departure_location', 'destination', 'departure_date', 'transport_status']
    },
    maintenance: {
      label: 'Maintenance Report',
      table: 'maintenance_requests',
      dateField: 'created_at',
      statusField: 'status',
      hasExpedition: false,
      groupField: 'status',
      columns: ['maintenance_code', 'maintenance_type', 'scheduled_date', 'completion_date', 'repair_cost', 'status', 'issue_description']
    },
    emergencies: {
      label: 'Emergency Report',
      table: 'emergency_incidents',
      dateField: 'reported_at',
      statusField: 'incident_status',
      hasExpedition: true,
      groupField: 'severity',
      columns: ['incident_code', 'incident_category', 'severity', 'location_description', 'reported_at', 'incident_status']
    }
  };

  let state = { type: 'expeditions', from: '', to: '', expeditionId: '', status: '' };
  let currentRows = [];

  async function init() {
    container.innerHTML = U.renderLoading('Initializing report engine...');
    const { data } = await window.sb.from('expeditions').select('id, expedition_code, expedition_name');
    expeditions = data || [];
    renderShell();
    await runReport();
  }

  function renderShell() {
    container.innerHTML = `
      <div class="card mb-2 no-print">
        <div class="toolbar">
          <div class="filter-group">
            <select id="rep-type" class="form-select">
              ${Object.entries(REPORT_CONFIGS).map(([k, v]) => `<option value="${k}" ${state.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
            <input type="date" id="rep-from" class="form-control" title="From Date" value="${state.from}">
            <input type="date" id="rep-to" class="form-control" title="To Date" value="${state.to}">
            <select id="rep-exp" class="form-select">
              <option value="">All Expeditions</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
            <input type="text" id="rep-status" class="form-control" placeholder="Status filter..." value="${U.escapeHtml(state.status)}">
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="btn btn-primary" id="btn-run-rep">Generate</button>
            <button type="button" class="btn btn-accent" id="btn-csv-rep">Export CSV</button>
            <button type="button" class="btn btn-secondary" id="btn-print-rep">Print</button>
          </div>
        </div>
      </div>

      <div id="report-output"></div>
    `;

    document.getElementById('rep-type').addEventListener('change', (e) => { state.type = e.target.value; runReport(); });
    document.getElementById('btn-run-rep').addEventListener('click', () => {
      state.from = document.getElementById('rep-from').value;
      state.to = document.getElementById('rep-to').value;
      state.expeditionId = document.getElementById('rep-exp').value;
      state.status = document.getElementById('rep-status').value.trim();
      runReport();
    });
    document.getElementById('btn-csv-rep').addEventListener('click', exportCsv);
    document.getElementById('btn-print-rep').addEventListener('click', () => window.print());
  }

  async function runReport() {
    const out = document.getElementById('report-output');
    const cfg = REPORT_CONFIGS[state.type];
    out.innerHTML = U.renderLoading(`Generating ${cfg.label}...`);

    try {
      let query = window.sb.from(cfg.table).select('*');
      if (cfg.hasExpedition && state.expeditionId) {
        query = query.eq('expedition_id', state.expeditionId);
      }
      const { data, error } = await query;
      if (error) throw error;

      currentRows = (data || []).filter(r => {
        if (state.status && cfg.statusField) {
          if (!String(r[cfg.statusField] || '').toLowerCase().includes(state.status.toLowerCase())) return false;
        }
        if (state.from && cfg.dateField && r[cfg.dateField]) {
          if (String(r[cfg.dateField]).slice(0, 10) < state.from) return false;
        }
        if (state.to && cfg.dateField && r[cfg.dateField]) {
          if (String(r[cfg.dateField]).slice(0, 10) > state.to) return false;
        }
        return true;
      });

      const counts = {};
      currentRows.forEach(r => {
        const k = r[cfg.groupField] || 'Unspecified';
        counts[k] = (counts[k] || 0) + 1;
      });

      out.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">${U.escapeHtml(cfg.label)}</div><div class="kpi-value">${currentRows.length}</div><div class="kpi-sub">Matching database records</div></div>
          <div class="kpi-card"><div class="kpi-label">Distinct Groups</div><div class="kpi-value">${Object.keys(counts).length}</div><div class="kpi-sub">Grouped by ${U.escapeHtml(cfg.groupField.replace('_', ' '))}</div></div>
          <div class="kpi-card"><div class="kpi-label">Generated At</div><div class="kpi-value" style="font-size:1.1rem;">${new Date().toLocaleTimeString()}</div><div class="kpi-sub">${new Date().toLocaleDateString()}</div></div>
        </div>

        <div class="card mb-2">
          <div class="card-header"><h2 class="card-title">Distribution Chart</h2></div>
          <div class="chart-wrap"><canvas id="rep-chart"></canvas></div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Report Records (${currentRows.length})</h2></div>
          ${currentRows.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr>${cfg.columns.map(c => `<th>${U.escapeHtml(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead>
                <tbody>
                  ${currentRows.map(r => `<tr>${cfg.columns.map(c => `<td>${U.escapeHtml(r[c] ?? '—')}</td>`).join('')}</tr>`).join('')}
                </tbody>
              </table>
            </div>
          ` : U.renderEmpty('No matching records', 'Adjust report filters to view records.')}
        </div>
      `;

      const canvas = document.getElementById('rep-chart');
      if (canvas && window.Chart && Object.keys(counts).length) {
        if (chartInstance) chartInstance.destroy();
        chartInstance = new window.Chart(canvas, {
          type: 'bar',
          data: {
            labels: Object.keys(counts),
            datasets: [{ label: 'Count', data: Object.values(counts), backgroundColor: '#0284c7', borderRadius: 6 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
      }
    } catch (err) {
      out.innerHTML = U.renderError(err.message);
    }
  }

  function exportCsv() {
    const cfg = REPORT_CONFIGS[state.type];
    if (!currentRows.length) {
      U.showToast('No rows to export.', 'warning');
      return;
    }
    const rows = currentRows.map(r => cfg.columns.map(c => r[c] ?? ''));
    U.exportToCsv(`polarops_${state.type}_report.csv`, cfg.columns, rows);
    U.logActivity('EXPORT', 'reports', `Exported ${state.type} CSV report (${currentRows.length} rows)`);
  }

  await init();
})();
