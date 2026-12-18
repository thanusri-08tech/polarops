-- ============================================================================
-- POLAROPS Migration 002: Additive, Non-Destructive RLS & Storage Policies
-- Safe to run on the existing Supabase database:
--   * Does NOT drop or recreate existing tables, triggers, or functions.
--   * Uses pg_policies existence checks so existing policies are never duplicated.
-- ============================================================================

-- 1. Ensure RLS is enabled on target tables (idempotent)
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- 2. Ensure private storage bucket `expedition-documents` exists and is private
INSERT INTO storage.buckets (id, name, public)
VALUES ('expedition-documents', 'expedition-documents', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 3. Additive policies (only created if a policy with the same name does not exist)
DO $$
BEGIN
  -- Notifications: user-scoped SELECT
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'notifications' AND policyname = 'polarops_notifications_select_own'
  ) THEN
    CREATE POLICY "polarops_notifications_select_own" ON public.notifications
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());
  END IF;

  -- Notifications: user-scoped UPDATE (mark read)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'notifications' AND policyname = 'polarops_notifications_update_own'
  ) THEN
    CREATE POLICY "polarops_notifications_update_own" ON public.notifications
      FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;

  -- Activity Logs: read-only for authenticated users, insert own audit events
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'activity_logs' AND policyname = 'polarops_activity_logs_select_auth'
  ) THEN
    CREATE POLICY "polarops_activity_logs_select_auth" ON public.activity_logs
      FOR SELECT TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'activity_logs' AND policyname = 'polarops_activity_logs_insert_own'
  ) THEN
    CREATE POLICY "polarops_activity_logs_insert_own" ON public.activity_logs
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;

  -- Requests: SELECT for authenticated, INSERT for non-viewers, UPDATE for reviewers
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'requests' AND policyname = 'polarops_requests_select_auth'
  ) THEN
    CREATE POLICY "polarops_requests_select_auth" ON public.requests
      FOR SELECT TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'requests' AND policyname = 'polarops_requests_insert_non_viewer'
  ) THEN
    CREATE POLICY "polarops_requests_insert_non_viewer" ON public.requests
      FOR INSERT TO authenticated
      WITH CHECK (
        requested_by = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('super_admin', 'expedition_manager', 'logistics_officer', 'asset_manager', 'research_team_member')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'requests' AND policyname = 'polarops_requests_update_reviewers'
  ) THEN
    CREATE POLICY "polarops_requests_update_reviewers" ON public.requests
      FOR UPDATE TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('super_admin', 'expedition_manager', 'logistics_officer', 'asset_manager')
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('super_admin', 'expedition_manager', 'logistics_officer', 'asset_manager')
        )
      );
  END IF;

  -- Storage: `expedition-documents` private bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'polarops_storage_docs_select_auth'
  ) THEN
    CREATE POLICY "polarops_storage_docs_select_auth" ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'expedition-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'polarops_storage_docs_insert_non_viewer'
  ) THEN
    CREATE POLICY "polarops_storage_docs_insert_non_viewer" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'expedition-documents'
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('super_admin', 'expedition_manager', 'logistics_officer', 'asset_manager', 'research_team_member')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'polarops_storage_docs_delete_managers'
  ) THEN
    CREATE POLICY "polarops_storage_docs_delete_managers" ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'expedition-documents'
        AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('super_admin', 'expedition_manager')
        )
      );
  END IF;
END
$$;
