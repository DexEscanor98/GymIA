'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  LayoutDashboard,
  LogOut,
  MailCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { saasPlans } from '@/lib/saas-plans';
import { downloadCsvExcel } from '@/lib/export-reports';

export type SuperAdminClientData = {
  generatedAt: string;
  kpis: {
    totalUsers: number;
    staffUsersCount: number;
    athletesCount: number;
    totalGyms: number;
    paidGymsCount: number;
    activePlusCount: number;
    totalMembers: number;
    visitsToday: number;
    activeGroupClasses: number;
    estimatedGymMrrCents: number;
    estimatedPlusMrrCents: number;
    estimatedTotalMrrCents: number;
    gymSales30dCents: number;
    gymSales30dCount: number;
  };
  planDistribution: Record<keyof typeof saasPlans, number>;
  systemHealth: {
    mercadoPagoConfigured: boolean;
    paymentMode: string;
    emailConfigured: boolean;
    smsConfigured: boolean;
    configuredSuperAdminEmails: string[];
  };
  gyms: {
    id: string;
    publicId: string;
    name: string;
    slug: string;
    color: string;
    timezone: string;
    saasPlan: keyof typeof saasPlans;
    effectivePlan: keyof typeof saasPlans;
    subscriptionExpiresAt: string | null;
    createdAt: string;
    whatsappMode: string;
    owner: {
      id: string;
      name: string;
      email: string;
      phoneNumber: string | null;
      publicId: string;
    } | null;
    counts: {
      branches: number;
      members: number;
      products: number;
      groupClasses: number;
      staff: number;
    };
    latestSubscription: {
      id: string;
      plan: string;
      status: string;
      billingInterval: string;
      amountCents: number;
      currentPeriodEnd: string | null;
    } | null;
  }[];
  users: {
    id: string;
    publicId: string;
    name: string;
    email: string;
    username: string | null;
    phoneNumber: string | null;
    emailVerified: boolean;
    phoneNumberVerified: boolean;
    isSuperAdmin: boolean;
    dbSuperAdmin: boolean;
    createdAt: string;
    personalPlan: 'FREE' | 'COACH';
    goal: string;
    customGymName: string;
    latestPlusSub: {
      status: string;
      billingInterval: string;
      amountCents: number;
      currentPeriodEnd: string | null;
    } | null;
    roles: { role: string; tenantId: string; tenantName: string }[];
  }[];
  saasSubscriptions: {
    id: string;
    tenantId: string;
    tenantName: string;
    tenantPublicId: string;
    plan: string;
    status: string;
    billingInterval: string;
    amountCents: number;
    currentPeriodEnd: string | null;
    createdAt: string;
    paymentsCount: number;
  }[];
  athleteSubscriptions: {
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    username: string | null;
    status: string;
    billingInterval: string;
    amountCents: number;
    currentPeriodEnd: string | null;
    createdAt: string;
    paymentsCount: number;
  }[];
  nutritionistRequests: {
    id: string;
    goal: string;
    message: string;
    status: string;
    createdAt: string;
    userName: string;
    userEmail: string;
    userPhone: string | null;
  }[];
  recentAuditLogs: {
    id: string;
    tenantName: string;
    action: string;
    entityId: string;
    createdAt: string;
  }[];
  recentLegalAcceptances: {
    id: string;
    flow: string;
    plan: string;
    amountCents: number;
    billingInterval: string;
    documentType: string;
    documentVersion: string;
    acceptedAt: string;
  }[];
};

type AdminTab = 'overview' | 'gyms' | 'users' | 'billing' | 'activity';

