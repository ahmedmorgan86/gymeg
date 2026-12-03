-- Published plans for the approved price list, plus the per-plan feature block the
-- app reads to decide which modules a club on that plan gets.
-- Existing licence rows are untouched: a club keeps exactly the plan and limits it
-- already has, and a plan without a features block restricts nothing.
ALTER TABLE gymos.commercial_plans ADD COLUMN IF NOT EXISTS features jsonb;

INSERT INTO gymos.commercial_plans(id,name,currency,monthly_minor,annual_minor,perpetual_minor,maintenance_minor,limits,features,published)
VALUES
 ('basic','Basic','EGP',50000,500000,null,null,'{"branches":1,"members":150,"staff":5}'::jsonb,
  '{"pulse":false,"whatsappAutomation":false,"gates":false,"sms":true}'::jsonb,true),
 ('standard','Standard','EGP',80000,800000,null,null,'{"branches":2,"members":500,"staff":20}'::jsonb,
  '{"pulse":true,"whatsappAutomation":true,"gates":true,"sms":true}'::jsonb,true),
 ('pro','Pro','EGP',140000,1400000,null,null,'{"branches":100,"members":10000,"staff":1000}'::jsonb,
  '{"pulse":true,"whatsappAutomation":true,"gates":true,"sms":true}'::jsonb,true)
ON CONFLICT(id) DO UPDATE SET
 name=excluded.name,currency=excluded.currency,
 monthly_minor=excluded.monthly_minor,annual_minor=excluded.annual_minor,
 limits=excluded.limits,features=excluded.features,published=excluded.published,
 revision=gymos.commercial_plans.revision+1
 WHERE (gymos.commercial_plans.name,gymos.commercial_plans.currency,gymos.commercial_plans.monthly_minor,gymos.commercial_plans.annual_minor,gymos.commercial_plans.limits,gymos.commercial_plans.features,gymos.commercial_plans.published)
   IS DISTINCT FROM (excluded.name,excluded.currency,excluded.monthly_minor,excluded.annual_minor,excluded.limits,excluded.features,excluded.published);
