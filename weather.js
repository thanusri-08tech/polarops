/**
 * Weather Observation Records Module
 * Displays and manages stored/manually entered polar weather observations.
 * Clearly identifies records as stored observations (no live weather API configured).
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'weather',
    title: 'Weather Observations',
    breadcrumb: ['Field & Safety']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'weather', 'create');
  const canEdit = P.can(role, 'weather', 'edit');

  let records = [];
  let expeditions = [];
  let state = { search: '', alertLevel: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading stored weather observations...');
    try {
      const [wRes, eRes] = await Promise.all([
        window.sb.from('weather_records').select('*').order('recorded_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name')
      ]);
      if (wRes.error) throw wRes.error;
      records = wRes.data || [];
      expeditions = eRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function expLabel(id) {
    const e = expeditions.find(x => x.id === id);
    return e ? e.expedition_code : '—';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.alertLevel && String(r.alert_level || '').toLowerCase() !== state.alertLevel.toLowerCase()) return false;
      if (q) {
        const hay = `${r.location_name} ${r.weather_condition} ${r.data_source} ${expLabel(r.expedition_id)}`.toLowerCase();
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
      <div class="alert alert-info">
        <strong>Observation Data Notice:</strong> Weather records shown here are <strong>stored / manually entered field observations</strong> from Supabase (no external live weather feed is connected).
      </div>
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="wx-search" class="form-control" placeholder="Search location, condition, source..." value="${U.escapeHtml(state.search)}">
            <select id="wx-alert" class="form-select">
              <option value="">All Alert Levels</option>
              ${['normal', 'advisory', 'watch', 'warning', 'severe'].map(a => `<option value="${a}" ${state.alertLevel === a ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-wx">+ Log Observation</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>Location / Station</th>
                  <th>Expedition</th>
                  <th>Temp (°C)</th>
                  <th>Wind</th>
                  <th>Condition</th>
                  <th>Alert</th>
                  <th>Source</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td>${U.formatDateTime(r.recorded_at)}</td>
                    <td><strong>${U.escapeHtml(r.location_name || '—')}</strong></td>
                    <td>${U.escapeHtml(expLabel(r.expedition_id))}</td>
                    <td>${r.temperature !== null && r.temperature !== undefined ? `${r.temperature}°C` : '—'}</td>
                    <td>${r.wind_speed ?? '—'} km/h ${U.escapeHtml(r.wind_direction || '')}</td>
                    <td>${U.escapeHtml(r.weather_condition || '—')}</td>
                    <td>${U.statusBadge(r.alert_level)}</td>
                    <td>${U.escapeHtml(r.data_source || 'Manual Field Entry')}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-id="${r.id}">Details</button>
                      ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Edit</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No weather observations', 'Log a manual field weather observation to begin tracking.')}
      </div>
    `;

    document.getElementById('wx-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('wx-alert').addEventListener('change', (e) => { state.alertLevel = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-add-wx')?.addEventListener('click', () => openFormModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openDetailsModal(b.dataset.id)));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openFormModal(records.find(x => x.id === b.dataset.id))));
  }

  function openDetailsModal(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    U.openModal({
      title: `Weather Observation — ${r.location_name || 'Station'}`,
      size: 'md',
      bodyHtml: `
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Expedition</div><div class="detail-val">${U.escapeHtml(expLabel(r.expedition_id))}</div></div>
          <div class="detail-item"><div class="detail-label">Recorded At</div><div class="detail-val">${U.formatDateTime(r.recorded_at)}</div></div>
          <div class="detail-item"><div class="detail-label">Coordinates</div><div class="detail-val">${r.latitude ?? '—'}, ${r.longitude ?? '—'}</div></div>
          <div class="detail-item"><div class="detail-label">Temperature</div><div class="detail-val">${r.temperature ?? '—'} °C</div></div>
          <div class="detail-item"><div class="detail-label">Wind</div><div class="detail-val">${r.wind_speed ?? '—'} km/h ${U.escapeHtml(r.wind_direction || '')}</div></div>
          <div class="detail-item"><div class="detail-label">Humidity / Pressure</div><div class="detail-val">${r.humidity ?? '—'}% / ${r.pressure ?? '—'} hPa</div></div>
          <div class="detail-item"><div class="detail-label">Visibility / Snowfall</div><div class="detail-val">${r.visibility ?? '—'} km / ${r.snowfall ?? '—'} cm</div></div>
          <div class="detail-item"><div class="detail-label">Condition / Alert</div><div class="detail-val">${U.escapeHtml(r.weather_condition || '—')} (${U.statusBadge(r.alert_level)})</div></div>
          <div class="detail-item" style="grid-column:1/-1;"><div class="detail-label">Data Source</div><div class="detail-val">${U.escapeHtml(r.data_source || 'Manual Field Entry')}</div></div>
        </div>
      `
    });
  }

  function openFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || {
      alert_level: 'normal',
      data_source: 'Manual Field Observation',
      recorded_at: new Date().toISOString().slice(0, 16)
    };
    const overlay = U.openModal({
      title: isEdit ? 'Edit Weather Observation' : 'Log Weather Observation',
      size: 'lg',
      bodyHtml: `
        <form id="wx-form" class="form-grid">
          <div class="form-group"><label>Location / Station *</label><input type="text" id="w-loc" class="form-control" required value="${U.escapeHtml(r.location_name || '')}"></div>
          <div class="form-group"><label>Expedition</label>
            <select id="w-exp" class="form-select">
              <option value="">-- Optional --</option>
              ${expeditions.map(e => `<option value="${e.id}" ${r.expedition_id === e.id ? 'selected' : ''}>${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Temperature (°C) *</label><input type="number" step="0.1" id="w-temp" class="form-control" required value="${r.temperature ?? ''}"></div>
          <div class="form-group"><label>Wind Speed (km/h)</label><input type="number" step="0.1" id="w-wind" class="form-control" value="${r.wind_speed ?? ''}"></div>
          <div class="form-group"><label>Wind Direction</label><input type="text" id="w-wdir" class="form-control" value="${U.escapeHtml(r.wind_direction || '')}" placeholder="e.g. NNW"></div>
          <div class="form-group"><label>Humidity (%)</label><input type="number" step="1" min="0" max="100" id="w-hum" class="form-control" value="${r.humidity ?? ''}"></div>
          <div class="form-group"><label>Pressure (hPa)</label><input type="number" step="0.1" id="w-pres" class="form-control" value="${r.pressure ?? ''}"></div>
          <div class="form-group"><label>Visibility (km)</label><input type="number" step="0.1" id="w-vis" class="form-control" value="${r.visibility ?? ''}"></div>
          <div class="form-group"><label>Snowfall (cm)</label><input type="number" step="0.1" id="w-snow" class="form-control" value="${r.snowfall ?? ''}"></div>
          <div class="form-group"><label>Weather Condition *</label><input type="text" id="w-cond" class="form-control" required value="${U.escapeHtml(r.weather_condition || '')}" placeholder="Clear, Blizzard, Whiteout, Overcast"></div>
          <div class="form-group"><label>Alert Level</label>
            <select id="w-alert" class="form-select">
              ${['normal', 'advisory', 'watch', 'warning', 'severe'].map(a => `<option value="${a}" ${r.alert_level === a ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Recorded Date/Time</label><input type="datetime-local" id="w-date" class="form-control" value="${r.recorded_at ? String(r.recorded_at).slice(0, 16) : ''}"></div>
          <div class="form-group"><label>Latitude</label><input type="number" step="any" id="w-lat" class="form-control" value="${r.latitude ?? ''}"></div>
          <div class="form-group"><label>Longitude</label><input type="number" step="any" id="w-lng" class="form-control" value="${r.longitude ?? ''}"></div>
          <div class="form-group full"><label>Data Source</label><input type="text" id="w-src" class="form-control" value="${U.escapeHtml(r.data_source || 'Manual Field Observation')}"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="wx-form" class="btn btn-primary" id="save-wx-btn">${isEdit ? 'Update' : 'Save Observation'}</button>
      `
    });

    overlay.querySelector('#wx-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-wx-btn');
      btn.disabled = true;
      const numOrNull = (id) => document.getElementById(id).value !== '' ? Number(document.getElementById(id).value) : null;
      const payload = {
        location_name: document.getElementById('w-loc').value.trim(),
        expedition_id: document.getElementById('w-exp').value || null,
        temperature: numOrNull('w-temp'),
        wind_speed: numOrNull('w-wind'),
        wind_direction: document.getElementById('w-wdir').value.trim() || null,
        humidity: numOrNull('w-hum'),
        pressure: numOrNull('w-pres'),
        visibility: numOrNull('w-vis'),
        snowfall: numOrNull('w-snow'),
        weather_condition: document.getElementById('w-cond').value.trim(),
        alert_level: document.getElementById('w-alert').value,
        recorded_at: document.getElementById('w-date').value ? new Date(document.getElementById('w-date').value).toISOString() : new Date().toISOString(),
        latitude: numOrNull('w-lat'),
        longitude: numOrNull('w-lng'),
        data_source: document.getElementById('w-src').value.trim() || 'Manual Field Observation'
      };
      try {
        const res = isEdit
          ? await window.sb.from('weather_records').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('weather_records').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'weather', `${isEdit ? 'Updated' : 'Logged'} weather at ${payload.location_name}`, res.data?.id);
        U.closeModal();
        U.showToast('Weather observation saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  await loadData();
})();
