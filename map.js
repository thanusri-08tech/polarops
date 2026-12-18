/**
 * Interactive Polar Map Module (Leaflet.js + OpenStreetMap)
 * Displays stored coordinates for Expeditions, Assets, Logistics, Emergency Incidents,
 * and Weather Observations. Does NOT claim live GPS tracking.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'map',
    title: 'Interactive Polar Map',
    breadcrumb: ['Overview']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const container = document.getElementById('page-content');
  container.innerHTML = U.renderLoading('Loading stored geospatial coordinates...');

  try {
    const [expRes, astRes, logRes, emRes, wxRes] = await Promise.all([
      window.sb.from('expeditions').select('id, expedition_code, expedition_name, region, status, latitude, longitude').not('latitude', 'is', null).not('longitude', 'is', null),
      window.sb.from('assets').select('id, asset_code, asset_name, category, availability_status, current_location, latitude, longitude').not('latitude', 'is', null).not('longitude', 'is', null),
      window.sb.from('logistics').select('id, transport_code, vehicle_name, transport_status, destination, latitude, longitude').not('latitude', 'is', null).not('longitude', 'is', null),
      window.sb.from('emergency_incidents').select('id, incident_code, incident_category, severity, incident_status, location_description, latitude, longitude').not('latitude', 'is', null).not('longitude', 'is', null),
      window.sb.from('weather_records').select('id, location_name, temperature, weather_condition, alert_level, latitude, longitude').not('latitude', 'is', null).not('longitude', 'is', null)
    ]);

    const datasets = {
      expeditions: expRes.data || [],
      assets: astRes.data || [],
      logistics: logRes.data || [],
      emergencies: emRes.data || [],
      weather: wxRes.data || []
    };

    container.innerHTML = `
      <div class="alert alert-info">
        <strong>Stored Coordinates Notice:</strong> Markers represent <strong>stored database coordinates</strong> for expeditions, assets, logistics, incidents, and weather stations—not live GPS telemetry.
      </div>
      <div class="card">
        <div class="toolbar">
          <div class="filter-group" id="map-filters">
            <label style="display:flex;align-items:center;gap:0.35rem;"><input type="checkbox" value="expeditions" checked> Expeditions (${datasets.expeditions.length})</label>
            <label style="display:flex;align-items:center;gap:0.35rem;"><input type="checkbox" value="assets" checked> Assets (${datasets.assets.length})</label>
            <label style="display:flex;align-items:center;gap:0.35rem;"><input type="checkbox" value="logistics" checked> Logistics (${datasets.logistics.length})</label>
            <label style="display:flex;align-items:center;gap:0.35rem;"><input type="checkbox" value="emergencies" checked> Emergencies (${datasets.emergencies.length})</label>
            <label style="display:flex;align-items:center;gap:0.35rem;"><input type="checkbox" value="weather" checked> Weather (${datasets.weather.length})</label>
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="btn btn-sm btn-secondary" id="btn-arctic">Focus Arctic</button>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-antarctic">Focus Antarctic</button>
            <button type="button" class="btn btn-sm btn-accent" id="btn-fit">Fit All Markers</button>
          </div>
        </div>
        <div id="polar-map" class="map-container"></div>
      </div>
    `;

    const map = window.L.map('polar-map').setView([78.22, 15.63], 3);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    const layerColors = {
      expeditions: '#0284c7',
      assets: '#059669',
      logistics: '#7c3aed',
      emergencies: '#dc2626',
      weather: '#d97706'
    };

    const layerGroups = {
      expeditions: window.L.layerGroup().addTo(map),
      assets: window.L.layerGroup().addTo(map),
      logistics: window.L.layerGroup().addTo(map),
      emergencies: window.L.layerGroup().addTo(map),
      weather: window.L.layerGroup().addTo(map)
    };

    const allBounds = [];

    function addCircleMarker(layerKey, lat, lng, popupHtml) {
      const nLat = Number(lat);
      const nLng = Number(lng);
      if (Number.isNaN(nLat) || Number.isNaN(nLng)) return;
      allBounds.push([nLat, nLng]);
      window.L.circleMarker([nLat, nLng], {
        radius: 8,
        fillColor: layerColors[layerKey],
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9
      }).bindPopup(popupHtml).addTo(layerGroups[layerKey]);
    }

    datasets.expeditions.forEach(e => addCircleMarker('expeditions', e.latitude, e.longitude,
      `<strong>Expedition: ${U.escapeHtml(e.expedition_code)}</strong><br>${U.escapeHtml(e.expedition_name)}<br>Region: ${U.escapeHtml(e.region)}<br>Status: ${U.escapeHtml(e.status)}`
    ));
    datasets.assets.forEach(a => addCircleMarker('assets', a.latitude, a.longitude,
      `<strong>Asset: ${U.escapeHtml(a.asset_code)}</strong><br>${U.escapeHtml(a.asset_name)}<br>Location: ${U.escapeHtml(a.current_location || '—')}<br>Status: ${U.escapeHtml(a.availability_status)}`
    ));
    datasets.logistics.forEach(l => addCircleMarker('logistics', l.latitude, l.longitude,
      `<strong>Logistics: ${U.escapeHtml(l.transport_code)}</strong><br>${U.escapeHtml(l.vehicle_name)}<br>Dest: ${U.escapeHtml(l.destination)}<br>Status: ${U.escapeHtml(l.transport_status)}`
    ));
    datasets.emergencies.forEach(em => addCircleMarker('emergencies', em.latitude, em.longitude,
      `<strong>Emergency: ${U.escapeHtml(em.incident_code)}</strong><br>${U.escapeHtml(em.incident_category)} (${U.escapeHtml(em.severity)})<br>${U.escapeHtml(em.location_description || '—')}<br>Status: ${U.escapeHtml(em.incident_status)}`
    ));
    datasets.weather.forEach(w => addCircleMarker('weather', w.latitude, w.longitude,
      `<strong>Weather: ${U.escapeHtml(w.location_name || 'Station')}</strong><br>Temp: ${w.temperature ?? '—'}°C<br>Condition: ${U.escapeHtml(w.weather_condition || '—')}<br>Alert: ${U.escapeHtml(w.alert_level || 'normal')}`
    ));

    if (allBounds.length) {
      map.fitBounds(allBounds, { padding: [30, 30], maxZoom: 6 });
    }

    document.querySelectorAll('#map-filters input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.checked) map.addLayer(layerGroups[cb.value]);
        else map.removeLayer(layerGroups[cb.value]);
      });
    });

    document.getElementById('btn-arctic').addEventListener('click', () => map.setView([78.22, 15.63], 3));
    document.getElementById('btn-antarctic').addEventListener('click', () => map.setView([-75.0, 0.0], 3));
    document.getElementById('btn-fit').addEventListener('click', () => {
      if (allBounds.length) map.fitBounds(allBounds, { padding: [30, 30], maxZoom: 6 });
      else U.showToast('No stored coordinates available to fit.', 'info');
    });
  } catch (err) {
    container.innerHTML = U.renderError(err.message);
  }
})();
