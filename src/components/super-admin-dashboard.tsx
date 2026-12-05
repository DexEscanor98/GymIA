'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  Edit3,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wallet,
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
    trashCount: number;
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
    capacity: number;
    comfortableCapacity: number;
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
    roles: { accessId: string; role: string; tenantId: string; tenantName: string }[];
  }[];
  trash: {
    retentionDays: number;
    gyms: {
      id: string;
      publicId: string;
      name: string;
      slug: string;
      saasPlan: string;
      membersCount: number;
      branchesCount: number;
      deletedAt: string | null;
      deletedReason: string | null;
      daysRemaining: number;
      purgeAt: string | null;
    }[];
    users: {
      id: string;
      publicId: string;
      name: string;
      email: string;
      username: string | null;
      deletedAt: string | null;
      deletedReason: string | null;
      daysRemaining: number;
      purgeAt: string | null;
    }[];
  };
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

type AdminTab = 'overview' | 'gyms' | 'users' | 'billing' | 'trash' | 'activity';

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

const planBarTones: Record<keyof typeof saasPlans, string> = {
  FREE: 'linear-gradient(90deg, #334155, #64748b)',
  LITE: 'linear-gradient(90deg, #0284c7, #38bdf8)',
  BASIC: 'linear-gradient(90deg, #059669, #34d399)',
  STANDARD: 'linear-gradient(90deg, #4f46e5, #818cf8)',
  PREMIUM: 'linear-gradient(90deg, #b48a46, #e4d5be)',
};

