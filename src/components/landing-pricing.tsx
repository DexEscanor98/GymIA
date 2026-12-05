'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import {
  personalPlusPricing,
  planPriceCents,
  saasPlans,
  type BillingInterval,
} from '@/lib/saas-plans';

export function LandingPricing() {
  const [interval, setInterval] = useState<BillingInterval>('MONTHLY');
  const gymPlans = Object.entries(saasPlans) as [
    keyof typeof saasPlans,
    (typeof saasPlans)[keyof typeof saasPlans],
  ][];

  const plusPrice =
    interval === 'ANNUAL'
      ? `$${(personalPlusPricing.annualCents / 100).toLocaleString('es-MX')} MXN/año`
      : `$${(personalPlusPricing.monthlyCents / 100).toLocaleString('es-MX')} MXN/mes`;

  return (
    <section id="planes" className="landing-section">
      <div className="landing-section-head">
        <span className="eyebrow">PLANES TRANSPARENTES</span>
        <h2>
          Empieza gratis y <em>escala a tu ritmo</em>
        </h2>
        <p>
          Sin contratos forzosos. Elige pago mensual o ahorra 1 mes completo pagando anual.
        </p>
        <div
          className="billing-cycle-toggle"
          role="group"
          aria-label="Periodicidad de precios"
          style={{ margin: '18px auto 0' }}
        >
          <button
            type="button"
            className={interval === 'MONTHLY' ? 'active' : ''}
            onClick={() => setInterval('MONTHLY')}
          >
            Mensual
          </button>
          <button
            type="button"
            className={interval === 'ANNUAL' ? 'active' : ''}
            onClick={() => setInterval('ANNUAL')}
          >
            Anual <span className="billing-save-pill">1 mes gratis</span>
          </button>
        </div>
      </div>

      <div className="landing-plans-split">
        <article className="landing-glass-card">
          <span className="eyebrow">PARA USUARIOS / ATLETAS</span>
          <h3>Gratis · o Gymia Plus ({plusPrice})</h3>
          <ul className="landing-check-list">
            <li>
              <Check size={16} /> Gratis: hasta 4 rutinas, macros, escáner de código de barras,
              agua, Coach GymIA, QR y visitas.
            </li>
            <li>
              <Check size={16} /> Gymia Plus ({plusPrice}): rutinas ilimitadas e historial ampliado
              (90 días de comidas y 300 sesiones)
              {interval === 'ANNUAL' ? ' · pagas 11 meses y obtienes 12.' : '.'}
            </li>
            <li>
              <Check size={16} /> Reserva clases grupales si tu gym está en GymIA, o úsala gratis
              aunque no esté registrado.
            </li>
          </ul>
          <Link href="/register" className="button primary">
            Crear mi cuenta gratis <ArrowRight size={16} />
          </Link>
        </article>

        <article className="landing-glass-card">
          <span className="eyebrow">PARA GIMNASIOS</span>
          <h3>Planes por sucursal y crecimiento</h3>
          <div className="landing-gym-tiers">
            {gymPlans.map(([key, plan]) => {
              const cents = planPriceCents(key, interval);
              return (
                <div key={key} className="landing-tier-row">
                  <div>
                    <strong>
                      {plan.name}
                      {key === 'BASIC' && (
                        <span className="badge green" style={{ marginLeft: 8, fontSize: 11 }}>
                          Más elegido
                        </span>
                      )}
                    </strong>
                    <small>
                      {plan.maxBranches} {plan.maxBranches === 1 ? 'sucursal' : 'sucursales'}
                      {plan.maxMembers !== null
                        ? ` · hasta ${plan.maxMembers} clientes`
                        : ' · clientes ilimitados'}
                      {plan.paidFeatures ? ' · WhatsApp, clases y reportes' : ''}
                    </small>
                  </div>
                  <strong style={{ textAlign: 'right' }}>
                    {cents
                      ? `$${(cents / 100).toLocaleString('es-MX')} MXN/${interval === 'ANNUAL' ? 'año' : 'mes'}`
                      : 'Gratis'}
                  </strong>
                </div>
              );
            })}
          </div>
          <Link href="/gimnasio/registro" className="button primary">
            Registrar mi gimnasio <ArrowRight size={16} />
          </Link>
        </article>
      </div>
    </section>
  );
}
