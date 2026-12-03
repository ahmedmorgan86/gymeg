-- The WhatsApp worker job was installed with the retired default host, which now
-- answers 404. Point the stored worker URL and the live job command at gymeg.com.
-- The job stays inactive: enabling the worker starts real outbound sends, which is
-- an owner decision, not a migration side effect. Reinstalling through the existing
-- helper keeps migrations off the cron catalog, as the other schedulers do.
DO $$
DECLARE
 v_url text:='https://gymeg.com';
 v_stored text;
 v_secret text;
BEGIN
 IF to_regnamespace('cron') IS NULL THEN RETURN; END IF;
 IF to_regclass('vault.secrets') IS NULL THEN RETURN; END IF;
 SELECT decrypted_secret INTO v_stored FROM vault.decrypted_secrets WHERE name='gymos_whatsapp_cron_url';
 IF v_stored IS NULL THEN
  PERFORM vault.create_secret(v_url,'gymos_whatsapp_cron_url','GYM OS scheduled worker URL');
 ELSIF v_stored<>v_url AND to_regprocedure('vault.update_secret(uuid,text,text,text)') IS NOT NULL THEN
  PERFORM vault.update_secret((SELECT id FROM vault.decrypted_secrets WHERE name='gymos_whatsapp_cron_url'),v_url,'gymos_whatsapp_cron_url','GYM OS scheduled worker URL');
 END IF;
 SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name='gymos_whatsapp_cron';
 IF v_secret IS NULL THEN RETURN; END IF;
 IF to_regprocedure('gymos.cron_install_disabled(text,text,text)') IS NULL THEN RETURN; END IF;
 PERFORM gymos.cron_install_disabled('gymos-whatsapp-worker','*/5 * * * *',
  format($job$SELECT net.http_get(url:=%L,headers:=jsonb_build_object('Authorization','Bearer '||%L),timeout_milliseconds:=55000);$job$,
   v_url||'/api/cron/whatsapp',v_secret));
END $$;
