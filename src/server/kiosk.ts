import { db } from '@/lib/db';

export type KioskData = {
  role: 'OWNER' | 'RECEPTION';
  tenant: {
    id: string;
    name: string;
    color: string;
    logoUrl: string | null;
  };
  branches: {
    id: string;
    name: string;
  }[];
  occupancy: {
    branchId: string;
    count: number;
  }[];
};

export async function loadKioskPayload(
  userId: string,
  tenantId?: string | null,
): Promise<KioskData | null> {
  const staffAccess = await db.access.findFirst({
    where: {
      userId,
      active: true,
      role: { in: ['OWNER', 'RECEPTION'] },
      user: { deletedAt: null },
      tenant: { deletedAt: null },
      ...(tenantId ? { tenantId } : {}),
    },
    select: {
      role: true,
      tenant: {
        select: {
          id: true,
          name: true,
          color: true,
          logoUrl: true,
          branches: {
            select: { id: true, name: true },
            orderBy: { id: 'asc' },
          },
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  if (!staffAccess) return null;

  const grouped = await db.visit.groupBy({
    by: ['branchId'],
    where: { tenantId: staffAccess.tenant.id, exitedAt: null },
    _count: { _all: true },
  });

  return {
    role: staffAccess.role as 'OWNER' | 'RECEPTION',
    tenant: {
      id: staffAccess.tenant.id,
      name: staffAccess.tenant.name,
      color: staffAccess.tenant.color,
      logoUrl: staffAccess.tenant.logoUrl,
    },
    branches: staffAccess.tenant.branches,
    occupancy: grouped.map((row) => ({
      branchId: row.branchId,
      count: row._count._all,
    })),
  };
}
