-- Read-only checks for the shared synthetic dataset. Empty integrity result sets are expected.
BEGIN READ ONLY;
SELECT placement_status, count(*) AS placements FROM public.internship_placements GROUP BY 1;
SELECT report_type, report_status, count(*) AS reports FROM public.progress_reports GROUP BY 1,2;
SELECT submission_status, count(*) AS documents FROM public.student_submissions GROUP BY 1;
SELECT application_status, count(*) AS applications FROM public.applications GROUP BY 1;
SELECT evaluation_type, count(*) AS evaluations FROM public.evaluations GROUP BY 1;
-- A weekly summary must not add hours to daily work.
SELECT p.placement_id, p.required_hours,
 coalesce(sum(r.hours_rendered) FILTER (WHERE r.report_type='daily' AND r.report_status='approved'),0) AS approved_daily
FROM public.internship_placements p LEFT JOIN public.progress_reports r USING(placement_id)
GROUP BY p.placement_id ORDER BY 1;
-- Completed placements must have both assessments and approved hours.
SELECT p.placement_id FROM public.internship_placements p LEFT JOIN public.evaluations e USING(placement_id)
WHERE p.placement_status='completed'
GROUP BY p.placement_id HAVING count(DISTINCT e.evaluation_type)<>2 OR p.hours_approved_at IS NULL;
-- Each current and archived document must still have its object.
WITH documents AS (
 SELECT submission_id,file_path FROM public.student_submissions
 UNION ALL SELECT submission_id,snapshot->>'file_path' FROM il_private.submission_history
)
SELECT submission_id FROM documents WHERE NOT EXISTS(
 SELECT FROM storage.objects WHERE bucket_id='requirements' AND name=documents.file_path
);
ROLLBACK;
