'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, MessageCircle, Settings2, Sparkles } from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';
import { membershipDaysLeft } from '@/lib/access-codes';

type NoticeCategory = 'expiring' | 'expired' | 'debt' | 'welcome';

function cleanWhatsappPhone(raw: string | null | undefined) {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  return digits;
}

function interpolateTemplate(
  template: string,
  vars: {
    nombre: string;
    gym: string;
    dias: string;
    vence: string;
    codigo: string;
    usuario: string;
    adeudo: string;
  },
) {
  return template
    .replace(/\{nombre\}/gi, vars.nombre)
    .replace(/\{gym\}/gi, vars.gym)
    .replace(/\{dias\}/gi, vars.dias)
    .replace(/\{vence\}/gi, vars.vence)
    .replace(/\{codigo\}/gi, vars.codigo)
    .replace(/\{usuario\}/gi, vars.usuario)
    .replace(/\{adeudo\}/gi, vars.adeudo);
}

export function WhatsAppNoticesPanel({
  w,
  owner,
  busy,
  onMarkSent,
  onSaveConfig,
}: {
  w: WorkspaceData;
  owner: boolean;
  busy: boolean;
  onMarkSent: (memberId: string, kind: string) => Promise<void>;
  onSaveConfig: (payload: {
    whatsappMode: 'FREE_LINK' | 'API';
    whatsappApiProvider: string;
    whatsappApiUrl: string;
    whatsappApiToken?: string;
    whatsappTemplateExpiring: string;
    whatsappTemplateExpired: string;
    whatsappTemplateWelcome: string;
    whatsappTemplateDebt: string;
  }) => Promise<void>;
}) {
  const [category, setCategory] = useState<NoticeCategory>('expiring');
  const [showConfig, setShowConfig] = useState(false);

  const [mode, setMode] = useState<'FREE_LINK' | 'API'>(
    w.tenant.whatsappMode === 'API' ? 'API' : 'FREE_LINK',
  );
  const [provider, setProvider] = useState(w.tenant.whatsappApiProvider || 'Evolution API / Meta Cloud');
  const [apiUrl, setApiUrl] = useState(w.tenant.whatsappApiUrl || '');
  const [apiToken, setApiToken] = useState('');
  const [tplExpiring, setTplExpiring] = useState(w.tenant.whatsappTemplateExpiring);
  const [tplExpired, setTplExpired] = useState(w.tenant.whatsappTemplateExpired);
  const [tplWelcome, setTplWelcome] = useState(w.tenant.whatsappTemplateWelcome);
  const [tplDebt, setTplDebt] = useState(w.tenant.whatsappTemplateDebt);

  const buckets = useMemo(() => {
    const now = new Date();
    const expiring: { member: WorkspaceData['members'][number]; daysLeft: number; endsAt: Date }[] = [];
    const expired: { member: WorkspaceData['members'][number]; endsAt: Date }[] = [];
    const debt: { member: WorkspaceData['members'][number]; debtCents: number }[] = [];
    const welcome: { member: WorkspaceData['members'][number] }[] = [];

    for (const m of w.members) {
      const active = m.memberships.find((s) => s.displayStatus === 'Activa');
      const latest = m.memberships[0];
      if (active) {
        const dLeft = membershipDaysLeft(new Date(active.endsAt), now);
        if (dLeft >= 0 && dLeft <= 5) {
          expiring.push({ member: m, daysLeft: dLeft, endsAt: new Date(active.endsAt) });
        }
      } else if (latest && latest.displayStatus === 'Vencida') {
        expired.push({ member: m, endsAt: new Date(latest.endsAt) });
      }
      if ((m.totalDebtCents || 0) > 0) {
        debt.push({ member: m, debtCents: m.totalDebtCents || 0 });
      }
      if (now.getTime() - new Date(m.createdAt).getTime() <= 14 * 86_400_000) {
        welcome.push({ member: m });
      }
    }
    return { expiring, expired, debt, welcome };
  }, [w.members]);

  const sendFreeWhatsApp = async (
    member: WorkspaceData['members'][number],
    kind: NoticeCategory,
    extra: { daysLeft?: number; endsAt?: Date; debtCents?: number } = {},
  ) => {
    const phone = cleanWhatsappPhone(member.phone);
    if (!phone) return;
    const template =
      kind === 'expiring'
        ? w.tenant.whatsappTemplateExpiring
        : kind === 'expired'
          ? w.tenant.whatsappTemplateExpired
          : kind === 'debt'
            ? w.tenant.whatsappTemplateDebt
            : w.tenant.whatsappTemplateWelcome;
    const text = interpolateTemplate(template, {
      nombre: member.name.split(' ')[0] || member.name,
      gym: w.tenant.name,
      dias: String(extra.daysLeft ?? 0),
      vence: extra.endsAt ? extra.endsAt.toLocaleDateString('es-MX') : '',
      codigo: member.accessCode || 'tu código',
      usuario: member.personUsername || 'tu_usuario',
      adeudo: `$${((extra.debtCents || 0) / 100).toFixed(0)} MXN`,
    });
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    await onMarkSent(member.id, kind.toUpperCase());
  };

  const currentList =
    category === 'expiring'
      ? buckets.expiring.map((x) => ({
          member: x.member,
          badge: x.daysLeft === 0 ? 'Vence hoy' : `Vence en ${x.daysLeft} día(s)`,
          tone: 'amber' as const,
          meta: `Vencimiento: ${x.endsAt.toLocaleDateString('es-MX')}`,
          extra: { daysLeft: x.daysLeft, endsAt: x.endsAt },
        }))
      : category === 'expired'
        ? buckets.expired.map((x) => ({
            member: x.member,
            badge: 'Vencida',
            tone: 'red' as const,
            meta: `Venció el ${x.endsAt.toLocaleDateString('es-MX')}`,
            extra: { endsAt: x.endsAt },
          }))
        : category === 'debt'
          ? buckets.debt.map((x) => ({
              member: x.member,
              badge: `Debe $${(x.debtCents / 100).toFixed(0)} MXN`,
              tone: 'red' as const,
              meta: 'Saldo pendiente en membresía',
              extra: { debtCents: x.debtCents },
            }))
          : buckets.welcome.map((x) => ({
              member: x.member,
              badge: 'Nuevo socio',
              tone: 'green' as const,
              meta: x.member.accessCode ? `Código: ${x.member.accessCode}` : 'Recién registrado',
              extra: {},
            }));

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">AVISOS POR WHATSAPP · 100% GRATIS EN 1 CLIC</span>
            <h2>Recordatorios rápidos a tus clientes</h2>
            <p className="muted">
              Envía mensajes personalizados sin pagar API por mensaje usando WhatsApp Web o tu
              celular. Cuando conectes una API económica en el futuro, podrás automatizarlo desde
              Configuración.
            </p>
          </div>
          {owner && (
            <button
              type="button"
              className="button secondary small"
              onClick={() => setShowConfig((v) => !v)}
            >
              <Settings2 size={15} /> {showConfig ? 'Ver lista de envíos' : 'Plantillas y API futura'}
            </button>
          )}
        </div>

        <div className="whatsapp-mode-banner">
          <span className="badge green">
            <MessageCircle size={13} />{' '}
            {w.tenant.whatsappMode === 'API'
              ? 'Modo API guardado (envío manual gratis activo hasta conectar webhook)'
              : 'Modo Gratis activo · Envío directo por WhatsApp (0 costo)'}
          </span>
          <small className="muted">
            Detectamos {buckets.expiring.length} por vencer · {buckets.expired.length} vencidos ·{' '}
            {buckets.debt.length} con adeudo
          </small>
        </div>

        {showConfig && owner ? (
          <form
            className="stack"
            style={{ marginTop: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              void onSaveConfig({
                whatsappMode: mode,
                whatsappApiProvider: provider,
                whatsappApiUrl: apiUrl,
                ...(apiToken.trim() ? { whatsappApiToken: apiToken.trim() } : {}),
                whatsappTemplateExpiring: tplExpiring,
                whatsappTemplateExpired: tplExpired,
                whatsappTemplateWelcome: tplWelcome,
                whatsappTemplateDebt: tplDebt,
              }).then(() => setShowConfig(false));
            }}
          >
            <div className="field-grid">
              <label className="field">
                Modo de envío
                <select value={mode} onChange={(e) => setMode(e.target.value as 'FREE_LINK' | 'API')}>
                  <option value="FREE_LINK">Gratis · 1 clic por WhatsApp Web / App (Activo hoy)</option>
                  <option value="API">API automática (Guardar credenciales para futuro)</option>
                </select>
              </label>
              <label className="field">
                Proveedor de API futuro (opcional)
                <input
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  placeholder="Ej. Evolution API, Meta Cloud API, Twilio…"
                />
              </label>
            </div>

            {mode === 'API' && (
              <div className="field-grid">
                <label className="field">
                  URL del Endpoint / Instancia API
                  <input
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://tu-api-whatsapp.com/message/sendText"
                  />
                </label>
                <label className="field">
                  Token / API Key (se guarda cifrado en tu gym)
                  <input
                    type="password"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    placeholder={
                      w.tenant.whatsappApiToken
                        ? '•••••••• (guardado · escribe solo si quieres cambiarlo)'
                        : 'Pega tu token cuando contrates tu API'
                    }
                  />
                </label>
              </div>
            )}

            <p className="muted" style={{ fontSize: 13 }}>
              <Sparkles size={14} style={{ verticalAlign: 'text-bottom' }} /> Variables disponibles en
              plantillas: <code>{'{nombre}'}</code>, <code>{'{gym}'}</code>, <code>{'{dias}'}</code>,{' '}
              <code>{'{vence}'}</code>, <code>{'{codigo}'}</code>, <code>{'{usuario}'}</code>,{' '}
              <code>{'{adeudo}'}</code>.
            </p>

            <div className="field-grid">
              <label className="field">
                Plantilla · Por vencer (≤ 5 días)
                <textarea rows={2} value={tplExpiring} onChange={(e) => setTplExpiring(e.target.value)} required />
              </label>
              <label className="field">
                Plantilla · Membresía vencida
                <textarea rows={2} value={tplExpired} onChange={(e) => setTplExpired(e.target.value)} required />
              </label>
              <label className="field">
                Plantilla · Adeudo / saldo pendiente
                <textarea rows={2} value={tplDebt} onChange={(e) => setTplDebt(e.target.value)} required />
              </label>
              <label className="field">
                Plantilla · Bienvenida
                <textarea rows={2} value={tplWelcome} onChange={(e) => setTplWelcome(e.target.value)} required />
              </label>
            </div>

            <div className="inline-actions">
              <button type="submit" className="button primary" disabled={busy}>
                Guardar plantillas y configuración
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowConfig(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="ios-segmented-bar" style={{ marginTop: 14, width: 'fit-content' }}>
              <button
                type="button"
                className={category === 'expiring' ? 'active' : ''}
                onClick={() => setCategory('expiring')}
              >
                Por vencer ({buckets.expiring.length})
              </button>
              <button
                type="button"
                className={category === 'expired' ? 'active' : ''}
                onClick={() => setCategory('expired')}
              >
                Vencidos ({buckets.expired.length})
              </button>
              <button
                type="button"
                className={category === 'debt' ? 'active' : ''}
                onClick={() => setCategory('debt')}
              >
                Con adeudo ({buckets.debt.length})
              </button>
              <button
                type="button"
                className={category === 'welcome' ? 'active' : ''}
                onClick={() => setCategory('welcome')}
              >
                Bienvenida ({buckets.welcome.length})
              </button>
            </div>

            <div className="whatsapp-list" style={{ marginTop: 14 }}>
              {currentList.length ? (
                currentList.map(({ member, badge, tone, meta, extra }) => {
                  const hasPhone = Boolean(cleanWhatsappPhone(member.phone));
                  const sentRecently =
                    member.lastWhatsappSentAt &&
                    Date.now() - new Date(member.lastWhatsappSentAt).getTime() < 24 * 3600_000;
                  return (
                    <div key={member.id} className="whatsapp-row">
                      <div>
                        <div className="inline-actions" style={{ gap: 8 }}>
                          <strong>{member.name}</strong>
                          <span className={`badge ${tone}`}>{badge}</span>
                          {sentRecently && (
                            <span className="badge green">
                              <CheckCircle2 size={12} /> Enviado hoy
                            </span>
                          )}
                        </div>
                        <small className="muted">
                          {member.phone || 'Sin teléfono registrado'} · {meta}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="button primary small whatsapp-send-btn"
                        disabled={!hasPhone || busy}
                        onClick={() => void sendFreeWhatsApp(member, category, extra)}
                        title={
                          hasPhone
                            ? 'Abrir WhatsApp con el mensaje listo para enviar'
                            : 'Agrega el teléfono del cliente para enviarle WhatsApp'
                        }
                      >
                        <MessageCircle size={15} />
                        <span>{hasPhone ? 'Enviar WhatsApp' : 'Sin teléfono'}</span>
                        {hasPhone && <ExternalLink size={13} />}
                      </button>
                    </div>
                  );
                })
              ) : (
                <p className="muted" style={{ padding: '16px 0' }}>
                  No hay clientes en esta categoría por ahora. ¡Todo al corriente!
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
