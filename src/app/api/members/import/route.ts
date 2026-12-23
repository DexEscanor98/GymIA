import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { allow, DAY_MS, ensure } from '@/lib/domain';
import {
  isValidAccessCode,
  nextNumericAccessCode,
  normalizeAccessCode,
} from '@/lib/access-codes';
import { effectivePlan, planInfo } from '@/lib/saas-plans';
import { context } from '@/server/context';
import { audit } from '@/server/common';
import { errorResponse, json, sameOrigin } from '@/server/http';
import { parseSpreadsheetFile, type ColumnMapping } from '@/server/excel-import';

export const runtime = 'nodejs';
export const maxDuration = 60;

const commitRowSchema = z.object({
  rowNumber: z.number().int().optional(),
  accessCode: z.string().trim().max(24).optional().default(''),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(25).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  planName: z.string().trim().max(80).optional().default(''),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'FROZEN', 'CANCELLED', 'UNPAID']).optional().default('ACTIVE'),
});

const commitPayloadSchema = z.object({
  rows: z.array(commitRowSchema).min(1).max(2000),
  updateExisting: z.boolean().optional().default(true),
  defaultPlanName: z.string().trim().min(2).max(80).optional().default('Membresía mensual'),
  defaultDays: z.coerce.number().int().min(1).max(1095).optional().default(30),
});

