import { getPool } from './database';

/**
 * The assistant questions worth keeping: only the ones the screen guide had to answer
 * because the model could not (or its answer was unusable). A question that was
 * answered well is not a product signal, so nothing is stored for it.
 *
 * One small row on a path that is already rare, and it never throws: a question that
 * was answered must not fail because the log could not be written.
 */
export async function recordAssistantQuestion(
  tenantId: string,
  section: string | null,
  lang: 'ar' | 'en',
): Promise<void> {
  if (!tenantId) return;
  try {
    const client = await getPool().connect();
    try {
      await client.query(
        'INSERT INTO gymos.assistant_questions(tenant_id,section,lang,answered) VALUES($1,$2,$3,false)',
        [tenantId, section, lang],
      );
    } finally {
      client.release();
    }
  } catch {
    /* the club health table simply misses one row */
  }
}
