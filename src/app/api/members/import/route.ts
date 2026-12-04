import { z } from 'zod';
import { allow, DAY_MS, ensure } from '@/lib/domain';
import {
  isValidAccessCode,
  nextNumericAccessCode,
  normalizeAccessCode,
} from '@/lib/access-codes';
import { effectivePlan, planInfo } from '@/lib/saas-plans';
import { context } from '@/server/context';
import { audit, transaction } from '@/server/common';
import { errorResponse, json, sameOrigin } from '@/server/http';
import { parseSpreadsheetFile, type ColumnMapping } from '@/server/excel-import';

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
    sameOrigin(request);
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
        customMapping = JSON.parse(rawMapping) as ColumnMapping;
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const preview = await parseSpreadsheetFile(buffer, file.name, c.timezone, customMapping);
      return json(preview);
    }

    // Step 2: Commit validated rows into database
    const body = commitPayloadSchema.parse(await request.json());

    const summary = await transaction(async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: c.tenantId } });
      const memberLimit = planInfo(
        effectivePlan(tenant.saasPlan, tenant.subscriptionExpiresAt),
      ).maxMembers;

      const existingMembers = await tx.member.findMany({
        where: { tenantId: c.tenantId },
        include: { memberships: { orderBy: { endsAt: 'desc' }, take: 1 } },
      });

      const byCode = new Map<string, (typeof existingMembers)[number]>();
      const byEmail = new Map<string, (typeof existingMembers)[number]>();
      const byName = new Map<string, (typeof existingMembers)[number]>();
      const usedCodes: string[] = [];

      for (const m of existingMembers) {
        if (m.accessCode) {
          const norm = m.accessCode.toUpperCase();
          byCode.set(norm, m);
          usedCodes.push(norm);
        }
        if (m.email) byEmail.set(m.email.toLowerCase(), m);
        byName.set(m.name.trim().toLowerCase(), m);
      }

      const existingPlans = await tx.plan.findMany({ where: { tenantId: c.tenantId } });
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

        let memberRecord: { id: string; name: string; accessCode: string | null };
        let rowAction: 'created' | 'updated';

        if (match) {
          if (!body.updateExisting) {
            skipped += 1;
            continue;
          }
          let finalCode = match.accessCode;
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
            finalCode = normalizedCode;
            byCode.set(normalizedCode, match);
            usedCodes.push(normalizedCode);
          } else if (!finalCode) {
            finalCode = nextNumericAccessCode(usedCodes);
            usedCodes.push(finalCode);
            byCode.set(finalCode, match);
          }

          memberRecord = await tx.member.update({
            where: { id: match.id },
            data: {
              name: row.name,
              phone: row.phone || match.phone,
              email: cleanEmail || match.email,
              accessCode: finalCode,
            },
          });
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

          let finalCode = normalizedCode;
          if (finalCode && byCode.has(finalCode)) {
            errors.push({
              rowNumber,
              name: row.name,
              message: `Código duplicado "${finalCode}" en el archivo.`,
            });
            skipped += 1;
            continue;
          }
          if (!finalCode) {
            finalCode = nextNumericAccessCode(usedCodes);
          }
          usedCodes.push(finalCode);

          const createdMember = await tx.member.create({
            data: {
              tenantId: c.tenantId,
              name: row.name,
              phone: row.phone || null,
              email: cleanEmail || null,
              accessCode: finalCode,
            },
          });
          memberRecord = createdMember;
          const entry = { ...createdMember, memberships: [] };
          byCode.set(finalCode, entry);
          if (cleanEmail) byEmail.set(cleanEmail, entry);
          byName.set(row.name.trim().toLowerCase(), entry);
          currentCount += 1;
          created += 1;
          rowAction = 'created';
        }

        let appliedEndsAt: string | null = null;
        if (row.endsAt || row.planName) {
          const endsAt = row.endsAt
            ? new Date(row.endsAt)
            : new Date(Date.now() + body.defaultDays * DAY_MS);
          const startsAt = row.startsAt
            ? new Date(row.startsAt)
            : new Date(Math.min(Date.now(), endsAt.getTime() - body.defaultDays * DAY_MS));

          if (!Number.isNaN(endsAt.getTime()) && !Number.isNaN(startsAt.getTime())) {
            const durationDays = Math.max(
              1,
              Math.round((endsAt.getTime() - startsAt.getTime()) / DAY_MS),
            );
            const plan = await resolvePlan(row.planName, durationDays);
            const membershipStatus =
              row.status === 'FROZEN'
                ? 'FROZEN'
                : row.status === 'CANCELLED'
                  ? 'CANCELLED'
                  : 'ACTIVE';
            const paid = row.status !== 'UNPAID';

            const latest = match?.memberships?.[0];
            if (
              latest &&
              Math.abs(latest.endsAt.getTime() - endsAt.getTime()) < 2 * DAY_MS &&
              latest.planName.toLowerCase() === plan.name.toLowerCase()
            ) {
              await tx.membership.update({
                where: { id: latest.id },
                data: { startsAt, endsAt, status: membershipStatus, paid },
              });
            } else {
              await tx.membership.create({
                data: {
                  tenantId: c.tenantId,
                  memberId: memberRecord.id,
                  planId: plan.id,
                  planName: plan.name,
                  startsAt,
                  endsAt,
                  status: membershipStatus,
                  paid,
                  personalTraining: plan.personalTraining,
                  allBranches: true,
                  branchIds: [],
                  frozenAt: membershipStatus === 'FROZEN' ? new Date() : null,
                  remainingMs:
                    membershipStatus === 'FROZEN' && endsAt.getTime() > Date.now()
                      ? BigInt(endsAt.getTime() - Date.now())
                      : null,
                },
              });
            }
            membershipsSet += 1;
            appliedEndsAt = endsAt.toISOString();
          }
        }

        imported.push({
          id: memberRecord.id,
          name: memberRecord.name,
          accessCode: memberRecord.accessCode || '',
          endsAt: appliedEndsAt,
          action: rowAction,
        });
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
    });

    return json(summary);
  } catch (error) {
    return errorResponse(error);
  }
}
