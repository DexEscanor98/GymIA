import type { SaasPlan } from '@/generated/prisma/client';

export type BillingInterval = 'MONTHLY' | 'ANNUAL';

export function annualPriceCents(monthlyCents: number) {
  return monthlyCents * 11;
}

export const personalPlusPricing = {
  monthlyCents: 9_900,
  annualCents: annualPriceCents(9_900),
} as const;

export const saasPlans = {
  FREE: {
    name: 'Gratis',
    priceCents: 0,
    annualPriceCents: 0,
    maxBranches: 1,
    maxProducts: 5,
    maxMembers: 20,
    maxEmployees: 3,
    paidFeatures: false,
  },
  LITE: {
    name: 'Lite',
    priceCents: 29_900,
    annualPriceCents: annualPriceCents(29_900),
    maxBranches: 1,
    maxProducts: null,
    maxMembers: 120,
    maxEmployees: 3,
    paidFeatures: false,
  },
  BASIC: {
    name: 'Básico',
    priceCents: 49_900,
    annualPriceCents: annualPriceCents(49_900),
    maxBranches: 2,
    maxProducts: null,
    maxMembers: null,
    maxEmployees: null,
    paidFeatures: true,
  },
  STANDARD: {
    name: 'Estándar',
    priceCents: 99_900,
    annualPriceCents: annualPriceCents(99_900),
    maxBranches: 5,
    maxProducts: null,
    maxMembers: null,
    maxEmployees: null,
    paidFeatures: true,
  },
  PREMIUM: {
    name: 'Premium',
    priceCents: 189_900,
    annualPriceCents: annualPriceCents(189_900),
    maxBranches: 10,
    maxProducts: null,
    maxMembers: null,
    maxEmployees: null,
    paidFeatures: true,
  },
} satisfies Record<
  SaasPlan,
  {
    name: string;
    priceCents: number;
    annualPriceCents: number;
    maxBranches: number;
    maxProducts: number | null;
    maxMembers: number | null;
    maxEmployees: number | null;
    paidFeatures: boolean;
  }
>;

export function planInfo(plan: SaasPlan) {
  return saasPlans[plan];
}

export function planPriceCents(plan: SaasPlan, interval: BillingInterval = 'MONTHLY') {
  const details = saasPlans[plan];
  return interval === 'ANNUAL' ? details.annualPriceCents : details.priceCents;
}

export function effectivePlan(plan: SaasPlan, expiresAt: Date | string | null, now = new Date()) {
  if (plan === 'FREE') return 'FREE';
  if (expiresAt && new Date(expiresAt) <= now) return 'FREE';
  return plan;
}
