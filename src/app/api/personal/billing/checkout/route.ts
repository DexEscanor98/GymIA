import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { headers } from 'next/headers';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { ensure } from '@/lib/domain';
import { personalPlusPricing } from '@/lib/saas-plans';
import { errorResponse, json, readBody, sameOrigin } from '@/server/http';
import {
  legalAcceptanceSchema,
  billingCheckoutIsConfigured,
  saveSubscriptionAcceptance,
} from '@/server/legal-acceptance';
import { requireVerifiedContacts } from '@/server/verified-contacts';
import {
  assertMercadoPagoSandboxAccount,
  isSandboxPayments,
  paymentPayerEmail,
} from '@/server/payments';
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const input = z
      .object({
        billingInterval: z.enum(['MONTHLY', 'ANNUAL']).default('MONTHLY'),
        acceptance: legalAcceptanceSchema,
      })
      .parse(await readBody(request));
    const amountCents =
      input.billingInterval === 'ANNUAL'
        ? personalPlusPricing.annualCents
        : personalPlusPricing.monthlyCents;
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para continuar.', 401);
    await requireVerifiedContacts(session.user.id);
    ensure(
      billingCheckoutIsConfigured(),
      'El checkout requiere las credenciales de Mercado Pago y su firma de Webhooks.',
      503,
    );
    const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
    ensure(token, 'Mercado Pago no está configurado.', 503);
    if (isSandboxPayments()) await assertMercadoPagoSandboxAccount(token);
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || new URL(request.url).origin;
    const account = await db.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { publicId: true },
    });
    const profile = await db.athleteProfile.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, publicId: account.publicId },
      update: {},
    });
    const now = new Date();
    const current = await db.athleteSubscription.findFirst({
      where: {
        profileId: profile.id,
        OR: [
          { status: { in: ['PENDING', 'PAST_DUE'] } },
          { status: { in: ['ACTIVE', 'CANCELLED'] }, currentPeriodEnd: { gt: now } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    ensure(
      current?.status !== 'ACTIVE' || Boolean(current.mpPreapprovalId),
      'Ya tienes Gymia Plus activo.',
      409,
    );
    ensure(
      !current || !['ACTIVE', 'CANCELLED'].includes(current.status),
      current?.status === 'CANCELLED'
        ? 'Tu periodo pagado de Gymia Plus sigue vigente; podrás renovar cuando termine.'
        : 'Gymia Plus ya está activo.',
      409,
    );
    const externalReference =
      current?.status === 'PENDING' &&
      current.checkoutUrl &&
      current.billingInterval === input.billingInterval
        ? current.externalReference
        : randomUUID();
    await saveSubscriptionAcceptance({
      accepted: input.acceptance,
      userId: session.user.id,
      subscriptionReference: externalReference,
      flow: 'PERSONAL_PLUS',
      plan: 'GYMIA_PLUS',
      amountCents,
      billingInterval: input.billingInterval,
    });
    if (
      current?.status === 'PENDING' &&
      current.checkoutUrl &&
      current.billingInterval === input.billingInterval
    )
      return json({ initPoint: current.checkoutUrl });

    const subscription = await db.athleteSubscription.create({
      data: {
        profileId: profile.id,
        billingInterval: input.billingInterval,
        amountCents,
        externalReference,
      },
    });
    const origin = new URL(baseUrl).origin;
    const response = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': externalReference,
      },
      body: JSON.stringify({
        reason: `Gymia Plus personal (${input.billingInterval === 'ANNUAL' ? 'Anual' : 'Mensual'})`,
        external_reference: externalReference,
        payer_email: paymentPayerEmail(session.user.email),
        auto_recurring: {
          frequency: input.billingInterval === 'ANNUAL' ? 12 : 1,
          frequency_type: 'months',
          transaction_amount: amountCents / 100,
          currency_id: 'MXN',
        },
        back_url: `${origin}/personal?payment=return`,
        status: 'pending',
      }),
      cache: 'no-store',
    });
    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      init_point?: string;
    };
    if (!response.ok || !payload.id || !payload.init_point) {
      await db.athleteSubscription.update({
        where: { id: subscription.id },
        data: { status: 'CANCELLED' },
      });
      return json({ error: 'Mercado Pago no pudo iniciar el pago. Intenta de nuevo.' }, 502);
    }
    await db.athleteSubscription.update({
      where: { id: subscription.id },
      data: { mpPreapprovalId: payload.id, checkoutUrl: payload.init_point },
    });
    return json({ initPoint: payload.init_point });
  } catch (error) {
    return errorResponse(error);
  }
}
