'use client';

import { useState } from 'react';
import { CalendarDays, Check, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import type { WorkspaceData } from '@/lib/workspace-types';

function defaultStartInput() {
  const d = new Date(Date.now() + 2 * 3600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GroupClassesPanel({
  w,
  branchId,
  busy,
  onSaveClass,
  onCancelClass,
  onBookMember,
  onUnbookMember,
  onToggleAttend,
}: {
  w: WorkspaceData;
  branchId: string;
  busy: boolean;
  onSaveClass: (payload: {
    branchId: string;
    trainerId?: string;
    title: string;
    description?: string;
    room?: string;
    startsAt: string;
    durationMinutes: number;
    capacity: number;
  }) => Promise<void>;
  onCancelClass: (id: string) => Promise<void>;
  onBookMember: (classId: string, memberId: string) => Promise<void>;
  onUnbookMember: (classId: string, memberId: string) => Promise<void>;
  onToggleAttend: (bookingId: string, attended: boolean) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState(defaultStartInput);
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [capacity, setCapacity] = useState('15');
  const [trainerId, setTrainerId] = useState('');
  const [bookingClassId, setBookingClassId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');

  const trainers = w.accesses.filter((a) => a.role === 'TRAINER' && a.active);
  const classes = (w.groupClasses || []).filter((gc) => !branchId || gc.branchId === branchId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startsAt) return;
    await onSaveClass({
      branchId,
      trainerId: trainerId || undefined,
      title: title.trim(),
      description: description.trim() || undefined,
      room: room.trim() || undefined,
      startsAt: new Date(startsAt).toISOString(),
      durationMinutes: Number(durationMinutes) || 60,
      capacity: Number(capacity) || 15,
    });
    setTitle('');
    setRoom('');
    setDescription('');
  };

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">RESERVAS DE CLASES GRUPALES</span>
            <h2>Spinning, funcional, yoga, pilates y más</h2>
            <p className="muted">
              Las clases que crees aquí aparecen automáticamente en la app de tus socios para que
              reserven su lugar en 1 toque.
            </p>
          </div>
          <CalendarDays size={22} />
        </div>

        <form className="stack" style={{ marginTop: 12 }} onSubmit={(e) => void handleCreate(e)}>
          <div className="field-grid">
            <label className="field">
              Nombre de la clase
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Spinning intenso, Yoga matutino, Funcional…"
                required
              />
            </label>
            <label className="field">
              Salón / Área (opcional)
              <input
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Ej. Salón A, Terraza, Zona funcional"
              />
            </label>
            <label className="field">
              Fecha y hora
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Duración (min) y cupo máximo
              <div className="inline-actions" style={{ gap: 8 }}>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  style={{ width: '50%' }}
                  aria-label="Duración en minutos"
                />
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  style={{ width: '50%' }}
                  aria-label="Cupo máximo"
                />
              </div>
            </label>
            {trainers.length > 0 && (
              <label className="field">
                Instructor (opcional)
                <select value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
                  <option value="">Sin asignar</option>
                  {trainers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.user.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              Nota rápida (opcional)
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Traer toalla y agua"
              />
            </label>
          </div>
          <div>
            <button type="submit" className="button primary" disabled={busy || !title.trim()}>
              <Plus size={16} /> Publicar clase grupal
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <h2>Próximas clases ({classes.length})</h2>
          <Users size={18} />
        </div>
        {classes.length ? (
          <div className="classes-admin-grid">
            {classes.map((gc) => {
              const bookedCount = gc.bookings.length;
              const trainerName = gc.trainerId
                ? w.accesses.find((a) => a.userId === gc.trainerId)?.user.name
                : null;
              return (
                <article key={gc.id} className="class-admin-card">
                  <div className="panel-heading" style={{ marginBottom: 8 }}>
                    <div>
                      <strong>{gc.title}</strong>
                      <small style={{ display: 'block' }} className="muted">
                        {new Date(gc.startsAt).toLocaleString('es-MX', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {gc.durationMinutes} min
                        {gc.room ? ` · ${gc.room}` : ''}
                        {trainerName ? ` · Coach ${trainerName}` : ''}
                      </small>
                    </div>
                    <span className={`badge ${bookedCount >= gc.capacity ? 'amber' : 'green'}`}>
                      {bookedCount} / {gc.capacity}
                    </span>
                  </div>

                  {gc.bookings.length > 0 ? (
                    <div className="stack" style={{ gap: 6, marginTop: 8 }}>
                      {gc.bookings.map((b) => (
                        <div key={b.id} className="class-booking-row">
                          <span>
                            {b.member.name}
                            {b.member.accessCode ? ` (${b.member.accessCode})` : ''}
                          </span>
                          <div className="inline-actions" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className={`button small ${b.status === 'ATTENDED' ? 'primary' : 'secondary'}`}
                              disabled={busy}
                              onClick={() => void onToggleAttend(b.id, b.status !== 'ATTENDED')}
                            >
                              <Check size={13} />{' '}
                              {b.status === 'ATTENDED' ? 'Asistió' : 'Pasar lista'}
                            </button>
                            <button
                              type="button"
                              className="text-button"
                              disabled={busy}
                              onClick={() => void onUnbookMember(gc.id, b.memberId)}
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <small className="muted">Aún no hay alumnos inscritos.</small>
                  )}

                  {bookingClassId === gc.id ? (
                    <div className="inline-actions" style={{ marginTop: 10 }}>
                      <select
                        value={selectedMemberId}
                        onChange={(e) => setSelectedMemberId(e.target.value)}
                        style={{ flex: 1 }}
                      >
                        <option value="">Selecciona un socio…</option>
                        {w.members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.accessCode ? `(${m.accessCode})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="button primary small"
                        disabled={!selectedMemberId || busy}
                        onClick={() => {
                          void onBookMember(gc.id, selectedMemberId).then(() => {
                            setBookingClassId(null);
                            setSelectedMemberId('');
                          });
                        }}
                      >
                        Inscribir
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setBookingClassId(null)}
                      >
                        Cerrar
                      </button>
                    </div>
                  ) : (
                    <div className="inline-actions" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={bookedCount >= gc.capacity || busy}
                        onClick={() => {
                          setBookingClassId(gc.id);
                          setSelectedMemberId('');
                        }}
                      >
                        <UserPlus size={14} /> Inscribir socio
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => void onCancelClass(gc.id)}
                      >
                        <Trash2 size={14} /> Cancelar clase
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="muted">
            Todavía no hay clases programadas. Publica la primera arriba y tus socios podrán
            reservar desde su celular.
          </p>
        )}
      </section>
    </div>
  );
}
