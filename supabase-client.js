/**
 * Centralized Supabase Client Initialization
 * Uses the Supabase JS v2 UMD bundle loaded via CDN.
 */
(function () {
  const cfg = window.POLAROPS_CONFIG;
  if (!cfg) {
    console.error('POLAROPS_CONFIG is not loaded.');
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('Supabase JS CDN library is not loaded.');
    return;
  }

  window.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
})();
