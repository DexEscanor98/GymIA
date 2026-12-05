'use client';

import { useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock3,
  Edit3,
  Lock,
  MapPin,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';

const WEEKDAYS = [
  { key: 'LUN', label: 'Lun' },
  { key: 'MAR', label: 'Mar' },
  { key: 'MIE', label: 'Mié' },
  { key: 'JUE', label: 'Jue' },
  { key: 'VIE', label: 'Vie' },
  { key: 'SAB', label: 'Sáb' },
  { key: 'DOM', label: 'Dom' },
] as const;

type WeekdayKey = (typeof WEEKDAYS)[number]['key'];
type AccessMode = 'INCLUDED_IN_PLAN' | 'SPECIFIC_PLANS' | 'ANY_ACTIVE';

function defaultStartInput() {
  const d = new Date(Date.now() + 2 * 3600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type SaveClassPayload = {
  id?: string;
  branchId: string;
  trainerId?: string;
  title: string;
  description?: string;
  room?: string;
  startsAt?: string;
  recurrenceDays: WeekdayKey[];
  scheduleTime: string;
  durationMinutes: number;
  capacity: number;
  accessMode: AccessMode;
  allowedPlanIds: string[];
};

export function GroupClassesPanel({
  w,
  branchId,
  staff,
  busy,
  onSaveClass,
  onCancelClass,
  onBookMember,
  onUnbookMember,
  onToggleAttend,
}: {
  w: WorkspaceData;
  branchId: string;
  staff: boolean;
  busy: boolean;
  onSaveClass: (payload: SaveClassPayload) => Promise<void>;
  onCancelClass: (id: string) => Promise<void>;
  onBookMember: (classId: string, memberId: string, overridePackage?: boolean) => Promise<void>;
  onUnbookMember: (classId: string, memberId: string) => Promise<void>;
  onToggleAttend: (bookingId: string, attended: boolean) => Promise<void>;
}) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);
  const [recurrenceDays, setRecurrenceDays] = useState<WeekdayKey[]>(['LUN', 'MIE', 'VIE']);
  const [scheduleTime, setScheduleTime] = useState('07:00');
  const [startsAt, setStartsAt] = useState(defaultStartInput);
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [capacity, setCapacity] = useState('15');
  const [trainerId, setTrainerId] = useState('');
  const [accessMode, setAccessMode] = useState<AccessMode>('INCLUDED_IN_PLAN');
  const [allowedPlanIds, setAllowedPlanIds] = useState<string[]>([]);

  const [bookingClassId, setBookingClassId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [overridePackage, setOverridePackage] = useState(false);

  const trainers = w.accesses.filter((a) => a.role === 'TRAINER' && a.active);
  const classes = (w.groupClasses || []).filter((gc) => !branchId || gc.branchId === branchId);
  const totalEnrolled = classes.reduce((sum, gc) => sum + gc.bookings.length, 0);
  const totalCapacity = classes.reduce((sum, gc) => sum + gc.capacity, 0);

  const openNewEditor = () => {
    setEditingId(null);
    setTitle('');
    setRoom('');
    setDescription('');
    setIsRecurring(true);
    setRecurrenceDays(['LUN', 'MIE', 'VIE']);
    setScheduleTime('07:00');
    setStartsAt(defaultStartInput());
    setDurationMinutes('60');
    setCapacity('15');
    setTrainerId('');
    setAccessMode('INCLUDED_IN_PLAN');
    setAllowedPlanIds(w.plans.filter((p) => p.groupClasses).map((p) => p.id));
    setEditorOpen(true);
  };

  const openEditEditor = (gc: WorkspaceData['groupClasses'][number]) => {
    const recurring = (gc.recurrenceDays || []).length > 0;
    setEditingId(gc.id);
    setTitle(gc.title);
    setRoom(gc.room || '');
    setDescription(gc.description || '');
    setIsRecurring(recurring);
    setRecurrenceDays(
      recurring ? ((gc.recurrenceDays || []) as WeekdayKey[]) : ['LUN', 'MIE', 'VIE'],
    );
    setScheduleTime(gc.scheduleTime || '07:00');
    const dt = new Date(gc.startsAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    setStartsAt(
      `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
    );
    setDurationMinutes(String(gc.durationMinutes || 60));
    setCapacity(String(gc.capacity || 15));
    setTrainerId(gc.trainerId || '');
    setAccessMode((gc.accessMode as AccessMode) || 'INCLUDED_IN_PLAN');
    setAllowedPlanIds(gc.allowedPlanIds || []);
    setEditorOpen(true);
  };

  const toggleDay = (day: WeekdayKey) => {
    setRecurrenceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const togglePlan = (planId: string) => {
    setAllowedPlanIds((prev) =>
      prev.includes(planId) ? prev.filter((id) => id !== planId) : [...prev, planId],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (isRecurring && recurrenceDays.length === 0) return;
    await onSaveClass({
      id: editingId || undefined,
      branchId,
      trainerId: trainerId || undefined,
      title: title.trim(),
      description: description.trim() || undefined,
      room: room.trim() || undefined,
      startsAt: !isRecurring && startsAt ? new Date(startsAt).toISOString() : undefined,
      recurrenceDays: isRecurring ? recurrenceDays : [],
      scheduleTime: isRecurring ? scheduleTime : '',
      durationMinutes: Number(durationMinutes) || 60,
      capacity: Number(capacity) || 15,
      accessMode,
      allowedPlanIds: accessMode === 'ANY_ACTIVE' ? [] : allowedPlanIds,
    });
    setEditorOpen(false);
    setEditingId(null);
  };

  const describeAccess = (gc: WorkspaceData['groupClasses'][number]) => {
    if (gc.accessMode === 'ANY_ACTIVE') return 'Cualquier membresía activa';
    const names = w.plans
      .filter(
        (p) =>
          (gc.allowedPlanIds || []).includes(p.id) ||
          (gc.accessMode === 'INCLUDED_IN_PLAN' && p.groupClasses),
      )
      .map((p) => p.name);
    if (names.length > 0) return `Incluida en: ${names.join(', ')}`;
    return 'Solo paquetes con clases grupales';
  };

  const formatSchedule = (gc: WorkspaceData['groupClasses'][number]) => {
    if (gc.recurrenceDays && gc.recurrenceDays.length > 0) {
      const labels = WEEKDAYS.filter((d) => gc.recurrenceDays.includes(d.key)).map((d) => d.label);
      return `${labels.join(' · ')} · ${gc.scheduleTime || 'Horario fijo'}`;
    }
    return new Date(gc.startsAt).toLocaleString('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="gc-shell">
      {/* Top Apple iOS 27 Glass Summary Strip */}
      <section className="panel gc-hero-panel">
        <div className="gc-hero-head">
          <div>
            <span className="eyebrow">CATÁLOGO DE CLASES FIJAS Y RESERVAS</span>
            <h2>Clases grupales guardadas</h2>
            <p className="muted">
              Crea cada clase una sola vez con sus días y horario fijos. Tus socios se vinculan
              directo desde su app solo si tienen una membresía o paquete compatible.
            </p>
          </div>
          <button
            type="button"
            className="button primary"
            onClick={() => (editorOpen ? setEditorOpen(false) : openNewEditor())}
          >
            {editorOpen ? <X size={17} /> : <Plus size={17} />}
            <span>{editorOpen ? 'Cerrar formulario' : 'Nueva clase grupal'}</span>
          </button>
        </div>

        <div className="gc-kpi-strip">
          <div className="gc-kpi-pill">
            <span>Clases guardadas</span>
            <strong>{classes.length}</strong>
          </div>
          <div className="gc-kpi-pill">
            <span>Socios vinculados</span>
            <strong>{totalEnrolled}</strong>
          </div>
          <div className="gc-kpi-pill">
            <span>Cupo total disponible</span>
            <strong>{Math.max(0, totalCapacity - totalEnrolled)}</strong>
          </div>
        </div>
      </section>

      {/* Clean Liquid Glass Class Builder */}
      {editorOpen && (
        <section className="panel gc-editor-panel">
          <div className="gc-editor-head">
            <div>
              <span className="eyebrow">
                {editingId ? 'EDITAR CLASE GUARDADA' : 'CREAR CLASE GUARDADA'}
              </span>
              <h3>{editingId ? `Editando: ${title}` : 'Configura una nueva clase'}</h3>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Cerrar"
              onClick={() => setEditorOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          <form className="gc-form" onSubmit={(e) => void handleSave(e)}>
            {/* Step 1: Details */}
            <div className="gc-form-section">
              <div className="gc-section-title">1. Datos de la clase</div>
              <div className="gc-grid-2">
                <label className="gc-field">
                  <span>Nombre de la clase *</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Spinning Matutino, Yoga, Funcional, Box…"
                    required
                  />
                </label>
                <label className="gc-field">
                  <span>Salón o zona</span>
                  <input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="Ej. Salón A, Terraza, Zona Funcional"
                  />
                </label>
                <label className="gc-field">
                  <span>Instructor</span>
                  <select value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
                    <option value="">Sin asignar / Rotativo</option>
                    {trainers.map((t) => (
                      <option key={t.userId} value={t.userId}>
                        {t.user.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="gc-field">
                  <span>Nota para alumnos (opcional)</span>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ej. Traer toalla, agua y tenis limpios"
                  />
                </label>
              </div>
            </div>

            {/* Step 2: Schedule (Recurring saved class vs single date) */}
            <div className="gc-form-section">
              <div className="gc-section-title">2. Horario y cupo</div>
              <div className="billing-cycle-toggle" role="group" aria-label="Tipo de horario">
                <button
                  type="button"
                  className={isRecurring ? 'active' : ''}
                  onClick={() => setIsRecurring(true)}
                >
                  <Repeat size={14} /> Clase fija semanal (se guarda)
                </button>
                <button
                  type="button"
                  className={!isRecurring ? 'active' : ''}
                  onClick={() => setIsRecurring(false)}
                >
                  <CalendarDays size={14} /> Evento de una sola fecha
                </button>
              </div>

              {isRecurring ? (
                <div className="gc-schedule-box">
                  <div className="gc-days-header">
                    <span>Días en que se imparte esta clase:</span>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setRecurrenceDays(['LUN', 'MAR', 'MIE', 'JUE', 'VIE'])}
                    >
                      Lun a Vie
                    </button>
                  </div>
                  <div className="gc-weekday-pills">
                    {WEEKDAYS.map((d) => {
                      const active = recurrenceDays.includes(d.key);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          className={`gc-day-pill ${active ? 'active' : ''}`}
                          onClick={() => toggleDay(d.key)}
                          aria-pressed={active}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="gc-grid-3">
                    <label className="gc-field">
                      <span>Hora fija *</span>
                      <input
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        required
                      />
                    </label>
                    <label className="gc-field">
                      <span>Duración (minutos)</span>
                      <input
                        type="number"
                        min={15}
                        max={240}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(e.target.value)}
                      />
                    </label>
                    <label className="gc-field">
                      <span>Cupo máximo (lugares)</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={capacity}
                        onChange={(e) => setCapacity(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="gc-grid-3">
                  <label className="gc-field">
                    <span>Fecha y hora *</span>
                    <input
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      required
                    />
                  </label>
                  <label className="gc-field">
                    <span>Duración (minutos)</span>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                    />
                  </label>
                  <label className="gc-field">
                    <span>Cupo máximo</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Step 3: Access / Paid Package Rules */}
            <div className="gc-form-section">
              <div className="gc-section-title">
                3. ¿Quién puede vincularse? (Membresía / Paquete requerido)
              </div>
              <div className="gc-access-options">
                {(
                  [
                    [
                      'INCLUDED_IN_PLAN',
                      'Paquetes con clases incluidas',
                      'Socios con membresía que tenga "Incluye clases grupales" o los paquetes que elijas abajo.',
                    ],
                    [
                      'SPECIFIC_PLANS',
                      'Solo paquetes específicos',
                      'Únicamente socios que pagaron los paquetes exactos que marques abajo.',
                    ],
                    [
                      'ANY_ACTIVE',
                      'Cualquier membresía activa',
                      'Todos los socios con su mensualidad vigente pueden vincularse.',
                    ],
                  ] as const
                ).map(([val, heading, desc]) => (
                  <button
                    key={val}
                    type="button"
                    className={`gc-access-card ${accessMode === val ? 'active' : ''}`}
                    onClick={() => setAccessMode(val)}
                  >
                    <strong>{heading}</strong>
                    <small>{desc}</small>
                  </button>
                ))}
              </div>

              {accessMode !== 'ANY_ACTIVE' && (
                <div className="gc-plan-picker">
                  <span className="gc-plan-picker-label">
                    Selecciona qué membresías / paquetes del gimnasio dan acceso a esta clase:
                  </span>
                  {w.plans.length ? (
                    <div className="gc-plan-chips">
                      {w.plans.map((p) => {
                        const checked = allowedPlanIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className={`gc-plan-chip ${checked ? 'active' : ''}`}
                            onClick={() => togglePlan(p.id)}
                          >
                            <span className="gc-chip-check">{checked ? <Check size={12} /> : null}</span>
                            <span>
                              {p.name}
                              {p.groupClasses ? ' · Clases ✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <small className="muted">
                      Crea tus paquetes en Caja y Ventas → Membresías para vincularlos aquí.
                    </small>
                  )}
                </div>
              )}
            </div>

            <div className="gc-form-actions">
              <button
                type="submit"
                className="button primary"
                disabled={
                  busy ||
                  !title.trim() ||
                  (isRecurring && recurrenceDays.length === 0) ||
                  (accessMode === 'SPECIFIC_PLANS' && allowedPlanIds.length === 0)
                }
              >
                <Check size={16} />
                {editingId ? 'Guardar cambios' : 'Guardar clase grupal'}
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setEditorOpen(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Saved Classes Grid */}
      {classes.length ? (
        <div className="gc-cards-grid">
          {classes.map((gc) => {
            const bookedCount = gc.bookings.length;
            const fillPct = Math.min(100, Math.round((bookedCount / Math.max(1, gc.capacity)) * 100));
            const full = bookedCount >= gc.capacity;
            const isFixed = (gc.recurrenceDays || []).length > 0;
            const trainerName = gc.trainerId
              ? w.accesses.find((a) => a.userId === gc.trainerId)?.user.name
              : null;

            return (
              <article key={gc.id} className="gc-card">
                <div className="gc-card-top">
                  <div className="gc-card-title-wrap">
                    <div className="gc-badges-row">
                      <span className={`badge ${isFixed ? 'green' : ''}`}>
                        {isFixed ? (
                          <>
                            <Repeat size={11} /> Clase fija
                          </>
                        ) : (
                          'Fecha única'
                        )}
                      </span>
                      <span className={`badge ${full ? 'amber' : ''}`}>
                        <Users size={11} /> {bookedCount} / {gc.capacity}
                      </span>
                    </div>
                    <h3>{gc.title}</h3>
                  </div>

                  <div className="gc-card-icon-actions">
                    <button
                      type="button"
                      className="icon-button"
                      title="Editar clase"
                      onClick={() => openEditEditor(gc)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title="Eliminar clase"
                      disabled={busy}
                      onClick={() => void onCancelClass(gc.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="gc-meta-list">
                  <span>
                    <Clock3 size={14} /> {formatSchedule(gc)} ({gc.durationMinutes} min)
                  </span>
                  {gc.room && (
                    <span>
                      <MapPin size={14} /> {gc.room}
                    </span>
                  )}
                  {trainerName && (
                    <span>
                      <Users size={14} /> Coach {trainerName}
                    </span>
                  )}
                  <span className="gc-access-line">
                    {gc.accessMode === 'ANY_ACTIVE' ? (
                      <ShieldCheck size={14} />
                    ) : (
                      <Lock size={14} />
                    )}
                    {describeAccess(gc)}
                  </span>
                </div>

                {gc.description && <p className="gc-card-note">{gc.description}</p>}

                <div className="gc-capacity-bar">
                  <div
                    className={`gc-capacity-fill ${full ? 'full' : ''}`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>

                {/* Enrolled Members */}
                <div className="gc-roster">
                  <span className="gc-roster-label">
                    Socios vinculados ({gc.bookings.length})
                  </span>
                  {gc.bookings.length > 0 ? (
                    <div className="gc-roster-list">
                      {gc.bookings.map((b) => (
                        <div key={b.id} className="gc-roster-row">
                          <div className="gc-roster-person">
                            <span className="gc-mini-avatar">
                              {b.member.name
                                .split(' ')
                                .slice(0, 2)
                                .map((n) => n[0])
                                .join('')}
                            </span>
                            <div>
                              <strong>{b.member.name}</strong>
                              {b.member.accessCode && <small>ID {b.member.accessCode}</small>}
                            </div>
                          </div>
                          <div className="gc-roster-actions">
                            <button
                              type="button"
                              className={`button small ${b.status === 'ATTENDED' ? 'primary' : 'secondary'}`}
                              disabled={busy}
                              onClick={() => void onToggleAttend(b.id, b.status !== 'ATTENDED')}
                            >
                              <Check size={13} />
                              {b.status === 'ATTENDED' ? 'Asistió' : 'Lista'}
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              title="Desvincular socio"
                              disabled={busy}
                              onClick={() => void onUnbookMember(gc.id, b.memberId)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="gc-empty-roster">
                      Todavía no hay alumnos inscritos. Los socios con paquete válido ya pueden
                      vincularse desde su app.
                    </p>
                  )}
                </div>

                {/* Quick Enroll Footer */}
                {bookingClassId === gc.id ? (
                  <div className="gc-enroll-box">
                    <select
                      value={selectedMemberId}
                      onChange={(e) => setSelectedMemberId(e.target.value)}
                    >
                      <option value="">Elige un socio para vincular…</option>
                      {w.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.accessCode ? `(ID ${m.accessCode})` : ''}
                        </option>
                      ))}
                    </select>
                    {staff && (
                      <label className="gc-override-check">
                        <input
                          type="checkbox"
                          checked={overridePackage}
                          onChange={(e) => setOverridePackage(e.target.checked)}
                        />
                        <span>Permitir aunque no tenga paquete (ej. pagó clase suelta)</span>
                      </label>
                    )}
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button primary small"
                        disabled={!selectedMemberId || busy}
                        onClick={() => {
                          void onBookMember(gc.id, selectedMemberId, overridePackage).then(() => {
                            setBookingClassId(null);
                            setSelectedMemberId('');
                            setOverridePackage(false);
                          });
                        }}
                      >
                        Vincular socio
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => {
                          setBookingClassId(null);
                          setOverridePackage(false);
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="gc-card-footer">
                    <button
                      type="button"
                      className="button secondary small wide"
                      disabled={full || busy}
                      onClick={() => {
                        setBookingClassId(gc.id);
                        setSelectedMemberId('');
                        setOverridePackage(false);
                      }}
                    >
                      <UserPlus size={15} />
                      {full ? 'Cupo lleno' : 'Vincular socio manualmente'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel gc-empty-state">
          <CalendarDays size={34} />
          <h3>Aún no tienes clases grupales guardadas</h3>
          <p className="muted">
            Crea tus clases fijas (como Spinning, Funcional o Yoga), elige qué paquetes del
            gimnasio las incluyen y deja que tus socios se vinculen solos desde su celular.
          </p>
          <button type="button" className="button primary" onClick={openNewEditor}>
            <Plus size={17} /> Crear primera clase grupal
          </button>
        </section>
      )}
    </div>
  );
}
