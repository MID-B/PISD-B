-- Jalankan di SQL Editor Supabase dan Neon, lalu bandingkan hasilnya.
-- Sidik data membandingkan isi dan jumlah kemunculan baris tanpa menampilkan data personal.
WITH outstanding_rows AS (
  SELECT md5(jsonb_build_array(
    customer, job_number, due_date, trim_scale(outstanding_amount), overdue_by, status, source
  )::text) AS sidik
  FROM public.b1_outstanding
),
issue_rows AS (
  SELECT source, reference_code, md5(jsonb_build_array(
    reference_code, issue, description, note, extract(epoch FROM date), status,
    priority, extract(epoch FROM due_date), pic_id, pic_name
  )::text) AS sidik
  FROM public.b1_vw_universal_issue
),
require_employee_rows AS (
  SELECT md5(jsonb_build_array(position, department, status, description)::text) AS sidik
  FROM public.b2_vw_require_employee
),
pemeriksaan AS (
  SELECT jsonb_build_object(
    'database', current_database(),
    'sales_per_bulan', (
      SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.period_month), '[]'::jsonb)
      FROM public.b1_linechart s
    ),
    'outstanding_per_bulan', (
      SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.bulan), '[]'::jsonb)
      FROM (
        SELECT date_trunc('month', due_date)::date AS bulan,
               count(*) AS jumlah,
               sum(outstanding_amount) AS total
        FROM public.b1_outstanding
        GROUP BY 1
      ) o
    ),
    'sidik_outstanding', (
      SELECT md5(string_agg(sidik, '' ORDER BY sidik COLLATE "C")) FROM outstanding_rows
    ),
    'issue_per_sumber', (
      SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.source), '[]'::jsonb)
      FROM (
        SELECT source, count(*) AS jumlah_baris,
               count(DISTINCT reference_code) AS jumlah_kode_tiket,
               md5(string_agg(sidik, '' ORDER BY sidik COLLATE "C")) AS sidik_data
        FROM issue_rows
        GROUP BY source
      ) i
    ),
    'jumlah_lowongan', (SELECT count(*) FROM public.b2_vw_require_employee),
    'sidik_lowongan', (
      SELECT md5(string_agg(sidik, '' ORDER BY sidik COLLATE "C")) FROM require_employee_rows
    ),
    'jumlah_register', (SELECT count(*) FROM public.b2_register),
    'jumlah_activity', (SELECT count(*) FROM public.b1_activity),
    'jumlah_login_log', (SELECT count(*) FROM public.b3_log_login),
    'struktur_akses', (
      SELECT jsonb_agg(jsonb_build_object(
        'tabel', c.relname,
        'rls_aktif', c.relrowsecurity,
        'jumlah_policy', (
          SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid
        ),
        'jumlah_trigger_aktif', (
          SELECT count(*) FROM pg_trigger t
          WHERE t.tgrelid = c.oid AND NOT t.tgisinternal AND t.tgenabled <> 'D'
        )
      ) ORDER BY c.relname)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN (
          'b1_activity', 'b2_register', 'b2_account_maintenance',
          'b2_register_audit_log', 'b3_log_login'
        )
    )
  ) AS hasil
)
SELECT jsonb_pretty(hasil) AS hasil_pemeriksaan FROM pemeriksaan;
