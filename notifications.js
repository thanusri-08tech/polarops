/**
 * Notifications Module
 * User-specific notifications with read/unread filtering, mark as read, and mark all as read.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'notifications',
    title: 'Notifications',
    breadcrumb: ['Governance']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const container = document.getElementById('page-content');
  const userId = session.user.id;
  let records = [];
  let filter = 'all';

  async function loadData() {
    container.innerHTML = U.renderLoading('Loading your notifications...');
    try {
      const { data, error } = await window.sb
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      records = data || [];
      await window.PolarApp.refreshNotificationBadge();
      render();
    } catch (err) {
      container.innerHTML = U.renderError(err.message);
    }
  }

  function render() {
    const unreadCount = records.filter(r => !r.is_read).length;
    const filtered = records.filter(r => {
      if (filter === 'unread') return !r.is_read;
      if (filter === 'read') return r.is_read;
      return true;
    });

    container.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <select id="notif-filter" class="form-select">
              <option value="all" ${filter === 'all' ? 'selected' : ''}>All (${records.length})</option>
              <option value="unread" ${filter === 'unread' ? 'selected' : ''}>Unread (${unreadCount})</option>
              <option value="read" ${filter === 'read' ? 'selected' : ''}>Read (${records.length - unreadCount})</option>
            </select>
          </div>
          ${unreadCount > 0 ? '<button type="button" class="btn btn-primary" id="btn-mark-all">Mark All as Read</button>' : ''}
        </div>

        ${filtered.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Message</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(n => `
                  <tr style="${n.is_read ? '' : 'background:#f0f9ff;font-weight:500;'}">
                    <td><strong>${U.escapeHtml(n.title)}</strong></td>
                    <td>${U.escapeHtml(n.message)}</td>
                    <td>${U.escapeHtml(n.notification_type || 'info')}</td>
                    <td>${n.is_read ? U.statusBadge('read') : U.statusBadge('unread')}</td>
                    <td>${U.formatDateTime(n.created_at)}</td>
                    <td>
                      ${!n.is_read ? `<button type="button" class="btn btn-sm btn-accent btn-read" data-id="${n.id}">Mark Read</button>` : '<span class="text-muted">—</span>'}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : U.renderEmpty('No notifications', 'You are all caught up.')}
      </div>
    `;

    document.getElementById('notif-filter').addEventListener('change', (e) => { filter = e.target.value; render(); });
    document.getElementById('btn-mark-all')?.addEventListener('click', markAllRead);
    container.querySelectorAll('.btn-read').forEach(b => b.addEventListener('click', () => markRead(b.dataset.id)));
  }

  async function markRead(id) {
    try {
      const { error } = await window.sb.from('notifications').update({ is_read: true }).eq('id', id).eq('user_id', userId);
      if (error) throw error;
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  async function markAllRead() {
    try {
      const { error } = await window.sb.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
      if (error) throw error;
      U.showToast('All notifications marked as read.', 'success');
      await loadData();
    } catch (err) {
      U.showToast(err.message, 'danger');
    }
  }

  await loadData();
})();
