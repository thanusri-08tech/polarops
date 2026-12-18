/**
 * Authentication & Session Management for POLAROPS
 * Handles login, registration (forced 'viewer' role), password reset, session persistence,
 * protected route guards, and profile loading.
 */
window.PolarAuth = (function () {
  let currentUser = null;
  let currentProfile = null;

  async function initSession({ requireAuth = true, redirectIfAuthed = false } = {}) {
    if (!window.sb) {
      throw new Error('Supabase client is not initialized.');
    }

    const { data, error } = await window.sb.auth.getSession();
    if (error) {
      console.error('Session check failed:', error);
    }

    const session = data?.session || null;
    if (!session) {
      if (requireAuth) {
        const next = encodeURIComponent(window.location.pathname.split('/').pop() || 'dashboard.html');
        window.location.replace(`login.html?next=${next}`);
        return null;
      }
      return null;
    }

    currentUser = session.user;
    await loadProfile();

    if (redirectIfAuthed) {
      window.location.replace('dashboard.html');
      return { user: currentUser, profile: currentProfile };
    }

    return { user: currentUser, profile: currentProfile };
  }

  async function loadProfile() {
    if (!currentUser) return null;
    const { data, error } = await window.sb
      .from('profiles')
      .select('id, full_name, email, role, avatar_url, phone, department, created_at, updated_at')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (error) {
      console.warn('Profile fetch error:', error.message);
    }

    if (data) {
      currentProfile = data;
    } else {
      // Fallback profile representation if trigger hasn't created row yet
      currentProfile = {
        id: currentUser.id,
        full_name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Polar User',
        email: currentUser.email,
        role: window.POLAROPS_CONFIG.DEFAULT_ROLE,
        avatar_url: null,
        phone: null,
        department: null
      };
    }
    return currentProfile;
  }

  async function login(email, password) {
    const { data, error } = await window.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = data.user;
    await loadProfile();
    await window.PolarUtils?.logActivity?.('LOGIN', 'auth', `User ${email} signed in`, currentUser?.id);
    return data;
  }

  async function register({ fullName, email, password, department, phone }) {
    // Never allow client-supplied administrative roles; always default to 'viewer'.
    const { data, error } = await window.sb.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login.html`,
        data: {
          full_name: fullName,
          role: window.POLAROPS_CONFIG.DEFAULT_ROLE,
          department: department || null,
          phone: phone || null
        }
      }
    });
    if (error) throw error;

    // Best-effort profile insert if session is immediately active (email autoconfirm on)
    if (data?.session && data?.user) {
      await window.sb.from('profiles').upsert({
        id: data.user.id,
        full_name: fullName,
        email,
        role: window.POLAROPS_CONFIG.DEFAULT_ROLE,
        department: department || null,
        phone: phone || null
      }, { onConflict: 'id' });
    }

    return data;
  }

  async function sendPasswordReset(email) {
    const redirectTo = `${window.location.origin}/reset-password.html`;
    const { error } = await window.sb.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async function updatePassword(newPassword) {
    const { data, error } = await window.sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return data;
  }

  async function logout() {
    try {
      await window.PolarUtils?.logActivity?.('LOGOUT', 'auth', 'User signed out', currentUser?.id);
      await window.sb.auth.signOut();
    } finally {
      currentUser = null;
      currentProfile = null;
      window.location.replace('login.html');
    }
  }

  function getCurrentUser() {
    return currentUser;
  }

  function getCurrentProfile() {
    return currentProfile;
  }

  function getRole() {
    return window.PolarPermissions.normalizeRole(currentProfile?.role);
  }

  return {
    initSession,
    loadProfile,
    login,
    register,
    sendPasswordReset,
    updatePassword,
    logout,
    getCurrentUser,
    getCurrentProfile,
    getRole
  };
})();
