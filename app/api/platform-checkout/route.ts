import { randomUUID } from 'node:crypto';
import { publicOrigin } from '../../lib/public-origin';
import { serverAuth } from '../../lib/auth';
import { verifiedUser } from '../../lib/verified-user';
import { normalizePlatformBillingPhone } from '../../lib/platform-billing-phone';
import { platformPaymobKeys } from '../../lib/platform-paymob';
import { getPool } from '../../lib/database';
import { createGatewayCheckout, signPaymentIntent, type CheckoutIntent } from '../../lib/payment-gateway';
import { singleFlight } from '../../lib/single-flight';
import { reply, sameOrigin } from '../../lib/server-workspace';

/** Platform-level Paymob checkout for gym owners purchasing or renewing their GymEG app license. */
export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return reply({ error: 'origin' }, 403);
    const {auth} = await serverAuth();
    const user = await verifiedUser(auth);
    if (!user) return reply({ error: 'auth' }, 401);

    const raw = await request.text();
    if (raw.length > 2048) return reply({ error: 'limit' }, 413);
    const body = JSON.parse(raw) as { tenantId?: unknown; orderId?: unknown; provider?: unknown; buyerPhone?: unknown } | null;
    if (!body || typeof body.tenantId !== 'string' || typeof body.orderId !== 'string') {
      return reply({ error: 'invalid' }, 400);
    }
    const provider = body.provider === 'instapay' ? 'instapay' : 'paymob';

    const platformKeys = provider === 'paymob' ? platformPaymobKeys() : null;
    if (provider === 'paymob' && !platformKeys) return reply({error:'checkoutUnavailable'}, 503);
    const buyerPhone = provider === 'paymob'
      ? normalizePlatformBillingPhone(body.buyerPhone === undefined ? user.billingPhone : body.buyerPhone)
      : null;
    if (provider === 'paymob' && !buyerPhone) return reply({error:'invalidBillingPhone'}, 400);

    const client = await getPool().connect();
    let order: { id: string; tenant_id: string; plan_id: string; mode: string; expected_minor: string | null; currency: string; status: string } | undefined;
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.actor',$1,true)", [user.userId]);
      const mem = await client.query('SELECT role FROM gymos.tenant_memberships WHERE tenant_id=$1 AND user_id=$2 AND NOT revoked', [body.tenantId, user.userId]);
      if (!mem.rows.length || mem.rows[0].role !== 'owner') {
        await client.query('ROLLBACK');
        return reply({ error: 'forbidden' }, 403);
      }
      const ord = await client.query('SELECT id,tenant_id,plan_id,mode,expected_minor,currency,status FROM gymos.activation_requests WHERE id=$1 AND tenant_id=$2', [body.orderId, body.tenantId]);
      order = ord.rows[0];
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    const amountMinor = Number(order?.expected_minor);
    if (!order || order.status !== 'awaiting_payment' || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      return reply({ error: 'invalidOrder' }, 400);
    }

    const result = await singleFlight(`platform|${order.tenant_id}|${order.id}|${user.userId}|${provider}`, 20_000, async () => {
      if (buyerPhone && buyerPhone !== user.billingPhone && !await auth.updateBillingPhone(buyerPhone)) {
        return {ok:false as const, error:'billingPhoneSaveFailed'};
      }
      const reference = `PLAT-${randomUUID().slice(0, 12).toUpperCase()}`;
      const intent: CheckoutIntent = {
        kind: 'platform_license',
        owner: order.tenant_id,
        tenantId: order.tenant_id,
        orderId: order.id,
        planId: order.plan_id,
        mode: order.mode,
        amountMinor,
        currency: order.currency || 'EGP',
        provider,
        reference,
        exp: Date.now() + 30 * 60 * 1000,
      };
      const token = signPaymentIntent(intent);

      // Platform credentials are never shared with the club's own payment gateway.
      let platformInstapay: string | undefined;
      if (provider === 'instapay') {
        const settingsRow = (await getPool().query('SELECT payload FROM gymos.platform_settings WHERE id=1')).rows[0] as { payload?: { instapayAddress?: string } } | undefined;
        platformInstapay = (String(settingsRow?.payload?.instapayAddress ?? '').trim() || process.env.PLATFORM_INSTAPAY_ADDRESS || process.env.NEXT_PUBLIC_PLATFORM_INSTAPAY_ADDRESS || '').trim() || undefined;
      }
      const origin = publicOrigin(request);
      const checkout = await createGatewayCheckout({
        intent,
        token,
        buyerName: user.displayName || 'Gym Owner',
        buyerPhone,
        buyerEmail: user.email,
        itemName: `GymEG License (${order.mode})`,
        instapayAddress: platformInstapay,
        notificationUrl: `${origin}/api/payments/webhook`,
        redirectionUrl: `${origin}/clubs`,
        paymobKeys: platformKeys,
      });

      if (provider === 'paymob' && checkout.mode !== 'live') return {ok:false as const, error:'checkoutUnavailable'};

      return {
        ok: true as const,
        reference,
        provider,
        amountMinor,
        currency: intent.currency,
        mode: checkout.mode,
        checkoutUrl: checkout.checkoutUrl,
        instapayAddress: platformInstapay ?? null,
      };
    }, result => result.ok);
    return reply(result, result.ok ? 200 : 503);
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
