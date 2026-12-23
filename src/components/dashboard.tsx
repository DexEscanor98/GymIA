'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock3,
  CreditCard,
  Download,
  Dumbbell,
  FileSpreadsheet,
  Home,
  Keyboard,
  LayoutDashboard,
  LogOut,
  MailCheck,
  MessageCircle,
  Package,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { es } from 'date-fns/locale/es';
import { authClient } from '@/lib/auth-client';
import { openStatus } from '@/lib/domain';
import type { WorkspaceData, MemberData } from '@/lib/workspace-types';
import { planPriceCents, saasPlans, type BillingInterval } from '@/lib/saas-plans';
import dynamic from 'next/dynamic';
import { formatMxn, getInitials } from '@/lib/format';
import { useOperations } from './use-operations';
import { LogoUpload } from './logo-upload';
import { PushNotifications } from './push-notifications';
import { AppSkeleton } from './app-skeleton';

const OperationDialog = dynamic(
  () => import('./operation-dialog').then((m) => m.OperationDialog),
  { ssr: false },
);
const QrScanner = dynamic(() => import('./qr-scanner').then((m) => m.QrScanner), {
  ssr: false,
});
const LegalCheckoutDialog = dynamic(
  () => import('./legal-checkout-dialog').then((m) => m.LegalCheckoutDialog),
  { ssr: false },
);
const OfflineSalesDesk = dynamic(
  () => import('./offline-sales-desk').then((m) => m.OfflineSalesDesk),
  { ssr: false },
);
const ExcelImportDialog = dynamic(
  () => import('./excel-import-dialog').then((m) => m.ExcelImportDialog),
  { ssr: false },
);
const WhatsAppNoticesPanel = dynamic(
  () => import('./whatsapp-notices-panel').then((m) => m.WhatsAppNoticesPanel),
  { ssr: false },
);
const PosCartDialog = dynamic(() => import('./pos-cart-dialog').then((m) => m.PosCartDialog), {
  ssr: false,
});
const GroupClassesPanel = dynamic(
  () => import('./group-classes-panel').then((m) => m.GroupClassesPanel),
  { ssr: false },
);
import {
  downloadCsvExcel,
  MEMBER_EXCEL_HEADERS,
  printCashCutReport,
  printThermalTicket,
} from '@/lib/export-reports';
import {
  addOfflineSale,
  getOfflineSales,
  getOfflineSnapshot,
  saveOfflineSnapshot,
  syncOfflineSales,
} from '@/lib/offline-storage';
import type { OfflineSnapshot, QueuedOfflineSale } from '@/lib/offline-storage';
import type { LegalAcceptanceInput } from '@/lib/legal-versions';
import Link from 'next/link';
const money = (c: number) => formatMxn(c, { decimals: true });
const roles = {
  OWNER: 'Dueño',
  RECEPTION: 'Recepción',
  TRAINER: 'Entrenador/a',
  CLIENT: 'Cliente',
};
const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const navigation = [
  ['overview', 'Resumen', LayoutDashboard],
  ['members', 'Clientes', Users],
  ['whatsapp', 'Avisos WhatsApp', MessageCircle],
  ['classes', 'Clases grupales', CalendarDays],
  ['plans', 'Membresías', CreditCard],
  ['products', 'Productos', Package],
  ['sales', 'Ventas', ArrowUpRight],
  ['cash', 'Caja y turnos', Wallet],
  ['access', 'Accesos', QrCode],
  ['training', 'Entrenamiento', Dumbbell],
  ['team', 'Equipo', ShieldCheck],
  ['schedule', 'Horarios', CalendarDays],
  ['settings', 'Configuración', Settings2],
] as const;
type Page = (typeof navigation)[number][0];
function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function Empty({ text = 'Todavía no hay registros.' }: { text?: string }) {
  return (
    <div className="empty">
      <ClipboardList size={30} />
      <p>{text}</p>
    </div>
  );
}
function Table({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function Avatar({ name }: { name: string }) {
  return <span className="avatar">{getInitials(name)}</span>;
}
const saasPlanKey = (value: string): keyof typeof saasPlans =>
  value in saasPlans ? (value as keyof typeof saasPlans) : 'FREE';
export function Dashboard({
  user,
  legalCheckoutReady,
  initialData = null,
}: {
  user: { name: string; email: string };
  legalCheckoutReady: boolean;
  initialData?: WorkspaceData | null;
}) {
  const [w, setW] = useState<WorkspaceData | null>(initialData),
    [selectedSaasPlan, setSelectedSaasPlan] = useState<keyof typeof saasPlans>('FREE'),
    [page, setPage] = useState<Page>('overview'),
    [loading, setLoading] = useState(!initialData),
    [isOnline, setIsOnline] = useState(true),
    [offlineSnapshot, setOfflineSnapshot] = useState<OfflineSnapshot | null>(null),
    [offlineSales, setOfflineSales] = useState<QueuedOfflineSale[]>([]),
    [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [tenant, setTenant] = useState(''),
    [branch, setBranch] = useState(initialData?.branches[0]?.id || ''),
    [reportDay, setReportDay] = useState(''),
    [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false),
    [camera, setCamera] = useState(false),
    [scanDirection, setScanDirection] = useState<'enter' | 'exit'>('enter'),
    [qr, setQr] = useState<{ member: MemberData; url: string } | null>(null);
  const [legalCheckout, setLegalCheckout] = useState<{
    plan: Exclude<keyof typeof saasPlans, 'FREE'>;
    billingInterval: BillingInterval;
    tenantId?: string;
  } | null>(null);
  const [saasBillingInterval, setSaasBillingInterval] = useState<BillingInterval>('MONTHLY');
  const [posCartOpen, setPosCartOpen] = useState(false);
  const [newGymDraft, setNewGymDraft] = useState<{ name: string; slug: string } | null>(null);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const [quickKioskResult, setQuickKioskResult] = useState<{
    ok: boolean;
    outcome: string;
    title: string;
    message: string;
    warning?: string | null;
  } | null>(null);
  const scanLock = useRef(false);
  const qrDialog = useRef<HTMLDialogElement>(null);
  const skipFirstLoadRef = useRef(Boolean(initialData));
  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (tenant) params.set('tenant', tenant);
    if (reportDay) params.set('day', reportDay);
    const res = await fetch(`/api/workspace?${params}`, { cache: 'no-store' });
    const result = await res.json();
    if (res.status === 401) {
      window.location.assign('/gimnasio/login');
      return;
    }
    if (!res.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    setW(result);
    const currentShift = result.shifts.find(
      (shift: WorkspaceData['shifts'][number]) =>
        shift.userId === result.context.userId && !shift.closedAt,
    );
    void saveOfflineSnapshot({
      tenantId: result.tenant.id,
      tenantName: result.tenant.name,
      userId: result.context.userId,
      branchId: currentShift?.branchId ?? result.branches[0]?.id ?? '',
      branchName:
        result.branches.find(
          (b: { id: string }) => b.id === (currentShift?.branchId ?? result.branches[0]?.id),
        )?.name ?? 'Sucursal',
      shiftId: currentShift?.id ?? null,
      shiftOpenedAt: currentShift?.openedAt ?? null,
      products: ['OWNER', 'RECEPTION'].includes(result.context.role)
        ? result.products
            .filter((product: { active: boolean }) => product.active)
            .map((product: { id: string; name: string; priceCents: number; stock: number }) => ({
              id: product.id,
              name: product.name,
              priceCents: product.priceCents,
              stock: product.stock,
            }))
        : [],
      savedAt: new Date().toISOString(),
    }).catch(() => {});
    setBranch((old) =>
      result.branches.some((b: { id: string }) => b.id === old)
        ? old
        : result.branches[0]?.id || '',
    );
    setError('');
    setLoading(false);
  }, [tenant, reportDay]);
  useEffect(() => {
    if (skipFirstLoadRef.current) {
      skipFirstLoadRef.current = false;
      return;
    }
    void load().catch(() => {
      void getOfflineSnapshot(tenant || undefined).then((cached) => {
        if (cached) setOfflineSnapshot(cached);
        setIsOnline(false);
        setError('No se pudo conectar con el servidor.');
        setLoading(false);
      });
    });
  }, [load, tenant]);
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const refresh = () => {
      setIsOnline(navigator.onLine);
      if (navigator.onLine && w) {
        void syncOfflineSales(w.tenant.id, w.context.userId)
          .then(setOfflineSales)
          .then(() => load());
      }
    };
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, [w, load]);
  useEffect(() => {
    if (!w) return;
    void getOfflineSales(w.tenant.id, w.context.userId)
      .then(setOfflineSales)
      .catch(() => {});
  }, [w]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
  }, []);
  useEffect(() => {
    if (qr) qrDialog.current?.showModal();
  }, [qr]);
  async function run(action: string, input: unknown) {
    setBusy(true);
    try {
      const saveLocally = async () => {
        const sale = input as {
          kind?: string;
          itemId?: string;
          quantity?: number;
          method?: 'CASH' | 'TRANSFER';
          reference?: string;
          idempotencyKey?: string;
        };
        if (
          action !== 'sale.create' ||
          sale.kind !== 'PRODUCT' ||
          !sale.itemId ||
          !sale.idempotencyKey
        )
          throw new Error(
            'Sin conexión solo se pueden guardar ventas de productos. Las membresías y otros cambios requieren internet.',
          );
        const activeShift = w!.shifts.find(
          (shift) => shift.userId === w!.context.userId && !shift.closedAt,
        );
        if (!activeShift)
          throw new Error('No hay un turno de caja abierto en el último estado guardado.');
        const product = w!.products.find((entry) => entry.id === sale.itemId && entry.active);
        if (!product) throw new Error('El producto no estaba en el último catálogo guardado.');
        const alreadyQueued = (await getOfflineSales(w!.tenant.id, w!.context.userId))
          .filter((entry) => entry.input.itemId === product.id)
          .reduce((total, entry) => total + entry.quantity, 0);
        const quantity = Number(sale.quantity || 0);
        if (quantity < 1 || product.stock - alreadyQueued < quantity)
          throw new Error('La cantidad supera las existencias guardadas en este dispositivo.');
        const recordedAt = new Date().toISOString();
        const offlineInput = {
          kind: 'PRODUCT',
          itemId: product.id,
          quantity,
          method: sale.method || 'CASH',
          ...(sale.method === 'TRANSFER' && sale.reference ? { reference: sale.reference } : {}),
          idempotencyKey: sale.idempotencyKey,
          offlineShiftId: activeShift.id,
          offlineRecordedAt: recordedAt,
        };
        await addOfflineSale({
          idempotencyKey: sale.idempotencyKey,
          tenantId: w!.tenant.id,
          userId: w!.context.userId,
          productName: product.name,
          quantity,
          totalCents: product.priceCents * quantity,
          localCreatedAt: recordedAt,
          input: offlineInput,
          status: 'pending',
        });
        setOfflineSales(await getOfflineSales(w!.tenant.id, w!.context.userId));
        setToast('Venta guardada en este dispositivo. Se sincronizará al recuperar internet.');
      };
      if (!navigator.onLine) {
        await saveLocally();
        return;
      }
      let res: Response;
      try {
        res = await fetch('/api/operations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tenant-id': w!.tenant.id },
          body: JSON.stringify({ action, input }),
        });
      } catch (error) {
        if (action === 'sale.create') {
          await saveLocally();
          return;
        }
        throw error;
      }
      const result = await res.json();
      if (!res.ok) {
        if (res.status >= 500 && action === 'sale.create') {
          await saveLocally();
          return;
        }
        throw new Error(result.error);
      }
      setToast(result.message || 'Cambios guardados.');
      await load();
      return result;
    } finally {
      setBusy(false);
    }
  }
  const op = useOperations(w, run, branch);
  async function quick(action: string, input: unknown) {
    try {
      await run(action, input);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'No se pudo completar.');
    }
  }
  async function startCheckout(
    plan: Exclude<keyof typeof saasPlans, 'FREE'>,
    billingInterval: BillingInterval,
    tenantId: string,
    acceptance: LegalAcceptanceInput,
  ) {
    setBusy(true);
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, plan, billingInterval, acceptance }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo iniciar el pago.');
      window.location.assign(result.initPoint);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'No se pudo iniciar el pago.');
      if (!w) await load();
    } finally {
      setBusy(false);
    }
  }
  function requestPlanCheckout(
    plan: Exclude<keyof typeof saasPlans, 'FREE'>,
    tenantId?: string,
    billingInterval: BillingInterval = saasBillingInterval,
  ) {
    if (
      tenantId &&
      w?.saasSubscriptions[0]?.status === 'ACTIVE' &&
      (w.tenant.saasPlan !== plan || w.saasSubscriptions[0]?.billingInterval !== billingInterval) &&
      !window.confirm(
        'Al continuar se cancelará la renovación del plan actual y se abrirá un nuevo cobro. El plan nuevo se activará cuando Mercado Pago confirme el pago; el actual seguirá vigente hasta el fin de su periodo pagado. ¿Continuar?',
      )
    )
      return;
    setLegalCheckout({ plan, billingInterval, tenantId });
  }
  async function confirmLegalCheckout(acceptance: LegalAcceptanceInput) {
    if (!legalCheckout) return;
    setBusy(true);
    try {
      let tenantId = legalCheckout.tenantId;
      if (!tenantId && newGymDraft) {
        const createResponse = await fetch('/api/onboarding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newGymDraft),
        });
        const created = await createResponse.json();
        if (!createResponse.ok) throw new Error(created.error || 'No se pudo crear el gimnasio.');
        tenantId = created.id;
      }
      if (!tenantId) throw new Error('No se encontró el gimnasio de la suscripción.');
      setLegalCheckout(null);
      setNewGymDraft(null);
      await startCheckout(legalCheckout.plan, legalCheckout.billingInterval, tenantId, acceptance);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo preparar el pago.');
      await load();
    } finally {
      setBusy(false);
    }
  }
  async function cancelPlan(tenantId: string) {
    setBusy(true);
    try {
      const response = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo cancelar el plan.');
      setToast(
        'Renovación cancelada. El plan actual seguirá disponible hasta el final del periodo pagado.',
      );
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'No se pudo cancelar el plan.');
    } finally {
      setBusy(false);
    }
  }
  async function showQr(member: MemberData) {
    const { toDataURL } = await import('qrcode');
    setQr({
      member,
      url: await toDataURL(member.qrToken, {
        width: 360,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#172b28', light: '#ffffff' },
      }),
    });
  }
  async function scan(token: string) {
    if (scanLock.current) return;
    scanLock.current = true;
    setCamera(false);
    await quick(`visit.${scanDirection}`, { token, branchId: branch });
    setTimeout(() => {
      scanLock.current = false;
    }, 1800);
  }
  if (loading) return <AppSkeleton variant="gym" />;
  if (!w && offlineSnapshot) return <OfflineSalesDesk snapshot={offlineSnapshot} />;
  if (!w)
    return (
      <main className="onboarding">
        <div className="auth-card">
          <span className="eyebrow">TU CUENTA ESTÁ LISTA</span>
          <h1>Registra tu gimnasio</h1>
          <p>{error}</p>
          <p>
            Si eres empleado o cliente, comparte tu correo con recepción para que vincule tu cuenta.
            Si eres dueño, crea tu gimnasio.
          </p>
          <div className="saas-plan-picker">
            <h2>Elige el plan para tu gimnasio</h2>
            <p className="muted">
              Los planes de pago se contratan en Mercado Pago y se activan al confirmar el primer
              pago.
            </p>
            <p className="muted">
              Las alertas automáticas de gimnasio vacío o saturado y el pronóstico de horas pico aún
              no están disponibles. El historial muestra las entradas registradas.
            </p>
            <div className="billing-cycle-toggle" role="group" aria-label="Periodicidad de cobro">
              <button
                type="button"
                className={saasBillingInterval === 'MONTHLY' ? 'active' : ''}
                onClick={() => setSaasBillingInterval('MONTHLY')}
              >
                Mensual
              </button>
              <button
                type="button"
                className={saasBillingInterval === 'ANNUAL' ? 'active' : ''}
                onClick={() => setSaasBillingInterval('ANNUAL')}
              >
                Anual <span className="billing-save-pill">1 mes gratis</span>
              </button>
            </div>
            <div className="saas-plan-grid">
              {(
                Object.entries(saasPlans) as [
                  keyof typeof saasPlans,
                  (typeof saasPlans)[keyof typeof saasPlans],
                ][]
              ).map(([key, plan]) => {
                const shownCents = planPriceCents(key, saasBillingInterval);
                return (
                <button
                  className={`saas-plan-option ${selectedSaasPlan === key ? 'selected' : ''}`}
                  type="button"
                  key={key}
                  aria-pressed={selectedSaasPlan === key}
                  onClick={() => setSelectedSaasPlan(key)}
                >
                  <span className="saas-plan-name">{plan.name}</span>
                  <strong>
                    {shownCents ? `$${(shownCents / 100).toLocaleString('es-MX')} MXN` : 'Gratis'}
                  </strong>
                  {shownCents > 0 && (
                    <small>{saasBillingInterval === 'ANNUAL' ? 'por año (1 mes gratis)' : 'por mes'}</small>
                  )}
                  <small>
                    {plan.maxBranches} {plan.maxBranches === 1 ? 'sucursal' : 'sucursales'}
                  </small>
                  {key === 'FREE' ? (
                    <small>Hasta 20 clientes · 5 productos · 3 empleados · ideal para probar</small>
                  ) : plan.paidFeatures ? (
                    <small>
                      Clientes, productos y empleados ilimitados · WhatsApp, clases, adeudos y reportes
                    </small>
                  ) : (
                    <small>
                      Hasta {plan.maxMembers} clientes · productos ilimitados · 3 empleados
                    </small>
                  )}
                </button>
                );
              })}
            </div>
            <p className="muted">
              ¿Necesitas más de 10 sucursales o un plan a la medida?{' '}
              <a
                href={`mailto:bytecservissoluciones@gmail.com?subject=${encodeURIComponent('Cotización Gymia para más de 10 sucursales')}`}
              >
                Solicita una cotización.
              </a>
            </p>
            <p className="muted">
              Las alertas automáticas de gimnasio vacío/saturado y el pronóstico de horas pico aún
              no están implementados. El reporte actual resume las entradas registradas.
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const fd = new FormData(e.currentTarget);
              try {
                const gymDetails = {
                  name: String(fd.get('name')),
                  slug: String(fd.get('slug')),
                };
                if (selectedSaasPlan !== 'FREE') {
                  setNewGymDraft(gymDetails);
                  setLegalCheckout({ plan: selectedSaasPlan, billingInterval: saasBillingInterval });
                  return;
                }
                const res = await fetch('/api/onboarding', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(gymDetails),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                await load();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Nombre del gimnasio
              <input name="name" required minLength={2} maxLength={80} />
            </label>
            <label>
              Identificador único
              <input
                name="slug"
                placeholder="mi-gimnasio"
                pattern="[a-z0-9][a-z0-9-]{2,39}"
                minLength={3}
                maxLength={40}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onInput={(e) => {
                  e.currentTarget.value = e.currentTarget.value
                    .toLowerCase()
                    .trimStart()
                    .replace(/\s+/g, '-');
                }}
                required
              />
            </label>
            <button className="button primary" disabled={busy}>
              {selectedSaasPlan === 'FREE' ? 'Crear mi gimnasio' : 'Continuar a contrato y pago'}{' '}
              <ArrowRight size={17} />
            </button>
          </form>
          <div className="inline-actions">
            <button className="text-button" onClick={() => void load()}>
              Revisar vinculación
            </button>
            <button
              className="text-button"
              onClick={async () => {
                await authClient.signOut();
                window.location.assign('/gimnasio/login');
              }}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
        {legalCheckout && (
          <LegalCheckoutDialog
            open
            flow="GYM_SAAS"
            planName={saasPlans[legalCheckout.plan].name}
            price={(planPriceCents(legalCheckout.plan, legalCheckout.billingInterval) / 100).toFixed(0)}
            billingInterval={legalCheckout.billingInterval}
            released={legalCheckoutReady}
            busy={busy}
            onClose={() => {
              setLegalCheckout(null);
              setNewGymDraft(null);
            }}
            onConfirm={(acceptance) => void confirmLegalCheckout(acceptance)}
          />
        )}
      </main>
    );
  const role = w.context.role,
    staff = role === 'OWNER' || role === 'RECEPTION',
    owner = role === 'OWNER',
    client = role === 'CLIENT',
    trainer = role === 'TRAINER',
    tenantPlan = saasPlans[saasPlanKey(w.tenant.saasPlan)];

  type SpaceId = 'home' | 'access' | 'clients' | 'commerce' | 'business';
  type SpaceDef = {
    id: SpaceId;
    label: string;
    icon: typeof Home;
    defaultPage: Page;
    subPages: { id: Page; label: string; badge?: number }[];
  };

  const spaces: SpaceDef[] = [
    {
      id: 'home',
      label: 'Hoy',
      icon: Home,
      defaultPage: 'overview',
      subPages: [],
    },
    ...(staff
      ? [
          {
            id: 'access' as const,
            label: 'Accesos',
            icon: QrCode,
            defaultPage: 'access' as Page,
            subPages: [],
          },
        ]
      : []),
    {
      id: 'clients',
      label: client ? 'Sesiones' : 'Clientes',
      icon: Users,
      defaultPage: client ? 'training' : 'members',
      subPages: client
        ? []
        : [
            {
              id: 'members',
              label: trainer ? 'Mis aprendices' : 'Lista de clientes',
              badge: w.freezeRequests.length || undefined,
            },
            ...(staff ? [{ id: 'whatsapp' as Page, label: 'Avisos WhatsApp' }] : []),
            { id: 'classes' as Page, label: 'Clases grupales' },
            { id: 'training', label: 'Entrenamiento personal' },
          ],
    },
    ...(staff
      ? [
          {
            id: 'commerce' as const,
            label: 'Caja y Ventas',
            icon: Wallet,
            defaultPage: 'sales' as Page,
            subPages: [
              { id: 'sales' as Page, label: 'Ventas' },
              { id: 'cash' as Page, label: 'Caja y turnos' },
              { id: 'products' as Page, label: 'Productos' },
              { id: 'plans' as Page, label: 'Membresías' },
            ],
          },
        ]
      : []),
    {
      id: 'business',
      label: owner ? 'Mi Gym' : 'Horarios',
      icon: Building2,
      defaultPage: owner ? 'settings' : trainer || role === 'RECEPTION' ? 'team' : 'schedule',
      subPages: owner
        ? [
            { id: 'settings', label: 'General y plan' },
            { id: 'team', label: 'Equipo y asistencia' },
            { id: 'schedule', label: 'Horarios' },
          ]
        : trainer || role === 'RECEPTION'
          ? [
              { id: 'team', label: 'Mi jornada' },
              { id: 'schedule', label: 'Horarios' },
            ]
          : [],
    },
  ];

  const activeSpaceId: SpaceId =
    page === 'overview'
      ? 'home'
      : page === 'access'
        ? 'access'
        : page === 'members' || page === 'whatsapp' || page === 'classes' || page === 'training'
          ? 'clients'
          : page === 'sales' || page === 'cash' || page === 'products' || page === 'plans'
            ? 'commerce'
            : 'business';
  const activeSpace = spaces.find((s) => s.id === activeSpaceId) || spaces[0];

  const visible = w.members.filter((m) =>
    `${m.name} ${m.email || ''} ${m.phone || ''} ${m.accessCode || ''} ${m.personUsername || ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const date = (value: string | Date, pattern = 'dd MMM, HH:mm') =>
    formatInTimeZone(new Date(value), w.tenant.timezone, pattern, { locale: es });
  const memberName = (id: string | null) => w.members.find((m) => m.id === id)?.name || 'Cliente';
  const employee = (id: string) => w.accesses.find((a) => a.userId === id)?.user.name || 'Empleado';
  const trainerAccesses = w.accesses.filter((a) => a.role === 'TRAINER' && a.active);
  const myShift = w.shifts.find((s) => s.userId === w.context.userId && !s.closedAt);
  const openShifts = w.shifts.filter((s) => !s.closedAt);
  const employeeRole = (id: string) => {
    const r = w.accesses.find((a) => a.userId === id)?.role;
    return r ? roles[r] : 'Personal';
  };
  const guardedSell = (kind: 'PRODUCT' | 'MEMBERSHIP', memberId?: string) => {
    if (!myShift) {
      setToast(
        `Primero abre tu turno de caja (${user.name} · ${roles[role]}) para poder cobrar.`,
      );
      op.shiftOpen();
      return;
    }
    op.sell(kind, memberId);
  };
  const guardedCart = () => {
    if (!myShift) {
      setToast(
        `Primero abre tu turno de caja (${user.name} · ${roles[role]}) para abrir el carrito POS.`,
      );
      op.shiftOpen();
      return;
    }
    setPosCartOpen(true);
  };
  const guardedPayDebt = (membership: MemberData['memberships'][number], name: string) => {
    if (!myShift) {
      setToast(
        `Primero abre tu turno de caja (${user.name} · ${roles[role]}) para registrar un abono.`,
      );
      op.shiftOpen();
      return;
    }
    op.payDebt(membership, name);
  };
  const exportMembersExcel = (mode: 'all' | 'debts') => {
    const list =
      mode === 'debts' ? w.members.filter((m) => (m.totalDebtCents || 0) > 0) : w.members;
    const headers =
      mode === 'debts' ? [...MEMBER_EXCEL_HEADERS, 'Adeudo MXN'] : [...MEMBER_EXCEL_HEADERS];
    downloadCsvExcel(
      `${w.tenant.slug}-${mode === 'debts' ? 'adeudos' : 'clientes'}-${w.reportDay}.csv`,
      headers,
      list.map((m) => {
        const s =
          m.memberships.find((x) => x.displayStatus === 'Activa' || x.displayStatus === 'Congelada') ||
          m.memberships[0];
        const base = [
          m.accessCode || '',
          m.name,
          m.phone || '',
          m.email || '',
          s?.planName || '',
          s ? date(s.startsAt, 'yyyy-MM-dd') : '',
          s ? date(s.endsAt, 'yyyy-MM-dd') : '',
          s?.displayStatus || '',
        ];
        return mode === 'debts' ? [...base, ((m.totalDebtCents || 0) / 100).toFixed(2)] : base;
      }),
    );
    setToast(`Exportación lista (${list.length} registros con el mismo formato de importación).`);
  };
  const exportSalesExcel = () => {
    downloadCsvExcel(
      `${w.tenant.slug}-ventas-${w.reportDay}.csv`,
      ['Fecha', 'Concepto', 'Cliente', 'Cantidad', 'Método', 'Referencia', 'Total MXN', 'Estado'],
      w.sales.map((s) => [
        date(s.createdAt, 'yyyy-MM-dd HH:mm'),
        s.label,
        s.memberId ? memberName(s.memberId) : 'Público general',
        s.quantity,
        s.method === 'CASH' ? 'Efectivo' : 'Transferencia',
        s.reference || '',
        (s.totalCents / 100).toFixed(2),
        s.cancelledAt ? 'Cancelada' : 'Pagada',
      ]),
    );
    setToast(`Se exportaron ${w.sales.length} ventas para Excel.`);
  };
  const financialSeries = w.financialSeries || [];
  const maxMoneyBar = Math.max(
    100,
    ...financialSeries.flatMap((d) => [d.incomeCents, d.outflowCents]),
  );
  const weekIncomeTotal = financialSeries.reduce((sum, d) => sum + d.incomeCents, 0);
  const weekOutflowTotal = financialSeries.reduce((sum, d) => sum + d.outflowCents, 0);
  const weekNetTotal = weekIncomeTotal - weekOutflowTotal;
  const clocked = w.attendance.some((a) => a.userId === w.context.userId && !a.exitedAt);
  const occupancy = w.occupancy.find((o) => o.branchId === branch)?._count._all || 0;
  const currentSchedule = openStatus(
    w.schedules.filter((s) => s.branchId === branch),
    w.exceptions.filter((s) => s.branchId === branch),
    w.tenant.timezone,
  );
  const active = w.members.filter((m) =>
    m.memberships.some((s) => s.displayStatus === 'Activa'),
  ).length;
  const todayNet = w.dailyTotals.net;
  const recent = w.visits.filter((v) => v.branchId === branch).slice(0, 6);
  const hourly = Array.from({ length: 17 }, (_, i) => ({
    hour: i + 6,
    count: w.visits.filter((v) => v.branchId === branch && Number(date(v.enteredAt, 'H')) === i + 6)
      .length,
  }));
  const max = Math.max(1, ...hourly.map((h) => h.count));
  const heading: Record<Page, [string, string]> = {
    overview: [
      client ? 'Tu próximo entrenamiento empieza aquí' : `Hola, ${user.name.split(' ')[0]}`,
      'Todo tu gimnasio en un espacio abierto y fácil de operar.',
    ],
    members: [trainer ? 'Mis aprendices' : 'Clientes', 'Socios, códigos cortos, Excel, adeudos y membresías.'],
    whatsapp: ['Avisos WhatsApp', 'Envía recordatorios gratis en 1 clic o prepara tu API automática.'],
    classes: ['Clases grupales', 'Spinning, funcional, yoga y control de cupos con reservas.'],
    plans: ['Membresías y paquetes', 'Crea y ajusta los planes de tu gimnasio.'],
    products: ['Productos e inventario', 'Control claro de precios y existencias.'],
    sales: ['Ventas', 'Cobros de productos, membresías y devoluciones.'],
    cash: ['Caja y turnos', 'Abre turno, controla efectivo y cierra el día.'],
    access: ['Control de accesos', 'Recibe socios con código corto, @usuario o QR.'],
    training: ['Entrenamiento personal', 'Agenda, sesiones y seguimiento de aprendices.'],
    team: ['Equipo y asistencia', 'Colaboradores activos y registro de jornada.'],
    schedule: ['Horarios del gimnasio', 'Horarios habituales, días festivos y excepciones.'],
    settings: ['Mi gimnasio', 'Identidad, sucursales, plan e historial.'],
  };
  const go = (p: Page) => {
    setPage(p);
    if (p !== 'cash') setReportDay('');
    setSearch('');
  };
  return (
    <div className="app ios-app" style={{ '--accent': w.tenant.color } as React.CSSProperties}>
      <header className="ios-glass-header">
        <div className="ios-header-inner">
          <div className="ios-header-brand">
            <button
              type="button"
              className="ios-gym-chip"
              onClick={() => go('overview')}
              title={`${w.tenant.name} · ${w.tenant.publicId}`}
            >
              {w.tenant.logoUrl ? (
                <img src={w.tenant.logoUrl} alt="" className="ios-gym-logo" />
              ) : (
                <span className="ios-gym-logo-fallback">
                  <Dumbbell size={17} />
                </span>
              )}
              <span>
                <strong>{w.tenant.name}</strong>
                <small>
                  {roles[role]}
                  {owner ? ` · ${saasPlans[saasPlanKey(w.tenant.saasPlan)].name}` : ''}
                </small>
              </span>
            </button>
            {w.tenants.length > 1 && (
              <select
                className="ios-pill-select"
                aria-label="Gimnasio"
                value={w.tenant.id}
                onChange={(e) => {
                  setTenant(e.target.value);
                  setPage('overview');
                }}
              >
                {w.tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            {w.branches.length > 1 && (
              <select
                className="ios-pill-select"
                aria-label="Sucursal"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
              >
                {w.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <nav className="ios-nav-capsule" aria-label="Navegación principal">
            {spaces.map((sp) => {
              const Icon = sp.icon;
              const isActive = activeSpaceId === sp.id;
              const badgeCount = sp.id === 'clients' ? w.freezeRequests.length : 0;
              return (
                <button
                  key={sp.id}
                  type="button"
                  className={`ios-nav-pill ${isActive ? 'active' : ''}`}
                  onClick={() => go(sp.defaultPage)}
                >
                  <Icon size={16} />
                  <span>{sp.label}</span>
                  {badgeCount > 0 && <span className="ios-pill-badge">{badgeCount}</span>}
                </button>
              );
            })}
          </nav>

          <div className="ios-header-actions">
            {staff && (
              <Link className="ios-utility-pill" href="/kiosco" title="Abrir Pantalla Kiosco">
                <Keyboard size={15} />
                <span>Kiosco</span>
              </Link>
            )}
            {(client || owner) && w.features.availability && (
              <PushNotifications tenantId={w.tenant.id} />
            )}
            <button
              type="button"
              className="ios-icon-glass"
              aria-label="Actualizar datos"
              title="Actualizar datos"
              onClick={() => void load()}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="ios-profile-pill"
              onClick={async () => {
                await authClient.signOut();
                window.location.assign('/gimnasio/login');
              }}
              title="Cerrar sesión"
            >
              <Avatar name={user.name} />
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <div className="main-shell ios-open-shell">
        <main className="content ios-open-content">
          {activeSpace.subPages.length > 1 && (
            <div className="ios-segmented-wrap">
              <div className="ios-segmented-bar" role="tablist" aria-label={activeSpace.label}>
                {activeSpace.subPages.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={page === sub.id}
                    className={page === sub.id ? 'active' : ''}
                    onClick={() => go(sub.id)}
                  >
                    <span>{sub.label}</span>
                    {sub.badge ? <span className="ios-pill-badge">{sub.badge}</span> : null}
                  </button>
                ))}
              </div>
            </div>
          )}
          {owner && w.appNotifications.length > 0 && (
            <section className="app-renewal-notices" aria-label="Avisos de Gymia">
              <strong>Avisos de Gymia</strong>
              {w.appNotifications.map((item) => (
                <p key={item.id}>{item.message}</p>
              ))}
            </section>
          )}
          {w.currentUserNeedsEmailVerification && (
            <section className="info-banner email-verification-reminder" role="status">
              <MailCheck size={21} />
              <div>
                <strong>Verifica tu correo cuando puedas</strong>
                <p>
                  Tu gimnasio ya te dio acceso. Confirma tu correo para recibir avisos y proteger la
                  recuperación de tu cuenta.
                </p>
              </div>
              <Link className="button secondary" href="/verify-account">
                Verificar correo
              </Link>
            </section>
          )}
          {staff && (!isOnline || offlineSales.length > 0) && (
            <section className="offline-sync-banner" role="status">
              <div>
                <strong>
                  {isOnline ? 'Ventas guardadas en este dispositivo' : 'Modo sin conexión'}
                </strong>
                <p>
                  {isOnline
                    ? `${offlineSales.length} venta(s) están pendientes de sincronizar.`
                    : 'Las ventas de productos se guardan localmente. Membresías, cancelaciones y ajustes de inventario requieren conexión.'}
                </p>
                {offlineSales.some((sale) => sale.status === 'failed') && (
                  <small>
                    Hay ventas que requieren revisión; se conservan en la cola de este dispositivo.
                  </small>
                )}
              </div>
              {isOnline && offlineSales.some((sale) => sale.status === 'pending') && (
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void syncOfflineSales(w.tenant.id, w.context.userId)
                      .then(setOfflineSales)
                      .then(() => load())
                      .finally(() => setBusy(false));
                  }}
                >
                  Sincronizar ahora
                </button>
              )}
            </section>
          )}
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {date(new Date(), 'EEEE, dd MMMM yyyy').toUpperCase()}
              </span>
              <h1>
                {heading[page][0]}
                <span className="heading-dot">.</span>
              </h1>
              <p>{heading[page][1]}</p>
            </div>
            <div className="heading-actions">
              {page === 'overview' && staff && (
                <button className="button primary" onClick={() => guardedSell('PRODUCT')}>
                  <Plus size={18} />
                  Nueva venta
                </button>
              )}
              {page === 'members' && staff && (
                <>
                  <button
                    className="button primary"
                    disabled={
                      tenantPlan.maxMembers !== null && w.members.length >= tenantPlan.maxMembers
                    }
                    onClick={() => op.member()}
                  >
                    <Plus size={18} />
                    {tenantPlan.maxMembers !== null && w.members.length >= tenantPlan.maxMembers
                      ? 'Límite de clientes'
                      : 'Nuevo cliente'}
                  </button>
                  <button className="button secondary" onClick={() => op.link()}>
                    <Plus size={18} />
                    Vincular por ID / @usuario
                  </button>
                  <button className="button secondary" onClick={() => setExcelImportOpen(true)}>
                    <FileSpreadsheet size={18} />
                    Importar Excel
                  </button>
                  <button className="button secondary" onClick={() => exportMembersExcel('all')}>
                    <Download size={17} />
                    Exportar Excel
                  </button>
                </>
              )}
              {page === 'access' && staff && (
                <Link className="button primary" href="/kiosco">
                  <Keyboard size={18} />
                  Pantalla Kiosco (Teclado)
                </Link>
              )}
              {page === 'products' && (
                <button
                  className="button primary"
                  disabled={
                    tenantPlan.maxProducts !== null && w.products.length >= tenantPlan.maxProducts
                  }
                  onClick={() => op.product()}
                >
                  <Plus size={18} />
                  {tenantPlan.maxProducts !== null && w.products.length >= tenantPlan.maxProducts
                    ? 'Límite de productos'
                    : 'Nuevo producto'}
                </button>
              )}
              {page === 'plans' && staff && (
                <button className="button primary" onClick={() => op.plan()}>
                  <Plus size={18} />
                  Nueva membresía
                </button>
              )}
              {page === 'sales' && (
                <>
                  <button className="button secondary" onClick={() => exportSalesExcel()}>
                    <Download size={17} />
                    Exportar Excel
                  </button>
                  <button className="button secondary" onClick={() => guardedSell('MEMBERSHIP')}>
                    Vender membresía
                  </button>
                  <button className="button primary" onClick={() => guardedCart()}>
                    <ShoppingCart size={18} />
                    Carrito POS
                  </button>
                </>
              )}
              {page === 'cash' && staff && (
                <button
                  className="button secondary"
                  onClick={() =>
                    printCashCutReport({
                      gymName: w.tenant.name,
                      dayLabel: reportDay || w.reportDay,
                      cashCents: w.dailyTotals.cash,
                      transferCents: w.dailyTotals.transfer,
                      netCents: w.dailyTotals.net,
                      shifts: w.shifts.map((s) => ({
                        staffName: `${employee(s.userId)} (${employeeRole(s.userId)})`,
                        openedAt: date(s.openedAt, 'HH:mm'),
                        closedAt: s.closedAt ? date(s.closedAt, 'HH:mm') : null,
                        openingCents: s.openingCents,
                        expectedCents: s.totals.expected,
                        transferCents: s.totals.transfer,
                        countedCents: s.countedCents,
                      })),
                      sales: w.sales.slice(0, 80).map((s) => ({
                        label: s.label,
                        dateLabel: date(s.createdAt),
                        memberName: s.memberId ? memberName(s.memberId) : 'Público general',
                        methodLabel: s.method === 'CASH' ? 'Efectivo' : 'Transferencia',
                        totalCents: s.totalCents,
                        cancelled: Boolean(s.cancelledAt),
                      })),
                    })
                  }
                >
                  <Printer size={17} />
                  Imprimir corte (PDF)
                </button>
              )}
              {page === 'training' && (
                <button
                  className="button primary"
                  onClick={() => op.appointment(client ? w.members[0]?.id : undefined)}
                >
                  <Plus size={18} />
                  Agendar sesión
                </button>
              )}
              {page === 'team' && owner && (
                <button
                  className="button primary"
                  disabled={
                    tenantPlan.maxEmployees !== null &&
                    w.accesses.filter((a) => a.active && ['RECEPTION', 'TRAINER'].includes(a.role))
                      .length >= tenantPlan.maxEmployees
                  }
                  onClick={op.staff}
                >
                  <Plus size={18} />
                  {tenantPlan.maxEmployees !== null &&
                  w.accesses.filter((a) => a.active && ['RECEPTION', 'TRAINER'].includes(a.role))
                    .length >= tenantPlan.maxEmployees
                    ? 'Límite de empleados'
                    : 'Agregar empleado'}
                </button>
              )}
              {page === 'schedule' && owner && (
                <button className="button primary" onClick={op.exception}>
                  <Plus size={18} />
                  Horario especial
                </button>
              )}
            </div>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div key={page} className="view-transition-stage">
          {page === 'overview' && (
            <>
              <div className="status-strip ios-status-glass">
                <span>
                  <span className={`status-dot ${currentSchedule.open ? 'on' : ''}`} />
                  <strong>{currentSchedule.open ? 'Gimnasio abierto' : 'Gimnasio cerrado'}</strong>
                  <span className="muted">{currentSchedule.label}</span>
                  {staff && (
                    <button
                      type="button"
                      className={`badge ${myShift ? 'green' : 'amber'}`}
                      style={{ border: 0, cursor: 'pointer' }}
                      onClick={() => (myShift ? go('cash') : op.shiftOpen())}
                    >
                      {myShift
                        ? `Tu caja abierta (${user.name.split(' ')[0]})`
                        : 'Abrir mi caja para cobrar'}
                    </button>
                  )}
                </span>
                {!client && (
                  <button
                    className="ios-utility-pill"
                    disabled={busy}
                    onClick={() => void quick('staff.clock', { direction: clocked ? 'OUT' : 'IN' })}
                  >
                    <Clock3 size={15} />
                    <span>{clocked ? 'Registrar mi salida' : 'Registrar mi entrada'}</span>
                  </button>
                )}
              </div>
              {staff && (
                <section className="ios-action-deck" aria-label="Acciones rápidas">
                  <button
                    type="button"
                    className="ios-action-tile primary-tint"
                    onClick={() => guardedSell('MEMBERSHIP')}
                  >
                    <span className="ios-tile-orb">
                      <CreditCard size={20} />
                    </span>
                    <strong>Vender membresía</strong>
                    <small>
                      {myShift ? 'Activa o renueva en segundos' : 'Requiere abrir tu caja'}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="ios-action-tile"
                    onClick={() => guardedCart()}
                  >
                    <span className="ios-tile-orb">
                      <ShoppingCart size={20} />
                    </span>
                    <strong>Carrito POS</strong>
                    <small>
                      {myShift ? 'Varios productos + ticket 80mm' : 'Requiere abrir tu caja'}
                    </small>
                  </button>
                  <Link className="ios-action-tile" href="/kiosco">
                    <span className="ios-tile-orb">
                      <Keyboard size={20} />
                    </span>
                    <strong>Pantalla Kiosco</strong>
                    <small>Entradas con bloqueo PIN y QR</small>
                  </Link>
                  <button
                    type="button"
                    className="ios-action-tile"
                    onClick={() => (myShift ? go('cash') : op.shiftOpen())}
                  >
                    <span className="ios-tile-orb">
                      <Wallet size={20} />
                    </span>
                    <strong>{myShift ? 'Ver mi caja' : 'Abrir mi caja'}</strong>
                    <small>
                      {myShift
                        ? `Abierta por ${user.name.split(' ')[0]} (${roles[role]})`
                        : `Abrir como ${roles[role]}`}
                    </small>
                  </button>
                </section>
              )}

              {/* Clear Financial Movement Chart (Entradas y Salidas de dinero · 7 días) */}
              {staff && financialSeries.length > 0 && (
                <section className="panel ios-money-panel" aria-label="Movimientos de dinero">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">ENTRADAS Y SALIDAS DE DINERO</span>
                      <h2>Movimientos de los últimos 7 días</h2>
                      <p>
                        Verde = ventas cobradas · Rojo = devoluciones y retiros de caja.
                      </p>
                    </div>
                    <div className="ios-money-kpis">
                      <div className="ios-money-kpi in">
                        <small>Entradas (7d)</small>
                        <strong>{money(weekIncomeTotal)}</strong>
                      </div>
                      <div className="ios-money-kpi out">
                        <small>Salidas (7d)</small>
                        <strong>{money(weekOutflowTotal)}</strong>
                      </div>
                      <div className="ios-money-kpi net">
                        <small>Balance neto</small>
                        <strong>{money(weekNetTotal)}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="ios-money-chart">
                    {financialSeries.map((item) => {
                      const inPct =
                        item.incomeCents > 0
                          ? Math.max(8, Math.round((item.incomeCents / maxMoneyBar) * 100))
                          : 3;
                      const outPct =
                        item.outflowCents > 0
                          ? Math.max(8, Math.round((item.outflowCents / maxMoneyBar) * 100))
                          : 3;
                      return (
                        <div key={item.day} className="ios-money-col">
                          <span className="ios-money-val">
                            {item.incomeCents > 0 ? money(item.incomeCents) : ''}
                          </span>
                          <div className="ios-money-bars">
                            <div
                              className="ios-money-bar in"
                              style={{ height: `${inPct}%` }}
                              title={`${item.label} · Entradas: ${money(item.incomeCents)}`}
                            />
                            <div
                              className="ios-money-bar out"
                              style={{ height: `${outPct}%` }}
                              title={`${item.label} · Salidas: ${money(item.outflowCents)}`}
                            />
                          </div>
                          <small>{item.label}</small>
                        </div>
                      );
                    })}
                  </div>
                  <div className="chart-footer">
                    <span className="ios-legend-row">
                      <i className="dot-in" /> Entradas (ventas)
                      <i className="dot-out" /> Salidas (retiros y devoluciones)
                    </span>
                    <button type="button" className="text-button" onClick={() => go('sales')}>
                      Ver detalle de ventas <ArrowRight size={15} />
                    </button>
                  </div>
                </section>
              )}
              <div className="metric-grid">
                {(staff
                  ? [
                      [
                        'Ingresos netos del día',
                        money(todayNet),
                        'Efectivo y transferencias',
                        Wallet,
                      ],
                      [
                        'Clientes con acceso activo',
                        String(active),
                        `${w.members.length} clientes registrados`,
                        Users,
                      ],
                      [
                        'Personas dentro',
                        String(occupancy),
                        `Capacidad cómoda: ${w.tenant.comfortableCapacity}`,
                        Activity,
                      ],
                      [
                        'Solicitudes pendientes',
                        String(w.freezeRequests.length),
                        'Congelación de membresías',
                        Clock3,
                      ],
                    ]
                  : [
                      [
                        'Personas dentro',
                        String(occupancy),
                        `Capacidad cómoda: ${w.tenant.comfortableCapacity}`,
                        Activity,
                      ],
                      [
                        'Sesiones próximas',
                        String(
                          w.appointments.filter(
                            (a) => a.status === 'BOOKED' && new Date(a.startsAt) >= new Date(),
                          ).length,
                        ),
                        'Entrenamiento personalizado',
                        CalendarDays,
                      ],
                      ...(trainer
                        ? [['Aprendices', String(w.members.length), 'Asignados a ti', Users]]
                        : []),
                    ]
                ).map(([label, value, detail, Icon]) => {
                  const I = Icon as typeof Wallet;
                  return (
                    <article className="metric" key={String(label)}>
                      <div>
                        <span>{String(label)}</span>
                        <I size={19} />
                      </div>
                      <strong>{String(value)}</strong>
                      <small>{String(detail)}</small>
                    </article>
                  );
                })}
              </div>
              {client &&
                w.members.map((m) => (
                  <section className="panel personal-card" key={m.id}>
                    <div>
                      <span className="eyebrow">TU CREDENCIAL</span>
                      <h2>{m.name}</h2>
                      <p>Ten tu QR listo al entrar y al salir.</p>
                      {w.currentUserPublicId && (
                        <p className="client-public-id">
                          Tu ID Gymia: <code>{w.currentUserPublicId}</code>
                        </p>
                      )}
                      <button className="button primary" onClick={() => void showQr(m)}>
                        <QrCode size={18} />
                        Mostrar mi QR
                      </button>
                    </div>
                    <div>
                      {m.memberships.map((s) => (
                        <div className="membership-summary" key={s.id}>
                          <strong>{s.planName}</strong>
                          <Badge tone={s.displayStatus === 'Activa' ? 'green' : 'amber'}>
                            {s.displayStatus}
                          </Badge>
                          <p>
                            Inicio: {date(s.startsAt, 'dd MMM yyyy')} · Vence:{' '}
                            {date(s.endsAt, 'dd MMM yyyy')}
                          </p>
                          {s.status === 'ACTIVE' && (
                            <button className="text-button" onClick={() => op.requestFreeze(s)}>
                              Solicitar congelación
                            </button>
                          )}
                          {s.status === 'FROZEN' && (
                            <p>
                              Tiempo conservado: {Math.ceil(Number(s.remainingMs) / 86400000)} días.
                              Contacta con recepción para reactivar.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              <div className="overview-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>{staff ? 'El ritmo de hoy' : 'Ocupación actual'}</h2>
                      <p>
                        {staff
                          ? 'Entradas registradas por hora en esta sucursal.'
                          : 'Planea tu visita con la información del gimnasio.'}
                      </p>
                    </div>
                    <Badge>Hoy</Badge>
                  </div>
                  {staff && w.features.availability ? (
                    <>
                      <div className="chart">
                        {hourly.map((h) => (
                          <div className="chart-column" key={h.hour}>
                            <span className="bar-value">{h.count || ''}</span>
                            <div
                              className="bar"
                              style={{ height: `${Math.max(3, (h.count / max) * 145)}px` }}
                              title={`${h.hour}:00 · ${h.count} entradas`}
                            />
                            <small>{h.hour % 2 === 0 ? `${h.hour}h` : ''}</small>
                          </div>
                        ))}
                      </div>
                      <div className="chart-footer">
                        <span>
                          <i /> Entradas reales
                        </span>
                        <span>Las predicciones se incorporarán con más historial.</span>
                      </div>
                    </>
                  ) : client && w.features.availability ? (
                    <div className="occupancy-block">
                      <strong>
                        {occupancy}
                        <small> personas</small>
                      </strong>
                      <div className="progress">
                        <div
                          style={{
                            width: `${Math.min(100, (occupancy / w.tenant.capacity) * 100)}%`,
                          }}
                        />
                      </div>
                      <p>
                        {occupancy >= w.tenant.comfortableCapacity
                          ? 'Hay más actividad de lo habitual para entrenar cómodamente.'
                          : 'Hay espacio para entrenar con comodidad.'}
                      </p>
                      <small>Estimación basada en entradas y salidas registradas.</small>
                    </div>
                  ) : (
                    <div className="occupancy-block">
                      <strong>Disponible en planes de pago</strong>
                      <p>
                        Activa notificaciones y consulta el historial de horas con más visitas. Las
                        alertas automáticas de saturación aún están pendientes.
                      </p>
                    </div>
                  )}
                </section>
                <section className="quick-panel">
                  <span className="eyebrow">TODO LISTO PARA HOY</span>
                  <h2>{staff ? 'Un día que fluye.' : 'Tu espacio para avanzar.'}</h2>
                  <p>
                    {staff
                      ? 'Menos tiempo en el mostrador. Más atención para tus clientes.'
                      : 'Revisa tus sesiones y los horarios antes de venir.'}
                  </p>
                  {staff ? (
                    <>
                      <button onClick={() => go('access')}>
                        <span>
                          <QrCode size={21} />
                          Registrar acceso
                        </span>
                        <ArrowRight size={18} />
                      </button>
                      <button onClick={() => guardedSell('MEMBERSHIP')}>
                        <span>
                          <CreditCard size={21} />
                          Vender membresía
                        </span>
                        <ArrowRight size={18} />
                      </button>
                      <button onClick={() => go('cash')}>
                        <span>
                          <Wallet size={21} />
                          Revisar mi caja
                        </span>
                        <ArrowRight size={18} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => go('training')}>
                        <span>
                          <Dumbbell size={21} />
                          Mis sesiones
                        </span>
                        <ArrowRight size={18} />
                      </button>
                      <button onClick={() => go('schedule')}>
                        <span>
                          <Clock3 size={21} />
                          Consultar horarios
                        </span>
                        <ArrowRight size={18} />
                      </button>
                    </>
                  )}
                </section>
              </div>
              {staff && (
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Últimos accesos</h2>
                      <p>La actividad más reciente de tu sucursal.</p>
                    </div>
                    <button className="text-button" onClick={() => go('access')}>
                      Ver todos <ArrowRight size={16} />
                    </button>
                  </div>
                  {recent.length ? (
                    <Table headers={['Cliente', 'Entrada', 'Salida', 'Estado']}>
                      {recent.map((v) => (
                        <tr key={v.id}>
                          <td>
                            <div className="person">
                              <Avatar name={memberName(v.memberId)} />
                              <strong>{memberName(v.memberId)}</strong>
                            </div>
                          </td>
                          <td>{date(v.enteredAt, 'HH:mm')}</td>
                          <td>{v.exitedAt ? date(v.exitedAt, 'HH:mm') : '—'}</td>
                          <td>
                            <Badge tone={!v.exitedAt ? 'green' : 'neutral'}>
                              {v.exitedAt ? 'Finalizada' : 'Dentro'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty text="El próximo acceso registrado aparecerá aquí." />
                  )}
                </section>
              )}
              {client && w.notifications.length > 0 && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Avisos</h2>
                    <Bell size={18} />
                  </div>
                  {w.notifications.map((n) => (
                    <div className="list-row" key={n.id}>
                      <p>{n.message}</p>
                      <small>{date(n.createdAt)}</small>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
          {page === 'members' && (
            <>
              {staff && w.freezeRequests.length > 0 && (
                <section className="panel requests">
                  <div className="panel-heading">
                    <h2>Solicitudes de congelación</h2>
                    <Badge tone="amber">{w.freezeRequests.length} pendientes</Badge>
                  </div>
                  {w.freezeRequests.map((r) => {
                    const m = w.members
                      .find((m) => m.id === r.memberId)
                      ?.memberships.find((s) => s.id === r.membershipId);
                    return (
                      <div className="list-row" key={r.id}>
                        <div>
                          <strong>{memberName(r.memberId)}</strong>
                          <p>{r.reason}</p>
                        </div>
                        <div className="inline-actions">
                          {m && (
                            <button className="button small primary" onClick={() => op.freeze(m)}>
                              Aprobar
                            </button>
                          )}
                          <button className="text-button" onClick={() => op.reject(r.id)}>
                            Rechazar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <h2>
                    {w.members.length} {trainer ? 'aprendices' : 'clientes'}
                  </h2>
                  <label className="search">
                    <Search size={17} />
                    <input
                      aria-label="Buscar cliente"
                      placeholder="Buscar cliente…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                </div>
                {visible.length ? (
                  <Table
                    headers={
                      owner
                        ? [
                            'Cliente',
                            'Código / ID',
                            'Membresía',
                            'Vencimiento',
                            'Entrenador',
                            'Acciones',
                          ]
                        : [
                            'Cliente',
                            'Código',
                            'Membresía',
                            'Vencimiento',
                            'Entrenador',
                            'Acciones',
                          ]
                    }
                  >
                    {visible.map((m) => {
                      const s =
                        m.memberships.find(
                          (s) => s.displayStatus === 'Activa' || s.displayStatus === 'Congelada',
                        ) || m.memberships[0];
                      return (
                        <tr key={m.id}>
                          <td>
                            <div className="person">
                              <Avatar name={m.name} />
                              <div>
                                <strong>{m.name}</strong>
                                <small>
                                  {m.personUsername ? `@${m.personUsername} · ` : ''}
                                  {m.email || m.phone || 'Sin contacto'}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>
                            {m.accessCode ? <code>{m.accessCode}</code> : '—'}
                            {owner && m.personPublicId && (
                              <small style={{ display: 'block', marginTop: 2 }}>
                                <code>{m.personPublicId}</code>
                              </small>
                            )}
                          </td>
                          <td>
                            {s ? (
                              <>
                                <Badge tone={s.displayStatus === 'Activa' ? 'green' : 'amber'}>
                                  {s.displayStatus}
                                </Badge>
                                <small>{s.planName}</small>
                                {(m.totalDebtCents || 0) > 0 && (
                                  <Badge tone="red">Debe {money(m.totalDebtCents || 0)}</Badge>
                                )}
                              </>
                            ) : (
                              <Badge>Sin membresía</Badge>
                            )}
                          </td>
                          <td>
                            {s ? date(s.endsAt, 'dd MMM yyyy') : '—'}
                            {s?.status === 'FROZEN' && (
                              <small>
                                {Math.ceil(Number(s.remainingMs) / 86400000)} días conservados
                              </small>
                            )}
                          </td>
                          <td>{m.trainerId ? employee(m.trainerId) : 'Sin asignar'}</td>
                          <td>
                            <details className="row-menu">
                              <summary>
                                Gestionar <ChevronDown size={14} />
                              </summary>
                              <div>
                                {staff && (
                                  <>
                                    <button onClick={() => op.member(m)}>Editar datos</button>
                                    <button onClick={() => void showQr(m)}>
                                      Ver credencial QR
                                    </button>
                                    {!m.userId && (
                                      <button onClick={() => op.link(m)}>
                                        Vincular por ID Gymia
                                      </button>
                                    )}
                                    <button onClick={() => guardedSell('MEMBERSHIP', m.id)}>
                                      Vender / renovar membresía
                                    </button>
                                    {s && (s.debtCents || 0) > 0 && (
                                      <button onClick={() => guardedPayDebt(s, m.name)}>
                                        Cobrar abono ({money(s.debtCents || 0)})
                                      </button>
                                    )}
                                    <button onClick={() => op.assign(m)}>Asignar entrenador</button>
                                    {s?.status === 'ACTIVE' && (
                                      <button onClick={() => op.freeze(s)}>
                                        Congelar membresía
                                      </button>
                                    )}
                                    {s?.status === 'FROZEN' && (
                                      <button onClick={() => op.resume(s)}>
                                        Reactivar membresía
                                      </button>
                                    )}
                                    {s && s.status !== 'CANCELLED' && (
                                      <button onClick={() => op.cancelMembership(s)}>
                                        Cancelar membresía
                                      </button>
                                    )}
                                  </>
                                )}
                                <button onClick={() => op.appointment(m.id)}>Agendar sesión</button>
                                <button onClick={() => op.appointment(m.id, true)}>
                                  Registrar sesión de hoy
                                </button>
                              </div>
                            </details>
                          </td>
                        </tr>
                      );
                    })}
                  </Table>
                ) : (
                  <Empty />
                )}
              </section>
            </>
          )}
          {page === 'whatsapp' && staff && (
            <WhatsAppNoticesPanel
              w={w}
              owner={owner}
              busy={busy}
              onMarkSent={async (memberId, kind) => {
                await quick('member.whatsappSent', { memberId, kind });
              }}
              onSaveConfig={async (payload) => {
                await quick('whatsapp.config', payload);
              }}
            />
          )}
          {page === 'classes' && !client && (
            <GroupClassesPanel
              w={w}
              branchId={branch}
              staff={staff}
              busy={busy}
              onSaveClass={async (payload) => {
                await quick('class.save', payload);
              }}
              onCancelClass={async (id) => {
                await quick('class.cancel', { id });
              }}
              onBookMember={async (classId, memberId, overridePackage) => {
                await quick('class.book', { classId, memberId, overridePackage });
              }}
              onUnbookMember={async (classId, memberId) => {
                await quick('class.unbook', { classId, memberId });
              }}
              onToggleAttend={async (bookingId, attended) => {
                await quick('class.attend', { bookingId, attended });
              }}
            />
          )}
          {page === 'plans' && (
            <div className="plan-grid">
              {w.plans.map((p) => (
                <article
                  className={`panel plan-card ${p.personalTraining ? 'featured' : ''}`}
                  key={p.id}
                >
                  <div className="plan-icon">
                    <Dumbbell size={25} />
                  </div>
                  {p.personalTraining && <Badge tone="green">Con entrenamiento personal</Badge>}
                  <h2>{p.name}</h2>
                  <div className="plan-price">
                    {money(p.priceCents)}
                    <span>/ {p.days} días</span>
                  </div>
                  <ul>
                    <li>
                      <Check size={17} />
                      Acceso durante {p.days} días
                    </li>
                    <li>
                      <Check size={17} />
                      {p.allBranches
                        ? 'Todas las sucursales'
                        : `${p.branchIds.length} sucursal(es)`}
                    </li>
                    {p.personalTraining && (
                      <li>
                        <Check size={17} />
                        Una sesión personalizada por día
                      </li>
                    )}
                    {p.groupClasses && (
                      <li>
                        <Check size={17} />
                        Incluye acceso a clases grupales
                      </li>
                    )}
                    <li>
                      <Check size={17} />
                      Credencial QR
                    </li>
                  </ul>
                  <button className="button secondary wide" onClick={() => op.plan(p)}>
                    Editar membresía
                  </button>
                </article>
              ))}
              {!w.plans.length && <Empty text="Crea la primera membresía de tu gimnasio." />}
            </div>
          )}
          {page === 'products' && (
            <section className="panel">
              <div className="panel-heading">
                <h2>Catálogo de productos</h2>
                <Badge>{w.products.length} productos</Badge>
              </div>
              {w.products.length ? (
                <Table headers={['Producto', 'Precio', 'Disponible', 'Acciones']}>
                  {w.products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="person">
                          <span className="product-icon">
                            <Package size={20} />
                          </span>
                          <strong>{p.name}</strong>
                        </div>
                      </td>
                      <td>{money(p.priceCents)}</td>
                      <td>
                        <Badge tone={p.stock <= 5 ? 'amber' : 'green'}>{p.stock} unidades</Badge>
                      </td>
                      <td>
                        <button className="text-button" onClick={() => op.product(p)}>
                          Editar / ajustar
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty />
              )}
              <div className="panel-footer">
                Las devoluciones recuperadas reponen existencias. Los consumidos quedan registrados
                como merma.
              </div>
            </section>
          )}
          {page === 'sales' && (
            <section className="panel">
              <div className="panel-heading">
                <h2>Últimas ventas</h2>
                <span className="muted">Hasta 200 registros recientes</span>
              </div>
              {w.sales.length ? (
                <Table headers={['Concepto', 'Fecha', 'Pago', 'Total', 'Estado', 'Acciones']}>
                  {w.sales.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.label}</strong>
                        <small>
                          {s.quantity} unidad(es) {s.memberId ? `· ${memberName(s.memberId)}` : ''}
                        </small>
                      </td>
                      <td>{date(s.createdAt)}</td>
                      <td>
                        {s.method === 'CASH' ? 'Efectivo' : 'Transferencia'}
                        <small>{s.reference}</small>
                      </td>
                      <td className="numeric">{money(s.totalCents)}</td>
                      <td>
                        <Badge tone={s.cancelledAt ? 'red' : 'green'}>
                          {s.cancelledAt ? 'Cancelada' : 'Pagada'}
                        </Badge>
                        {s.cancelledAt && (
                          <small>
                            {s.cancelReason}
                            {s.productId && !s.restocked ? ' · Merma' : ''}
                          </small>
                        )}
                      </td>
                      <td>
                        {!s.cancelledAt && (
                          <div className="inline-actions" style={{ gap: 10 }}>
                            <button
                              className="text-button"
                              onClick={() =>
                                printThermalTicket({
                                  gymName: w.tenant.name,
                                  branchName: w.branches.find((b) => b.id === branch)?.name,
                                  folio: s.id.slice(-6).toUpperCase(),
                                  dateLabel: date(s.createdAt),
                                  customerName: s.memberId ? memberName(s.memberId) : undefined,
                                  methodLabel: s.method === 'CASH' ? 'Efectivo' : 'Transferencia',
                                  reference: s.reference,
                                  items: [
                                    {
                                      label: s.label,
                                      quantity: s.quantity,
                                      unitCents: s.unitCents,
                                      totalCents: s.totalCents,
                                    },
                                  ],
                                  totalCents: s.totalCents,
                                })
                              }
                            >
                              <Printer size={14} /> Ticket
                            </button>
                            <button className="text-button" onClick={() => op.cancelSale(s)}>
                              Cancelar y devolver
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty text="Abre un turno y registra tu primera venta." />
              )}
            </section>
          )}
          {page === 'cash' && (
            <>
              <div className="cash-banner">
                <div>
                  <span className="eyebrow">
                    SESIÓN ACTIVA · {user.name.toUpperCase()} ({roles[role].toUpperCase()})
                  </span>
                  <h2>{myShift ? 'Tu caja está abierta' : 'Abre tu turno para poder vender'}</h2>
                  <p>
                    {myShift
                      ? `Abierto por ${employee(myShift.userId)} (${employeeRole(myShift.userId)}) a las ${date(myShift.openedAt, 'HH:mm')}. Todas las ventas que registres quedarán en este turno.`
                      : `Cada empleado o dueño abre y cierra su propia caja con su sesión. No se pueden registrar ventas hasta abrir tu turno.`}
                  </p>
                </div>
                <div className="inline-actions">
                  {myShift ? (
                    <>
                      <button className="button secondary" onClick={op.withdraw}>
                        Retirar efectivo
                      </button>
                      <button className="button primary" onClick={op.shiftClose}>
                        Cerrar mi turno
                      </button>
                    </>
                  ) : (
                    <button className="button primary" onClick={op.shiftOpen}>
                      <Plus size={18} />
                      Abrir mi turno ({roles[role]})
                    </button>
                  )}
                </div>
              </div>
              {openShifts.length > 0 && (
                <div className="ios-open-shifts-strip">
                  <strong>Cajas abiertas en este momento:</strong>
                  {openShifts.map((s) => (
                    <span key={s.id} className="badge green">
                      {employee(s.userId)} ({employeeRole(s.userId)}) · desde{' '}
                      {date(s.openedAt, 'HH:mm')}
                    </span>
                  ))}
                </div>
              )}
              {myShift && (
                <div className="metric-grid three">
                  {[
                    ['Efectivo esperado', myShift.totals.expected],
                    ['Transferencias netas', myShift.totals.transfer],
                    ['Ingresos netos del turno', myShift.totals.net],
                  ].map(([label, value]) => (
                    <article className="metric" key={String(label)}>
                      <span>{label}</span>
                      <strong>{money(Number(value))}</strong>
                      <small>El fondo inicial no es un ingreso.</small>
                    </article>
                  ))}
                </div>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Turnos y cierre diario</h2>
                    <p>Turnos iniciados en la fecha seleccionada y turnos aún abiertos.</p>
                  </div>
                  <input
                    aria-label="Día del reporte"
                    type="date"
                    value={reportDay || w.reportDay}
                    onChange={(e) => setReportDay(e.target.value)}
                  />
                </div>
                {w.shifts.length ? (
                  <Table
                    headers={[
                      'Recepcionista',
                      'Turno',
                      'Fondo inicial',
                      'Efectivo neto',
                      'Transferencias',
                      'Total neto',
                      'Diferencia',
                    ]}
                  >
                    {w.shifts.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{employee(s.userId)}</strong>
                          <small>{w.branches.find((b) => b.id === s.branchId)?.name}</small>
                        </td>
                        <td>
                          {date(s.openedAt, 'HH:mm')} –{' '}
                          {s.closedAt ? date(s.closedAt, 'HH:mm') : 'Abierto'}
                        </td>
                        <td>{money(s.openingCents)}</td>
                        <td>{money(s.totals.cash)}</td>
                        <td>{money(s.totals.transfer)}</td>
                        <td>
                          <strong>{money(s.totals.net)}</strong>
                        </td>
                        <td>
                          {s.countedCents !== null && s.expectedCents !== null ? (
                            <Badge tone={s.countedCents === s.expectedCents ? 'green' : 'amber'}>
                              {money(s.countedCents - s.expectedCents)}
                            </Badge>
                          ) : (
                            'Por contar'
                          )}
                        </td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <Empty />
                )}
                <div className="panel-footer totals">
                  <span>
                    Efectivo neto <strong>{money(w.dailyTotals.cash)}</strong>
                  </span>
                  <span>
                    Transferencias <strong>{money(w.dailyTotals.transfer)}</strong>
                  </span>
                  <span>
                    Total del día <strong>{money(todayNet)}</strong>
                  </span>
                </div>
              </section>
              <p className="muted">
                El total diario usa la fecha de cada cobro y devolución. Cada fila muestra su turno
                completo, incluso si cruza medianoche. Son ingresos netos, no ganancias.
              </p>
            </>
          )}
          {page === 'access' && (
            <>
              <section className="panel access-panel">
                <div>
                  <span className="eyebrow">RECEPCIÓN ÁGIL</span>
                  <h2>QR, código corto o @usuario.</h2>
                  <p>
                    Escanea la credencial QR del socio o usa la pantalla Kiosco con bloqueo PIN para
                    que los socios registren su propia entrada.
                  </p>
                  <div className="segmented">
                    <button
                      className={scanDirection === 'enter' ? 'selected' : ''}
                      onClick={() => setScanDirection('enter')}
                    >
                      <ArrowDownLeft size={17} />
                      Entrada
                    </button>
                    <button
                      className={scanDirection === 'exit' ? 'selected' : ''}
                      onClick={() => setScanDirection('exit')}
                    >
                      <ArrowUpRight size={17} />
                      Salida
                    </button>
                  </div>
                  <div className="inline-actions">
                    <button className="button primary" onClick={() => setCamera(!camera)}>
                      <QrCode size={18} />
                      {camera ? 'Cerrar cámara' : 'Abrir cámara QR'}
                    </button>
                    <Link className="button secondary" href="/kiosco">
                      <Keyboard size={18} />
                      Abrir Kiosco (PIN)
                    </Link>
                  </div>
                </div>
                <div className="manual-access">
                  <form
                    className="kiosk-inline-form"
                    style={{ borderBottom: 0, marginBottom: 0, paddingBottom: 0 }}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!quickCode.trim()) return;
                      try {
                        const res = await run('visit.kiosk', {
                          code: quickCode.trim(),
                          branchId: branch,
                          mode: 'AUTO',
                        });
                        if (res) setQuickKioskResult(res);
                        setQuickCode('');
                      } catch (err) {
                        setToast(err instanceof Error ? err.message : 'Error al validar código.');
                      }
                    }}
                  >
                    <label>
                      Registro rápido por @usuario o código corto (Enter)
                      <input
                        value={quickCode}
                        onChange={(e) => setQuickCode(e.target.value)}
                        placeholder="@usuario o código corto (ej. 1001)"
                      />
                    </label>
                    <button className="button primary" disabled={busy || !quickCode.trim()}>
                      Validar entrada / salida
                    </button>
                  </form>
                  {quickKioskResult && (
                    <div
                      className={`kiosk-inline-alert ${
                        quickKioskResult.outcome === 'ENTER_WARNING'
                          ? 'warn'
                          : quickKioskResult.ok
                            ? 'ok'
                            : 'deny'
                      }`}
                      role="status"
                    >
                      <strong>{quickKioskResult.title}</strong>
                      <span>{quickKioskResult.message}</span>
                    </div>
                  )}
                  <small>
                    Detecta entrada y salida automáticamente. La salida siempre se permite aunque la
                    membresía haya vencido.
                  </small>
                </div>
              </section>
              {camera && (
                <section className="panel">
                  <QrScanner onScan={(text) => void scan(text)} />
                </section>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <h2>Registro de accesos</h2>
                  <button className="text-button" onClick={op.closeVisits}>
                    Cerrar accesos pendientes
                  </button>
                </div>
                {w.visits.filter((v) => v.branchId === branch).length ? (
                  <Table headers={['Cliente', 'Entrada', 'Salida', 'Registro']}>
                    {w.visits
                      .filter((v) => v.branchId === branch)
                      .map((v) => (
                        <tr key={v.id}>
                          <td>{memberName(v.memberId)}</td>
                          <td>{date(v.enteredAt)}</td>
                          <td>{v.exitedAt ? date(v.exitedAt) : 'Dentro'}</td>
                          <td>
                            <Badge tone={v.automaticExit ? 'amber' : 'neutral'}>
                              {v.automaticExit ? 'Salida estimada' : 'Registro manual / QR'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                  </Table>
                ) : (
                  <Empty />
                )}
              </section>
            </>
          )}
          {page === 'training' && (
            <>
              <div className="info-banner">
                <Dumbbell size={22} />
                <p>
                  Una sesión por día. Reservas de 60 minutos; puedes agendar fechas futuras mientras
                  la membresía siga vigente ese día.
                </p>
                {!client && (
                  <button
                    className="button secondary"
                    onClick={() => op.appointment(undefined, true)}
                  >
                    Registrar sin cita
                  </button>
                )}
              </div>
              {client && (
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Horarios de entrenadores</h2>
                      <p>Base visible para elegir una hora antes de reservar.</p>
                    </div>
                    <Badge>{trainerAccesses.length} activos</Badge>
                  </div>
                  {trainerAccesses.length ? (
                    trainerAccesses.map((a) => (
                      <div className="list-row" key={a.id}>
                        <div>
                          <strong>{a.user.name}</strong>
                          <p>
                            {w.branches
                              .map((b) => {
                                const openDays = w.schedules.filter(
                                  (s) => s.branchId === b.id && !s.closed,
                                );
                                if (!openDays.length) return `${b.name}: cerrado`;
                                return `${b.name}: ${openDays
                                  .map((s) => `${days[s.weekday]} ${s.opens}-${s.closes}`)
                                  .join(', ')}`;
                              })
                              .join(' · ')}
                          </p>
                        </div>
                        <Badge>Horario base</Badge>
                      </div>
                    ))
                  ) : (
                    <Empty text="Todavía no hay entrenadores activos." />
                  )}
                </section>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <h2>Agenda y sesiones</h2>
                  <Badge>
                    {w.appointments.filter((a) => a.status === 'BOOKED').length} reservadas
                  </Badge>
                </div>
                {w.appointments.length ? (
                  <Table
                    headers={['Cliente', 'Entrenador', 'Fecha', 'Estado', 'Evaluación', 'Acciones']}
                  >
                    {w.appointments.map((a) => (
                      <tr key={a.id}>
                        <td>{memberName(a.memberId)}</td>
                        <td>{employee(a.trainerId)}</td>
                        <td>{date(a.startsAt)}</td>
                        <td>
                          <Badge
                            tone={
                              a.status === 'COMPLETED'
                                ? 'green'
                                : a.status === 'CANCELLED'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {
                              {
                                BOOKED: 'Reservada',
                                COMPLETED: 'Realizada',
                                CANCELLED: 'Cancelada',
                              }[a.status]
                            }
                          </Badge>
                        </td>
                        <td>
                          {a.rating ? (
                            <>
                              <span className="stars">{'★'.repeat(a.rating)}</span>
                              <small>{a.comment}</small>
                            </>
                          ) : (
                            'Sin evaluación'
                          )}
                        </td>
                        <td>
                          <div className="inline-actions">
                            {a.status === 'BOOKED' && (
                              <>
                                {!client && (
                                  <button
                                    className="text-button"
                                    disabled={busy}
                                    onClick={() => void quick('appointment.complete', { id: a.id })}
                                  >
                                    Realizada
                                  </button>
                                )}
                                <button
                                  className="text-button"
                                  disabled={busy}
                                  onClick={() => void quick('appointment.cancel', { id: a.id })}
                                >
                                  Cancelar cita
                                </button>
                              </>
                            )}
                            {client && a.status === 'COMPLETED' && (
                              <button className="text-button" onClick={() => op.rate(a.id)}>
                                Calificar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <Empty text="Las reservas y sesiones realizadas aparecerán aquí." />
                )}
              </section>
            </>
          )}
          {page === 'team' && (
            <>
              <div className="info-banner">
                <Clock3 size={23} />
                <div>
                  <strong>{clocked ? 'Tu entrada está registrada' : 'Registra tu jornada'}</strong>
                  <p>La asistencia laboral se guarda separada de los accesos de clientes.</p>
                </div>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void quick('staff.clock', { direction: clocked ? 'OUT' : 'IN' })}
                >
                  {clocked ? 'Registrar salida' : 'Registrar entrada'}
                </button>
              </div>
              {owner && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Mi equipo</h2>
                  </div>
                  <Table headers={['Nombre', 'ID Gymia', 'Rol', 'Estado', 'Acciones']}>
                    {w.accesses
                      .filter((a) => a.role !== 'CLIENT')
                      .map((a) => (
                        <tr key={a.id}>
                          <td>{a.user.name}</td>
                          <td>
                            <code>{a.user.publicId}</code>
                          </td>
                          <td>{roles[a.role]}</td>
                          <td>
                            <Badge tone={a.active ? 'green' : 'red'}>
                              {a.active ? 'Activo' : 'Desactivado'}
                            </Badge>
                          </td>
                          <td>
                            {a.role !== 'OWNER' && (
                              <button
                                className="text-button"
                                disabled={busy}
                                onClick={() =>
                                  void quick('staff.toggle', { id: a.id, active: !a.active })
                                }
                              >
                                {a.active ? 'Desactivar' : 'Activar'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </Table>
                </section>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <h2>Asistencia laboral</h2>
                </div>
                {w.attendance.length ? (
                  <Table headers={['Empleado', 'Entrada', 'Salida']}>
                    {w.attendance.map((a) => (
                      <tr key={a.id}>
                        <td>{employee(a.userId)}</td>
                        <td>{date(a.enteredAt)}</td>
                        <td>{a.exitedAt ? date(a.exitedAt) : 'Jornada abierta'}</td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <Empty />
                )}
              </section>
            </>
          )}
          {page === 'schedule' && (
            <>
              <div className="status-strip">
                <span>
                  <span className={`status-dot ${currentSchedule.open ? 'on' : ''}`} />
                  {currentSchedule.open ? 'Abierto ahora' : 'Cerrado ahora'}{' '}
                  <span className="muted">{currentSchedule.label}</span>
                </span>
                <span className="muted">{w.tenant.timezone}</span>
              </div>
              <div className="overview-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Semana habitual</h2>
                  </div>
                  {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                    const s = w.schedules.find((s) => s.branchId === branch && s.weekday === day);
                    return (
                      <div className="list-row" key={day}>
                        <strong>{days[day]}</strong>
                        <span>{!s || s.closed ? 'Cerrado' : `${s.opens} — ${s.closes}`}</span>
                        {owner && (
                          <button className="text-button" onClick={() => op.schedule(day)}>
                            Editar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Días especiales</h2>
                  </div>
                  {w.exceptions.filter((e) => e.branchId === branch).length ? (
                    w.exceptions
                      .filter((e) => e.branchId === branch)
                      .map((e) => (
                        <div className="list-row" key={e.id}>
                          <div>
                            <strong>{e.date}</strong>
                            <p>{e.reason}</p>
                          </div>
                          <Badge tone="amber">
                            {e.closed ? 'Cerrado' : `${e.opens} – ${e.closes}`}
                          </Badge>
                        </div>
                      ))
                  ) : (
                    <Empty text="Sin excepciones de horario registradas." />
                  )}
                </section>
              </div>
            </>
          )}
          {page === 'settings' && owner && (
            <div className="settings-page">
              <section className="panel settings-panel settings-billing">
                <div className="panel-heading settings-section-heading">
                  <div className="settings-heading-copy">
                    <span className="settings-kicker">Suscripción Gymia</span>
                    <h2>Un plan que crece contigo</h2>
                    <p>Administra tu plan, sucursales y personalización desde un solo lugar.</p>
                  </div>
                  <div className="settings-current-plan">
                    <span>Plan actual</span>
                    <Badge>{saasPlans[saasPlanKey(w.tenant.saasPlan)].name}</Badge>
                  </div>
                </div>
                <div className="settings-billing-notes">
                  <div className="settings-note">
                    <CreditCard size={19} aria-hidden="true" />
                    <div>
                      <strong>Cobro mensual seguro</strong>
                      <p>
                        Mercado Pago gestiona el pago recurrente. Gymia activa el plan cuando
                        confirma el primer pago.
                      </p>
                    </div>
                  </div>
                  <div className="settings-note settings-note-muted">
                    <Activity size={19} aria-hidden="true" />
                    <div>
                      <strong>Información de ocupación</strong>
                      <p>
                        El historial muestra entradas registradas. Las alertas de gimnasio vacío o
                        saturado y el pronóstico de horas pico aún no están disponibles.
                      </p>
                    </div>
                  </div>
                </div>
                {w.saasSubscriptions[0]?.status === 'ACTIVE' && (
                  <p className="settings-plan-change-note">
                    Si cambias de plan, se cancela la renovación actual. El nuevo plan comienza al
                    confirmar el pago y el periodo ya pagado conserva su vigencia.
                  </p>
                )}
                <div className="billing-cycle-toggle" role="group" aria-label="Periodicidad de cobro">
                  <button
                    type="button"
                    className={saasBillingInterval === 'MONTHLY' ? 'active' : ''}
                    onClick={() => setSaasBillingInterval('MONTHLY')}
                  >
                    Mensual
                  </button>
                  <button
                    type="button"
                    className={saasBillingInterval === 'ANNUAL' ? 'active' : ''}
                    onClick={() => setSaasBillingInterval('ANNUAL')}
                  >
                    Anual <span className="billing-save-pill">1 mes gratis</span>
                  </button>
                </div>
                <div className="saas-plan-grid settings-plans">
                  {(
                    Object.entries(saasPlans) as [
                      keyof typeof saasPlans,
                      (typeof saasPlans)[keyof typeof saasPlans],
                    ][]
                  ).map(([key, plan]) => {
                    const shownCents = planPriceCents(key, saasBillingInterval);
                    const isSamePlanAndCycle =
                      w.tenant.saasPlan === key &&
                      (key === 'FREE' ||
                        (w.saasSubscriptions[0]?.billingInterval || 'MONTHLY') ===
                          saasBillingInterval);
                    return (
                    <article
                      className={`settings-plan-card ${w.tenant.saasPlan === key ? 'current' : ''}`}
                      key={key}
                    >
                      <div className="settings-plan-card-heading">
                        <span className="settings-plan-name">{plan.name}</span>
                        {w.tenant.saasPlan === key && (
                          <span className="settings-plan-tag">Activo</span>
                        )}
                      </div>
                      <div className="settings-plan-price">
                        <strong>
                          {shownCents ? `$${(shownCents / 100).toLocaleString('es-MX')}` : 'Gratis'}
                        </strong>
                        {shownCents > 0 && (
                          <span>
                            MXN / {saasBillingInterval === 'ANNUAL' ? 'año (1 mes gratis)' : 'mes'}
                          </span>
                        )}
                      </div>
                      <div className="settings-plan-branches">
                        <strong>{plan.maxBranches}</strong>
                        <span>{plan.maxBranches === 1 ? 'sucursal' : 'sucursales'}</span>
                      </div>
                      <p className="settings-plan-features">
                        {key === 'FREE'
                          ? 'Hasta 20 clientes, 5 productos y 3 empleados. Ideal para probar GymIA.'
                          : plan.paidFeatures
                            ? 'Clientes, productos y empleados ilimitados. Incluye WhatsApp, clases grupales, adeudos y reportes.'
                            : `Hasta ${plan.maxMembers} clientes, productos ilimitados y hasta 3 empleados.`}
                      </p>
                      <button
                        className={`button ${isSamePlanAndCycle ? 'secondary' : 'primary'} wide settings-plan-button`}
                        disabled={
                          busy ||
                          isSamePlanAndCycle ||
                          (key === 'FREE' &&
                            w.tenant.saasPlan !== 'FREE' &&
                            w.saasSubscriptions[0]?.status === 'CANCELLED') ||
                          (key !== 'FREE' &&
                            ['PENDING', 'PAST_DUE'].includes(w.saasSubscriptions[0]?.status || ''))
                        }
                        onClick={() =>
                          key === 'FREE' && w.tenant.saasPlan !== 'FREE'
                            ? void cancelPlan(w.tenant.id)
                            : key === 'FREE'
                              ? void quick('tenant.plan', { saasPlan: key })
                              : requestPlanCheckout(key, w.tenant.id, saasBillingInterval)
                        }
                      >
                        {isSamePlanAndCycle
                          ? 'Plan actual'
                          : key === 'FREE'
                            ? w.saasSubscriptions[0]?.status === 'CANCELLED'
                              ? 'Renovación cancelada'
                              : 'Cancelar renovación'
                            : w.saasSubscriptions[0]?.status === 'ACTIVE'
                              ? `Cambiar a ${plan.name} (${saasBillingInterval === 'ANNUAL' ? 'Anual' : 'Mensual'})`
                              : 'Elegir plan'}
                      </button>
                    </article>
                    );
                  })}
                </div>
                {['PENDING', 'PAST_DUE'].includes(w.saasSubscriptions[0]?.status || '') && (
                  <div className="settings-payment-state">
                    <div className="settings-payment-copy">
                      <strong>
                        {w.saasSubscriptions[0]?.status === 'PENDING'
                          ? 'Pago pendiente de confirmación'
                          : 'No se pudo confirmar el pago'}
                      </strong>
                      <p>
                        El plan se activa cuando Mercado Pago confirma el pago. La transferencia
                        puede quedar pendiente mientras se acredita.
                      </p>
                    </div>
                    {w.saasSubscriptions[0].checkoutUrl && (
                      <button
                        className="button secondary"
                        onClick={() =>
                          requestPlanCheckout(
                            w.saasSubscriptions[0].plan as Exclude<keyof typeof saasPlans, 'FREE'>,
                            w.tenant.id,
                          )
                        }
                      >
                        Continuar pago
                      </button>
                    )}
                    <button className="text-button" onClick={() => void cancelPlan(w.tenant.id)}>
                      Cancelar pago pendiente
                    </button>
                  </div>
                )}
                {w.tenant.subscriptionExpiresAt && w.tenant.saasPlan !== 'FREE' && (
                  <p className="settings-expiration-note">
                    Próxima fecha de cobro: {date(w.tenant.subscriptionExpiresAt, 'dd MMM yyyy')}.
                  </p>
                )}
                <div className="settings-quote">
                  <div>
                    <strong>¿Necesitas más capacidad?</strong>
                    <span>
                      Cuéntanos cuántas sucursales necesitas y armamos un plan a tu medida.
                    </span>
                  </div>
                  <a
                    className="button secondary"
                    href={`mailto:bytecservissoluciones@gmail.com?subject=${encodeURIComponent('Cotización Gymia para más de 10 sucursales')}`}
                  >
                    Solicitar cotización <ArrowRight size={16} />
                  </a>
                </div>
              </section>
              <div className="settings-grid">
                <section className="panel settings-panel">
                  <div className="panel-heading settings-section-heading">
                    <div className="settings-heading-copy">
                      <span className="settings-kicker">Marca del gimnasio</span>
                      <h2>Identidad y apariencia</h2>
                      <p>Actualiza el nombre, color, logo y capacidad de tu espacio.</p>
                    </div>
                    <button className="button secondary" onClick={op.settings}>
                      Personalizar
                    </button>
                  </div>
                  <div className="settings-preview">
                    <div className="color-swatch" style={{ background: w.tenant.color }} />
                    <div className="settings-gym-preview-copy">
                      <strong>{w.tenant.name}</strong>
                      <span>
                        {w.tenant.timezone} · Capacidad: {w.tenant.capacity} personas
                      </span>
                      <span className="settings-public-id">ID Gymia: {w.tenant.publicId}</span>
                    </div>
                  </div>
                  <div className="settings-logo-upload">
                    <LogoUpload tenantId={w.tenant.id} logoUrl={w.tenant.logoUrl} onSaved={load} />
                  </div>
                </section>
                <section className="panel settings-panel">
                  <div className="panel-heading settings-section-heading">
                    <div className="settings-heading-copy">
                      <span className="settings-kicker">Operación</span>
                      <h2>Sucursales</h2>
                      <p>
                        {w.branches.length} de {tenantPlan.maxBranches} sucursales utilizadas en el
                        plan actual.
                      </p>
                    </div>
                    <button
                      className="button secondary"
                      disabled={w.branches.length >= tenantPlan.maxBranches}
                      onClick={op.branch}
                    >
                      <Plus size={17} />
                      {w.branches.length >= tenantPlan.maxBranches ? 'Límite del plan' : 'Agregar'}
                    </button>
                  </div>
                  <div className="settings-branch-list">
                    {w.branches.map((b) => (
                      <div className="settings-branch-row" key={b.id}>
                        <div className="settings-branch-mark">
                          <Activity size={17} />
                        </div>
                        <strong>{b.name}</strong>
                        <code>{b.publicId}</code>
                        <Badge>Activa</Badge>
                      </div>
                    ))}
                    {!w.branches.length && <Empty text="Todavía no agregas sucursales." />}
                  </div>
                </section>
                <section className="panel settings-panel settings-panel-wide">
                  <div className="panel-heading settings-section-heading">
                    <div className="settings-heading-copy">
                      <span className="settings-kicker">Seguridad</span>
                      <h2>Historial de cambios</h2>
                      <p>Consulta las últimas acciones realizadas en este gimnasio.</p>
                    </div>
                    <span className="settings-history-count">Últimos 100 movimientos</span>
                  </div>
                  <Table headers={['Fecha', 'Responsable', 'Operación', 'Referencia']}>
                    {w.logs.map((l) => (
                      <tr key={l.id}>
                        <td>{date(l.createdAt)}</td>
                        <td>{employee(l.actorId)}</td>
                        <td>{l.action}</td>
                        <td>
                          <code>{l.entityId.slice(-8)}</code>
                        </td>
                      </tr>
                    ))}
                  </Table>
                </section>
              </div>
            </div>
          )}
          </div>
          <footer className="workspace-footer">
            <span>
              gymia. <span>Tu gimnasio, en orden.</span>
            </span>
            <span>
              {roles[role]} · {w.tenant.name} · ID {w.tenant.publicId}
            </span>
          </footer>
        </main>
      </div>

      {/* Floating Mobile Liquid Glass Dock (iOS 27 style) */}
      <nav className="ios-floating-dock" aria-label="Menú inferior del gimnasio">
        {spaces.map((sp) => {
          const Icon = sp.icon;
          const isActive = activeSpaceId === sp.id;
          return (
            <button
              key={sp.id}
              type="button"
              className={isActive ? 'active' : ''}
              onClick={() => go(sp.defaultPage)}
            >
              <Icon size={20} />
              <span>{sp.label}</span>
            </button>
          );
        })}
      </nav>
      {op.dialog && <OperationDialog spec={op.dialog} onClose={() => op.setDialog(null)} />}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          <span>{toast}</span>
          <button className="icon-button" aria-label="Cerrar aviso" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {qr && (
        <dialog ref={qrDialog} className="dialog qr-dialog" onCancel={() => setQr(null)}>
          <div className="dialog-head">
            <h2>Credencial de acceso</h2>
            <button className="icon-button" onClick={() => setQr(null)} aria-label="Cerrar">
              <X />
            </button>
          </div>
          <div className="credential">
            <span className="eyebrow">{w.tenant.name}</span>
            <img src={qr.url} alt={`QR de acceso de ${qr.member.name}`} width={260} height={260} />
            <h2>{qr.member.name}</h2>
            {qr.member.accessCode && (
              <p>
                Código corto para teclado: <strong>{qr.member.accessCode}</strong>
              </p>
            )}
            <p>Presenta tu QR o ingresa tu código corto al entrar y al salir.</p>
          </div>
          <div className="inline-actions">
            <a className="button primary" href={qr.url} download={`credencial-${qr.member.id}.png`}>
              Descargar QR
            </a>
            <a
              className="button secondary"
              href={`mailto:${qr.member.email || ''}?subject=${encodeURIComponent('Tu credencial de ' + w.tenant.name)}&body=${encodeURIComponent('Abre tu credencial QR: ' + window.location.origin + '/credencial#' + qr.member.qrToken)}`}
            >
              Correo
            </a>
            <a
              className="button secondary"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/${(qr.member.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent('Tu credencial de ' + w.tenant.name + ': ' + window.location.origin + '/credencial#' + qr.member.qrToken)}`}
            >
              WhatsApp
            </a>
          </div>
          <p className="muted">
            Los botones abren tu correo o WhatsApp; el envío lo confirmas tú. Para compartir fuera
            de esta Mac se requiere publicar con HTTPS.
          </p>
        </dialog>
      )}
      <PosCartDialog
        open={posCartOpen}
        w={w}
        branchName={w.branches.find((b) => b.id === branch)?.name}
        busy={busy}
        onClose={() => setPosCartOpen(false)}
        onCheckout={async (payload) => {
          try {
            const res = (await run('sale.cart', {
              ...payload,
              idempotencyKey: crypto.randomUUID(),
            })) as { ticketCode: string; totalCents: number };
            setToast(`Venta registrada (${res.ticketCode}).`);
            return res;
          } catch (e) {
            setToast(e instanceof Error ? e.message : 'No se pudo completar el cobro.');
            return null;
          }
        }}
      />
      <ExcelImportDialog
        open={excelImportOpen}
        tenantId={w.tenant.id}
        onClose={() => setExcelImportOpen(false)}
        onImported={load}
      />
      {legalCheckout && (
        <LegalCheckoutDialog
          open
          flow="GYM_SAAS"
          planName={saasPlans[legalCheckout.plan].name}
          price={(planPriceCents(legalCheckout.plan, legalCheckout.billingInterval) / 100).toFixed(0)}
          billingInterval={legalCheckout.billingInterval}
          released={legalCheckoutReady}
          busy={busy}
          onClose={() => setLegalCheckout(null)}
          onConfirm={(acceptance) => void confirmLegalCheckout(acceptance)}
        />
      )}
    </div>
  );
}
