/**
 * Document Management Module
 * Uses private Supabase Storage bucket `expedition-documents` and time-limited signed URLs.
 * Never exposes private documents via public URLs.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'documents',
    title: 'Document Repository',
    breadcrumb: ['Governance']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const bucket = window.POLAROPS_CONFIG.STORAGE_BUCKET;
  const container = document.getElementById('page-content');

  const canUpload = P.can(role, 'documents', 'upload');
  const canDelete = P.can(role, 'documents', 'delete');

  let records = [];
  let expeditions = [];
  let profiles = [];
  let state = { search: '', type: '', page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading expedition documents...');
    try {
      const [dRes, eRes, pRes] = await Promise.all([
        window.sb.from('documents').select('*').order('created_at', { ascending: false }),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name'),
        window.sb.from('profiles').select('id, full_name, email')
      ]);
      if (dRes.error) throw dRes.error;
      records = dRes.data || [];
      expeditions = eRes.data || [];
      profiles = pRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function expLabel(id) {
    const e = expeditions.find(x => x.id === id);
    return e ? e.expedition_code : 'General';
  }

  function userLabel(id) {
    const p = profiles.find(x => x.id === id);
    return p ? (p.full_name || p.email) : '—';
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return records.filter(r => {
      if (state.type && (r.document_type || '') !== state.type) return false;
      if (q) {
        const hay = `${r.document_name} ${r.document_type} ${expLabel(r.expedition_id)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const types = [...new Set(records.map(r => r.document_type).filter(Boolean))].sort();
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      <div class="alert alert-info">
        <strong>Private Storage:</strong> Documents are stored in the private <code>${U.escapeHtml(bucket)}</code> bucket and accessed exclusively via expiring signed URLs.
      </div>
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="doc-search" class="form-control" placeholder="Search document name, expedition..." value="${U.escapeHtml(state.search)}">
            <select id="doc-type" class="form-select">
              <option value="">All Types</option>
              ${types.map(t => `<option value="${U.escapeHtml(t)}" ${state.type === t ? 'selected' : ''}>${U.escapeHtml(t)}</option>`).join('')}
            </select>
          </div>
          ${canUpload ? '<button type="button" class="btn btn-primary" id="btn-upload-doc">+ Upload Document</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Type</th>
                  <th>Expedition</th>
                  <th>Uploaded By</th>
                  <th>Upload Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => `
                  <tr>
                    <td><strong>${U.escapeHtml(r.document_name)}</strong></td>
                    <td>${U.escapeHtml(r.document_type || '—')}</td>
                    <td>${U.escapeHtml(expLabel(r.expedition_id))}</td>
                    <td>${U.escapeHtml(userLabel(r.uploaded_by))}</td>
                    <td>${U.formatDateTime(r.created_at)}</td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-sm btn-secondary btn-view" data-path="${U.escapeHtml(r.storage_path)}" data-name="${U.escapeHtml(r.document_name)}">View / Download</button>
                      ${canDelete ? `<button type="button" class="btn btn-sm btn-danger btn-del" data-id="${r.id}">Delete</button>` : ''}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No documents uploaded', 'Upload expedition permits, manifests, or safety briefs.')}
      </div>
    `;

    document.getElementById('doc-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('doc-type').addEventListener('change', (e) => { state.type = e.target.value; state.page = 1; render(); });
    document.getElementById('btn-upload-doc')?.addEventListener('click', openUploadModal);
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openSignedDocument(b.dataset.path, b.dataset.name)));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteDocument(b.dataset.id)));
  }

  async function openSignedDocument(storagePath, docName) {
    if (!storagePath) {
      U.showToast('Missing storage path.', 'danger');
      return;
    }
    try {
      const { data, error } = await window.sb.storage.from(bucket).createSignedUrl(storagePath, 120);
      if (error) throw error;
      if (!data?.signedUrl) throw new Error('Could not generate signed URL.');
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      await U.logActivity('DOWNLOAD', 'documents', `Generated signed URL for ${docName}`, storagePath);
    } catch (err) {
      U.showToast(`Storage access error: ${err.message}. Verify storage RLS policies in migrations/002_rls_and_storage_policies.sql.`, 'danger', 7000);
    }
  }

  function openUploadModal() {
    const overlay = U.openModal({
      title: 'Upload Expedition Document',
      size: 'md',
      bodyHtml: `
        <form id="doc-form" class="form-grid">
          <div class="form-group full"><label>Document Name *</label><input type="text" id="d-name" class="form-control" required placeholder="e.g. Svalbard Safety Permit 2026"></div>
          <div class="form-group"><label>Document Type *</label>
            <select id="d-type" class="form-select" required>
              <option value="Permit">Permit</option>
              <option value="Manifest">Cargo Manifest</option>
              <option value="Safety Protocol">Safety Protocol</option>
              <option value="Research Report">Research Report</option>
              <option value="Maintenance Manual">Maintenance Manual</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group"><label>Expedition</label>
            <select id="d-exp" class="form-select">
              <option value="">-- General --</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label>Select File *</label><input type="file" id="d-file" class="form-control" required></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="doc-form" class="btn btn-primary" id="save-doc-btn">Upload</button>
      `
    });

    overlay.querySelector('#doc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-doc-btn');
      const fileInput = document.getElementById('d-file');
      const file = fileInput.files?.[0];
      if (!file) return;
      btn.disabled = true;
      btn.textContent = 'Uploading...';

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const expId = document.getElementById('d-exp').value || 'general';
      const storagePath = `${expId}/${Date.now()}_${safeName}`;

      try {
        const { error: upErr } = await window.sb.storage.from(bucket).upload(storagePath, file, { upsert: false });
        if (upErr) throw upErr;

        const { data, error: dbErr } = await window.sb.from('documents').insert({
          document_name: document.getElementById('d-name').value.trim(),
          document_type: document.getElementById('d-type').value,
          storage_path: storagePath,
          expedition_id: document.getElementById('d-exp').value || null,
          uploaded_by: session.user.id
        }).select().single();
        if (dbErr) throw dbErr;

        await U.logActivity('UPLOAD', 'documents', `Uploaded document ${document.getElementById('d-name').value.trim()}`, data?.id);
        U.closeModal();
        U.showToast('Document uploaded securely.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message || 'Upload failed. Check storage bucket policies.', 'danger', 7000);
        btn.disabled = false;
        btn.textContent = 'Upload';
      }
    });
  }

  async function deleteDocument(id) {
    const doc = records.find(x => x.id === id);
    const ok = await U.confirmDialog({
      title: 'Delete Document',
      message: `Delete "${doc?.document_name || id}" from storage and database?`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      if (doc?.storage_path) {
        await window.sb.storage.from(bucket).remove([doc.storage_path]);
      }
      const { error } = await window.sb.from('documents').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'documents', `Deleted document ${doc?.document_name}`, id);
      U.showToast('Document deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
