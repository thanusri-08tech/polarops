/**
 * Shared Application Shell for POLAROPS
 * Renders sidebar navigation, top bar, breadcrumbs, user menu, notification badge,
 * global quick search, and mobile drawer toggle.
 */
window.PolarApp = (function () {
  const NAV_ITEMS = [
    { group: 'Overview', items: [
      { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: '&#9638;' },
      { id: 'map', label: 'Polar Map', href: 'map.html', icon: '&#9968;' },
      { id: 'reports', label: 'Reports & Analytics', href: 'reports.html', icon: '&#9776;' }
    ]},
    { group: 'Operations', items: [
      { id: 'expeditions', label: 'Expeditions', href: 'expeditions.html', icon: '&#9978;' },
      { id: 'personnel', label: 'Personnel', href: 'personnel.html', icon: '&#9787;' },
      { id: 'assets', label: 'Assets', href: 'assets.html', icon: '&#9881;' },
      { id: 'inventory', label: 'Inventory', href: 'inventory.html', icon: '&#9744;' },
      { id: 'logistics', label: 'Logistics', href: 'logistics.html', icon: '&#9951;' }
    ]},
    { group: 'Field & Safety', items: [
      { id: 'maintenance', label: 'Maintenance', href: 'maintenance.html', icon: '&#9874;' },
      { id: 'emergencies', label: 'Emergencies', href: 'emergencies.html', icon: '&#9888;' },
      { id: 'weather', label: 'Weather', href: 'weather.html', icon: '&#10052;' },
      { id: 'requests', label: 'Requests', href: 'requests.html', icon: '&#9993;' }
    ]},
    { group: 'Governance', items: [
      { id: 'documents', label: 'Documents', href: 'documents.html', icon: '&#9778;' },
      { id: 'notifications', label: 'Notifications', href: 'notifications.html', icon: '&#128276;' },
      { id: 'activity', label: 'Activity Logs', href: 'activity.html', icon: '&#9201;' },
      { id: 'profiles', label: 'Profile & Users', href: 'profiles.html', icon: '&#9881;' }
    ]}
  ];

  async function initPage({ activeModule, title, breadcrumb = [] }) {
    const sessionData = await window.PolarAuth.initSession({ requireAuth: true });
    if (!sessionData) return null;

    const { profile } = sessionData;
    const role = window.PolarAuth.getRole();

    if (!window.PolarPermissions.canAccessModule(role, activeModule)) {
      window.location.replace('dashboard.html');
      return null;
    }

    renderShell({ activeModule, title, breadcrumb, profile, role });
    await refreshNotificationBadge();
    return sessionData;
  }

  function renderShell({ activeModule, title, breadcrumb, profile, role }) {
    const sidebar = document.getElementById('app-sidebar');
    const topbar = document.getElementById('app-topbar');

    if (sidebar) {
      const navHtml = NAV_ITEMS.map(group => {
        const visibleItems = group.items.filter(item => window.PolarPermissions.canAccessModule(role, item.id));
        if (!visibleItems.length) return '';
        return `
          <div class="nav-group">
            <div class="nav-group-title">${window.PolarUtils.escapeHtml(group.group)}</div>
            ${visibleItems.map(item => `
              <a href="${item.href}" class="nav-link ${item.id === activeModule ? 'active' : ''}">
                <span class="nav-icon">${item.icon}</span>
                <span class="nav-label">${window.PolarUtils.escapeHtml(item.label)}</span>
              </a>
            `).join('')}
          </div>
        `;
      }).join('');

      sidebar.innerHTML = `
        <div class="sidebar-brand">
          <div class="brand-logo">&#10052;</div>
          <div class="brand-text">
            <div class="brand-name">POLAROPS</div>
            <div class="brand-sub">Polar Logistics System</div>
          </div>
          <button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Close menu">&times;</button>
        </div>
        <nav class="sidebar-nav">${navHtml}</nav>
        <div class="sidebar-footer">
          <div class="role-pill">${window.PolarUtils.escapeHtml(window.PolarPermissions.getRoleLabel(role))}</div>
        </div>
      `;
    }

    if (topbar) {
      const crumbs = ['POLAROPS', ...breadcrumb, title].filter(Boolean);
      const initials = (profile?.full_name || profile?.email || 'U')
        .split(' ')
        .map(w => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      topbar.innerHTML = `
        <div class="topbar-left">
          <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Open navigation">&#9776;</button>
          <div>
            <div class="breadcrumbs">${crumbs.map((c, idx) =>
              idx === crumbs.length - 1
                ? `<span class="crumb-current">${window.PolarUtils.escapeHtml(c)}</span>`
                : `<span>${window.PolarUtils.escapeHtml(c)}</span><span class="crumb-sep">/</span>`
            ).join('')}</div>
            <h1 class="page-title">${window.PolarUtils.escapeHtml(title)}</h1>
          </div>
        </div>
        <div class="topbar-right">
          <form class="topbar-search" id="topbar-search-form">
            <input type="search" id="topbar-search-input" placeholder="Quick jump (e.g. expeditions, assets...)" aria-label="Quick navigation search">
          </form>
          <a href="notifications.html" class="icon-btn notif-btn" title="Notifications" aria-label="Notifications">
            <span>&#128276;</span>
            <span class="notif-badge hidden" id="topbar-notif-badge">0</span>
          </a>
          <div class="user-menu">
            <button type="button" class="user-menu-btn" id="user-menu-btn">
              <span class="avatar-circle">${window.PolarUtils.escapeHtml(initials)}</span>
              <span class="user-meta">
                <span class="user-name">${window.PolarUtils.escapeHtml(profile?.full_name || profile?.email)}</span>
                <span class="user-role">${window.PolarUtils.escapeHtml(window.PolarPermissions.getRoleLabel(role))}</span>
              </span>
            </button>
            <div class="user-dropdown hidden" id="user-dropdown">
              <a href="profiles.html" class="dropdown-item">Profile &amp; Settings</a>
              <a href="notifications.html" class="dropdown-item">Notifications</a>
              <div class="dropdown-divider"></div>
              <button type="button" class="dropdown-item text-danger" id="logout-btn">Sign Out</button>
            </div>
          </div>
        </div>
      `;

      // Wire events
      const mobileBtn = document.getElementById('mobile-menu-btn');
      const closeBtn = document.getElementById('sidebar-close-btn');
      const backdrop = document.getElementById('sidebar-backdrop');
      const toggleSidebar = (open) => {
        sidebar?.classList.toggle('open', open);
        backdrop?.classList.toggle('open', open);
      };
      mobileBtn?.addEventListener('click', () => toggleSidebar(true));
      closeBtn?.addEventListener('click', () => toggleSidebar(false));
      backdrop?.addEventListener('click', () => toggleSidebar(false));

      const userMenuBtn = document.getElementById('user-menu-btn');
      const userDropdown = document.getElementById('user-dropdown');
      userMenuBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        userDropdown?.classList.toggle('hidden');
      });
      document.addEventListener('click', () => userDropdown?.classList.add('hidden'));

      document.getElementById('logout-btn')?.addEventListener('click', () => {
        window.PolarAuth.logout();
      });

      document.getElementById('topbar-search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = document.getElementById('topbar-search-input')?.value.trim().toLowerCase();
        if (!q) return;
        const allItems = NAV_ITEMS.flatMap(g => g.items);
        const match = allItems.find(i => i.label.toLowerCase().includes(q) || i.id.toLowerCase().includes(q));
        if (match) {
          window.location.href = match.href;
        } else {
          window.PolarUtils.showToast(`No module matching "${q}". Use table search inside modules.`, 'info');
        }
      });
    }
  }

  async function refreshNotificationBadge() {
    try {
      const user = window.PolarAuth.getCurrentUser();
      if (!user || !window.sb) return;
      const { count, error } = await window.sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) return;
      const badge = document.getElementById('topbar-notif-badge');
      if (!badge) return;
      if (count && count > 0) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    } catch (_) {
      // Non-blocking
    }
  }

  return {
    initPage,
    refreshNotificationBadge
  };
})();