const tabMeta: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Resumen del ecosistema',
    subtitle: 'Métricas globales, distribución de planes y salud en vivo',
  },
  gyms: {
    title: 'Gimnasios y dueños',
    subtitle: 'Edita planes SaaS, vigencias, límites o mueve gimnasios a la papelera',
  },
  users: {
    title: 'Usuarios y permisos',
    subtitle: 'Control total sobre atletas, dueños, Gymia Plus y roles de acceso',
  },
  billing: {
    title: 'Cobros, planes y leads',
    subtitle: 'Suscripciones SaaS, membresías Gymia Plus y solicitudes de nutriólogo',
  },
  trash: {
    title: 'Papelera de 30 días',
    subtitle: 'Restaura cuentas o gimnasios antes de la eliminación definitiva',
  },
  activity: {
    title: 'Auditoría y legal',
    subtitle: 'Bitácora de operaciones y aceptaciones de contratos digitales',
  },
};

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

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

  // Full Gym Edit Modal
  const [editingGym, setEditingGym] = useState<SuperAdminClientData['gyms'][number] | null>(null);
  const [gymForm, setGymForm] = useState({
    name: '',
    slug: '',
    color: '#0e1014',
    timezone: 'America/Mexico_City',
    capacity: '80',
    comfortableCapacity: '50',
    saasPlan: 'FREE' as keyof typeof saasPlans,
    expiresMode: 'KEEP' as 'KEEP' | 'NONE' | 'DAYS',
    days: '30',
    whatsappMode: 'FREE_LINK' as 'FREE_LINK' | 'API',
  });

  // Full User Edit Modal
  const [editingUser, setEditingUser] = useState<SuperAdminClientData['users'][number] | null>(
    null,
  );
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    username: '',
    phoneNumber: '',
    emailVerified: true,
    personalPlan: 'FREE' as 'FREE' | 'COACH',
    plusDays: '30',
    isSuperAdmin: false,
  });

  // Soft-Delete (30-Day Trash) Modal
  const [trashConfirm, setTrashConfirm] = useState<{
    kind: 'gym' | 'user';
    id: string;
    name: string;
  } | null>(null);
  const [trashReason, setTrashReason] = useState('');

  // Announcement Modal
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceAudience, setAnnounceAudience] = useState<'OWNERS' | 'ALL'>('OWNERS');
  const [announceMessage, setAnnounceMessage] = useState('');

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

  const openGymEditor = (g: SuperAdminClientData['gyms'][number]) => {
    setEditingGym(g);
    setGymForm({
      name: g.name,
      slug: g.slug,
      color: g.color || '#0e1014',
      timezone: g.timezone || 'America/Mexico_City',
      capacity: String(g.capacity || 80),
      comfortableCapacity: String(g.comfortableCapacity || 50),
      saasPlan: g.effectivePlan,
      expiresMode: 'KEEP',
      days: '30',
      whatsappMode: g.whatsappMode === 'API' ? 'API' : 'FREE_LINK',
    });
  };

  const openUserEditor = (u: SuperAdminClientData['users'][number]) => {
    setEditingUser(u);
    setUserForm({
      name: u.name,
      email: u.email,
      username: u.username || '',
      phoneNumber: u.phoneNumber || '',
      emailVerified: u.emailVerified,
      personalPlan: u.personalPlan,
      plusDays: '30',
      isSuperAdmin: u.dbSuperAdmin,
    });
  };

  const switchTab = (next: AdminTab) => {
    setTab(next);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const navGroups: {
    label: string;
    items: {
      id: AdminTab;
      label: string;
      shortLabel: string;
      icon: typeof LayoutDashboard;
      badge?: number;
      tone?: 'amber';
    }[];
  }[] = [
    {
      label: 'General',
      items: [{ id: 'overview', label: 'Resumen', shortLabel: 'Resumen', icon: LayoutDashboard }],
    },
    {
      label: 'Gestión',
      items: [
        {
          id: 'gyms',
          label: 'Gimnasios',
          shortLabel: 'Gyms',
          icon: Building2,
          badge: data.kpis.totalGyms,
        },
        {
          id: 'users',
          label: 'Usuarios y Dueños',
          shortLabel: 'Usuarios',
          icon: Users,
          badge: data.kpis.totalUsers,
        },
        {
          id: 'billing',
          label: 'Cobros y Planes',
          shortLabel: 'Cobros',
          icon: CreditCard,
          badge: data.kpis.paidGymsCount + data.kpis.activePlusCount || undefined,
        },
      ],
    },
    {
      label: 'Sistema',
      items: [
        {
          id: 'trash',
          label: 'Papelera (30d)',
          shortLabel: 'Papelera',
          icon: Trash2,
          badge: data.kpis.trashCount || undefined,
          tone: data.kpis.trashCount ? 'amber' : undefined,
        },
        { id: 'activity', label: 'Auditoría y Legal', shortLabel: 'Auditoría', icon: ShieldCheck },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const totalGymsForPct = Math.max(1, data.kpis.totalGyms);
  const recentGyms = data.gyms.slice(0, 4);
  const recentUsers = data.users.slice(0, 4);

  const handleSignOut = async () => {
    await authClient.signOut();
    window.location.assign('/admin/login');
  };

  return (
    <div className="sa-layout">
      {/* ==================== DESKTOP FIXED OBSIDIAN SIDEBAR ==================== */}
      <aside className="sa-sidebar" aria-label="Menú Super Admin">
        <div className="sa-sidebar-head">
          <button
            type="button"
            className="sa-sidebar-brand"
            onClick={() => switchTab('overview')}
          >
            <span className="sa-sidebar-orb">
              <Crown size={17} />
            </span>
            <span>
              <strong className="brand-wordmark">
                gymia<span className="sa-gold-dot">.</span>
              </strong>
              <small>SUPER ADMIN</small>
            </span>
          </button>
        </div>

        <nav className="sa-sidebar-nav">
          {navGroups.map((group) => (
            <div key={group.label} className="sa-nav-group">
              <span className="sa-nav-group-label">{group.label}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sa-nav-item ${active ? 'active' : ''}`}
                    onClick={() => switchTab(item.id)}
                  >
                    <span className="sa-nav-item-left">
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className={`sa-nav-count ${item.tone === 'amber' ? 'amber' : ''}`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sa-sidebar-quick">
          <button
            type="button"
            className="sa-sidebar-cta"
            onClick={() => setAnnounceOpen(true)}
          >
            <Megaphone size={15} />
            <span>Enviar aviso global</span>
          </button>
          <Link href="/gym" className="sa-sidebar-link">
            <Building2 size={15} />
            <span>Abrir Mi Gimnasio</span>
            <ArrowUpRight size={14} style={{ marginLeft: 'auto', opacity: 0.65 }} />
          </Link>
        </div>

        <div className="sa-sidebar-footer">
          <div className="sa-admin-profile">
            <span className="sa-admin-avatar">{initials(admin.name)}</span>
            <div className="sa-admin-meta">
              <strong>{admin.name}</strong>
              <small>{admin.email}</small>
            </div>
          </div>
          <div className="sa-sidebar-footer-actions">
            <button
              type="button"
              className="sa-sidebar-icon-btn"
              title="Actualizar datos"
              disabled={busy}
              onClick={() => void refresh()}
            >
              <RefreshCw size={15} className={busy ? 'sa-spin' : ''} />
            </button>
            <button
              type="button"
              className="sa-sidebar-icon-btn danger"
              title="Cerrar sesión"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* ==================== RIGHT MAIN WORKSPACE ==================== */}
      <div className="sa-main">
        {/* Solid-Edge Frosted Topbar (top: 0, zero gap above, never clips behind cards) */}
        <header className="sa-topbar">
          <div className="sa-topbar-inner">
            <div className="sa-topbar-left">
              <button
                type="button"
                className="sa-mobile-brand"
                onClick={() => switchTab('overview')}
                aria-label="Inicio Super Admin"
              >
                <span className="sa-brand-orb">
                  <Crown size={15} />
                </span>
              </button>
              <div className="sa-topbar-heading">
                <h1>{tabMeta[tab].title}</h1>
                <p>{tabMeta[tab].subtitle}</p>
              </div>
            </div>

            <div className="sa-topbar-actions">
              <button
                type="button"
                className="sa-top-btn"
                onClick={() => setAnnounceOpen(true)}
              >
                <Megaphone size={15} />
                <span>Aviso</span>
              </button>
              <Link href="/gym" className="sa-top-btn sa-top-btn-mobile-show">
                <Building2 size={15} />
                <span>Mi Gym</span>
              </Link>
              <button
                type="button"
                className="sa-top-icon-btn"
                title="Actualizar datos"
                disabled={busy}
                onClick={() => void refresh()}
              >
                <RefreshCw size={15} className={busy ? 'sa-spin' : ''} />
              </button>
              <button
                type="button"
                className="sa-top-icon-btn sa-mobile-only"
                title="Cerrar sesión"
                onClick={() => void handleSignOut()}
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </header>

        <main className="sa-content">
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {toast && (
            <div className="sa-toast" role="status">
              <span className="sa-toast-left">
                <CheckCircle2 size={16} />
                <span>{toast}</span>
              </span>
              <button type="button" className="icon-button" onClick={() => setToast('')}>
                <X size={14} />
              </button>
            </div>
          )}

          <div key={tab} className="view-transition-stage">
            {/* ======================== TAB 1: OVERVIEW ======================== */}
            {tab === 'overview' && (
              <>
                {/* Executive Obsidian Noir Hero */}
                <section className="sa-hero-banner">
                  <div className="sa-hero-copy">
                    <span className="sa-hero-pill">
                      <span className="kicker-dot" /> CONTROL TOTAL · DUEÑO DEL SISTEMA
                    </span>
                    <h2>
                      Hola, {admin.name.split(' ')[0]}. <em>Tu ecosistema en vivo.</em>
                    </h2>
                    <p>
                      Supervisa gimnasios, edita planes o usuarios, envía comunicados oficiales y
                      recupera elementos eliminados dentro de los últimos 30 días.
                    </p>
                    <div className="sa-hero-actions">
                      <button
                        type="button"
                        className="button light-solid small"
                        onClick={() => setAnnounceOpen(true)}
                      >
                        <Megaphone size={15} /> Enviar aviso global
                      </button>
                      <button
                        type="button"
                        className="button dark-ghost small"
                        onClick={() => switchTab('gyms')}
                      >
                        <Building2 size={15} /> Gestionar gimnasios
                      </button>
                      <button
                        type="button"
                        className="button dark-ghost small"
                        onClick={() => switchTab('trash')}
                      >
                        <Trash2 size={15} /> Papelera ({data.kpis.trashCount})
                      </button>
                    </div>
                  </div>

                  <div className="sa-hero-mrr">
                    <div className="sa-hero-mrr-head">
                      <span>INGRESO MENSUAL ESTIMADO (MRR)</span>
                      <span className="sa-live-tag">EN VIVO</span>
                    </div>
                    <strong>{money(data.kpis.estimatedTotalMrrCents)}</strong>
                    <div className="sa-hero-mrr-split">
                      <div>
                        <small>Gimnasios SaaS</small>
                        <b>{money(data.kpis.estimatedGymMrrCents)}</b>
                      </div>
                      <div>
                        <small>Gymia Plus</small>
                        <b>{money(data.kpis.estimatedPlusMrrCents)}</b>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 6 Executive KPI Cards */}
                <section className="sa-kpi-grid">
                  <article
                    className="sa-kpi-card clickable"
                    onClick={() => switchTab('gyms')}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="sa-kpi-top">
                      <span>Gimnasios activos</span>
                      <span className="sa-kpi-orb tone-ink">
                        <Building2 size={16} />
                      </span>
                    </div>
                    <strong>{data.kpis.totalGyms}</strong>
                    <div className="sa-kpi-foot">
                      <small>{data.kpis.paidGymsCount} con plan de pago activo</small>
                      <ArrowUpRight size={14} className="sa-kpi-arrow" />
                    </div>
                  </article>

                  <article
                    className="sa-kpi-card clickable"
                    onClick={() => switchTab('users')}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="sa-kpi-top">
                      <span>Usuarios totales</span>
                      <span className="sa-kpi-orb tone-indigo">
                        <Users size={16} />
                      </span>
                    </div>
                    <strong>{data.kpis.totalUsers}</strong>
                    <div className="sa-kpi-foot">
                      <small>
                        {data.kpis.athletesCount} atletas · {data.kpis.staffUsersCount} dueños/staff
                      </small>
                      <ArrowUpRight size={14} className="sa-kpi-arrow" />
                    </div>
                  </article>

                  <article
                    className="sa-kpi-card clickable"
                    onClick={() => switchTab('billing')}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="sa-kpi-top">
                      <span>Gymia Plus activos</span>
                      <span className="sa-kpi-orb tone-gold">
                        <Sparkles size={16} />
                      </span>
                    </div>
                    <strong>{data.kpis.activePlusCount}</strong>
                    <div className="sa-kpi-foot">
                      <small>Suscripciones personales vigentes</small>
                      <ArrowUpRight size={14} className="sa-kpi-arrow" />
                    </div>
                  </article>

                  <article className="sa-kpi-card">
                    <div className="sa-kpi-top">
                      <span>Socios en red</span>
                      <span className="sa-kpi-orb tone-teal">
                        <Activity size={16} />
                      </span>
                    </div>
                    <strong>{data.kpis.totalMembers}</strong>
                    <div className="sa-kpi-foot">
                      <small>
                        {data.kpis.visitsToday} entradas hoy · {data.kpis.activeGroupClasses} clases
                      </small>
                    </div>
                  </article>

                  <article className="sa-kpi-card">
                    <div className="sa-kpi-top">
                      <span>Volumen en cajas (30d)</span>
                      <span className="sa-kpi-orb tone-emerald">
                        <Wallet size={16} />
                      </span>
                    </div>
                    <strong>{money(data.kpis.gymSales30dCents)}</strong>
                    <div className="sa-kpi-foot">
                      <small>{data.kpis.gymSales30dCount} cobros registrados en gimnasios</small>
                    </div>
                  </article>

                  <article
                    className="sa-kpi-card clickable"
                    onClick={() => switchTab('trash')}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="sa-kpi-top">
                      <span>En papelera (30 días)</span>
                      <span className="sa-kpi-orb tone-amber">
                        <Trash2 size={16} />
                      </span>
                    </div>
                    <strong>{data.kpis.trashCount}</strong>
                    <div className="sa-kpi-foot">
                      <small>Restaurables antes de purga automática</small>
                      <ArrowUpRight size={14} className="sa-kpi-arrow" />
                    </div>
                  </article>
                </section>

                {/* Analytics Row: SaaS Distribution + System Health */}
                <div className="sa-split-grid">
                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">DISTRIBUCIÓN SAAS</span>
                        <h2>Gimnasios por plan</h2>
                      </div>
                      <button
                        type="button"
                        className="sa-link-btn"
                        onClick={() => {
                          setGymPlanFilter('ALL');
                          switchTab('gyms');
                        }}
                      >
                        Ver todos <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className="sa-plan-bars">
                      {(Object.keys(saasPlans) as (keyof typeof saasPlans)[]).map((planKey) => {
                        const count = data.planDistribution[planKey] || 0;
                        const pct = Math.round((count / totalGymsForPct) * 100);
                        return (
                          <button
                            key={planKey}
                            type="button"
                            className="sa-plan-bar-row"
                            onClick={() => {
                              setGymPlanFilter(planKey);
                              switchTab('gyms');
                            }}
                          >
                            <div className="sa-plan-bar-meta">
                              <span className="sa-plan-name">
                                <strong>{saasPlans[planKey].name}</strong>
                                <small>
                                  {saasPlans[planKey].priceCents
                                    ? `${money(saasPlans[planKey].priceCents)}/mes`
                                    : 'Gratis'}
                                </small>
                              </span>
                              <span className="sa-plan-count">
                                <b>{count}</b> gym(s) · {pct}%
                              </span>
                            </div>
                            <div className="sa-bar-track">
                              <div
                                className="sa-bar-fill"
                                style={{
                                  width: `${count ? Math.max(6, pct) : 0}%`,
                                  background: planBarTones[planKey],
                                }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">INFRAESTRUCTURA</span>
                        <h2>Salud del sistema</h2>
                      </div>
                      <span className="sa-status-pill ok">
                        <span className="sa-status-dot" /> Operativo
                      </span>
                    </div>
                    <div className="sa-health-list">
                      <div className="sa-health-row">
                        <span className="sa-health-label">
                          <span
                            className={`sa-status-dot ${data.systemHealth.mercadoPagoConfigured ? 'ok' : 'warn'}`}
                          />
                          Mercado Pago ({data.systemHealth.paymentMode})
                        </span>
                        <span
                          className={`badge ${data.systemHealth.mercadoPagoConfigured ? 'green' : 'amber'}`}
                        >
                          {data.systemHealth.mercadoPagoConfigured ? 'Activo' : 'Pendiente'}
                        </span>
                      </div>
                      <div className="sa-health-row">
                        <span className="sa-health-label">
                          <span
                            className={`sa-status-dot ${data.systemHealth.emailConfigured ? 'ok' : 'warn'}`}
                          />
                          Correo (Brevo / Resend)
                        </span>
                        <span
                          className={`badge ${data.systemHealth.emailConfigured ? 'green' : 'amber'}`}
                        >
                          {data.systemHealth.emailConfigured ? 'Activo' : 'Pendiente'}
                        </span>
                      </div>
                      <div className="sa-health-row">
                        <span className="sa-health-label">
                          <span
                            className={`sa-status-dot ${data.systemHealth.smsConfigured ? 'ok' : 'muted'}`}
                          />
                          Verificación SMS (Twilio)
                        </span>
                        <span
                          className={`badge ${data.systemHealth.smsConfigured ? 'green' : 'amber'}`}
                        >
                          {data.systemHealth.smsConfigured ? 'Activo' : 'Opcional'}
                        </span>
                      </div>
                      <div className="sa-health-row">
                        <span className="sa-health-label">
                          <span className="sa-status-dot ok" />
                          Retención de papelera
                        </span>
                        <span className="badge green">30 días · Auto-purga diaria</span>
                      </div>
                      <div className="sa-health-row sa-health-row-col">
                        <span className="sa-health-label">Super Admins autorizados (env)</span>
                        <div className="sa-email-chips">
                          {data.systemHealth.configuredSuperAdminEmails.map((em) => (
                            <code key={em}>{em}</code>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Quick Access Recent Gyms & Recent Users */}
                <div className="sa-split-grid">
                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">ACCESO RÁPIDO</span>
                        <h2>Gimnasios recientes</h2>
                      </div>
                      <button
                        type="button"
                        className="sa-link-btn"
                        onClick={() => switchTab('gyms')}
                      >
                        Gestionar ({data.kpis.totalGyms}) <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className="sa-compact-list">
                      {recentGyms.map((g) => (
                        <div key={g.id} className="sa-compact-row">
                          <div className="sa-compact-left">
                            <span
                              className="sa-color-dot sm"
                              style={{ background: g.color || '#0e1014' }}
                            />
                            <div className="sa-compact-info">
                              <strong>{g.name}</strong>
                              <small>
                                {g.owner?.name || 'Sin dueño'} · {g.counts.members} socio(s)
                              </small>
                            </div>
                          </div>
                          <div className="sa-compact-right">
                            <span className={`badge ${g.effectivePlan === 'FREE' ? '' : 'green'}`}>
                              {saasPlans[g.effectivePlan].name}
                            </span>
                            <button
                              type="button"
                              className="sa-mini-edit"
                              title="Editar gimnasio"
                              onClick={() => openGymEditor(g)}
                            >
                              <Edit3 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                      {!recentGyms.length && (
                        <p className="muted">Todavía no hay gimnasios registrados.</p>
                      )}
                    </div>
                  </section>

                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">DIRECTORIO</span>
                        <h2>Últimos usuarios</h2>
                      </div>
                      <button
                        type="button"
                        className="sa-link-btn"
                        onClick={() => switchTab('users')}
                      >
                        Ver todos ({data.kpis.totalUsers}) <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className="sa-compact-list">
                      {recentUsers.map((u) => (
                        <div key={u.id} className="sa-compact-row">
                          <div className="sa-compact-left">
                            <span className="sa-avatar-orb sm">{initials(u.name)}</span>
                            <div className="sa-compact-info">
                              <strong>{u.name}</strong>
                              <small>{u.email}</small>
                            </div>
                          </div>
                          <div className="sa-compact-right">
                            <span className={`badge ${u.personalPlan === 'COACH' ? 'green' : ''}`}>
                              {u.personalPlan === 'COACH' ? 'Plus' : 'Gratis'}
                            </span>
                            <button
                              type="button"
                              className="sa-mini-edit"
                              title="Editar usuario"
                              onClick={() => openUserEditor(u)}
                            >
                              <Edit3 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                      {!recentUsers.length && (
                        <p className="muted">Todavía no hay usuarios registrados.</p>
                      )}
                    </div>
                  </section>
                </div>
              </>
            )}

            {/* ======================== TAB 2: GYMS ======================== */}
            {tab === 'gyms' && (
              <section className="sa-card">
                <div className="sa-card-head">
                  <div>
                    <span className="eyebrow">CONTROL DE GIMNASIOS</span>
                    <h2>Gimnasios y Dueños ({filteredGyms.length})</h2>
                  </div>
                  <button type="button" className="button secondary small" onClick={exportGymsCsv}>
                    <Download size={15} /> Exportar Excel
                  </button>
                </div>

                <div className="sa-toolbar">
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

                <div className="sa-entity-grid">
                  {filteredGyms.map((g) => (
                    <article key={g.id} className="sa-entity-card">
                      <div className="sa-entity-head">
                        <div className="sa-entity-title">
                          <span
                            className="sa-color-dot"
                            style={{ background: g.color || '#0e1014' }}
                          />
                          <div>
                            <strong>{g.name}</strong>
                            <small>
                              <code>{g.publicId}</code> · /{g.slug}
                            </small>
                          </div>
                        </div>
                        <span className={`badge ${g.effectivePlan === 'FREE' ? '' : 'green'}`}>
                          {saasPlans[g.effectivePlan].name}
                        </span>
                      </div>

                      <div className="sa-entity-owner">
                        <span>Dueño:</span>{' '}
                        <strong>{g.owner?.name || 'Sin dueño asignado'}</strong>
                        {g.owner?.email && <small> · {g.owner.email}</small>}
                        {g.owner?.phoneNumber && <small> · {g.owner.phoneNumber}</small>}
                      </div>

                      <div className="sa-mini-stats">
                        <div>
                          <small>Sucursales</small>
                          <strong>{g.counts.branches}</strong>
                        </div>
                        <div>
                          <small>Socios</small>
                          <strong>{g.counts.members}</strong>
                        </div>
                        <div>
                          <small>Staff</small>
                          <strong>{g.counts.staff}</strong>
                        </div>
                        <div>
                          <small>Clases</small>
                          <strong>{g.counts.groupClasses}</strong>
                        </div>
                      </div>

                      <div className="sa-entity-foot">
                        <small className="muted">
                          {g.subscriptionExpiresAt
                            ? `Vence: ${fmtDate(g.subscriptionExpiresAt)}`
                            : g.effectivePlan === 'FREE'
                              ? `Creado ${fmtDate(g.createdAt)}`
                              : 'Sin vencimiento'}
                        </small>
                        <div className="inline-actions" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="button primary small"
                            onClick={() => openGymEditor(g)}
                          >
                            <Edit3 size={14} /> Editar todo
                          </button>
                          <button
                            type="button"
                            className="button secondary small sa-danger-soft"
                            onClick={() => {
                              setTrashConfirm({ kind: 'gym', id: g.id, name: g.name });
                              setTrashReason('');
                            }}
                          >
                            <Trash2 size={14} /> Papelera
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                  {!filteredGyms.length && (
                    <p className="muted" style={{ padding: 20 }}>
                      No se encontraron gimnasios con ese filtro.
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* ======================== TAB 3: USERS ======================== */}
            {tab === 'users' && (
              <section className="sa-card">
                <div className="sa-card-head">
                  <div>
                    <span className="eyebrow">DIRECTORIO GLOBAL</span>
                    <h2>Usuarios, Atletas y Dueños ({filteredUsers.length})</h2>
                  </div>
                  <button type="button" className="button secondary small" onClick={exportUsersCsv}>
                    <Download size={15} /> Exportar Excel
                  </button>
                </div>

                <div className="sa-toolbar">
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

                <div className="sa-entity-grid">
                  {filteredUsers.map((u) => (
                    <article key={u.id} className="sa-entity-card">
                      <div className="sa-entity-head">
                        <div className="sa-entity-title">
                          <span className="sa-avatar-orb">{initials(u.name)}</span>
                          <div>
                            <div className="inline-actions" style={{ gap: 6 }}>
                              <strong>{u.name}</strong>
                              {u.isSuperAdmin && (
                                <span className="badge green">
                                  <Crown size={11} /> Admin
                                </span>
                              )}
                            </div>
                            <small>
                              {u.username ? `@${u.username} · ` : ''}
                              <code>{u.publicId}</code>
                            </small>
                          </div>
                        </div>
                        <span className={`badge ${u.personalPlan === 'COACH' ? 'green' : ''}`}>
                          {u.personalPlan === 'COACH' ? 'Gymia Plus' : 'Gratis'}
                        </span>
                      </div>

                      <div className="sa-entity-owner">
                        <strong>{u.email}</strong>
                        {u.phoneNumber && <small> · {u.phoneNumber}</small>}
                        <div className="inline-actions" style={{ gap: 6, marginTop: 6 }}>
                          <span className={`badge ${u.emailVerified ? 'green' : 'amber'}`}>
                            {u.emailVerified ? 'Correo verificado' : 'Correo pendiente'}
                          </span>
                          <small className="muted">Registro: {fmtDate(u.createdAt)}</small>
                        </div>
                      </div>

                      {u.roles.length > 0 ? (
                        <div className="sa-roles-box">
                          {u.roles.map((r) => (
                            <div key={r.accessId} className="sa-role-row">
                              <span>{r.tenantName}</span>
                              <select
                                aria-label={`Rol en ${r.tenantName}`}
                                value={r.role}
                                disabled={busy}
                                onChange={(e) =>
                                  void runAction({
                                    action: 'access.setRole',
                                    accessId: r.accessId,
                                    role: e.target.value,
                                  })
                                }
                              >
                                <option value="OWNER">Dueño</option>
                                <option value="RECEPTION">Recepción</option>
                                <option value="TRAINER">Entrenador</option>
                                <option value="CLIENT">Socio</option>
                              </select>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <small className="muted">
                          Atleta independiente{u.customGymName ? ` · ${u.customGymName}` : ''}
                        </small>
                      )}

                      <div className="sa-entity-foot">
                        <div className="inline-actions" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="button primary small"
                            onClick={() => openUserEditor(u)}
                          >
                            <Edit3 size={14} /> Editar todo
                          </button>
                          {!u.emailVerified && (
                            <button
                              type="button"
                              className="button secondary small"
                              disabled={busy}
                              onClick={() =>
                                void runAction({ action: 'user.verifyEmail', userId: u.id })
                              }
                            >
                              <MailCheck size={14} /> Verificar
                            </button>
                          )}
                        </div>
                        {u.id !== admin.id && (
                          <button
                            type="button"
                            className="button secondary small sa-danger-soft"
                            onClick={() => {
                              setTrashConfirm({ kind: 'user', id: u.id, name: u.name });
                              setTrashReason('');
                            }}
                          >
                            <Trash2 size={14} /> Papelera
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                  {!filteredUsers.length && (
                    <p className="muted" style={{ padding: 20 }}>
                      No se encontraron usuarios con ese filtro.
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* ======================== TAB 4: BILLING & LEADS ======================== */}
            {tab === 'billing' && (
              <div className="stack">
                <section className="sa-card">
                  <div className="sa-card-head">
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
                          <th>Vigencia</th>
                          <th>Estado (editable)</th>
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
                            <td>{fmtDate(s.currentPeriodEnd)}</td>
                            <td>
                              <select
                                value={s.status}
                                disabled={busy}
                                onChange={(e) =>
                                  void runAction({
                                    action: 'subscription.update',
                                    kind: 'SAAS',
                                    id: s.id,
                                    status: e.target.value,
                                  })
                                }
                              >
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="PAUSED">PAUSED</option>
                                <option value="PAST_DUE">PAST_DUE</option>
                                <option value="CANCELLED">CANCELLED</option>
                              </select>
                            </td>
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

                <section className="sa-card">
                  <div className="sa-card-head">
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
                          <th>Vigencia</th>
                          <th>Estado (editable)</th>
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
                            <td>{fmtDate(s.currentPeriodEnd)}</td>
                            <td>
                              <select
                                value={s.status}
                                disabled={busy}
                                onChange={(e) =>
                                  void runAction({
                                    action: 'subscription.update',
                                    kind: 'PLUS',
                                    id: s.id,
                                    status: e.target.value,
                                  })
                                }
                              >
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="PAST_DUE">PAST_DUE</option>
                                <option value="CANCELLED">CANCELLED</option>
                              </select>
                            </td>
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

                <section className="sa-card">
                  <div className="sa-card-head">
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

            {/* ======================== TAB 5: 30-DAY TRASH ======================== */}
            {tab === 'trash' && (
              <div className="stack">
                <section className="sa-card sa-trash-banner">
                  <div className="sa-card-head">
                    <div>
                      <span className="eyebrow">PAPELERA DE SEGURIDAD · RETENCIÓN 30 DÍAS</span>
                      <h2>Elementos eliminados ({data.kpis.trashCount})</h2>
                      <p className="muted" style={{ marginTop: 4, maxWidth: 680 }}>
                        Al enviar un usuario, dueño o gimnasio a la papelera se suspende su acceso
                        de inmediato, pero todos sus datos se conservan durante{' '}
                        <strong>30 días</strong> por si necesitas restaurarlos. Pasados 30 días se
                        eliminan automáticamente.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => void runAction({ action: 'trash.purgeExpired' })}
                    >
                      <Trash2 size={15} /> Limpiar vencidos (+30 días)
                    </button>
                  </div>
                </section>

                <div className="sa-split-grid">
                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">GIMNASIOS EN PAPELERA</span>
                        <h2>Gimnasios ({data.trash.gyms.length})</h2>
                      </div>
                    </div>
                    {data.trash.gyms.length ? (
                      <div className="stack">
                        {data.trash.gyms.map((g) => (
                          <article key={g.id} className="sa-trash-item">
                            <div>
                              <div className="inline-actions" style={{ gap: 8 }}>
                                <strong>{g.name}</strong>
                                <span className="badge amber">
                                  Se borra en {g.daysRemaining} día(s)
                                </span>
                              </div>
                              <small style={{ display: 'block' }} className="muted">
                                <code>{g.publicId}</code> · /{g.slug} · {g.membersCount} socios
                              </small>
                              {g.deletedReason && (
                                <small style={{ display: 'block', marginTop: 4 }}>
                                  Motivo: {g.deletedReason}
                                </small>
                              )}
                            </div>
                            <div className="inline-actions" style={{ gap: 8, marginTop: 10 }}>
                              <button
                                type="button"
                                className="button primary small"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({ action: 'gym.restore', tenantId: g.id })
                                }
                              >
                                <RotateCcw size={14} /> Restaurar
                              </button>
                              <button
                                type="button"
                                className="button secondary small sa-danger-soft"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `¿Eliminar DEFINITIVAMENTE el gimnasio "${g.name}" y todos sus registros? Esta acción no se puede deshacer.`,
                                    )
                                  ) {
                                    void runAction({ action: 'gym.purge', tenantId: g.id });
                                  }
                                }}
                              >
                                <Trash2 size={14} /> Borrar definitivo
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">No hay gimnasios en la papelera.</p>
                    )}
                  </section>

                  <section className="sa-card">
                    <div className="sa-card-head">
                      <div>
                        <span className="eyebrow">USUARIOS Y DUEÑOS EN PAPELERA</span>
                        <h2>Usuarios ({data.trash.users.length})</h2>
                      </div>
                    </div>
                    {data.trash.users.length ? (
                      <div className="stack">
                        {data.trash.users.map((u) => (
                          <article key={u.id} className="sa-trash-item">
                            <div>
                              <div className="inline-actions" style={{ gap: 8 }}>
                                <strong>{u.name}</strong>
                                <span className="badge amber">
                                  Se borra en {u.daysRemaining} día(s)
                                </span>
                              </div>
                              <small style={{ display: 'block' }} className="muted">
                                {u.email} {u.username ? `· @${u.username}` : ''} ·{' '}
                                <code>{u.publicId}</code>
                              </small>
                              {u.deletedReason && (
                                <small style={{ display: 'block', marginTop: 4 }}>
                                  Motivo: {u.deletedReason}
                                </small>
                              )}
                            </div>
                            <div className="inline-actions" style={{ gap: 8, marginTop: 10 }}>
                              <button
                                type="button"
                                className="button primary small"
                                disabled={busy}
                                onClick={() =>
                                  void runAction({ action: 'user.restore', userId: u.id })
                                }
                              >
                                <RotateCcw size={14} /> Restaurar
                              </button>
                              <button
                                type="button"
                                className="button secondary small sa-danger-soft"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `¿Eliminar DEFINITIVAMENTE la cuenta de "${u.name}"? Esta acción no se puede deshacer.`,
                                    )
                                  ) {
                                    void runAction({ action: 'user.purge', userId: u.id });
                                  }
                                }}
                              >
                                <Trash2 size={14} /> Borrar definitivo
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">No hay usuarios en la papelera.</p>
                    )}
                  </section>
                </div>
              </div>
            )}

            {/* ======================== TAB 6: AUDIT & LEGAL ======================== */}
            {tab === 'activity' && (
              <div className="sa-split-grid">
                <section className="sa-card">
                  <div className="sa-card-head">
                    <div>
                      <span className="eyebrow">BITÁCORA GLOBAL</span>
                      <h2>Últimas acciones</h2>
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

                <section className="sa-card">
                  <div className="sa-card-head">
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
                              {money(a.amountCents)} (
                              {a.billingInterval === 'ANNUAL' ? 'Anual' : 'Mes'})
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
      </div>

      {/* ==================== MOBILE / TABLET FLOATING DOCK ==================== */}
      <nav className="sa-mobile-dock" aria-label="Menú inferior Super Admin">
        {allNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'active' : ''}
              onClick={() => switchTab(item.id)}
            >
              <Icon size={18} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* ==================== MODAL 1: EDIT FULL GYM ==================== */}
      {editingGym && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingGym(null)}
        >
          <section className="modal sa-edit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">EDITAR GIMNASIO · {editingGym.publicId}</span>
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

            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction({
                  action: 'gym.edit',
                  tenantId: editingGym.id,
                  name: gymForm.name,
                  slug: gymForm.slug,
                  color: gymForm.color,
                  timezone: gymForm.timezone,
                  capacity: Number(gymForm.capacity) || 80,
                  comfortableCapacity: Number(gymForm.comfortableCapacity) || 50,
                  saasPlan: gymForm.saasPlan,
                  expiresMode: gymForm.expiresMode,
                  days: gymForm.expiresMode === 'DAYS' ? Number(gymForm.days) || 30 : undefined,
                  whatsappMode: gymForm.whatsappMode,
                }).then((ok) => ok && setEditingGym(null));
              }}
            >
              <div className="gc-grid-2">
                <label className="gc-field">
                  <span>Nombre del gimnasio</span>
                  <input
                    value={gymForm.name}
                    onChange={(e) => setGymForm((f) => ({ ...f, name: e.target.value }))}
                    required
                  />
                </label>
                <label className="gc-field">
                  <span>Identificador (slug)</span>
                  <input
                    value={gymForm.slug}
                    onChange={(e) =>
                      setGymForm((f) => ({
                        ...f,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                      }))
                    }
                    required
                  />
                </label>
                <label className="gc-field">
                  <span>Plan SaaS</span>
                  <select
                    value={gymForm.saasPlan}
                    onChange={(e) =>
                      setGymForm((f) => ({
                        ...f,
                        saasPlan: e.target.value as keyof typeof saasPlans,
                      }))
                    }
                  >
                    {(Object.keys(saasPlans) as (keyof typeof saasPlans)[]).map((k) => (
                      <option key={k} value={k}>
                        {saasPlans[k].name} (
                        {saasPlans[k].priceCents ? `${money(saasPlans[k].priceCents)}/mes` : 'Gratis'})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="gc-field">
                  <span>Vigencia del plan</span>
                  <select
                    value={gymForm.expiresMode}
                    onChange={(e) =>
                      setGymForm((f) => ({
                        ...f,
                        expiresMode: e.target.value as 'KEEP' | 'NONE' | 'DAYS',
                      }))
                    }
                  >
                    <option value="KEEP">Conservar vigencia actual</option>
                    <option value="DAYS">Definir nueva duración en días</option>
                    <option value="NONE">Sin vencimiento (cortesía indefinida)</option>
                  </select>
                </label>
                {gymForm.expiresMode === 'DAYS' && gymForm.saasPlan !== 'FREE' && (
                  <label className="gc-field">
                    <span>Días de vigencia desde hoy</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={gymForm.days}
                      onChange={(e) => setGymForm((f) => ({ ...f, days: e.target.value }))}
                    />
                  </label>
                )}
                <label className="gc-field">
                  <span>Modo WhatsApp</span>
                  <select
                    value={gymForm.whatsappMode}
                    onChange={(e) =>
                      setGymForm((f) => ({
                        ...f,
                        whatsappMode: e.target.value as 'FREE_LINK' | 'API',
                      }))
                    }
                  >
                    <option value="FREE_LINK">Gratis (1 clic WhatsApp Web)</option>
                    <option value="API">API Automática</option>
                  </select>
                </label>
                <label className="gc-field">
                  <span>Capacidad máxima</span>
                  <input
                    type="number"
                    min={1}
                    value={gymForm.capacity}
                    onChange={(e) => setGymForm((f) => ({ ...f, capacity: e.target.value }))}
                  />
                </label>
                <label className="gc-field">
                  <span>Capacidad cómoda</span>
                  <input
                    type="number"
                    min={1}
                    value={gymForm.comfortableCapacity}
                    onChange={(e) =>
                      setGymForm((f) => ({ ...f, comfortableCapacity: e.target.value }))
                    }
                  />
                </label>
                <label className="gc-field">
                  <span>Zona horaria</span>
                  <input
                    value={gymForm.timezone}
                    onChange={(e) => setGymForm((f) => ({ ...f, timezone: e.target.value }))}
                  />
                </label>
                <label className="gc-field">
                  <span>Color de marca</span>
                  <input
                    type="color"
                    value={gymForm.color}
                    onChange={(e) => setGymForm((f) => ({ ...f, color: e.target.value }))}
                  />
                </label>
              </div>

              <div className="inline-actions" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <div className="inline-actions">
                  <button type="submit" className="button primary" disabled={busy}>
                    <Check size={16} /> Guardar cambios
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setEditingGym(null)}
                  >
                    Cancelar
                  </button>
                </div>
                <button
                  type="button"
                  className="button secondary small sa-danger-soft"
                  onClick={() => {
                    const g = editingGym;
                    setEditingGym(null);
                    setTrashConfirm({ kind: 'gym', id: g.id, name: g.name });
                    setTrashReason('');
                  }}
                >
                  <Trash2 size={14} /> Enviar a papelera
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ==================== MODAL 2: EDIT FULL USER ==================== */}
      {editingUser && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingUser(null)}
        >
          <section className="modal sa-edit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">EDITAR USUARIO · {editingUser.publicId}</span>
                <h2>{editingUser.name}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar"
                onClick={() => setEditingUser(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction({
                  action: 'user.edit',
                  userId: editingUser.id,
                  name: userForm.name,
                  email: userForm.email,
                  username: userForm.username,
                  phoneNumber: userForm.phoneNumber,
                  emailVerified: userForm.emailVerified,
                  personalPlan: userForm.personalPlan,
                  plusDays: Number(userForm.plusDays) || 30,
                  isSuperAdmin: userForm.isSuperAdmin,
                }).then((ok) => ok && setEditingUser(null));
              }}
            >
              <div className="gc-grid-2">
                <label className="gc-field">
                  <span>Nombre completo</span>
                  <input
                    value={userForm.name}
                    onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))}
                    required
                  />
                </label>
                <label className="gc-field">
                  <span>Correo electrónico</span>
                  <input
                    type="email"
                    value={userForm.email}
                    onChange={(e) => setUserForm((f) => ({ ...f, email: e.target.value }))}
                    required
                  />
                </label>
                <label className="gc-field">
                  <span>@usuario (sin @)</span>
                  <input
                    value={userForm.username}
                    onChange={(e) => setUserForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder="ej. carlos_fit"
                  />
                </label>
                <label className="gc-field">
                  <span>Teléfono</span>
                  <input
                    value={userForm.phoneNumber}
                    onChange={(e) => setUserForm((f) => ({ ...f, phoneNumber: e.target.value }))}
                    placeholder="+52 55 1234 5678"
                  />
                </label>
                <label className="gc-field">
                  <span>Plan personal (Gymia Plus)</span>
                  <select
                    value={userForm.personalPlan}
                    onChange={(e) =>
                      setUserForm((f) => ({
                        ...f,
                        personalPlan: e.target.value as 'FREE' | 'COACH',
                      }))
                    }
                  >
                    <option value="FREE">Gratis</option>
                    <option value="COACH">Gymia Plus activo</option>
                  </select>
                </label>
                {userForm.personalPlan === 'COACH' && (
                  <label className="gc-field">
                    <span>Días de cortesía Plus (si se activa)</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={userForm.plusDays}
                      onChange={(e) => setUserForm((f) => ({ ...f, plusDays: e.target.value }))}
                    />
                  </label>
                )}
              </div>

              <div className="sa-checkbox-row">
                <label className="gc-override-check">
                  <input
                    type="checkbox"
                    checked={userForm.emailVerified}
                    onChange={(e) =>
                      setUserForm((f) => ({ ...f, emailVerified: e.target.checked }))
                    }
                  />
                  <span>Correo electrónico verificado</span>
                </label>
                {editingUser.id !== admin.id && (
                  <label className="gc-override-check">
                    <input
                      type="checkbox"
                      checked={userForm.isSuperAdmin}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, isSuperAdmin: e.target.checked }))
                      }
                    />
                    <span>Conceder permiso de Super Admin</span>
                  </label>
                )}
              </div>

              <div className="inline-actions" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <div className="inline-actions">
                  <button type="submit" className="button primary" disabled={busy}>
                    <Check size={16} /> Guardar cambios
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setEditingUser(null)}
                  >
                    Cancelar
                  </button>
                </div>
                {editingUser.id !== admin.id && (
                  <button
                    type="button"
                    className="button secondary small sa-danger-soft"
                    onClick={() => {
                      const u = editingUser;
                      setEditingUser(null);
                      setTrashConfirm({ kind: 'user', id: u.id, name: u.name });
                      setTrashReason('');
                    }}
                  >
                    <Trash2 size={14} /> Enviar a papelera
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ==================== MODAL 3: SEND TO 30-DAY TRASH ==================== */}
      {trashConfirm && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setTrashConfirm(null)}
        >
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">PAPELERA DE 30 DÍAS</span>
                <h2>Enviar a papelera: {trashConfirm.name}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar"
                onClick={() => setTrashConfirm(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="athlete-warn-pill" style={{ marginBottom: 12 }}>
              <AlertTriangle size={16} />
              <span>
                No se borrará hoy. Se suspenderá su acceso y permanecerá en la Papelera por{' '}
                <strong>30 días</strong> antes de eliminarse definitivamente. Podrás restaurarlo en
                cualquier momento.
              </span>
            </div>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  trashConfirm.kind === 'gym'
                    ? { action: 'gym.trash', tenantId: trashConfirm.id, reason: trashReason }
                    : { action: 'user.trash', userId: trashConfirm.id, reason: trashReason },
                ).then((ok) => ok && setTrashConfirm(null));
              }}
            >
              <label className="gc-field">
                <span>Motivo (opcional)</span>
                <input
                  value={trashReason}
                  onChange={(e) => setTrashReason(e.target.value)}
                  placeholder="Ej. Cuenta duplicada, prueba terminada, falta de pago…"
                />
              </label>
              <div className="inline-actions">
                <button
                  type="submit"
                  className="button primary sa-danger-btn"
                  disabled={busy}
                >
                  <Trash2 size={15} /> Sí, enviar a papelera (30 días)
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setTrashConfirm(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ==================== MODAL 4: GLOBAL ANNOUNCEMENT ==================== */}
      {announceOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setAnnounceOpen(false)}
        >
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">COMUNICADO OFICIAL GYMIA</span>
                <h2>Enviar aviso interno</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar"
                onClick={() => setAnnounceOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction({
                  action: 'announcement.send',
                  audience: announceAudience,
                  message: announceMessage,
                }).then((ok) => {
                  if (ok) {
                    setAnnounceMessage('');
                    setAnnounceOpen(false);
                  }
                });
              }}
            >
              <label className="gc-field">
                <span>¿Quién recibirá este aviso?</span>
                <select
                  value={announceAudience}
                  onChange={(e) => setAnnounceAudience(e.target.value as 'OWNERS' | 'ALL')}
                >
                  <option value="OWNERS">Solo dueños de gimnasio (panel /gym)</option>
                  <option value="ALL">Todos los usuarios registrados (app /personal)</option>
                </select>
              </label>
              <label className="gc-field">
                <span>Mensaje</span>
                <textarea
                  rows={3}
                  minLength={5}
                  maxLength={500}
                  required
                  value={announceMessage}
                  onChange={(e) => setAnnounceMessage(e.target.value)}
                  placeholder="Ej. Nueva función disponible: ya puedes crear clases fijas semanales y enviar avisos gratis por WhatsApp."
                />
              </label>
              <div className="inline-actions">
                <button type="submit" className="button primary" disabled={busy}>
                  <Megaphone size={15} /> Enviar aviso ahora
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setAnnounceOpen(false)}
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
        <p className="sa-login-sub">Esta zona es exclusiva para el dueño del sistema GymIA.</p>
        <Link href="/admin/login" className="button primary wide">
          Ir a inicio de sesión Super Admin
        </Link>
      </div>
    </main>
  );
}
