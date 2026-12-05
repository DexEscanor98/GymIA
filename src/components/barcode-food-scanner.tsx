'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Search, X } from 'lucide-react';
import type { FoodNutritionItem } from '@/lib/foods-catalog';

export function BarcodeFoodScanner({
  open,
  onClose,
  onFound,
}: {
  open: boolean;
  onClose: () => void;
  onFound: (item: FoodNutritionItem) => void;
}) {
  const readerId = useId().replace(/:/g, '');
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [status, setStatus] = useState('Apunta la cámara al código de barras del empaque.');
  const [loading, setLoading] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const lastLookedUpRef = useRef('');

  const lookupBarcode = async (rawCode: string) => {
    const clean = rawCode.replace(/\D/g, '');
    if (clean.length < 6 || loading || clean === lastLookedUpRef.current) return;
    lastLookedUpRef.current = clean;
    setLoading(true);
    setStatus(`Buscando código ${clean} en Open Food Facts…`);
    try {
      const r = await fetch(`/api/personal/foods?barcode=${encodeURIComponent(clean)}`);
      const x = (await r.json()) as { items?: FoodNutritionItem[]; error?: string };
      if (!r.ok) throw new Error(x.error || 'No se pudo consultar el producto.');
      const first = x.items?.[0];
      if (!first) {
        setStatus(
          `No encontramos el código ${clean} en la base pública. Puedes buscarlo por nombre o escribir los macros manualmente.`,
        );
        lastLookedUpRef.current = '';
        return;
      }
      onFound(first);
      onClose();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'No se pudo consultar el producto.');
      lastLookedUpRef.current = '';
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    lastLookedUpRef.current = '';
    setCameraError('');
    setStatus('Iniciando cámara para leer código de barras…');

    (async () => {
      try {
        const mod = await import('html5-qrcode');
        if (cancelled) return;
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = mod;
        const scanner = new Html5Qrcode(readerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
          ],
          verbose: false,
        });
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 120 } },
          (decoded) => {
            void lookupBarcode(decoded);
          },
          () => undefined,
        );
        if (!cancelled) {
          setStatus('Apunta al código de barras del alimento o escríbelo abajo.');
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'No pudimos abrir la cámara (permiso denegado o sin cámara). Escribe los números del código de barras abajo.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        void s
          .stop()
          .catch(() => undefined)
          .finally(() => {
            try {
              s.clear();
            } catch {
              // ignore cleanup errors
            }
          });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, readerId]);

  if (!open) return null;

  return (
    <div className="athlete-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <section className="athlete-modal" onClick={(e) => e.stopPropagation()}>
        <div className="athlete-row-between">
          <div>
            <span className="eyebrow">ESCÁNER DE ALIMENTOS · GRATIS</span>
            <h2>Código de barras</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Cerrar" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          id={readerId}
          style={{
            width: '100%',
            minHeight: cameraError ? 0 : 210,
            borderRadius: 16,
            overflow: 'hidden',
            background: '#0f172a',
          }}
        />

        {cameraError ? (
          <p className="personal-muted">{cameraError}</p>
        ) : (
          <p className="personal-muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Camera size={15} /> {status}
          </p>
        )}

        <form
          className="inline-actions"
          style={{ width: '100%' }}
          onSubmit={(e) => {
            e.preventDefault();
            void lookupBarcode(manualCode);
          }}
        >
          <input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="O escribe el código (ej. 7501055300075)"
            inputMode="numeric"
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="submit"
            className="button primary small"
            disabled={loading || manualCode.replace(/\D/g, '').length < 6}
          >
            <Search size={15} /> {loading ? 'Buscando…' : 'Buscar'}
          </button>
        </form>
      </section>
    </div>
  );
}
