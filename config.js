/**
 * POLAROPS Configuration
 * Static client-side configuration for Supabase and application constants.
 * Only the public publishable key is used here; never store service-role keys client-side.
 */
window.POLAROPS_CONFIG = {
  APP_NAME: 'POLAROPS',
  APP_SUBTITLE: 'Integrated Polar Expedition Logistics & Asset Management',
  APP_VERSION: '1.0.0',
  SUPABASE_URL: 'https://cmdcmigfkrijbfveaqaa.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_wmXVg2RJk1RB6LnWYuOL3w_BTW6lDFf',
  STORAGE_BUCKET: 'expedition-documents',
  DEFAULT_ROLE: 'viewer',
  PAGE_SIZE: 10,
  ROLES: [
    'super_admin',
    'expedition_manager',
    'logistics_officer',
    'asset_manager',
    'research_team_member',
    'viewer'
  ],
  ROLE_LABELS: {
    super_admin: 'Super Admin',
    expedition_manager: 'Expedition Manager',
    logistics_officer: 'Logistics Officer',
    asset_manager: 'Asset Manager',
    research_team_member: 'Research Team Member',
    viewer: 'Viewer (Read-Only)'
  }
};
