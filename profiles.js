/**
 * Profile & User Role Management Module
 * Users can update their own name, phone, and department (never their own role).
 * Super Admins can view users and assign roles.
 */
(async function () {
  const session = await window.PolarApp.initPage({
    activeModule: 'profiles',
    title: 'Profile & Access Management',
    breadcrumb: ['Governance']
  });
  if (!session) return;

  const U = window.PolarUtils;
  const P = window.PolarPermissions;
  const role = window.PolarAuth.getRole();
  const profile = window.PolarAuth.getCurrentProfile();
  const canManageRoles = P.can(role, 'profiles', 'manageRoles');
  const container = document.getElementById('page-content');

  async function render() {
    let usersHtml = '';
    if (canManageRoles) {
      const { data, error } = await window.sb.from('profiles').select('*').order('created_at', { ascending: false });
      if (error) {
        usersHtml = U.renderError(error.message);
      } else {
        const users = data || [];
        usersHtml = `
          <div class="card mt-2">
            <div class="card-header"><h2 class="card-title">User Role Administration (Super Admin)</h2></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Current Role</th><th>Change Role</th></tr></thead>
                <tbody>
                  ${users.map(u => `
                    <tr>
                      <td><strong>${U.escapeHtml(u.full_name || '—')}</strong></td>
                      <td>${U.escapeHtml(u.email || '—')}</td>
                      <td>${U.escapeHtml(u.department || '—')}</td>
                      <td>${U.statusBadge(u.role)}</td>
                      <td>
                        <select class="form-select role-select" data-id="${u.id}" ${u.id === session.user.id ? 'disabled title="Cannot change your own role"' : ''}>
                          ${window.POLAROPS_CONFIG.ROLES.map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${U.escapeHtml(P.getRoleLabel(r))}</option>`).join('')}
                        </select>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">My Profile</h2>
          <span class="badge badge-info">${U.escapeHtml(P.getRoleLabel(role))}</span>
        </div>
        <form id="profile-form" class="form-grid">
          <div class="form-group"><label>Full Name *</label><input type="text" id="pr-name" class="form-control" required value="${U.escapeHtml(profile?.full_name || '')}"></div>
          <div class="form-group"><label>Email (Read-Only)</label><input type="email" class="form-control" disabled value="${U.escapeHtml(profile?.email || session.user.email || '')}"></div>
          <div class="form-group"><label>Department</label><input type="text" id="pr-dept" class="form-control" value="${U.escapeHtml(profile?.department || '')}"></div>
          <div class="form-group"><label>Phone</label><input type="text" id="pr-phone" class="form-control" value="${U.escapeHtml(profile?.phone || '')}"></div>
          <div class="form-group full" style="flex-direction:row;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="save-pr-btn">Save Profile</button>
          </div>
        </form>
      </div>
      ${usersHtml}
    `;

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('save-pr-btn');
      btn.disabled = true;
      try {
        const { error } = await window.sb.from('profiles').update({
          full_name: document.getElementById('pr-name').value.trim(),
          department: document.getElementById('pr-dept').value.trim() || null,
          phone: document.getElementById('pr-phone').value.trim() || null
        }).eq('id', session.user.id);
        if (error) throw error;
        await window.PolarAuth.loadProfile();
        await U.logActivity('UPDATE', 'profiles', 'Updated own profile', session.user.id);
        U.showToast('Profile updated.', 'success');
      } catch (err) {
        U.showToast(err.message, 'danger');
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelectorAll('.role-select').forEach(sel => {
      sel.addEventListener('change', async () => {
        const targetId = sel.dataset.id;
        const newRole = sel.value;
        try {
          const { error } = await window.sb.from('profiles').update({ role: newRole }).eq('id', targetId);
          if (error) throw error;
          await U.logActivity('ROLE_CHANGE', 'profiles', `Changed user role to ${newRole}`, targetId);
          U.showToast('User role updated.', 'success');
          render();
        } catch (err) {
          U.showToast(err.message, 'danger');
          render();
        }
      });
    });
  }

  await render();
})();
