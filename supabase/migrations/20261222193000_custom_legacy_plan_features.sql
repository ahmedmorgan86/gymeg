-- The two plans whose clubs have everything today, written down instead of inherited.
--
-- `custom` (a negotiated deal) and `legacy` carry features = NULL, and until today a NULL
-- features column meant "every premium feature on". That is how a club on custom - Husam's -
-- had Pulse, automated WhatsApp and gates at no cost without anyone deciding it.
--
-- The resolver now reads a NULL as the lowest plan, so these rows have to say what the club
-- actually gets. Their clubs already have everything, so everything is what is written: the
-- product does not change for them, the intent moves out of a fallback and into the data.
--
-- platform-owner-free and the published plans are not touched: their flags are already set.
UPDATE gymos.commercial_plans AS plan SET
  features = '{"pulse":true,"whatsappAutomation":true,"gates":true,"sms":true,"allBranchReports":true,"activityExport":true,"prioritySupport":true}'::jsonb,
  revision = plan.revision + 1
WHERE plan.id IN ('custom','legacy')
  AND (plan.features IS NULL OR (plan.features ->> 'pulse') IS NULL);