const money = (cents: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(cents / 100);

const fmtDate = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const roleLabels: Record<string, string> = {
  OWNER: 'Dueño',
  RECEPTION: 'Recepción',
  TRAINER: 'Entrenador',
  CLIENT: 'Socio',
};

export function SuperAdminDashboard({
  admin,
  initialData,
}: {
  admin: { id: string; name: string; email: string };
  initialData: SuperAdminClientData;
}) {
  const [data, setData] = useState<SuperAdminClientData>(initialData);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Filters
  const [gymSearch, setGymSearch] = useState('');
  const [gymPlanFilter, setGymPlanFilter] = useState<string>('ALL');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'ALL' | 'PLUS' | 'STAFF' | 'ATHLETES' | 'ADMINS'>(
    'ALL',
  );

  // Plan grant modal for a gym
  const [editingGym, setEditingGym] = useState<SuperAdminClientData['gyms'][number] | null>(null);
  const [grantPlan, setGrantPlan] = useState<keyof typeof saasPlans>('BASIC');
  const [grantDays, setGrantDays] = useState<string>('30');

  const refresh = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/super-admin', { cache: 'no-store' });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error || 'No se pudieron actualizar los datos.');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al actualizar.');
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/super-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const res = (await r.json()) as { ok?: boolean; message?: string; error?: string };
      if (!r.ok) throw new Error(res.error || 'No se pudo aplicar el cambio.');
      setToast(res.message || 'Cambio aplicado correctamente.');
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al ejecutar la acción.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const filteredGyms = useMemo(() => {
    const q = gymSearch.trim().toLowerCase();
    return data.gyms.filter((g) => {
      if (gymPlanFilter !== 'ALL' && g.effectivePlan !== gymPlanFilter) return false;
      if (!q) return true;
      return `${g.name} ${g.slug} ${g.publicId} ${g.owner?.name || ''} ${g.owner?.email || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.gyms, gymSearch, gymPlanFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return data.users.filter((u) => {
      const isStaff = u.roles.some((r) => ['OWNER', 'RECEPTION', 'TRAINER'].includes(r.role));
      if (userFilter === 'PLUS' && u.personalPlan !== 'COACH') return false;
      if (userFilter === 'STAFF' && !isStaff) return false;
      if (userFilter === 'ATHLETES' && isStaff) return false;
      if (userFilter === 'ADMINS' && !u.isSuperAdmin) return false;
      if (!q) return true;
      return `${u.name} ${u.email} ${u.username || ''} ${u.phoneNumber || ''} ${u.publicId}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.users, userSearch, userFilter]);

  const exportGymsCsv = () => {
    downloadCsvExcel(
      `gymia-gimnasios-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Gimnasio',
        'Slug',
        'Dueño',
        'Correo Dueño',
        'Teléfono Dueño',
        'Plan Activo',
        'Vencimiento',
        'Sucursales',
        'Socios',
        'Personal',
        'Clases',
        'Creado',
      ],
      filteredGyms.map((g) => [
        g.publicId,
        g.name,
        g.slug,
        g.owner?.name || 'Sin dueño',
        g.owner?.email || '',
        g.owner?.phoneNumber || '',
        saasPlans[g.effectivePlan].name,
        g.subscriptionExpiresAt ? g.subscriptionExpiresAt.slice(0, 10) : 'Sin vencimiento',
        g.counts.branches,
        g.counts.members,
        g.counts.staff,
        g.counts.groupClasses,
        g.createdAt.slice(0, 10),
      ]),
    );
    setToast(`Exportados ${filteredGyms.length} gimnasios para Excel.`);
  };

  const exportUsersCsv = () => {
    downloadCsvExcel(
      `gymia-usuarios-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Nombre',
        '@Usuario',
        'Correo',
        'Verificado',
        'Teléfono',
        'Plan Personal',
        'Roles / Gimnasios',
        'Super Admin',
        'Registro',
      ],
      filteredUsers.map((u) => [
        u.publicId,
        u.name,
        u.username ? `@${u.username}` : '',
        u.email,
        u.emailVerified ? 'Sí' : 'Pendiente',
        u.phoneNumber || '',
        u.personalPlan === 'COACH' ? 'Gymia Plus' : 'Gratis',
        u.roles.map((r) => `${roleLabels[r.role] || r.role} (${r.tenantName})`).join(' · '),
        u.isSuperAdmin ? 'Sí' : 'No',
        u.createdAt.slice(0, 10),
      ]),
    );
    setToast(`Exportados ${filteredUsers.length} usuarios para Excel.`);
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
    { id: 'gyms', label: 'Gimnasios', icon: Building2, badge: data.kpis.totalGyms },
    { id: 'users', label: 'Usuarios', icon: Users, badge: data.kpis.totalUsers },
    {
      id: 'billing',
      label: 'Suscripciones',
      icon: CreditCard,
      badge: data.kpis.paidGymsCount + data.kpis.activePlusCount || undefined,
    },
    { id: 'activity', label: 'Auditoría', icon: ShieldCheck },
  ];

  const maxPlanCount = Math.max(1, ...Object.values(data.planDistribution));

  return (
    <div className="sa-shell">
      {/* Top Floating Super Admin Header */}
      <header className="ios-glass-header sa-header">
        <div className="ios-header-inner">
          <div className="ios-header-brand">
            <div className="sa-brand-chip">
              <span className="sa-brand-orb">
                <Crown size={16} />
              </span>
              <span>
                <strong className="brand-wordmark">
                  gymia<span className="brand-dot">.</span>
                </strong>
                <small>Super Admin · {admin.name.split(' ')[0]}</small>
              </span>
            </div>
          </div>

          <nav className="ios-nav-capsule" aria-label="Navegación Super Admin">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ios-nav-pill ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="ios-pill-badge">{item.badge}</span>}
                </button>
              );
            })}
          </nav>

          <div className="ios-header-actions">
            <Link href="/" className="ios-utility-pill" title="Ver página principal">
              <Activity size={15} />
              <span>Sitio</span>
            </Link>
            <button
              type="button"
              className="ios-icon-glass"
              title="Actualizar datos"
              disabled={busy}
              onClick={() => void refresh()}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="ios-profile-pill"
              title="Cerrar sesión"
              onClick={async () => {
                await authClient.signOut();
                window.location.assign('/admin/login');
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="sa-content">
        <div className="page-heading">
          <div>
            <span className="eyebrow">PANEL DEL DUEÑO DEL SISTEMA · {admin.email.toUpperCase()}</span>
            <h1>
              {tab === 'overview' && 'Panorama Global GymIA'}
              {tab === 'gyms' && 'Gimnasios y Dueños'}
              {tab === 'users' && 'Usuarios y Atletas'}
              {tab === 'billing' && 'Suscripciones y Cobros'}
              {tab === 'activity' && 'Auditoría y Salud del Sistema'}
              <span className="heading-dot">.</span>
            </h1>
            <p className="muted">
              Última actualización:{' '}
              {new Date(data.generatedAt).toLocaleTimeString('es-MX', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
          <div className="heading-actions">
            {tab === 'gyms' && (
              <button type="button" className="button secondary small" onClick={exportGymsCsv}>
                <Download size={15} /> Exportar Excel
              </button>
            )}
            {tab === 'users' && (
              <button type="button" className="button secondary small" onClick={exportUsersCsv}>
                <Download size={15} /> Exportar Excel
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {toast && (
          <div className="sa-toast" role="status">
            <CheckCircle2 size={16} />
            <span>{toast}</span>
            <button type="button" className="icon-button" onClick={() => setToast('')}>
              <X size={14} />
            </button>
          </div>
        )}

        <div key={tab} className="view-transition-stage">
          {/* ======================== TAB 1: OVERVIEW ======================== */}
          {tab === 'overview' && (
            <>
              <section className="sa-kpi-grid">
                <article className="sa-kpi-card dark">
                  <span>MRR estimado mensual</span>
                  <strong>{money(data.kpis.estimatedTotalMrrCents)}</strong>
                  <small>
                    Gyms: {money(data.kpis.estimatedGymMrrCents)} · Plus:{' '}
                    {money(data.kpis.estimatedPlusMrrCents)}
                  </small>
                </article>
                <article className="sa-kpi-card">
                  <span>Gimnasios registrados</span>
                  <strong>{data.kpis.totalGyms}</strong>
                  <small>{data.kpis.paidGymsCount} en plan de pago activo</small>
                </article>
                <article className="sa-kpi-card">
                  <span>Usuarios totales</span>
                  <strong>{data.kpis.totalUsers}</strong>
                  <small>
                    {data.kpis.athletesCount} atletas · {data.kpis.staffUsersCount} dueños/staff
                  </small>
                </article>
                <article className="sa-kpi-card">
                  <span>Gymia Plus activos</span>
                  <strong>{data.kpis.activePlusCount}</strong>
                  <small>Suscripciones personales vigentes</small>
                </article>
                <article className="sa-kpi-card">
                  <span>Socios en gimnasios</span>
                  <strong>{data.kpis.totalMembers}</strong>
                  <small>{data.kpis.visitsToday} entradas registradas hoy</small>
                </article>
                <article className="sa-kpi-card">
                  <span>Volumen en cajas (30d)</span>
                  <strong>{money(data.kpis.gymSales30dCents)}</strong>
                  <small>
                    {data.kpis.gymSales30dCount} cobros · {data.kpis.activeGroupClasses} clases
                    fijas
                  </small>
                </article>
              </section>

              <div className="personal-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">DISTRIBUCIÓN SAAS</span>
                      <h2>Gimnasios por plan</h2>
                    </div>
                  </div>
                  <div className="sa-plan-bars">
                    {(Object.keys(saasPlans) as (keyof typeof saasPlans)[]).map((planKey) => {
                      const count = data.planDistribution[planKey] || 0;
                      const pct = Math.round((count / maxPlanCount) * 100);
                      return (
                        <div key={planKey} className="sa-plan-bar-row">
                          <div className="sa-plan-bar-meta">
                            <strong>{saasPlans[planKey].name}</strong>
                            <span>
                              {count} gym(s) ·{' '}
                              {saasPlans[planKey].priceCents
                                ? `${money(saasPlans[planKey].priceCents)}/mes`
                                : 'Gratis'}
                            </span>
                          </div>
                          <div className="gc-capacity-bar">
                            <div
                              className="gc-capacity-fill"
                              style={{ width: `${Math.max(count ? 8 : 0, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">INFRAESTRUCTURA</span>
                      <h2>Estado de integraciones</h2>
                    </div>
                  </div>
                  <div className="sa-health-list">
                    <div className="sa-health-row">
                      <span>Mercado Pago ({data.systemHealth.paymentMode})</span>
                      <span
                        className={`badge ${data.systemHealth.mercadoPagoConfigured ? 'green' : 'amber'}`}
                      >
                        {data.systemHealth.mercadoPagoConfigured ? 'Configurado' : 'Pendiente'}
                      </span>
                    </div>
                    <div className="sa-health-row">
                      <span>Correo transaccional (Brevo / Resend)</span>
                      <span
                        className={`badge ${data.systemHealth.emailConfigured ? 'green' : 'amber'}`}
                      >
                        {data.systemHealth.emailConfigured ? 'Configurado' : 'Pendiente'}
                      </span>
                    </div>
                    <div className="sa-health-row">
                      <span>Verificación SMS (Twilio)</span>
                      <span
                        className={`badge ${data.systemHealth.smsConfigured ? 'green' : 'amber'}`}
                      >
                        {data.systemHealth.smsConfigured ? 'Configurado' : 'Opcional / Pendiente'}
                      </span>
                    </div>
                    <div className="sa-health-row">
                      <span>Super Admins en env</span>
                      <code>{data.systemHealth.configuredSuperAdminEmails.join(', ')}</code>
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ======================== TAB 2: GYMS ======================== */}
          {tab === 'gyms' && (
            <section className="panel">
              <div className="panel-heading">
                <label className="search" style={{ flex: '1 1 260px' }}>
                  <Search size={16} />
                  <input
                    value={gymSearch}
                    onChange={(e) => setGymSearch(e.target.value)}
                    placeholder="Buscar gimnasio, slug, dueño o correo…"
                  />
                </label>
                <div className="athlete-chip-row" style={{ marginBottom: 0 }}>
                  {(['ALL', 'FREE', 'LITE', 'BASIC', 'STANDARD', 'PREMIUM'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`athlete-chip ${gymPlanFilter === p ? 'active' : ''}`}
                      onClick={() => setGymPlanFilter(p)}
                    >
                      {p === 'ALL' ? 'Todos' : saasPlans[p].name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-wrap" style={{ marginTop: 14 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Gimnasio</th>
                      <th>Dueño</th>
                      <th>Plan SaaS</th>
                      <th>Métricas</th>
                      <th>Creado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGyms.map((g) => (
                      <tr key={g.id}>
                        <td>
                          <strong>{g.name}</strong>
                          <small style={{ display: 'block' }}>
                            <code>{g.publicId}</code> · /{g.slug}
                          </small>
                        </td>
                        <td>
                          <strong>{g.owner?.name || 'Sin dueño'}</strong>
                          <small style={{ display: 'block' }}>{g.owner?.email || '—'}</small>
                          {g.owner?.phoneNumber && (
                            <small style={{ display: 'block' }}>{g.owner.phoneNumber}</small>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${g.effectivePlan === 'FREE' ? '' : 'green'}`}>
                            {saasPlans[g.effectivePlan].name}
                          </span>
                          <small style={{ display: 'block', marginTop: 2 }}>
                            {g.subscriptionExpiresAt
                              ? `Vence: ${fmtDate(g.subscriptionExpiresAt)}`
                              : g.effectivePlan === 'FREE'
                                ? 'Plan gratuito'
                                : 'Sin vencimiento'}
                          </small>
                        </td>
                        <td>
                          <small style={{ display: 'block' }}>
                            {g.counts.branches} suc · <strong>{g.counts.members}</strong> socios
                          </small>
                          <small style={{ display: 'block' }}>
                            {g.counts.staff} staff · {g.counts.groupClasses} clases
                          </small>
                        </td>
                        <td>{fmtDate(g.createdAt)}</td>
                        <td>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => {
                              setEditingGym(g);
                              setGrantPlan(g.effectivePlan);
                              setGrantDays('30');
                            }}
                          >
                            <Crown size={14} /> Cambiar plan
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!filteredGyms.length && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                          No se encontraron gimnasios con ese filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ======================== TAB 3: USERS ======================== */}
          {tab === 'users' && (
            <section className="panel">
              <div className="panel-heading">
                <label className="search" style={{ flex: '1 1 260px' }}>
                  <Search size={16} />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Buscar por nombre, @usuario, correo, teléfono o ID…"
                  />
                </label>
                <div className="athlete-chip-row" style={{ marginBottom: 0 }}>
                  {(
                    [
                      ['ALL', 'Todos'],
                      ['PLUS', 'Gymia Plus'],
                      ['STAFF', 'Dueños / Staff'],
                      ['ATHLETES', 'Atletas'],
                      ['ADMINS', 'Super Admins'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      className={`athlete-chip ${userFilter === k ? 'active' : ''}`}
                      onClick={() => setUserFilter(k)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-wrap" style={{ marginTop: 14 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Contacto</th>
                      <th>Roles / Gimnasios</th>
                      <th>Plan Personal</th>
                      <th>Registro</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="inline-actions" style={{ gap: 6 }}>
                            <strong>{u.name}</strong>
                            {u.isSuperAdmin && (
                              <span className="badge green">
                                <Crown size={11} /> Super Admin
                              </span>
                            )}
                          </div>
                          <small style={{ display: 'block' }}>
                            {u.username ? `@${u.username} · ` : ''}
                            <code>{u.publicId}</code>
                          </small>
                        </td>
                        <td>
                          <small style={{ display: 'block' }}>{u.email}</small>
                          <div className="inline-actions" style={{ gap: 6, marginTop: 2 }}>
                            <span className={`badge ${u.emailVerified ? 'green' : 'amber'}`}>
                              {u.emailVerified ? 'Verificado' : 'Correo pendiente'}
                            </span>
                            {u.phoneNumber && <small>{u.phoneNumber}</small>}
                          </div>
                        </td>
                        <td>
                          {u.roles.length ? (
                            u.roles.map((r, i) => (
                              <small key={i} style={{ display: 'block' }}>
                                <strong>{roleLabels[r.role] || r.role}</strong> · {r.tenantName}
                              </small>
                            ))
                          ) : (
                            <small className="muted">
                              Atleta independiente
                              {u.customGymName ? ` (${u.customGymName})` : ''}
                            </small>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${u.personalPlan === 'COACH' ? 'green' : ''}`}>
                            {u.personalPlan === 'COACH' ? 'Gymia Plus' : 'Gratis'}
                          </span>
                          {u.latestPlusSub?.currentPeriodEnd && u.personalPlan === 'COACH' && (
                            <small style={{ display: 'block', marginTop: 2 }}>
                              Hasta {fmtDate(u.latestPlusSub.currentPeriodEnd)}
                            </small>
                          )}
                        </td>
                        <td>{fmtDate(u.createdAt)}</td>
                        <td>
                          <div className="inline-actions" style={{ gap: 6 }}>
                            {u.personalPlan === 'COACH' ? (
                              <button
                                type="button"
                                className="button secondary small"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({
                                    action: 'user.setPlus',
                                    userId: u.id,
                                    personalPlan: 'FREE',
                                  })
                                }
                              >
                                Quitar Plus
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="button primary small"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({
                                    action: 'user.setPlus',
                                    userId: u.id,
                                    personalPlan: 'COACH',
                                    days: 30,
                                  })
                                }
                              >
                                <Sparkles size={13} /> Dar Plus (30d)
                              </button>
                            )}
                            {!u.emailVerified && (
                              <button
                                type="button"
                                className="button secondary small"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({ action: 'user.verifyEmail', userId: u.id })
                                }
                              >
                                <MailCheck size={13} /> Verificar
                              </button>
                            )}
                            {u.id !== admin.id && (
                              <button
                                type="button"
                                className="text-button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({
                                    action: 'user.toggleSuperAdmin',
                                    userId: u.id,
                                    isSuperAdmin: !u.dbSuperAdmin,
                                  })
                                }
                              >
                                {u.dbSuperAdmin ? 'Quitar Admin' : 'Hacer Admin'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ======================== TAB 4: BILLING & LEADS ======================== */}
          {tab === 'billing' && (
            <div className="stack">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">SUSCRIPCIONES SAAS</span>
                    <h2>Gimnasios ({data.saasSubscriptions.length})</h2>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Gimnasio</th>
                        <th>Plan</th>
                        <th>Ciclo / Monto</th>
                        <th>Estado</th>
                        <th>Vigencia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.saasSubscriptions.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <strong>{s.tenantName}</strong>
                            <small style={{ display: 'block' }}>
                              <code>{s.tenantPublicId}</code>
                            </small>
                          </td>
                          <td>{s.plan}</td>
                          <td>
                            {money(s.amountCents)} ·{' '}
                            {s.billingInterval === 'ANNUAL' ? 'Anual' : 'Mensual'}
                          </td>
                          <td>
                            <span
                              className={`badge ${s.status === 'ACTIVE' ? 'green' : s.status === 'CANCELLED' ? 'red' : 'amber'}`}
                            >
                              {s.status}
                            </span>
                          </td>
                          <td>{fmtDate(s.currentPeriodEnd)}</td>
                        </tr>
                      ))}
                      {!data.saasSubscriptions.length && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: 20 }}>
                            Aún no hay suscripciones SaaS registradas.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">GYMIA PLUS PERSONAL</span>
                    <h2>Suscripciones de usuarios ({data.athleteSubscriptions.length})</h2>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Usuario</th>
                        <th>Ciclo / Monto</th>
                        <th>Estado</th>
                        <th>Vigencia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.athleteSubscriptions.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <strong>{s.userName}</strong>
                            <small style={{ display: 'block' }}>
                              {s.userEmail} {s.username ? `· @${s.username}` : ''}
                            </small>
                          </td>
                          <td>
                            {s.amountCents === 0 ? 'Cortesía Admin' : money(s.amountCents)} ·{' '}
                            {s.billingInterval === 'ANNUAL' ? 'Anual' : 'Mensual'}
                          </td>
                          <td>
                            <span
                              className={`badge ${s.status === 'ACTIVE' ? 'green' : s.status === 'CANCELLED' ? 'red' : 'amber'}`}
                            >
                              {s.status}
                            </span>
                          </td>
                          <td>{fmtDate(s.currentPeriodEnd)}</td>
                        </tr>
                      ))}
                      {!data.athleteSubscriptions.length && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                            Aún no hay suscripciones Gymia Plus registradas.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">LEADS DE NUTRIÓLOGO HUMANO</span>
                    <h2>Solicitudes recibidas ({data.nutritionistRequests.length})</h2>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Usuario</th>
                        <th>Objetivo / Mensaje</th>
                        <th>Fecha</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.nutritionistRequests.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.userName}</strong>
                            <small style={{ display: 'block' }}>{r.userEmail}</small>
                            {r.userPhone && <small>{r.userPhone}</small>}
                          </td>
                          <td>
                            <strong>{r.goal}</strong>
                            <small style={{ display: 'block' }}>{r.message}</small>
                          </td>
                          <td>{fmtDate(r.createdAt)}</td>
                          <td>
                            <select
                              value={r.status}
                              disabled={busy}
                              onChange={(e) =>
                                void runAction({
                                  action: 'nutritionist.setStatus',
                                  id: r.id,
                                  status: e.target.value,
                                })
                              }
                            >
                              <option value="PENDING">Pendiente</option>
                              <option value="CONTACTED">Contactado</option>
                              <option value="CLOSED">Cerrado</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                      {!data.nutritionistRequests.length && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                            Sin solicitudes de nutriólogo por ahora.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ======================== TAB 5: AUDIT & LEGAL ======================== */}
          {tab === 'activity' && (
            <div className="personal-grid">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">BITÁCORA GLOBAL</span>
                    <h2>Últimas acciones en gimnasios</h2>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Gimnasio</th>
                        <th>Acción</th>
                        <th>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentAuditLogs.map((l) => (
                        <tr key={l.id}>
                          <td>{l.tenantName}</td>
                          <td>
                            <code>{l.action}</code>
                          </td>
                          <td>{fmtDate(l.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">CONSENTIMIENTOS LEGALES</span>
                    <h2>Aceptaciones de contratos</h2>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Flujo / Plan</th>
                        <th>Monto</th>
                        <th>Documento</th>
                        <th>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentLegalAcceptances.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <strong>{a.plan}</strong>
                            <small style={{ display: 'block' }}>{a.flow}</small>
                          </td>
                          <td>
                            {money(a.amountCents)} ({a.billingInterval === 'ANNUAL' ? 'Anual' : 'Mes'})
                          </td>
                          <td>
                            <code>{a.documentVersion}</code>
                          </td>
                          <td>{fmtDate(a.acceptedAt)}</td>
                        </tr>
                      ))}
                      {!data.recentLegalAcceptances.length && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                            Sin aceptaciones registradas todavía.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Floating Dock */}
      <nav className="ios-floating-dock" aria-label="Menú inferior Super Admin">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'active' : ''}
              onClick={() => setTab(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modal: Change Gym Plan / Grant Courtesy */}
      {editingGym && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingGym(null)}
        >
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">ASIGNACIÓN MANUAL DE PLAN</span>
                <h2>{editingGym.name}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar"
                onClick={() => setEditingGym(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              Útil para activar cortesías, demos o pagos directos en efectivo/transferencia fuera de
              Mercado Pago.
            </p>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction({
                  action: 'gym.setPlan',
                  tenantId: editingGym.id,
                  saasPlan: grantPlan,
                  days: grantPlan === 'FREE' ? null : Number(grantDays) || null,
                }).then((ok) => ok && setEditingGym(null));
              }}
            >
              <label className="field">
                Plan SaaS
                <select
                  value={grantPlan}
                  onChange={(e) => setGrantPlan(e.target.value as keyof typeof saasPlans)}
                >
                  {(Object.keys(saasPlans) as (keyof typeof saasPlans)[]).map((k) => (
                    <option key={k} value={k}>
                      {saasPlans[k].name} (
                      {saasPlans[k].priceCents ? `${money(saasPlans[k].priceCents)}/mes` : 'Gratis'})
                    </option>
                  ))}
                </select>
              </label>

              {grantPlan !== 'FREE' && (
                <label className="field">
                  Duración / Vigencia
                  <select value={grantDays} onChange={(e) => setGrantDays(e.target.value)}>
                    <option value="15">15 días (prueba)</option>
                    <option value="30">30 días (1 mes)</option>
                    <option value="90">90 días (3 meses)</option>
                    <option value="365">365 días (1 año)</option>
                    <option value="0">Sin fecha de vencimiento (cortesía indefinida)</option>
                  </select>
                </label>
              )}

              <div className="inline-actions">
                <button type="submit" className="button primary" disabled={busy}>
                  <Check size={16} /> Guardar plan
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setEditingGym(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export function SuperAdminAccessDenied() {
  return (
    <main className="sa-login-shell">
      <div className="sa-login-card" style={{ textAlign: 'center' }}>
        <ShieldAlert size={40} style={{ margin: '0 auto 10px', color: '#dc2626' }} />
        <h1>Acceso restringido</h1>
        <p className="sa-login-sub">
          Esta zona es exclusiva para el dueño del sistema GymIA.
        </p>
        <Link href="/admin/login" className="button primary wide">
          Ir a inicio de sesión Super Admin
        </Link>
      </div>
    </main>
  );
}