export async function POST(request: Request) {
  try {
    sameOrigin(request, { allowNonJson: true });
    const c = await context(request.headers.get('x-tenant-id'));
    allow(c.role, ['OWNER', 'RECEPTION']);

    const contentType = request.headers.get('content-type') || '';

    // Step 1: Parse uploaded Excel/CSV file and return preview
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');
      ensure(file instanceof File, 'Selecciona un archivo Excel (.xlsx) o CSV (.csv).');
      ensure(file.size > 0, 'El archivo está vacío.');
      ensure(file.size <= 5 * 1024 * 1024, 'El archivo supera el límite de 5 MB.');

      let customMapping: ColumnMapping | undefined;
      const rawMapping = form.get('mapping');
      if (typeof rawMapping === 'string' && rawMapping.trim()) {
        try {
          customMapping = JSON.parse(rawMapping) as ColumnMapping;
        } catch {
          customMapping = undefined;
        }
      }

      const rawSheet = form.get('sheetName');
      const sheetName =
        typeof rawSheet === 'string' && rawSheet.trim() ? rawSheet.trim() : undefined;

      const buffer = Buffer.from(await file.arrayBuffer());
      const preview = await parseSpreadsheetFile(
        buffer,
        file.name,
        c.timezone,
        customMapping,
        sheetName,
      );
      return json(preview);
    }

    // Step 2: Commit validated rows into database (requires JSON)
    ensure(contentType.includes('application/json'), 'Se requiere JSON o archivo Excel/CSV.', 415);
    const body = commitPayloadSchema.parse(await request.json());

    const summary = await db.$transaction(
      async (tx) => {
        const [tenant, existingMembers, existingPlans] = await Promise.all([
          tx.tenant.findUniqueOrThrow({ where: { id: c.tenantId } }),
          tx.member.findMany({
            where: { tenantId: c.tenantId },
            include: { memberships: { orderBy: { endsAt: 'desc' }, take: 1 } },
          }),
          tx.plan.findMany({ where: { tenantId: c.tenantId } }),
        ]);

        const memberLimit = planInfo(
          effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt),
        ).maxMembers;

        type TrackedMember = {
          id: string;
          name: string;
          phone: string | null;
          email: string | null;
          accessCode: string | null;
          latestMembership: (typeof existingMembers)[number]['memberships'][number] | null;
        };

        const byCode = new Map<string, TrackedMember>();
        const byEmail = new Map<string, TrackedMember>();
        const byName = new Map<string, TrackedMember>();
        const usedCodes: string[] = [];

        for (const m of existingMembers) {
          const tracked: TrackedMember = {
            id: m.id,
            name: m.name,
            phone: m.phone,
            email: m.email,
            accessCode: m.accessCode,
            latestMembership: m.memberships[0] ?? null,
          };
          if (m.accessCode) {
            const norm = m.accessCode.toUpperCase();
            byCode.set(norm, tracked);
            usedCodes.push(norm);
          }
          if (m.email) byEmail.set(m.email.toLowerCase(), tracked);
          byName.set(m.name.trim().toLowerCase(), tracked);
        }

        const plansByName = new Map(existingPlans.map((p) => [p.name.trim().toLowerCase(), p]));

        async function resolvePlan(name: string, days: number) {
          const cleanName = (name || body.defaultPlanName).trim();
          const key = cleanName.toLowerCase();
          const found = plansByName.get(key);
          if (found) return found;
          const createdPlan = await tx.plan.create({
            data: {
              tenantId: c.tenantId,
              name: cleanName,
              priceCents: 0,
              days: Math.max(1, Math.min(1095, days || body.defaultDays)),
              allBranches: true,
              branchIds: [],
            },
          });
          plansByName.set(key, createdPlan);
          return createdPlan;
        }

        const nowMs = Date.now();
        const now = new Date(nowMs);
        let currentCount = existingMembers.length;
        let created = 0;
        let updated = 0;
        let skipped = 0;
        let membershipsSet = 0;
        const errors: { rowNumber: number; name: string; message: string }[] = [];
        const imported: {
          id: string;
          name: string;
          accessCode: string;
          endsAt: string | null;
          action: 'created' | 'updated';
        }[] = [];

        const membersToCreate: {
          id: string;
          tenantId: string;
          name: string;
          phone: string | null;
          email: string | null;
          accessCode: string;
          qrToken: string;
        }[] = [];

        const memberUpdates: {
          id: string;
          name: string;
          phone: string | null;
          email: string | null;
          accessCode: string | null;
        }[] = [];

        const membershipsToCreate: {
          tenantId: string;
          memberId: string;
          planId: string;
          planName: string;
          startsAt: Date;
          endsAt: Date;
          status: 'ACTIVE' | 'FROZEN' | 'CANCELLED';
          paid: boolean;
          personalTraining: boolean;
          groupClasses: boolean;
          allBranches: boolean;
          branchIds: string[];
          frozenAt: Date | null;
          remainingMs: bigint | null;
        }[] = [];

        const membershipUpdates: {
          id: string;
          startsAt: Date;
          endsAt: Date;
          status: 'ACTIVE' | 'FROZEN' | 'CANCELLED';
          paid: boolean;
        }[] = [];

        for (let i = 0; i < body.rows.length; i += 1) {
          const row = body.rows[i];
          const rowNumber = row.rowNumber ?? i + 2;
          const normalizedCode = row.accessCode ? normalizeAccessCode(row.accessCode) : '';
          if (normalizedCode && !isValidAccessCode(normalizedCode)) {
            errors.push({
              rowNumber,
              name: row.name,
              message: `El código "${row.accessCode}" tiene caracteres no válidos (usa letras, números o guion).`,
            });
            skipped += 1;
            continue;
          }

          const cleanEmail = row.email ? row.email.trim().toLowerCase() : '';
          const match =
            (normalizedCode ? byCode.get(normalizedCode) : undefined) ||
            (cleanEmail ? byEmail.get(cleanEmail) : undefined) ||
            byName.get(row.name.trim().toLowerCase());

          let memberId: string;
          let memberName: string;
          let finalCode: string;
          let rowAction: 'created' | 'updated';

          if (match) {
            if (!body.updateExisting) {
              skipped += 1;
              continue;
            }
            let resolvedCode = match.accessCode;
            if (normalizedCode && normalizedCode !== match.accessCode?.toUpperCase()) {
              const clash = byCode.get(normalizedCode);
              if (clash && clash.id !== match.id) {
                errors.push({
                  rowNumber,
                  name: row.name,
                  message: `El código "${normalizedCode}" ya pertenece a ${clash.name}.`,
                });
                skipped += 1;
                continue;
              }
              resolvedCode = normalizedCode;
              byCode.set(normalizedCode, match);
              usedCodes.push(normalizedCode);
            } else if (!resolvedCode) {
              resolvedCode = nextNumericAccessCode(usedCodes);
              usedCodes.push(resolvedCode);
              byCode.set(resolvedCode, match);
            }

            match.name = row.name;
            match.phone = row.phone || match.phone;
            match.email = cleanEmail || match.email;
            match.accessCode = resolvedCode;

            memberUpdates.push({
              id: match.id,
              name: match.name,
              phone: match.phone,
              email: match.email,
              accessCode: match.accessCode,
            });
            memberId = match.id;
            memberName = match.name;
            finalCode = resolvedCode || '';
            updated += 1;
            rowAction = 'updated';
          } else {
            if (memberLimit !== null && currentCount >= memberLimit) {
              errors.push({
                rowNumber,
                name: row.name,
                message: `Se alcanzó el límite de ${memberLimit} clientes del plan actual.`,
              });
              skipped += 1;
              continue;
            }

            let resolvedCode = normalizedCode;
            if (resolvedCode && byCode.has(resolvedCode)) {
              errors.push({
                rowNumber,
                name: row.name,
                message: `Código duplicado "${resolvedCode}" en el archivo.`,
              });
              skipped += 1;
              continue;
            }
            if (!resolvedCode) {
              resolvedCode = nextNumericAccessCode(usedCodes);
            }
            usedCodes.push(resolvedCode);

            memberId = `imp_${randomUUID().replaceAll('-', '').slice(0, 22)}`;
            memberName = row.name;
            finalCode = resolvedCode;

            membersToCreate.push({
              id: memberId,
              tenantId: c.tenantId,
              name: row.name,
              phone: row.phone || null,
              email: cleanEmail || null,
              accessCode: resolvedCode,
              qrToken: randomUUID(),
            });

            const tracked: TrackedMember = {
              id: memberId,
              name: row.name,
              phone: row.phone || null,
              email: cleanEmail || null,
              accessCode: resolvedCode,
              latestMembership: null,
            };
            byCode.set(resolvedCode, tracked);
            if (cleanEmail) byEmail.set(cleanEmail, tracked);
            byName.set(row.name.trim().toLowerCase(), tracked);
            currentCount += 1;
            created += 1;
            rowAction = 'created';
          }

          let appliedEndsAt: string | null = null;
          if (row.endsAt || row.planName) {
            const endsAt = row.endsAt
              ? new Date(row.endsAt)
              : new Date(nowMs + body.defaultDays * DAY_MS);
            const startsAt = row.startsAt
              ? new Date(row.startsAt)
              : new Date(Math.min(nowMs, endsAt.getTime() - body.defaultDays * DAY_MS));

            if (!Number.isNaN(endsAt.getTime()) && !Number.isNaN(startsAt.getTime())) {
              const durationDays = Math.max(
                1,
                Math.round((endsAt.getTime() - startsAt.getTime()) / DAY_MS),
              );
              const plan = await resolvePlan(row.planName, durationDays);
              const membershipStatus: 'ACTIVE' | 'FROZEN' | 'CANCELLED' =
                row.status === 'FROZEN'
                  ? 'FROZEN'
                  : row.status === 'CANCELLED'
                    ? 'CANCELLED'
                    : 'ACTIVE';
              const paid = row.status !== 'UNPAID';

              const latest = match?.latestMembership;
              if (
                latest &&
                Math.abs(latest.endsAt.getTime() - endsAt.getTime()) < 2 * DAY_MS &&
                latest.planName.toLowerCase() === plan.name.toLowerCase()
              ) {
                membershipUpdates.push({
                  id: latest.id,
                  startsAt,
                  endsAt,
                  status: membershipStatus,
                  paid,
                });
              } else {
                membershipsToCreate.push({
                  tenantId: c.tenantId,
                  memberId,
                  planId: plan.id,
                  planName: plan.name,
                  startsAt,
                  endsAt,
                  status: membershipStatus,
                  paid,
                  personalTraining: plan.personalTraining,
                  groupClasses: plan.groupClasses,
                  allBranches: true,
                  branchIds: [],
                  frozenAt: membershipStatus === 'FROZEN' ? now : null,
                  remainingMs:
                    membershipStatus === 'FROZEN' && endsAt.getTime() > nowMs
                      ? BigInt(endsAt.getTime() - nowMs)
                      : null,
                });
              }
              membershipsSet += 1;
              appliedEndsAt = endsAt.toISOString();
            }
          }

          imported.push({
            id: memberId,
            name: memberName,
            accessCode: finalCode,
            endsAt: appliedEndsAt,
            action: rowAction,
          });
        }

        // Bulk-insert new members first, then bulk-insert memberships (fast even for 1,000+ rows!)
        if (membersToCreate.length) {
          await tx.member.createMany({ data: membersToCreate });
        }

        // Deduplicate member updates by id (last wins if same existing member appeared twice)
        if (memberUpdates.length) {
          const uniqueUpdates = Array.from(
            new Map(memberUpdates.map((u) => [u.id, u])).values(),
          );
          for (let i = 0; i < uniqueUpdates.length; i += 20) {
            await Promise.all(
              uniqueUpdates.slice(i, i + 20).map((u) =>
                tx.member.update({
                  where: { id: u.id },
                  data: {
                    name: u.name,
                    phone: u.phone,
                    email: u.email,
                    accessCode: u.accessCode,
                  },
                }),
              ),
            );
          }
        }

        if (membershipsToCreate.length) {
          await tx.membership.createMany({ data: membershipsToCreate });
        }

        if (membershipUpdates.length) {
          const uniqueMemUpdates = Array.from(
            new Map(membershipUpdates.map((u) => [u.id, u])).values(),
          );
          for (let i = 0; i < uniqueMemUpdates.length; i += 20) {
            await Promise.all(
              uniqueMemUpdates.slice(i, i + 20).map((u) =>
                tx.membership.update({
                  where: { id: u.id },
                  data: {
                    startsAt: u.startsAt,
                    endsAt: u.endsAt,
                    status: u.status,
                    paid: u.paid,
                  },
                }),
              ),
            );
          }
        }

        await audit(tx, c, 'member.import_excel', c.tenantId, {
          created,
          updated,
          skipped,
          membershipsSet,
          errorCount: errors.length,
        });

        return {
          created,
          updated,
          skipped,
          membershipsSet,
          errors,
          imported,
          message: `Importación lista: ${created} nuevos, ${updated} actualizados y ${membershipsSet} membresías configuradas.`,
        };
      },
      { timeout: 45_000 },
    );

    return json(summary);
  } catch (error) {
    return errorResponse(error);
  }
}
