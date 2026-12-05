'use client';

import { useMemo, useState } from 'react';
import { Minus, Plus, Printer, ShoppingCart, Trash2, X } from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';
import { printThermalTicket } from '@/lib/export-reports';

const money = (cents: number) =>
  (cents / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

export function PosCartDialog({
  open,
  w,
  branchName,
  busy,
  onClose,
  onCheckout,
}: {
  open: boolean;
  w: WorkspaceData;
  branchName?: string;
  busy: boolean;
  onClose: () => void;
  onCheckout: (payload: {
    items: { productId: string; quantity: number }[];
    memberId?: string;
    method: 'CASH' | 'TRANSFER';
    reference?: string;
  }) => Promise<{ ticketCode: string; totalCents: number } | null>;
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [memberId, setMemberId] = useState('');
  const [method, setMethod] = useState<'CASH' | 'TRANSFER'>('CASH');
  const [reference, setReference] = useState('');
  const [search, setSearch] = useState('');
  const [lastTicket, setLastTicket] = useState<{
    folio: string;
    totalCents: number;
    items: { label: string; quantity: number; unitCents: number; totalCents: number }[];
    methodLabel: string;
    customerName?: string;
  } | null>(null);

  const products = useMemo(
    () =>
      w.products.filter(
        (p) =>
          p.active &&
          p.stock > 0 &&
          (!search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [w.products, search],
  );

  const lines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, quantity]) => {
        const product = w.products.find((p) => p.id === productId);
        if (!product) return null;
        return {
          productId,
          label: product.name,
          quantity,
          unitCents: product.priceCents,
          totalCents: product.priceCents * quantity,
          maxStock: product.stock,
        };
      })
      .filter(Boolean) as {
      productId: string;
      label: string;
      quantity: number;
      unitCents: number;
      totalCents: number;
      maxStock: number;
    }[];
  }, [cart, w.products]);

  const grandTotal = lines.reduce((sum, l) => sum + l.totalCents, 0);

  if (!open) return null;

  const setQty = (productId: string, nextQty: number, maxStock: number) => {
    setCart((prev) => {
      const clamped = Math.max(0, Math.min(maxStock, nextQty));
      if (clamped === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: clamped };
    });
  };

  const handlePay = async () => {
    if (!lines.length || busy) return;
    const res = await onCheckout({
      items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      memberId: memberId || undefined,
      method,
      reference: reference.trim() || undefined,
    });
    if (res) {
      const customer = w.members.find((m) => m.id === memberId)?.name;
      setLastTicket({
        folio: res.ticketCode,
        totalCents: res.totalCents,
        items: lines.map((l) => ({
          label: l.label,
          quantity: l.quantity,
          unitCents: l.unitCents,
          totalCents: l.totalCents,
        })),
        methodLabel: method === 'CASH' ? 'Efectivo' : 'Transferencia',
        customerName: customer,
      });
      setCart({});
      setReference('');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <section className="modal pos-modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">PUNTO DE VENTA · CARRITO RÁPIDO</span>
            <h2>
              <ShoppingCart size={20} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Cobrar varios productos
            </h2>
          </div>
          <button type="button" className="icon-button" aria-label="Cerrar" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {lastTicket ? (
          <div className="stack" style={{ padding: '12px 0' }}>
            <div className="info-banner">
              <strong>¡Venta registrada! Folio {lastTicket.folio}</strong>
              <span>Total cobrado: {money(lastTicket.totalCents)}</span>
            </div>
            <div className="inline-actions">
              <button
                type="button"
                className="button primary"
                onClick={() =>
                  printThermalTicket({
                    gymName: w.tenant.name,
                    branchName,
                    folio: lastTicket.folio,
                    dateLabel: new Date().toLocaleString('es-MX'),
                    customerName: lastTicket.customerName,
                    methodLabel: lastTicket.methodLabel,
                    items: lastTicket.items,
                    totalCents: lastTicket.totalCents,
                  })
                }
              >
                <Printer size={16} /> Imprimir ticket (58mm/80mm)
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setLastTicket(null)}
              >
                Nueva venta
              </button>
              <button type="button" className="text-button" onClick={onClose}>
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <div className="pos-grid">
            <div className="stack">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto (agua, proteína, barra…)"
              />
              <div className="pos-product-list">
                {products.map((p) => {
                  const inCart = cart[p.id] || 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`pos-product-tile ${inCart > 0 ? 'selected' : ''}`}
                      onClick={() => setQty(p.id, inCart + 1, p.stock)}
                    >
                      <strong>{p.name}</strong>
                      <small>
                        {money(p.priceCents)} · {p.stock} disp.
                      </small>
                      {inCart > 0 && <span className="badge green">×{inCart}</span>}
                    </button>
                  );
                })}
                {!products.length && <p className="muted">No hay productos disponibles con stock.</p>}
              </div>
            </div>

            <div className="stack pos-summary-box">
              <strong>Resumen ({lines.reduce((s, l) => s + l.quantity, 0)} art.)</strong>
              {lines.length ? (
                <div className="stack" style={{ gap: 8 }}>
                  {lines.map((line) => (
                    <div key={line.productId} className="pos-cart-line">
                      <div>
                        <strong>{line.label}</strong>
                        <small>{money(line.totalCents)}</small>
                      </div>
                      <div className="inline-actions" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setQty(line.productId, line.quantity - 1, line.maxStock)}
                        >
                          <Minus size={14} />
                        </button>
                        <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 600 }}>
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setQty(line.productId, line.quantity + 1, line.maxStock)}
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setQty(line.productId, 0, line.maxStock)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">Toca un producto para agregarlo al carrito.</p>
              )}

              <label className="field">
                Cliente (opcional)
                <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                  <option value="">Venta al público general</option>
                  {w.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.accessCode ? `(${m.accessCode})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field-grid">
                <label className="field">
                  Método de pago
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as 'CASH' | 'TRANSFER')}
                  >
                    <option value="CASH">Efectivo</option>
                    <option value="TRANSFER">Transferencia</option>
                  </select>
                </label>
                <label className="field">
                  Referencia {method === 'TRANSFER' ? '(obligatoria)' : '(opcional)'}
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder={method === 'TRANSFER' ? 'Folio SPEI / banco' : 'Opcional'}
                  />
                </label>
              </div>

              <div className="pos-grand-total">
                <span>Total a cobrar</span>
                <strong>{money(grandTotal)}</strong>
              </div>

              <button
                type="button"
                className="button primary wide"
                disabled={!lines.length || busy || (method === 'TRANSFER' && !reference.trim())}
                onClick={() => void handlePay()}
              >
                {busy ? 'Cobrando…' : `Cobrar ${money(grandTotal)}`}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
