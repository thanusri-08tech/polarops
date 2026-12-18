/**
 * Inventory Management Module
 * CRUD for inventory_items, low-stock alerts, transaction history, and atomic
 * Stock In / Stock Out / Transfer / Adjustment via Supabase RPC `process_inventory_transaction`.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'inventory',
    title: 'Inventory Management',
    breadcrumb: ['Operations']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const container = document.getElementById('page-content');

  const canCreate = P.can(role, 'inventory', 'create');
  const canEdit = P.can(role, 'inventory', 'edit');
  const canDelete = P.can(role, 'inventory', 'delete');
  const canTransact = P.can(role, 'inventory', 'transact');

  let items = [];
  let transactions = [];
  let expeditions = [];
  let state = { search: '', category: '', lowStockOnly: false, page: 1 };

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading inventory & transaction history...');
    try {
      const [iRes, tRes, eRes] = await Promise.all([
        window.sb.from('inventory_items').select('*').order('item_name', { ascending: true }),
        window.sb.from('inventory_transactions').select('*, inventory_items(item_code, item_name)').order('created_at', { ascending: false }).limit(50),
        window.sb.from('expeditions').select('id, expedition_code, expedition_name')
      ]);
      if (iRes.error) throw iRes.error;
      items = iRes.data || [];
      transactions = tRes.data || [];
      expeditions = eRes.data || [];
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function getFiltered() {
    const q = state.search.toLowerCase();
    return items.filter(r => {
      if (state.category && (r.category || '') !== state.category) return false;
      if (state.lowStockOnly && Number(r.quantity || 0) > Number(r.minimum_stock || 0)) return false;
      if (q) {
        const hay = `${r.item_code} ${r.item_name} ${r.category} ${r.supplier} ${r.storage_location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function render() {
    const cats = [...new Set(items.map(i => i.category).filter(Boolean))].sort();
    const lowCount = items.filter(i => Number(i.quantity || 0) <= Number(i.minimum_stock || 0)).length;
    const filtered = getFiltered();
    const paged = U.paginate(filtered, state.page);
    state.page = paged.page;

    container.innerHTML = `
      ${lowCount > 0 ? `<div class="alert alert-danger"><strong>Low-Stock Alert:</strong> ${lowCount} inventory item(s) are at or below minimum stock levels.</div>` : ''}
      <div class="card mb-2">
        <div class="toolbar">
          <div class="filter-group">
            <input type="search" id="inv-search" class="form-control" placeholder="Search item code, name, supplier..." value="${U.escapeHtml(state.search)}">
            <select id="inv-cat" class="form-select">
              <option value="">All Categories</option>
              ${cats.map(c => `<option value="${U.escapeHtml(c)}" ${state.category === c ? 'selected' : ''}>${U.escapeHtml(c)}</option>`).join('')}
            </select>
            <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.84rem;">
              <input type="checkbox" id="inv-low" ${state.lowStockOnly ? 'checked' : ''}> Low Stock Only
            </label>
          </div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="btn-add-inv">+ Add Item</button>' : ''}
        </div>

        ${paged.items.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>Stock</th>
                  <th>Min Stock</th>
                  <th>Location</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${paged.items.map(r => {
                  const isLow = Number(r.quantity || 0) <= Number(r.minimum_stock || 0);
                  return `
                    <tr>
                      <td><strong>${U.escapeHtml(r.item_code)}</strong></td>
                      <td>${U.escapeHtml(r.item_name)}</td>
                      <td>${U.escapeHtml(r.category || '—')}</td>
                      <td><strong>${Number(r.quantity || 0)}</strong> ${U.escapeHtml(r.unit || '')}</td>
                      <td>${Number(r.minimum_stock || 0)} ${U.escapeHtml(r.unit || '')}</td>
                      <td>${U.escapeHtml(r.storage_location || '—')}</td>
                      <td>${U.formatDate(r.expiry_date)}</td>
                      <td>${isLow ? U.statusBadge('low_stock') : U.statusBadge('in_stock')}</td>
                      <td class="actions-cell">
                        ${canTransact ? `<button type="button" class="btn btn-sm btn-accent btn-tx" data-id="${r.id}">Stock Tx</button>` : ''}
                        ${canEdit ? `<button type="button" class="btn btn-sm btn-secondary btn-edit" data-id="${r.id}">Edit</button>` : ''}
                        ${canDelete ? `<button type="button" class="btn btn-sm btn-danger btn-del" data-id="${r.id}">Delete</button>` : ''}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${U.renderPagination(paged)}
        ` : U.renderEmpty('No inventory items found', 'Add items or adjust your filters.')}
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Recent Inventory Transactions</h2></div>
        ${transactions.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Item</th><th>Type</th><th>Quantity</th><th>Notes</th></tr></thead>
              <tbody>
                ${transactions.map(t => `
                  <tr>
                    <td>${U.formatDateTime(t.created_at)}</td>
                    <td>${U.escapeHtml(t.inventory_items?.item_code || '')} — ${U.escapeHtml(t.inventory_items?.item_name || 'Item')}</td>
                    <td>${U.statusBadge(t.transaction_type)}</td>
                    <td><strong>${Number(t.quantity || 0)}</strong></td>
                    <td>${U.escapeHtml(t.notes || '—')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : U.renderEmpty('No transactions yet', 'Stock In, Stock Out, Transfer, and Adjustment records appear here.')}
      </div>
    `;

    document.getElementById('inv-search').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; render(); });
    document.getElementById('inv-cat').addEventListener('change', (e) => { state.category = e.target.value; state.page = 1; render(); });
    document.getElementById('inv-low').addEventListener('change', (e) => { state.lowStockOnly = e.target.checked; state.page = 1; render(); });
    document.getElementById('btn-add-inv')?.addEventListener('click', () => openItemModal());
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); }));
    container.querySelectorAll('.btn-tx').forEach(b => b.addEventListener('click', () => openTransactionModal(items.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', () => openItemModal(items.find(x => x.id === b.dataset.id))));
    container.querySelectorAll('.btn-del').forEach(b => b.addEventListener('click', () => deleteItem(b.dataset.id)));
  }

  function openItemModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || { item_code: U.generateCode('INV'), quantity: 0, minimum_stock: 5, unit: 'units' };
    const overlay = U.openModal({
      title: isEdit ? `Edit Item: ${r.item_code}` : 'Add Inventory Item',
      size: 'md',
      bodyHtml: `
        <form id="inv-form" class="form-grid">
          <div class="form-group"><label>Item Code *</label><input type="text" id="i-code" class="form-control" required value="${U.escapeHtml(r.item_code || '')}"></div>
          <div class="form-group"><label>Item Name *</label><input type="text" id="i-name" class="form-control" required value="${U.escapeHtml(r.item_name || '')}"></div>
          <div class="form-group"><label>Category *</label><input type="text" id="i-cat" class="form-control" required value="${U.escapeHtml(r.category || '')}" placeholder="Fuel, Rations, Medical, Gear"></div>
          <div class="form-group"><label>Unit *</label><input type="text" id="i-unit" class="form-control" required value="${U.escapeHtml(r.unit || 'units')}"></div>
          ${!isEdit ? `<div class="form-group"><label>Initial Stock *</label><input type="number" step="any" min="0" id="i-qty" class="form-control" required value="${Number(r.quantity || 0)}"></div>` : ''}
          <div class="form-group"><label>Minimum Stock *</label><input type="number" step="any" min="0" id="i-min" class="form-control" required value="${Number(r.minimum_stock || 0)}"></div>
          <div class="form-group"><label>Supplier</label><input type="text" id="i-sup" class="form-control" value="${U.escapeHtml(r.supplier || '')}"></div>
          <div class="form-group"><label>Storage Location</label><input type="text" id="i-loc" class="form-control" value="${U.escapeHtml(r.storage_location || '')}"></div>
          <div class="form-group"><label>Expiry Date</label><input type="date" id="i-exp" class="form-control" value="${r.expiry_date ? String(r.expiry_date).slice(0, 10) : ''}"></div>
          <div class="form-group"><label>Expedition</label>
            <select id="i-expid" class="form-select">
              <option value="">-- Central Depot --</option>
              ${expeditions.map(e => `<option value="${e.id}" ${r.expedition_id === e.id ? 'selected' : ''}>${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label>Description</label><textarea id="i-desc" class="form-control">${U.escapeHtml(r.description || '')}</textarea></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="inv-form" class="btn btn-primary" id="save-inv-btn">${isEdit ? 'Update Item' : 'Create Item'}</button>
      `
    });

    overlay.querySelector('#inv-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-inv-btn');
      btn.disabled = true;
      const payload = {
        item_code: document.getElementById('i-code').value.trim(),
        item_name: document.getElementById('i-name').value.trim(),
        category: document.getElementById('i-cat').value.trim(),
        unit: document.getElementById('i-unit').value.trim(),
        minimum_stock: Number(document.getElementById('i-min').value || 0),
        supplier: document.getElementById('i-sup').value.trim() || null,
        storage_location: document.getElementById('i-loc').value.trim() || null,
        expiry_date: document.getElementById('i-exp').value || null,
        expedition_id: document.getElementById('i-expid').value || null,
        description: document.getElementById('i-desc').value.trim() || null
      };
      if (!isEdit) {
        payload.quantity = Number(document.getElementById('i-qty').value || 0);
      }
      try {
        const res = isEdit
          ? await window.sb.from('inventory_items').update(payload).eq('id', r.id).select().single()
          : await window.sb.from('inventory_items').insert(payload).select().single();
        if (res.error) throw res.error;
        await U.logActivity(isEdit ? 'UPDATE' : 'CREATE', 'inventory', `${isEdit ? 'Updated' : 'Created'} item ${payload.item_code}`, res.data?.id);
        U.closeModal();
        U.showToast('Inventory item saved.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  function openTransactionModal(item) {
    if (!item) return;
    const overlay = U.openModal({
      title: `Atomic Stock Transaction: ${item.item_name}`,
      size: 'sm',
      bodyHtml: `
        <div class="alert alert-info">Current Stock: <strong>${Number(item.quantity || 0)} ${U.escapeHtml(item.unit || '')}</strong></div>
        <form id="tx-form" class="form-grid">
          <div class="form-group full">
            <label>Transaction Type *</label>
            <select id="tx-type" class="form-select" required>
              <option value="stock_in">Stock In (Add)</option>
              <option value="stock_out">Stock Out (Issue)</option>
              <option value="transfer">Transfer (Issue to Expedition)</option>
              <option value="adjustment">Adjustment (Set Exact Quantity)</option>
            </select>
          </div>
          <div class="form-group full">
            <label>Quantity *</label>
            <input type="number" step="any" min="0.01" id="tx-qty" class="form-control" required>
          </div>
          <div class="form-group full">
            <label>Expedition (Optional)</label>
            <select id="tx-exp" class="form-select">
              <option value="">-- None --</option>
              ${expeditions.map(e => `<option value="${e.id}">${U.escapeHtml(e.expedition_code)} — ${U.escapeHtml(e.expedition_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label>Notes</label>
            <textarea id="tx-notes" class="form-control" placeholder="Reason or manifest reference"></textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="window.PolarUtils.closeModal()">Cancel</button>
        <button type="submit" form="tx-form" class="btn btn-primary" id="save-tx-btn">Execute Transaction</button>
      `
    });

    overlay.querySelector('#tx-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = overlay.querySelector('#save-tx-btn');
      btn.disabled = true;
      try {
        // Atomic RPC call: never perform separate client-side stock + transaction writes
        const { error } = await window.sb.rpc('process_inventory_transaction', {
          p_item_id: item.id,
          p_transaction_type: document.getElementById('tx-type').value,
          p_quantity: Number(document.getElementById('tx-qty').value),
          p_expedition_id: document.getElementById('tx-exp').value || null,
          p_notes: document.getElementById('tx-notes').value.trim() || null
        });
        if (error) {
          if (error.code === 'PGRST202' || String(error.message).includes('process_inventory_transaction')) {
            throw new Error('Missing database RPC "process_inventory_transaction". Apply migrations/001_inventory_rpc.sql in Supabase SQL Editor first.');
          }
          throw error;
        }
        await U.logActivity('TRANSACTION', 'inventory', `Executed ${document.getElementById('tx-type').value} on ${item.item_code}`, item.id);
        U.closeModal();
        U.showToast('Inventory transaction completed atomically.', 'success');
        await loadData();
      } catch (err) {
        U.showToast(err.message, 'danger', 7000);
        btn.disabled = false;
      }
    });
  }

  async function deleteItem(id) {
    const item = items.find(x => x.id === id);
    const ok = await U.confirmDialog({
      title: 'Delete Inventory Item',
      message: `Delete "${item?.item_name || id}"?`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      const { error } = await window.sb.from('inventory_items').delete().eq('id', id);
      if (error) throw error;
      await U.logActivity('DELETE', 'inventory', `Deleted item ${item?.item_code}`, id);
      U.showToast('Item deleted.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
