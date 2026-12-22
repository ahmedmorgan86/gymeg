-- The feature check fails closed now (app/lib/plan-features.ts), so a plan row that cannot name its
-- features would take every feature away from the clubs on it. custom, legacy and
-- platform-owner-free carry NULL features today (20261019183227_commercial_multiclub.sql lines 51-54, and
-- app/lib/commercial.ts:91), and two live clubs run on them: Husam's club on custom, and the platform
-- owner's own club on platform-owner-free. Filling those rows is not tidying - it is the half of the
-- change that keeps working clubs working, and it ships in the same deploy as the check.
--
-- Everything stays on for these three plans: they are the plans that predate the feature matrix, and
-- nobody decided to take anything away from the clubs on them. Only an explicit false takes a
-- feature away, and none of these rows carries one.
UPDATE gymos.commercial_plans SET
 features='{"pulse":true,"whatsappAutomation":true,"gates":true,"sms":true,"allBranchReports":true,"activityExport":true,"prioritySupport":true}'::jsonb,
 revision=revision+1
WHERE id IN ('custom','legacy','platform-owner-free')
 AND (features IS NULL OR features='{}'::jsonb);

-- The deploy stops here if any of the three still cannot name its features. A fail-closed check on
-- top of an unfilled row is a working club losing Pulse, automated WhatsApp and gates on the next
-- request, and that is not something to discover from a support message afterwards.
DO $$
DECLARE missing text;
BEGIN
 SELECT string_agg(id,', ' ORDER BY id) INTO missing
 FROM gymos.commercial_plans
 WHERE id IN ('custom','legacy','platform-owner-free')
  AND (features IS NULL OR features='{}'::jsonb
   OR NOT (features ? 'pulse') OR NOT (features ? 'whatsappAutomation') OR NOT (features ? 'gates') OR NOT (features ? 'sms')
   OR features->>'pulse' IS DISTINCT FROM 'true' OR features->>'whatsappAutomation' IS DISTINCT FROM 'true'
   OR features->>'gates' IS DISTINCT FROM 'true' OR features->>'sms' IS DISTINCT FROM 'true');
 IF missing IS NOT NULL THEN
  RAISE EXCEPTION 'plan features are missing or off for: % - the fail-closed feature check would take every feature from the clubs on those plans', missing;
 END IF;
END $$;
