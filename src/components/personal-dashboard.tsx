'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  AtSign,
  Building2,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Droplets,
  Dumbbell,
  Edit3,
  Flame,
  HeartPulse,
  Home,
  Leaf,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  NotebookPen,
  Phone,
  Play,
  Plus,
  QrCode,
  Repeat,
  Scale,
  ScanBarcode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { authClient } from '@/lib/auth-client';
import { AppSkeleton } from './app-skeleton';

const LegalCheckoutDialog = dynamic(
  () => import('./legal-checkout-dialog').then((m) => m.LegalCheckoutDialog),
  { ssr: false },
);
const BarcodeFoodScanner = dynamic(
  () => import('./barcode-food-scanner').then((m) => m.BarcodeFoodScanner),
  { ssr: false },
);
import type { LegalAcceptanceInput } from '@/lib/legal-versions';
import {
  computeFoodForUnit,
  estimateNutritionFromText,
  MEAL_MEASURE_UNITS,
  QUICK_FOOD_PRESETS,
  searchLocalFoods,
  type FoodNutritionItem,
  type MealMeasureUnit,
} from '@/lib/foods-catalog';
import { personalPlusPricing, type BillingInterval } from '@/lib/saas-plans';

const ROUTINE_TEMPLATES: { title: string; details: string; exercises: RoutineExercise[] }[] = [
  {
    title: 'Full Body · 3 días',
    details: 'Calentamiento 5 min de movilidad antes de empezar.',
    exercises: [
      { name: 'Sentadilla goblet / barra', sets: 3, reps: '8-10', weightKg: null, restSeconds: 120 },
      { name: 'Press banca o flexiones', sets: 3, reps: '8-12', weightKg: null, restSeconds: 90 },
      { name: 'Remo con mancuerna o polea', sets: 3, reps: '10-12', weightKg: null, restSeconds: 90 },
      { name: 'Plancha abdominal', sets: 3, reps: '45s', weightKg: null, restSeconds: 60 },
    ],
  },
  {
    title: 'Torso · Empuje',
    details: 'Enfoque pecho, hombro y tríceps con técnica controlada.',
    exercises: [
      { name: 'Press inclinado mancuernas', sets: 4, reps: '8-10', weightKg: null, restSeconds: 90 },
      { name: 'Press militar hombro', sets: 3, reps: '8-10', weightKg: null, restSeconds: 90 },
      { name: 'Elevaciones laterales', sets: 3, reps: '12-15', weightKg: null, restSeconds: 60 },
      { name: 'Extensión tríceps polea', sets: 3, reps: '12-15', weightKg: null, restSeconds: 60 },
    ],
  },
  {
    title: 'Pierna y Glúteo',
    details: 'Descansa 2 min en ejercicios compuestos.',
    exercises: [
      { name: 'Hip thrust / puente glúteo', sets: 4, reps: '10-12', weightKg: null, restSeconds: 120 },
      { name: 'Peso muerto rumano', sets: 3, reps: '8-10', weightKg: null, restSeconds: 120 },
      { name: 'Prensa de piernas', sets: 3, reps: '12', weightKg: null, restSeconds: 90 },
      { name: 'Zancadas caminando', sets: 3, reps: '10 c/u', weightKg: null, restSeconds: 90 },
    ],
  },
];

type RoutineExercise = {
  name: string;
  sets: number;
  reps: string;
  weightKg?: number | null;
  restSeconds?: number;
};

type LinkedGym = {
  tenantId: string;
  tenantName: string;
  tenantColor: string;
  timezone: string;
  role: string;
  memberId: string;
  memberName: string;
  accessCode: string | null;
  qrToken: string;
  branches: { id: string; name: string }[];
  openStatus: { open: boolean; label: string };
  occupancy: number | null;
  capacity: number;
  comfortableCapacity: number;
  memberships: {
    id: string;
    planName: string;
    startsAt: string;
    endsAt: string;
    status: string;
    displayStatus: string;
    daysLeft: number;
    debtCents?: number;
    warning: string | null;
    remainingMs: string | null;
  }[];
  groupClasses?: {
    id: string;
    title: string;
    description: string | null;
    room: string | null;
    startsAt: string;
    recurrenceDays?: string[];
    scheduleTime?: string;
    durationMinutes: number;
    capacity: number;
    accessMode?: string;
    includedInPlans?: string[];
    canJoin?: boolean;
    blockReason?: string | null;
    bookedCount: number;
    myBooked: boolean;
  }[];
  appointments: {
    id: string;
    startsAt: string;
    endsAt: string;
    status: string;
    rating: number | null;
  }[];
  notifications: { id: string; message: string; createdAt: string }[];
};

export type PersonalPayload = Payload;

type Payload = {
  user: {
    name: string;
    email: string;
    phoneNumber: string | null;
    publicId: string;
    username: string | null;
    usernameChanges: number;
    canChangeUsername: boolean;
    image: string | null;
    emailVerified: boolean;
    phoneNumberVerified: boolean;
    createdAt: string;
  };
  profile: {
    id: string;
    publicId: string;
    goal: string;
    dietPlan: string;
    weightKg: number | null;
    heightCm: number | null;
    dailyCalories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    waterGoalMl: number;
    waterMlToday: number;
    birthDate: string | null;
    gender: string;
    bloodType: string;
    allergies: string;
    medicalConditions: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    experienceLevel: string;
    customGymName: string;
    customGymRenewalDate: string | null;
    customGymPassCode: string;
    personalPlan: 'FREE' | 'COACH';
  };
  notes: { id: string; title: string; content: string; updatedAt: string }[];
  routines: {
    id: string;
    title: string;
    details: string;
    exercises?: RoutineExercise[] | null;
    updatedAt: string;
  }[];
  workouts: {
    id: string;
    title: string;
    startsAt: string;
    durationMinutes: number;
    notes?: string | null;
    completedAt?: string | null;
  }[];
  meals: {
    id: string;
    eatenAt: string;
    mealName: string;
    foods: string;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  }[];
  checkins: { id: string; gymName: string; note: string | null; checkedAt: string }[];
  gymVisits: {
    id: string;
    gymName: string;
    branchName: string;
    enteredAt: string;
    exitedAt: string | null;
    durationMinutes: number | null;
  }[];
  weightLogs: { id: string; weightKg: number; loggedAt: string }[];
  messages: { id: string; question: string; answer: string; createdAt: string }[];
  requests: { id: string; goal: string; status: string }[];
  subscription: {
    id: string;
    status: string;
    checkoutUrl?: string | null;
    currentPeriodEnd?: string | null;
  } | null;
  gymLinks: { role: string; tenant: { id: string; name: string; slug: string } }[];
  linkedGyms: LinkedGym[];
  appNotifications: { id: string; message: string; createdAt: string }[];
};

type TabKey = 'today' | 'train' | 'nutrition' | 'gym' | 'profile';

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toLocalDateInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayKey(value: string | Date) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function playSoftBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.value = 0.09;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // Ignore audio context restrictions
  }
}

export function PersonalDashboard({
  user,
  legalCheckoutReady,
  initialData = null,
}: {
  user: { name: string; email: string };
  legalCheckoutReady: boolean;
  initialData?: Payload | null;
}) {
  const [data, setData] = useState<Payload | null>(initialData);
  const [tab, setTab] = useState<TabKey>('today');
  const [trainSub, setTrainSub] = useState<'routines' | 'sessions'>('routines');
  const [mealFilter, setMealFilter] = useState<'today' | 'yesterday' | 'all'>('today');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [legalCheckoutOpen, setLegalCheckoutOpen] = useState(false);

  // QR Modal state
  const [qrModal, setQrModal] = useState<{
    title: string;
    subtitle: string;
    codeLabel?: string;
    url: string;
  } | null>(null);

  // Profile Sheet + auto QR + avatar upload state
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [profileSheetTab, setProfileSheetTab] = useState<'identity' | 'health'>('identity');
  const [profileQrUrl, setProfileQrUrl] = useState('');
  const [profileGymIndex, setProfileGymIndex] = useState(0);
  const [avatarBusy, setAvatarBusy] = useState(false);

  // Auto-macro Food Finder state (grams, portion, plate, cup, piece, tbsp + multi-item plate)
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodNutritionItem[]>([]);
  const [foodSearching, setFoodSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodNutritionItem | null>(null);
  const [measureUnit, setMeasureUnit] = useState<MealMeasureUnit>('grams');
  const [measureAmount, setMeasureAmount] = useState<number>(150);
  const [mealPlate, setMealPlate] = useState<
    {
      id: string;
      label: string;
      calories: number;
      proteinGrams: number;
      carbsGrams: number;
      fatGrams: number;
    }[]
  >([]);
  const [manualMacroEdit, setManualMacroEdit] = useState(false);
  const [autoEstimatedNote, setAutoEstimatedNote] = useState('');
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const [plusBillingInterval, setPlusBillingInterval] = useState<BillingInterval>('MONTHLY');
  const foodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Username check state (debounced + race-safe)
  const [usernameDraft, setUsernameDraft] = useState(initialData?.user.username || '');
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    checked: string;
    available: boolean;
    isCurrent?: boolean;
    reason: string;
  } | null>(null);
  const usernameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usernameSeqRef = useRef(0);

  // Routine editor state
  const [routineEditorOpen, setRoutineEditorOpen] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineDetails, setRoutineDetails] = useState('');
  const [routineExercises, setRoutineExercises] = useState<RoutineExercise[]>([]);

  // Active live workout session + rest timer
  const [activeSession, setActiveSession] = useState<{
    title: string;
    startedAt: number;
    exercises: RoutineExercise[];
    checkedSets: Record<string, boolean>;
  } | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [sessionElapsedMin, setSessionElapsedMin] = useState(1);

  // Workout form state
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutStartsAt, setWorkoutStartsAt] = useState(() => toLocalDateTimeInput());
  const [workoutDuration, setWorkoutDuration] = useState('60');
  const [workoutNotes, setWorkoutNotes] = useState('');
  const [workoutCompleted, setWorkoutCompleted] = useState(true);

  // Meal form state
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealName, setMealName] = useState('Desayuno');
  const [mealFoods, setMealFoods] = useState('');
  const [mealCalories, setMealCalories] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [mealCarbs, setMealCarbs] = useState('');
  const [mealFat, setMealFat] = useState('');

  // Note form state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Quick weight log & Coach question
  const [quickWeight, setQuickWeight] = useState('');
  const [coachQuestion, setCoachQuestion] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Profile form controlled values for auto-suggest macros
  const [goalDraft, setGoalDraft] = useState(initialData?.profile.goal || '');
  const [weightDraft, setWeightDraft] = useState(
    initialData?.profile.weightKg != null ? String(initialData.profile.weightKg) : '',
  );
  const [heightDraft, setHeightDraft] = useState(
    initialData?.profile.heightCm != null ? String(initialData.profile.heightCm) : '',
  );
  const [calDraft, setCalDraft] = useState(String(initialData?.profile.dailyCalories ?? 2000));
  const [protDraft, setProtDraft] = useState(String(initialData?.profile.proteinGrams ?? 120));
  const [carbsDraft, setCarbsDraft] = useState(String(initialData?.profile.carbsGrams ?? 220));
  const [fatDraft, setFatDraft] = useState(String(initialData?.profile.fatGrams ?? 65));
  const [dietPlanDraft, setDietPlanDraft] = useState(initialData?.profile.dietPlan || '');
  const hasInitialDataRef = useRef(Boolean(initialData));

  const load = useCallback(async () => {
    const response = await fetch('/api/personal', { cache: 'no-store' });
    const payload = (await response.json()) as Payload & { error?: string };
    if (!response.ok) throw new Error(payload.error || 'No se pudieron cargar tus datos.');
    setData(payload);
    setUsernameDraft((prev) => prev || payload.user.username || '');
    setGoalDraft(payload.profile.goal);
    setWeightDraft(payload.profile.weightKg != null ? String(payload.profile.weightKg) : '');
    setHeightDraft(payload.profile.heightCm != null ? String(payload.profile.heightCm) : '');
    setCalDraft(String(payload.profile.dailyCalories));
    setProtDraft(String(payload.profile.proteinGrams));
    setCarbsDraft(String(payload.profile.carbsGrams));
    setFatDraft(String(payload.profile.fatGrams));
    setDietPlanDraft(payload.profile.dietPlan || '');
  }, []);

  useEffect(() => {
    if (hasInitialDataRef.current) {
      hasInitialDataRef.current = false;
      return;
    }
    void load().catch((e) => setError(e instanceof Error ? e.message : 'Error al cargar.'));
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  const restTimerActive = restSecondsLeft > 0;
  useEffect(() => {
    if (!restTimerActive) return;
    const id = setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          playSoftBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restTimerActive]);

  useEffect(() => {
    if (!activeSession) return;
    const id = setInterval(() => {
      setSessionElapsedMin(Math.max(1, Math.round((Date.now() - activeSession.startedAt) / 60000)));
    }, 15000);
    return () => clearInterval(id);
  }, [activeSession]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('payment') !== 'return') return;
    void fetch('/api/personal/billing/reconcile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw new Error(x.error || '');
        if (x.status === 'ACTIVE') setNotice('Pago confirmado. Gymia Plus está activo.');
        else if (x.status === 'PENDING')
          setNotice(
            'El pago sigue pendiente de confirmación. Actualizaremos tu plan cuando Mercado Pago lo confirme.',
          );
        return load();
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo verificar el pago.'));
  }, [load]);

  const sendAction = useCallback(
    async (payload: Record<string, unknown>, successMessage?: string) => {
      setError('');
      setNotice('');
      setBusy(true);
      try {
        const r = await fetch('/api/personal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await r.json();
        if (!r.ok) throw new Error(result.error || 'No se pudo guardar.');
        if (successMessage || result.message) setNotice(successMessage || result.message);
        await load();
        return result;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo completar la acción.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const openQr = async (title: string, subtitle: string, rawValue: string, codeLabel?: string) => {
    const { toDataURL } = await import('qrcode');
    const url = await toDataURL(rawValue, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#172b28', light: '#ffffff' },
    });
    setQrModal({ title, subtitle, codeLabel, url });
  };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/avatar', {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'No se pudo subir la foto.');
      setNotice('Foto de perfil actualizada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al subir la foto.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    setAvatarBusy(true);
    setError('');
    try {
      const res = await fetch('/api/avatar', { method: 'DELETE' });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'No se pudo quitar la foto.');
      setNotice('Foto de perfil eliminada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al quitar la foto.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const syncMealFromPlateAndSelection = (
    plate: typeof mealPlate,
    food: FoodNutritionItem | null,
    unit: MealMeasureUnit,
    amount: number,
  ) => {
    const items = [...plate];
    if (food) {
      const calc = computeFoodForUnit(food, unit, amount);
      items.push({
        id: 'current',
        label: calc.label,
        calories: calc.calories,
        proteinGrams: calc.proteinGrams,
        carbsGrams: calc.carbsGrams,
        fatGrams: calc.fatGrams,
      });
    }
    if (!items.length) return;
    setMealFoods(items.map((i) => i.label).join(' + '));
    setMealCalories(String(items.reduce((s, i) => s + i.calories, 0)));
    setMealProtein(String(items.reduce((s, i) => s + i.proteinGrams, 0)));
    setMealCarbs(String(items.reduce((s, i) => s + i.carbsGrams, 0)));
    setMealFat(String(items.reduce((s, i) => s + i.fatGrams, 0)));
    setAutoEstimatedNote('Calculado automáticamente según tu porción / gramos (estimado).');
  };

  const selectFoodItem = (item: FoodNutritionItem) => {
    const defaultUnit: MealMeasureUnit = item.defaultUnit || 'grams';
    const unitMeta =
      MEAL_MEASURE_UNITS.find((u) => u.key === defaultUnit) || MEAL_MEASURE_UNITS[0];
    const defaultAmt = defaultUnit === 'grams' ? item.gramsPerServing || 100 : unitMeta.defaultAmount;
    setSelectedFood(item);
    setMeasureUnit(defaultUnit);
    setMeasureAmount(defaultAmt);
    syncMealFromPlateAndSelection(mealPlate, item, defaultUnit, defaultAmt);
  };

  const updateMeasure = (nextUnit: MealMeasureUnit, nextAmount?: number) => {
    const unitMeta = MEAL_MEASURE_UNITS.find((u) => u.key === nextUnit) || MEAL_MEASURE_UNITS[0];
    const amt =
      nextAmount !== undefined
        ? Math.max(nextUnit === 'grams' ? 5 : 0.25, Math.min(5000, Math.round(nextAmount * 100) / 100))
        : nextUnit === 'grams'
          ? selectedFood?.gramsPerServing || 100
          : unitMeta.defaultAmount;
    setMeasureUnit(nextUnit);
    setMeasureAmount(amt);
    if (selectedFood) {
      syncMealFromPlateAndSelection(mealPlate, selectedFood, nextUnit, amt);
    }
  };

  const commitSelectedToPlate = () => {
    if (!selectedFood) return;
    const calc = computeFoodForUnit(selectedFood, measureUnit, measureAmount);
    const nextPlate = [
      ...mealPlate,
      {
        id: `${selectedFood.id}-${Date.now()}`,
        label: calc.label,
        calories: calc.calories,
        proteinGrams: calc.proteinGrams,
        carbsGrams: calc.carbsGrams,
        fatGrams: calc.fatGrams,
      },
    ];
    setMealPlate(nextPlate);
    setSelectedFood(null);
    setFoodQuery('');
    syncMealFromPlateAndSelection(nextPlate, null, measureUnit, measureAmount);
  };

  const removeFromPlate = (id: string) => {
    const nextPlate = mealPlate.filter((p) => p.id !== id);
    setMealPlate(nextPlate);
    if (nextPlate.length || selectedFood) {
      syncMealFromPlateAndSelection(nextPlate, selectedFood, measureUnit, measureAmount);
    } else {
      setMealFoods('');
      setMealCalories('');
      setMealProtein('');
      setMealCarbs('');
      setMealFat('');
      setAutoEstimatedNote('');
    }
  };

  const handleFreeTextFoodChange = (value: string) => {
    setMealFoods(value);
    if (!selectedFood && mealPlate.length === 0) {
      const est = estimateNutritionFromText(value);
      if (est.matched) {
        setMealCalories(String(est.calories));
        setMealProtein(String(est.proteinGrams));
        setMealCarbs(String(est.carbsGrams));
        setMealFat(String(est.fatGrams));
        setAutoEstimatedNote(`Calculado automáticamente: ${est.matchedNames.join(' + ')} (estimado).`);
      } else {
        setAutoEstimatedNote('');
      }
    }
  };

  const searchFood = (q: string) => {
    setFoodQuery(q);
    if (foodTimerRef.current) clearTimeout(foodTimerRef.current);
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setFoodResults([]);
      setFoodSearching(false);
      return;
    }
    setFoodSearching(true);
    foodTimerRef.current = setTimeout(() => {
      void fetch(`/api/personal/foods?q=${encodeURIComponent(trimmed)}`, { cache: 'no-store' })
        .then(async (r) => {
          const res = await r.json();
          if (r.ok && Array.isArray(res.items)) setFoodResults(res.items);
        })
        .catch(() => {})
        .finally(() => setFoodSearching(false));
    }, 260);
  };

  const copyText = (text: string, key: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  };

  const checkUsername = (value: string) => {
    setUsernameDraft(value);
    if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current);
    const cleaned = value.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned) {
      setUsernameChecking(false);
      setUsernameStatus(null);
      return;
    }
    if (cleaned.length < 3) {
      setUsernameChecking(false);
      setUsernameStatus({
        checked: cleaned,
        available: false,
        reason: 'Escribe al menos 3 caracteres (letras, números, punto, guion o _).',
      });
      return;
    }
    setUsernameChecking(true);
    const seq = ++usernameSeqRef.current;
    usernameTimerRef.current = setTimeout(() => {
      void fetch('/api/personal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'username.check', username: cleaned }),
      })
        .then(async (r) => {
          const res = await r.json();
          if (seq !== usernameSeqRef.current) return;
          if (r.ok) {
            setUsernameStatus({
              checked: cleaned,
              available: res.available,
              isCurrent: res.isCurrent,
              reason: res.reason,
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (seq === usernameSeqRef.current) setUsernameChecking(false);
        });
    }, 240);
  };

  useEffect(() => {
    if (!profileSheetOpen || !data) return;
    const selectedGym = data.linkedGyms[profileGymIndex] || null;
    const qrPayload = selectedGym
      ? selectedGym.qrToken
      : data.profile.customGymPassCode || data.profile.publicId;
    let cancelled = false;
    void import('qrcode')
      .then((q) =>
        q.toDataURL(qrPayload, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#111827', light: '#ffffff' },
        }),
      )
      .then((url) => {
        if (!cancelled) setProfileQrUrl(url);
      });
    return () => {
      cancelled = true;
    };
  }, [profileSheetOpen, data, profileGymIndex]);

  const cancelPlan = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/personal/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const x = await r.json();
      if (!r.ok) throw new Error(x.error || 'No se pudo cancelar.');
      setNotice(
        'Renovación cancelada. Si ya pagaste el periodo, conservarás Plus hasta su vencimiento.',
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cancelar.');
    } finally {
      setBusy(false);
    }
  };

  const checkout = async (acceptance: LegalAcceptanceInput) => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/personal/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acceptance, billingInterval: plusBillingInterval }),
      });
      const x = await r.json();
      if (!r.ok) throw new Error(x.error || 'No se pudo iniciar el pago.');
      if (x.initPoint) window.location.assign(x.initPoint);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al iniciar el pago.');
      setBusy(false);
    }
  };

  const todayKey = dayKey(new Date());
  const yesterdayKey = dayKey(new Date(Date.now() - 86_400_000));

  const todaysMeals = useMemo(
    () => data?.meals.filter((m) => dayKey(m.eatenAt) === todayKey) || [],
    [data, todayKey],
  );

  const filteredMeals = useMemo(() => {
    if (!data) return [];
    if (mealFilter === 'today') return data.meals.filter((m) => dayKey(m.eatenAt) === todayKey);
    if (mealFilter === 'yesterday')
      return data.meals.filter((m) => dayKey(m.eatenAt) === yesterdayKey);
    return data.meals;
  }, [data, mealFilter, todayKey, yesterdayKey]);

  const groupedMeals = useMemo(() => {
    const groups = new Map<string, Payload['meals']>();
    for (const m of filteredMeals) {
      const k = dayKey(m.eatenAt);
      const list = groups.get(k) || [];
      list.push(m);
      groups.set(k, list);
    }
    return Array.from(groups.entries());
  }, [filteredMeals]);

  const totals = useMemo(() => {
    const source =
      mealFilter === 'yesterday'
        ? data?.meals.filter((m) => dayKey(m.eatenAt) === yesterdayKey) || []
        : todaysMeals;
    return source.reduce(
      (a, m) => ({
        calories: a.calories + m.calories,
        protein: a.protein + m.proteinGrams,
        carbs: a.carbs + m.carbsGrams,
        fat: a.fat + m.fatGrams,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
  }, [data, mealFilter, todaysMeals, yesterdayKey]);

  const todayTotals = useMemo(
    () =>
      todaysMeals.reduce(
        (a, m) => ({
          calories: a.calories + m.calories,
          protein: a.protein + m.proteinGrams,
          carbs: a.carbs + m.carbsGrams,
          fat: a.fat + m.fatGrams,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      ),
    [todaysMeals],
  );

  const weekStats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86_400_000;
    const monthAgo = Date.now() - 30 * 86_400_000;
    const completedWorkoutsWeek =
      data?.workouts.filter((w) => w.completedAt && new Date(w.completedAt).getTime() >= weekAgo)
        .length || 0;
    const allVisitDates = [
      ...(data?.gymVisits || []).map((v) => v.enteredAt),
      ...(data?.checkins || []).map((c) => c.checkedAt),
    ];
    const visitsToday = allVisitDates.filter((d) => dayKey(d) === todayKey).length;
    const visitsWeek = allVisitDates.filter((d) => new Date(d).getTime() >= weekAgo).length;
    const visitsMonth = allVisitDates.filter((d) => new Date(d).getTime() >= monthAgo).length;
    const totalVisits = allVisitDates.length;
    const checkedInToday = visitsToday > 0;
    return {
      completedWorkoutsWeek,
      visitsToday,
      visitsWeek,
      visitsMonth,
      totalVisits,
      checkedInToday,
    };
  }, [data, todayKey]);

  const customGymDaysLeft = useMemo(() => {
    if (!data?.profile.customGymRenewalDate) return null;
    const diff = new Date(data.profile.customGymRenewalDate).getTime() - Date.now();
    return Math.ceil(diff / 86_400_000);
  }, [data]);

  const openRoutineEditor = (routine?: Payload['routines'][number]) => {
    if (routine) {
      setEditingRoutineId(routine.id);
      setRoutineTitle(routine.title);
      setRoutineDetails(routine.details);
      setRoutineExercises(
        Array.isArray(routine.exercises) && routine.exercises.length
          ? routine.exercises
          : [],
      );
    } else {
      setEditingRoutineId(null);
      setRoutineTitle('');
      setRoutineDetails('');
      setRoutineExercises([{ name: '', sets: 3, reps: '10', weightKg: null, restSeconds: 90 }]);
    }
    setRoutineEditorOpen(true);
  };

  const saveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedExercises = routineExercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => ({
        name: ex.name.trim(),
        sets: Math.max(1, Number(ex.sets) || 3),
        reps: ex.reps.trim() || '10',
        weightKg: ex.weightKg != null && String(ex.weightKg) !== '' ? Number(ex.weightKg) : null,
        restSeconds: Math.max(0, Number(ex.restSeconds) || 90),
      }));
    const res = await sendAction(
      {
        action: 'routine.save',
        ...(editingRoutineId ? { id: editingRoutineId } : {}),
        title: routineTitle,
        details: routineDetails,
        exercises: cleanedExercises,
      },
      editingRoutineId ? 'Rutina actualizada.' : 'Rutina guardada.',
    );
    if (res) {
      setRoutineEditorOpen(false);
      setEditingRoutineId(null);
    }
  };

  const startLiveRoutine = (routine: Payload['routines'][number]) => {
    const parsedExercises: RoutineExercise[] =
      Array.isArray(routine.exercises) && routine.exercises.length
        ? routine.exercises
        : routine.details
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => ({ name: line, sets: 3, reps: '10', weightKg: null, restSeconds: 90 }));
    setActiveSession({
      title: routine.title,
      startedAt: Date.now(),
      exercises: parsedExercises,
      checkedSets: {},
    });
    setSessionElapsedMin(1);
    setRestSecondsLeft(0);
    setTab('train');
    setNotice(`Sesión iniciada: ${routine.title}. ¡A entrenar!`);
  };

  const finishLiveSession = async () => {
    if (!activeSession) return;
    const duration = Math.max(5, Math.round((Date.now() - activeSession.startedAt) / 60000));
    const completedCount = Object.values(activeSession.checkedSets).filter(Boolean).length;
    const res = await sendAction(
      {
        action: 'workout.save',
        title: activeSession.title,
        startsAt: new Date(activeSession.startedAt).toISOString(),
        durationMinutes: duration,
        notes: `${completedCount} serie(s) completadas desde modo entrenamiento.`,
        completed: true,
      },
      '¡Entrenamiento guardado y marcado como completado!',
    );
    if (res) {
      setActiveSession(null);
      setRestSecondsLeft(0);
    }
  };

  const saveWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendAction(
      {
        action: 'workout.save',
        ...(editingWorkoutId ? { id: editingWorkoutId } : {}),
        title: workoutTitle,
        startsAt: new Date(workoutStartsAt).toISOString(),
        durationMinutes: Number(workoutDuration) || 60,
        notes: workoutNotes,
        completed: workoutCompleted,
      },
      editingWorkoutId ? 'Sesión actualizada.' : 'Sesión registrada.',
    );
    if (res) {
      setEditingWorkoutId(null);
      setWorkoutTitle('');
      setWorkoutStartsAt(toLocalDateTimeInput());
      setWorkoutDuration('60');
      setWorkoutNotes('');
      setWorkoutCompleted(true);
    }
  };

  const saveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendAction(
      {
        action: 'meal.save',
        ...(editingMealId ? { id: editingMealId } : {}),
        mealName,
        foods: mealFoods,
        calories: Number(mealCalories) || 0,
        proteinGrams: Number(mealProtein) || 0,
        carbsGrams: Number(mealCarbs) || 0,
        fatGrams: Number(mealFat) || 0,
      },
      editingMealId ? 'Comida actualizada.' : 'Comida registrada.',
    );
    if (res) {
      setEditingMealId(null);
      setMealFoods('');
      setMealCalories('');
      setMealProtein('');
      setMealCarbs('');
      setMealFat('');
      setSelectedFood(null);
      setMealPlate([]);
      setAutoEstimatedNote('');
      setManualMacroEdit(false);
    }
  };

  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendAction(
      {
        action: 'note.save',
        ...(editingNoteId ? { id: editingNoteId } : {}),
        title: noteTitle,
        content: noteContent,
      },
      editingNoteId ? 'Nota actualizada.' : 'Nota guardada.',
    );
    if (res) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteContent('');
    }
  };

  const autoSuggestMacros = () => {
    const kg = Number(weightDraft);
    if (!kg || kg < 20) {
      setError('Escribe tu peso en kg primero para calcular tus macros sugeridos.');
      return;
    }
    const maintenance = Math.round(kg * 31);
    const isCut = /bajar|defin|perder|grasa|cortar/i.test(goalDraft);
    const isBulk = /subir|volumen|masa|m[uú]sculo|ganar/i.test(goalDraft);
    const cal = isCut ? Math.max(1300, maintenance - 400) : isBulk ? maintenance + 300 : maintenance;
    const prot = Math.round(kg * (isCut ? 2.0 : 1.8));
    const fat = Math.round(kg * 0.85);
    const carbs = Math.max(60, Math.round((cal - prot * 4 - fat * 9) / 4));
    setCalDraft(String(cal));
    setProtDraft(String(prot));
    setCarbsDraft(String(carbs));
    setFatDraft(String(fat));
    setNotice('Macros orientativos calculados según tu peso y objetivo. Pulsa "Guardar metas" para aplicarlos.');
  };

  const askCoach = async (text: string) => {
    const q = text.trim();
    if (q.length < 2) return;
    setCoachQuestion('');
    const res = await sendAction({ action: 'coach.ask', question: q });
    if (res) {
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  };

  if (!data) {
    if (error) {
      return (
        <main className="athlete-page">
          <div className="personal-loading">{error}</div>
        </main>
      );
    }
    return <AppSkeleton variant="personal" />;
  }

  const macroBar = (label: string, current: number, target: number, unit: string, tone: string) => {
    const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
    const remaining = Math.max(0, target - current);
    return (
      <div className={`athlete-macro-item ${tone}`}>
        <div className="athlete-macro-top">
          <span>{label}</span>
          <strong>
            {current}
            <small>
              {' '}
              / {target} {unit}
            </small>
          </strong>
        </div>
        <div className="athlete-progress">
          <div style={{ width: `${pct}%` }} />
        </div>
        <small>
          {current >= target ? 'Meta alcanzada' : `Faltan ${remaining} ${unit}`}
        </small>
      </div>
    );
  };

  const navItems: { key: TabKey; label: string; icon: typeof Home }[] = [
    { key: 'today', label: 'Hoy', icon: Home },
    { key: 'train', label: 'Entrenar', icon: Dumbbell },
    { key: 'nutrition', label: 'Nutrición', icon: Leaf },
    { key: 'gym', label: 'Mi Gym', icon: Building2 },
    { key: 'profile', label: 'Perfil', icon: UserRound },
  ];

  const primaryLinkedGym = data.linkedGyms[0] || null;
  const primaryMembership =
    primaryLinkedGym?.memberships.find((m) => m.displayStatus === 'Activa') ||
    primaryLinkedGym?.memberships[0] ||
    null;

  return (
    <main className="athlete-page">
      <header className="athlete-top">
        <button type="button" className="brand athlete-brand-btn" onClick={() => setTab('today')}>
          <span className="brand-symbol">
            <Activity size={22} />
          </span>
          gymia<span className="brand-dot">.</span>
        </button>

        <nav className="athlete-desktop-nav" aria-label="Navegación principal">
          {navItems.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              className={`athlete-nav-pill ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="athlete-top-actions">
          <button
            type="button"
            className="athlete-profile-trigger"
            aria-haspopup="dialog"
            onClick={() => {
              setUsernameDraft(data.user.username || '');
              setUsernameStatus(null);
              setProfileSheetOpen(true);
            }}
          >
            <span className="athlete-avatar-dot">
              {data.user.image ? (
                <img src={data.user.image} alt={data.user.name} />
              ) : (
                data.user.name
                  .split(' ')
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase()
              )}
            </span>
            <span className="athlete-profile-trigger-copy">
              <strong>Mi Perfil</strong>
              <small>{data.user.username ? `@${data.user.username}` : 'QR · ID · @usuario'}</small>
            </span>
            <QrCode size={16} />
          </button>
        </div>
      </header>

      <div className="athlete-shell">
        {data.appNotifications.length > 0 && (
          <section className="app-renewal-notices athlete-banner" aria-label="Avisos de Gymia">
            <div className="athlete-banner-head">
              <strong>Avisos de Gymia</strong>
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => void sendAction({ action: 'notification.read' }, 'Avisos marcados como leídos.')}
              >
                Descartar todo
              </button>
            </div>
            {data.appNotifications.map((item) => (
              <div className="athlete-notice-row" key={item.id}>
                <p>{item.message}</p>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Descartar aviso"
                  onClick={() => void sendAction({ action: 'notification.read', id: item.id })}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </section>
        )}

        {error && (
          <div className="personal-alert" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="personal-success" role="status">
            {notice}
          </div>
        )}

        {/* ======================== TAB 1: HOY ======================== */}
        <div key={tab} className="view-transition-stage">
        {tab === 'today' && (
          <section className="athlete-stack">
            <div className="athlete-hero-card">
              <div>
                <span className="eyebrow">
                  {new Date().toLocaleDateString('es-MX', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  }).toUpperCase()}
                </span>
                <h1>
                  Hola, {user.name.split(' ')[0]}
                  <span className="heading-dot">.</span>
                </h1>
                <p>
                  Objetivo: <strong>{data.profile.goal}</strong>
                  {data.user.username ? ` · @${data.user.username}` : ''}
                </p>
              </div>
              <div className="athlete-streak-row">
                <div className="athlete-stat-chip">
                  <MapPin size={18} />
                  <div>
                    <strong>{weekStats.visitsToday}</strong>
                    <small>{weekStats.visitsToday === 1 ? 'visita hoy' : 'visitas hoy'}</small>
                  </div>
                </div>
                <div className="athlete-stat-chip">
                  <CalendarDays size={18} />
                  <div>
                    <strong>{weekStats.visitsWeek}</strong>
                    <small>visitas (7d)</small>
                  </div>
                </div>
                <div className="athlete-stat-chip">
                  <Flame size={18} />
                  <div>
                    <strong>{weekStats.completedWorkoutsWeek}</strong>
                    <small>entrenos (7d)</small>
                  </div>
                </div>
              </div>
            </div>

            <div className="athlete-quick-grid">
              <button
                type="button"
                className="athlete-quick-btn"
                onClick={() => {
                  setTab('train');
                  setTrainSub('routines');
                }}
              >
                <Play size={18} />
                <span>Empezar rutina</span>
              </button>
              <button
                type="button"
                className="athlete-quick-btn"
                onClick={() => setTab('nutrition')}
              >
                <Leaf size={18} />
                <span>Registrar comida</span>
              </button>
              {primaryLinkedGym ? (
                <button
                  type="button"
                  className="athlete-quick-btn accent"
                  onClick={() =>
                    void openQr(
                      primaryLinkedGym.tenantName,
                      `Credencial de ${primaryLinkedGym.memberName}`,
                      primaryLinkedGym.qrToken,
                      primaryLinkedGym.accessCode
                        ? `Código corto: ${primaryLinkedGym.accessCode}`
                        : undefined,
                    )
                  }
                >
                  <QrCode size={18} />
                  <span>Mostrar mi QR</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="athlete-quick-btn accent"
                  disabled={busy}
                  onClick={() =>
                    void sendAction(
                      { action: 'checkin.add' },
                      `¡Visita registrada en ${data.profile.customGymName || 'tu gimnasio'}!`,
                    )
                  }
                >
                  <CheckCircle2 size={18} />
                  <span>{weekStats.checkedInToday ? 'Check-in hecho hoy' : 'Check-in en mi gym'}</span>
                </button>
              )}
            </div>

            <div className="personal-grid">
              {/* Macro progress card */}
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">NUTRICIÓN DE HOY</span>
                    <h2>Calorías y macros</h2>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setTab('nutrition')}
                  >
                    + Agregar
                  </button>
                </div>
                <div className="athlete-macro-list">
                  {macroBar('Calorías', todayTotals.calories, data.profile.dailyCalories, 'kcal', 'cal')}
                  {macroBar('Proteína', todayTotals.protein, data.profile.proteinGrams, 'g', 'prot')}
                  {macroBar('Carbohidratos', todayTotals.carbs, data.profile.carbsGrams, 'g', 'carb')}
                  {macroBar('Grasas', todayTotals.fat, data.profile.fatGrams, 'g', 'fat')}
                </div>
              </article>

              {/* Gym status card (works linked OR unlinked!) */}
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">
                      {primaryLinkedGym ? 'TU GIMNASIO VINCULADO' : 'MODO INDEPENDIENTE'}
                    </span>
                    <h2>
                      {primaryLinkedGym
                        ? primaryLinkedGym.tenantName
                        : data.profile.customGymName || 'Mi gimnasio'}
                    </h2>
                  </div>
                  <Building2 size={20} />
                </div>

                {primaryLinkedGym ? (
                  <div className="athlete-gym-summary">
                    <div className="athlete-inline-badges">
                      <span className={`badge ${primaryLinkedGym.openStatus.open ? 'green' : 'amber'}`}>
                        {primaryLinkedGym.openStatus.open ? 'Abierto' : 'Cerrado'} ·{' '}
                        {primaryLinkedGym.openStatus.label}
                      </span>
                      {primaryLinkedGym.accessCode && (
                        <span className="badge neutral">
                          ID Kiosco: <strong>{primaryLinkedGym.accessCode}</strong>
                        </span>
                      )}
                    </div>
                    {primaryMembership && (
                      <div className="athlete-membership-box">
                        <div className="athlete-row-between">
                          <strong>{primaryMembership.planName}</strong>
                          <span
                            className={`badge ${primaryMembership.displayStatus === 'Activa' ? 'green' : 'amber'}`}
                          >
                            {primaryMembership.displayStatus}
                          </span>
                        </div>
                        <small>
                          Vence el {new Date(primaryMembership.endsAt).toLocaleDateString('es-MX')}
                        </small>
                        {primaryMembership.warning && (
                          <div className="athlete-warn-pill">
                            <AlertTriangle size={15} />
                            <span>{primaryMembership.warning}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button primary small"
                        onClick={() =>
                          void openQr(
                            primaryLinkedGym.tenantName,
                            `Credencial de ${primaryLinkedGym.memberName}`,
                            primaryLinkedGym.qrToken,
                            primaryLinkedGym.accessCode
                              ? `Código corto: ${primaryLinkedGym.accessCode}`
                              : undefined,
                          )
                        }
                      >
                        <QrCode size={16} /> Mostrar mi QR
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => setTab('gym')}
                      >
                        Ver detalles
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="athlete-gym-summary">
                    <p className="personal-muted">
                      Usa Gymia aunque tu gimnasio no esté registrado: registra tus visitas, guarda
                      tu fecha de pago y ten tu código listo.
                    </p>
                    {customGymDaysLeft !== null && (
                      <div
                        className={`athlete-warn-pill ${customGymDaysLeft > 5 ? 'ok' : ''}`}
                      >
                        <CalendarDays size={15} />
                        <span>
                          {customGymDaysLeft <= 0
                            ? 'Tu pago mensual ya venció — recuerda renovarlo.'
                            : customGymDaysLeft <= 5
                              ? `Tu mensualidad vence en ${customGymDaysLeft} día(s).`
                              : `Próximo pago en ${customGymDaysLeft} días.`}
                        </span>
                      </div>
                    )}
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button primary small"
                        disabled={busy}
                        onClick={() =>
                          void sendAction(
                            { action: 'checkin.add' },
                            'Visita al gimnasio registrada.',
                          )
                        }
                      >
                        <Check size={16} /> Registrar visita de hoy
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => setTab('gym')}
                      >
                        Configurar mi gym
                      </button>
                    </div>
                  </div>
                )}
              </article>

              {/* Recent / upcoming workouts */}
              <article className="personal-card personal-wide">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">ENTRENAMIENTOS</span>
                    <h2>Sesiones recientes y próximas</h2>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setTab('train');
                      setTrainSub('sessions');
                    }}
                  >
                    Ver todo
                  </button>
                </div>
                {data.workouts.length > 0 ? (
                  <div className="personal-list">
                    {data.workouts.slice(0, 4).map((w) => (
                      <div key={w.id} className="athlete-item-row">
                        <div>
                          <strong>{w.title}</strong>
                          <span>
                            {new Date(w.startsAt).toLocaleString('es-MX', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {w.durationMinutes} min
                          </span>
                        </div>
                        <button
                          type="button"
                          className={`button small ${w.completedAt ? 'secondary' : 'primary'}`}
                          disabled={busy}
                          onClick={() =>
                            void sendAction(
                              { action: 'workout.complete', id: w.id, completed: !w.completedAt },
                              w.completedAt ? 'Marcado como pendiente.' : '¡Entrenamiento completado!',
                            )
                          }
                        >
                          <Check size={15} />
                          {w.completedAt ? 'Completado' : 'Completar'}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="personal-muted">
                    Aún no registras entrenamientos. Crea una rutina o registra tu sesión de hoy en
                    la pestaña Entrenar.
                  </p>
                )}
              </article>
            </div>
          </section>
        )}

        {/* ======================== TAB 2: ENTRENAR ======================== */}
        {tab === 'train' && (
          <section className="athlete-stack">
            {activeSession && (
              <article className="personal-card athlete-live-session">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">ENTRENAMIENTO EN CURSO · {sessionElapsedMin} MIN</span>
                    <h2>{activeSession.title}</h2>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Cancelar sesión"
                    onClick={() => {
                      if (window.confirm('¿Descartar este entrenamiento sin guardar?')) {
                        setActiveSession(null);
                        setRestSecondsLeft(0);
                      }
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="athlete-timer-bar">
                  <div className="athlete-timer-readout">
                    <Timer size={18} />
                    <strong>
                      {restSecondsLeft > 0
                        ? `Descanso: ${Math.floor(restSecondsLeft / 60)}:${String(restSecondsLeft % 60).padStart(2, '0')}`
                        : 'Temporizador de descanso'}
                    </strong>
                  </div>
                  <div className="inline-actions">
                    {[60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className="button secondary small"
                        onClick={() => setRestSecondsLeft(sec)}
                      >
                        {sec}s
                      </button>
                    ))}
                    {restSecondsLeft > 0 && (
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => setRestSecondsLeft(0)}
                      >
                        Detener
                      </button>
                    )}
                  </div>
                </div>

                <div className="athlete-exercise-checklist">
                  {activeSession.exercises.map((ex, idx) => (
                    <div key={`${ex.name}-${idx}`} className="athlete-live-ex">
                      <div className="athlete-row-between">
                        <strong>{ex.name}</strong>
                        <small>
                          {ex.sets} × {ex.reps}
                          {ex.weightKg ? ` · ${ex.weightKg} kg` : ''}
                        </small>
                      </div>
                      <div className="athlete-set-pills">
                        {Array.from({ length: Math.min(12, ex.sets) }, (_, sIdx) => {
                          const key = `${idx}-${sIdx}`;
                          const done = Boolean(activeSession.checkedSets[key]);
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`athlete-set-pill ${done ? 'done' : ''}`}
                              onClick={() => {
                                setActiveSession((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        checkedSets: { ...prev.checkedSets, [key]: !done },
                                      }
                                    : prev,
                                );
                                if (!done && ex.restSeconds) setRestSecondsLeft(ex.restSeconds);
                              }}
                            >
                              {done && <Check size={13} />} S{sIdx + 1}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="button primary wide"
                  disabled={busy}
                  onClick={() => void finishLiveSession()}
                >
                  <CheckCircle2 size={18} /> Terminar y guardar entrenamiento
                </button>
              </article>
            )}

            <div className="athlete-subtabs">
              <button
                type="button"
                className={trainSub === 'routines' ? 'active' : ''}
                onClick={() => setTrainSub('routines')}
              >
                Mis rutinas ({data.routines.length}
                {data.profile.personalPlan === 'FREE' ? '/4' : ''})
              </button>
              <button
                type="button"
                className={trainSub === 'sessions' ? 'active' : ''}
                onClick={() => setTrainSub('sessions')}
              >
                Sesiones ({data.workouts.length})
              </button>
            </div>

            {trainSub === 'routines' && (
              <>
                <div className="athlete-section-bar">
                  <div>
                    <h2>Mis rutinas</h2>
                    <small className="personal-muted">
                      {data.profile.personalPlan === 'FREE'
                        ? `Plan Gratis: ${data.routines.length} de 4 rutinas usadas.`
                        : 'Gymia Plus: rutinas ilimitadas.'}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="button primary small"
                    onClick={() => openRoutineEditor()}
                  >
                    <Plus size={16} /> Nueva rutina
                  </button>
                </div>

                {routineEditorOpen && (
                  <article className="personal-card">
                    <div className="personal-card-title">
                      <div>
                        <span className="eyebrow">
                          {editingRoutineId ? 'EDITAR RUTINA' : 'CREAR RUTINA'}
                        </span>
                        <h2>{editingRoutineId ? 'Actualiza tu rutina' : 'Nueva rutina'}</h2>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setRoutineEditorOpen(false)}
                      >
                        <X size={18} />
                      </button>
                    </div>
                    <form className="personal-form" onSubmit={(e) => void saveRoutine(e)}>
                      {!editingRoutineId && (
                        <div className="athlete-template-strip">
                          <small className="personal-muted">Plantillas rápidas (1 toque):</small>
                          <div className="athlete-chip-row">
                            {ROUTINE_TEMPLATES.map((tpl) => (
                              <button
                                key={tpl.title}
                                type="button"
                                className="athlete-chip"
                                onClick={() => {
                                  setRoutineTitle(tpl.title);
                                  setRoutineDetails(tpl.details);
                                  setRoutineExercises(tpl.exercises.map((item) => ({ ...item })));
                                }}
                              >
                                {tpl.title}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <label className="personal-field">
                        Nombre de rutina
                        <input
                          value={routineTitle}
                          onChange={(e) => setRoutineTitle(e.target.value)}
                          placeholder="Ej. Torso A · Empuje"
                          required
                          minLength={2}
                        />
                      </label>

                      <div className="athlete-builder-head">
                        <strong>Ejercicios ({routineExercises.length})</strong>
                        <button
                          type="button"
                          className="button secondary small"
                          onClick={() =>
                            setRoutineExercises((prev) => [
                              ...prev,
                              { name: '', sets: 3, reps: '10', weightKg: null, restSeconds: 90 },
                            ])
                          }
                        >
                          <Plus size={15} /> Agregar ejercicio
                        </button>
                      </div>

                      <div className="athlete-ex-stack">
                        {routineExercises.map((ex, i) => (
                          <div key={i} className="athlete-ex-card">
                            <div className="athlete-ex-card-top">
                              <span className="athlete-ex-num">#{i + 1}</span>
                              <input
                                placeholder="Nombre del ejercicio (ej. Press banca)"
                                value={ex.name}
                                onChange={(e) =>
                                  setRoutineExercises((prev) =>
                                    prev.map((item, idx) =>
                                      idx === i ? { ...item, name: e.target.value } : item,
                                    ),
                                  )
                                }
                              />
                              <button
                                type="button"
                                className="icon-button"
                                aria-label="Quitar ejercicio"
                                onClick={() =>
                                  setRoutineExercises((prev) => prev.filter((_, idx) => idx !== i))
                                }
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                            <div className="athlete-ex-metrics">
                              <label className="athlete-mini-field">
                                <span>Series</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  inputMode="numeric"
                                  value={ex.sets}
                                  onChange={(e) =>
                                    setRoutineExercises((prev) =>
                                      prev.map((item, idx) =>
                                        idx === i ? { ...item, sets: Number(e.target.value) } : item,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <label className="athlete-mini-field">
                                <span>Reps</span>
                                <input
                                  placeholder="8-12"
                                  value={ex.reps}
                                  onChange={(e) =>
                                    setRoutineExercises((prev) =>
                                      prev.map((item, idx) =>
                                        idx === i ? { ...item, reps: e.target.value } : item,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <label className="athlete-mini-field">
                                <span>Peso (kg)</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  inputMode="decimal"
                                  placeholder="Opcional"
                                  value={ex.weightKg ?? ''}
                                  onChange={(e) =>
                                    setRoutineExercises((prev) =>
                                      prev.map((item, idx) =>
                                        idx === i
                                          ? {
                                              ...item,
                                              weightKg:
                                                e.target.value === ''
                                                  ? null
                                                  : Number(e.target.value),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              <label className="athlete-mini-field">
                                <span>Descanso (s)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={600}
                                  step={15}
                                  inputMode="numeric"
                                  value={ex.restSeconds ?? 90}
                                  onChange={(e) =>
                                    setRoutineExercises((prev) =>
                                      prev.map((item, idx) =>
                                        idx === i
                                          ? { ...item, restSeconds: Number(e.target.value) }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>

                      <label className="personal-field">
                        Ejercicios y notas adicionales
                        <textarea
                          rows={3}
                          value={routineDetails}
                          onChange={(e) => setRoutineDetails(e.target.value)}
                          placeholder="Calentamiento, notas de técnica o lista libre…"
                        />
                      </label>

                      <div className="inline-actions">
                        <button className="button primary" disabled={busy}>
                          <Check size={16} /> {editingRoutineId ? 'Guardar cambios' : 'Guardar rutina'}
                        </button>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => setRoutineEditorOpen(false)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </article>
                )}

                <div className="personal-grid">
                  {data.routines.map((r) => (
                    <article key={r.id} className="personal-card athlete-routine-card">
                      <div className="athlete-row-between">
                        <h3>{r.title}</h3>
                        <div className="inline-actions">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Editar ${r.title}`}
                            onClick={() => openRoutineEditor(r)}
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Eliminar ${r.title}`}
                            onClick={() => {
                              if (window.confirm(`¿Eliminar la rutina "${r.title}"?`)) {
                                void sendAction(
                                  { action: 'routine.delete', id: r.id },
                                  'Rutina eliminada.',
                                );
                              }
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      {Array.isArray(r.exercises) && r.exercises.length > 0 ? (
                        <ul className="athlete-ex-list">
                          {r.exercises.map((ex, i) => (
                            <li key={i}>
                              <span>{ex.name}</span>
                              <small>
                                {ex.sets} × {ex.reps}
                                {ex.weightKg ? ` · ${ex.weightKg} kg` : ''}
                              </small>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="athlete-pre">{r.details}</p>
                      )}
                      <button
                        type="button"
                        className="button primary small"
                        onClick={() => startLiveRoutine(r)}
                      >
                        <Play size={15} /> Entrenar esta rutina
                      </button>
                    </article>
                  ))}
                  {!data.routines.length && !routineEditorOpen && (
                    <article className="personal-card personal-wide">
                      <p className="personal-muted">
                        Todavía no tienes rutinas. Crea tu primera rutina o pídele a Coach GymIA
                        abajo que genere y guarde una automáticamente para ti.
                      </p>
                    </article>
                  )}
                </div>

                {/* Coach GymIA · Entrenamiento (genera y guarda directo en Mis Rutinas) */}
                <article className="personal-card">
                  <div className="personal-card-title">
                    <div>
                      <span className="eyebrow">COACH GYMIA · ENTRENAMIENTO</span>
                      <h2>Genera tu rutina al instante</h2>
                    </div>
                    <Sparkles size={20} />
                  </div>
                  <p className="personal-muted">
                    Crea una rutina adaptada a tu nivel ({data.profile.experienceLevel || 'Intermedio'}),
                    objetivo y ficha médica, y se guarda automáticamente aquí en{' '}
                    <strong>Mis rutinas</strong>.
                  </p>
                  <div className="athlete-chip-row">
                    {(
                      [
                        ['general', 'Cuerpo completo'],
                        ['grasa', 'Bajar grasa'],
                        ['musculo', 'Ganar músculo'],
                        ['pierna', 'Pierna y glúteo'],
                        ['torso', 'Torso completo'],
                      ] as const
                    ).map(([focus, label]) => (
                      <button
                        key={focus}
                        type="button"
                        className="athlete-chip"
                        disabled={busy}
                        onClick={() =>
                          void sendAction({ action: 'coach.generateRoutine', focus })
                        }
                      >
                        <Sparkles size={12} /> Crear: {label}
                      </button>
                    ))}
                  </div>
                  <div className="athlete-chat-box">
                    {data.messages.slice(-6).map((m) => (
                      <div key={m.id} className="athlete-chat-pair">
                        <div className="athlete-bubble user">{m.question}</div>
                        <div className="athlete-bubble coach">{m.answer}</div>
                      </div>
                    ))}
                    {!data.messages.length && (
                      <small className="personal-muted">
                        Toca un botón arriba para guardar tu rutina o pregunta sobre ejercicios y
                        técnica.
                      </small>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                  <form
                    className="athlete-chat-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void askCoach(coachQuestion);
                    }}
                  >
                    <input
                      value={coachQuestion}
                      onChange={(e) => setCoachQuestion(e.target.value)}
                      placeholder="Pregunta sobre rutinas, series o descanso…"
                      minLength={2}
                      maxLength={1000}
                      required
                    />
                    <button className="button primary" disabled={busy}>
                      <Send size={16} /> Preguntar
                    </button>
                  </form>
                </article>
              </>
            )}

            {trainSub === 'sessions' && (
              <div className="personal-grid">
                <article className="personal-card">
                  <div className="personal-card-title">
                    <div>
                      <span className="eyebrow">
                        {editingWorkoutId ? 'EDITAR SESIÓN' : 'REGISTRAR O AGENDAR'}
                      </span>
                      <h2>{editingWorkoutId ? 'Actualizar sesión' : 'Entrenamiento'}</h2>
                    </div>
                    <CalendarDays size={20} />
                  </div>
                  <form className="personal-form" onSubmit={(e) => void saveWorkout(e)}>
                    <label className="personal-field">
                      Nombre del entrenamiento
                      <input
                        value={workoutTitle}
                        onChange={(e) => setWorkoutTitle(e.target.value)}
                        placeholder="Ej. Pierna fuerza o Cardio 30 min"
                        required
                        minLength={2}
                      />
                    </label>
                    <label className="personal-field">
                      Fecha y hora (pasada, hoy o futura)
                      <input
                        type="datetime-local"
                        value={workoutStartsAt}
                        onChange={(e) => setWorkoutStartsAt(e.target.value)}
                        required
                      />
                    </label>
                    <label className="personal-field">
                      Duración (min)
                      <input
                        type="number"
                        min={5}
                        max={360}
                        value={workoutDuration}
                        onChange={(e) => setWorkoutDuration(e.target.value)}
                        required
                      />
                    </label>
                    <label className="personal-field">
                      Notas (opcional)
                      <input
                        value={workoutNotes}
                        onChange={(e) => setWorkoutNotes(e.target.value)}
                        placeholder="Sensaciones, récord personal…"
                      />
                    </label>
                    <label className="athlete-checkbox">
                      <input
                        type="checkbox"
                        checked={workoutCompleted}
                        onChange={(e) => setWorkoutCompleted(e.target.checked)}
                      />
                      <span>Marcar como completado</span>
                    </label>
                    <div className="inline-actions">
                      <button className="button primary" disabled={busy}>
                        <Plus size={16} /> {editingWorkoutId ? 'Guardar cambios' : 'Guardar sesión'}
                      </button>
                      {editingWorkoutId && (
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => {
                            setEditingWorkoutId(null);
                            setWorkoutTitle('');
                            setWorkoutNotes('');
                          }}
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </form>
                </article>

                <article className="personal-card">
                  <div className="personal-card-title">
                    <div>
                      <span className="eyebrow">HISTORIAL</span>
                      <h2>Tus sesiones</h2>
                    </div>
                    <Clock3 size={20} />
                  </div>
                  <div className="personal-list">
                    {data.workouts.map((w) => (
                      <div key={w.id} className="athlete-item-row">
                        <div>
                          <strong>{w.title}</strong>
                          <span>
                            {new Date(w.startsAt).toLocaleString('es-MX', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {w.durationMinutes} min
                            {w.notes ? ` · ${w.notes}` : ''}
                          </span>
                        </div>
                        <div className="inline-actions">
                          <button
                            type="button"
                            className={`button small ${w.completedAt ? 'secondary' : 'primary'}`}
                            disabled={busy}
                            onClick={() =>
                              void sendAction({
                                action: 'workout.complete',
                                id: w.id,
                                completed: !w.completedAt,
                              })
                            }
                          >
                            <Check size={14} /> {w.completedAt ? 'Hecho' : 'Completar'}
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Editar sesión"
                            onClick={() => {
                              setEditingWorkoutId(w.id);
                              setWorkoutTitle(w.title);
                              setWorkoutStartsAt(toLocalDateTimeInput(new Date(w.startsAt)));
                              setWorkoutDuration(String(w.durationMinutes));
                              setWorkoutNotes(w.notes || '');
                              setWorkoutCompleted(Boolean(w.completedAt));
                            }}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Eliminar sesión"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar "${w.title}"?`)) {
                                void sendAction(
                                  { action: 'workout.delete', id: w.id },
                                  'Sesión eliminada.',
                                );
                              }
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {!data.workouts.length && (
                      <small>Aquí aparecerán tus entrenamientos completados y agendados.</small>
                    )}
                  </div>
                </article>
              </div>
            )}
          </section>
        )}

        {/* ======================== TAB 3: NUTRICIÓN ======================== */}
        {tab === 'nutrition' && (
          <section className="athlete-stack">
            <article className="personal-card">
              <div className="personal-card-title">
                <div>
                  <span className="eyebrow">RESUMEN DIARIO</span>
                  <h2>{mealFilter === 'yesterday' ? 'Macros de ayer' : 'Macros de hoy'}</h2>
                </div>
                <div className="athlete-filter-pills">
                  {(
                    [
                      ['today', 'Hoy'],
                      ['yesterday', 'Ayer'],
                      ['all', 'Historial'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      className={mealFilter === k ? 'active' : ''}
                      onClick={() => setMealFilter(k)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="athlete-macro-list four-col">
                {macroBar('Calorías', totals.calories, data.profile.dailyCalories, 'kcal', 'cal')}
                {macroBar('Proteína', totals.protein, data.profile.proteinGrams, 'g', 'prot')}
                {macroBar('Carbohidratos', totals.carbs, data.profile.carbsGrams, 'g', 'carb')}
                {macroBar('Grasas', totals.fat, data.profile.fatGrams, 'g', 'fat')}
              </div>

              {/* Daily Hydration Tracker */}
              <div className="athlete-water-bar">
                <div className="athlete-water-info">
                  <Droplets size={18} />
                  <div>
                    <strong>
                      Agua hoy: {data.profile.waterMlToday} / {data.profile.waterGoalMl} ml
                    </strong>
                    <div className="athlete-progress water">
                      <div
                        style={{
                          width: `${Math.min(100, Math.round((data.profile.waterMlToday / Math.max(1, data.profile.waterGoalMl)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy || data.profile.waterMlToday <= 0}
                    onClick={() => void sendAction({ action: 'water.add', deltaMl: -250 })}
                  >
                    -250 ml
                  </button>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() => void sendAction({ action: 'water.add', deltaMl: 250 })}
                  >
                    +1 vaso (250 ml)
                  </button>
                  <button
                    type="button"
                    className="button primary small"
                    disabled={busy}
                    onClick={() => void sendAction({ action: 'water.add', deltaMl: 500 })}
                  >
                    +500 ml
                  </button>
                </div>
              </div>
            </article>

            <div className="personal-grid">
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">
                      {editingMealId ? 'EDITAR COMIDA' : 'AUTOCOMPLETADO INTELIGENTE'}
                    </span>
                    <h2>{editingMealId ? 'Corregir registro' : 'Registrar comida'}</h2>
                  </div>
                  <Leaf size={20} />
                </div>
                <div className="athlete-chip-row">
                  {['Desayuno', 'Comida', 'Cena', 'Snack', 'Pre-entreno'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`athlete-chip ${mealName === preset ? 'active' : ''}`}
                      onClick={() => setMealName(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {/* Auto-macro Food Search (Gramos, Porción, Plato, Taza, Pieza, Cucharada + Escáner) */}
                <div className="food-finder">
                  <label className="personal-field">
                    Busca un alimento o escanea su código (calculamos macros solos)
                    <div className="food-search-box">
                      <Search size={16} />
                      <input
                        value={foodQuery}
                        onChange={(e) => searchFood(e.target.value)}
                        placeholder="Ej. pechuga de pollo, huevo, arroz, avena, tacos…"
                      />
                      <button
                        type="button"
                        className="button secondary small food-scan-btn"
                        onClick={() => setBarcodeScannerOpen(true)}
                        title="Escanear código de barras"
                      >
                        <ScanBarcode size={15} /> Escanear
                      </button>
                      {foodQuery && (
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Limpiar búsqueda"
                          onClick={() => {
                            setFoodQuery('');
                            setFoodResults([]);
                          }}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  </label>

                  {/* Quick 1-tap popular foods */}
                  {!foodQuery && !selectedFood && (
                    <div className="food-quick-row">
                      <small className="personal-muted">Rápidos:</small>
                      <div className="athlete-chip-row" style={{ marginBottom: 0 }}>
                        {QUICK_FOOD_PRESETS.slice(0, 8).map((presetName) => (
                          <button
                            key={presetName}
                            type="button"
                            className="athlete-chip"
                            onClick={() => {
                              const hit = searchLocalFoods(presetName, 1)[0];
                              if (hit) selectFoodItem(hit);
                            }}
                          >
                            + {presetName.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {foodSearching && (
                    <small className="personal-muted">Buscando valores nutricionales…</small>
                  )}
                  {foodResults.length > 0 && (
                    <div className="food-results-list" role="listbox">
                      {foodResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="food-result-item"
                          onClick={() => {
                            selectFoodItem(item);
                            setFoodResults([]);
                            setFoodQuery('');
                          }}
                        >
                          <div>
                            <strong>{item.name}</strong>
                            <small>
                              {item.servingLabel} · {item.source}
                            </small>
                          </div>
                          <span className="food-result-kcal">
                            <strong>{item.calories} kcal</strong>
                            <small>
                              P {item.proteinGrams}g · C {item.carbsGrams}g · G {item.fatGrams}g
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {mealPlate.length > 0 && (
                    <div className="meal-plate-list">
                      <small className="personal-muted" style={{ fontWeight: 700 }}>
                        Alimentos agregados a esta comida ({mealPlate.length}):
                      </small>
                      {mealPlate.map((item) => (
                        <div key={item.id} className="meal-plate-row">
                          <div>
                            <strong>{item.label}</strong>
                            <small>
                              {item.calories} kcal · P {item.proteinGrams}g · C {item.carbsGrams}g ·
                              G {item.fatGrams}g
                            </small>
                          </div>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Quitar alimento"
                            onClick={() => removeFromPlate(item.id)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedFood && (() => {
                    const currentUnit =
                      MEAL_MEASURE_UNITS.find((u) => u.key === measureUnit) ||
                      MEAL_MEASURE_UNITS[0];
                    const preview = computeFoodForUnit(selectedFood, measureUnit, measureAmount);
                    return (
                      <div className="food-portion-card">
                        <div className="athlete-row-between">
                          <div>
                            <strong>{selectedFood.name}</strong>
                            <small className="personal-muted" style={{ display: 'block' }}>
                              Referencia: {selectedFood.servingLabel} · ~{preview.estimatedGrams} g
                              calculados
                            </small>
                          </div>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Quitar alimento seleccionado"
                            onClick={() => {
                              setSelectedFood(null);
                              if (!mealPlate.length) {
                                setMealFoods('');
                                setMealCalories('');
                                setMealProtein('');
                                setMealCarbs('');
                                setMealFat('');
                                setAutoEstimatedNote('');
                              } else {
                                syncMealFromPlateAndSelection(
                                  mealPlate,
                                  null,
                                  measureUnit,
                                  measureAmount,
                                );
                              }
                            }}
                          >
                            <X size={15} />
                          </button>
                        </div>

                        {/* Measurement Unit Selector */}
                        <div className="food-unit-section">
                          <span className="food-unit-label">¿Cómo lo quieres medir?</span>
                          <div className="food-unit-pills">
                            {MEAL_MEASURE_UNITS.map((u) => (
                              <button
                                key={u.key}
                                type="button"
                                className={`athlete-chip ${measureUnit === u.key ? 'active' : ''}`}
                                onClick={() => updateMeasure(u.key)}
                              >
                                {u.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Quantity Input + Stepper + Quick Presets */}
                        <div className="food-portion-controls">
                          <div className="food-portion-stepper">
                            <button
                              type="button"
                              className="icon-button"
                              aria-label="Restar cantidad"
                              onClick={() =>
                                updateMeasure(measureUnit, measureAmount - currentUnit.step)
                              }
                            >
                              <Minus size={14} />
                            </button>
                            <input
                              type="number"
                              className="food-qty-input"
                              aria-label="Cantidad"
                              step={measureUnit === 'grams' ? 5 : 0.25}
                              min={measureUnit === 'grams' ? 5 : 0.25}
                              max={5000}
                              value={measureAmount}
                              onChange={(e) =>
                                updateMeasure(measureUnit, Number(e.target.value) || 0)
                              }
                            />
                            <span className="food-qty-unit">{currentUnit.short}</span>
                            <button
                              type="button"
                              className="icon-button"
                              aria-label="Sumar cantidad"
                              onClick={() =>
                                updateMeasure(measureUnit, measureAmount + currentUnit.step)
                              }
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                          <div className="athlete-chip-row" style={{ marginBottom: 0 }}>
                            {currentUnit.presets.map((p) => (
                              <button
                                key={p}
                                type="button"
                                className={`athlete-chip ${measureAmount === p ? 'active' : ''}`}
                                onClick={() => updateMeasure(measureUnit, p)}
                              >
                                {p}
                                {measureUnit === 'grams' ? 'g' : '×'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="inline-actions" style={{ justifyContent: 'space-between' }}>
                          <span className="food-estimate-badge">
                            {preview.calories} kcal · P {preview.proteinGrams}g · C{' '}
                            {preview.carbsGrams}g · G {preview.fatGrams}g
                          </span>
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={commitSelectedToPlate}
                          >
                            <Plus size={14} /> Sumar otro alimento
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <form
                  className="personal-form"
                  onSubmit={(e) => {
                    void saveMeal(e);
                  }}
                >
                  <label className="personal-field">
                    ¿Qué comiste? (también puedes escribir ej. &ldquo;200g pollo, 1 taza arroz y 2
                    tortillas&rdquo;)
                    <input
                      value={mealFoods}
                      onChange={(e) => handleFreeTextFoodChange(e.target.value)}
                      placeholder="Ej. 150g pechuga de pollo, 1 taza arroz y 1/2 aguacate"
                      required
                    />
                  </label>

                  {/* Auto-calculated Macro Preview (No manual math needed!) */}
                  <div className="auto-macro-summary">
                    <div className="auto-macro-head">
                      <span>
                        <Sparkles size={14} />{' '}
                        {autoEstimatedNote || 'Resumen nutricional de esta comida (automático)'}
                      </span>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setManualMacroEdit((v) => !v)}
                      >
                        {manualMacroEdit ? 'Ocultar edición' : 'Editar macros'}
                      </button>
                    </div>
                    <div className="auto-macro-pills">
                      <div>
                        <small>Calorías</small>
                        <strong>{Number(mealCalories) || 0} kcal</strong>
                      </div>
                      <div>
                        <small>Proteína</small>
                        <strong>{Number(mealProtein) || 0} g</strong>
                      </div>
                      <div>
                        <small>Carbos</small>
                        <strong>{Number(mealCarbs) || 0} g</strong>
                      </div>
                      <div>
                        <small>Grasas</small>
                        <strong>{Number(mealFat) || 0} g</strong>
                      </div>
                    </div>
                  </div>

                  {manualMacroEdit && (
                    <div className="personal-form-grid">
                      <label className="personal-field">
                        Calorías
                        <input
                          type="number"
                          min={0}
                          value={mealCalories}
                          onChange={(e) => setMealCalories(e.target.value)}
                        />
                      </label>
                      <label className="personal-field">
                        Proteína (g)
                        <input
                          type="number"
                          min={0}
                          value={mealProtein}
                          onChange={(e) => setMealProtein(e.target.value)}
                        />
                      </label>
                      <label className="personal-field">
                        Carbos (g)
                        <input
                          type="number"
                          min={0}
                          value={mealCarbs}
                          onChange={(e) => setMealCarbs(e.target.value)}
                        />
                      </label>
                      <label className="personal-field">
                        Grasas (g)
                        <input
                          type="number"
                          min={0}
                          value={mealFat}
                          onChange={(e) => setMealFat(e.target.value)}
                        />
                      </label>
                    </div>
                  )}

                  <div className="inline-actions">
                    <button
                      className="button primary"
                      disabled={busy || !mealFoods.trim()}
                    >
                      <Plus size={16} /> {editingMealId ? 'Guardar cambios' : 'Registrar comida'}
                    </button>
                    {(editingMealId || mealPlate.length > 0 || selectedFood) && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => {
                          setEditingMealId(null);
                          setMealFoods('');
                          setMealCalories('');
                          setMealProtein('');
                          setMealCarbs('');
                          setMealFat('');
                          setSelectedFood(null);
                          setMealPlate([]);
                          setAutoEstimatedNote('');
                          setManualMacroEdit(false);
                        }}
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                </form>
              </article>

              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">REGISTROS</span>
                    <h2>Comidas guardadas</h2>
                  </div>
                </div>
                {groupedMeals.length > 0 ? (
                  <div className="athlete-meal-groups">
                    {groupedMeals.map(([dateStr, items]) => (
                      <div key={dateStr} className="athlete-meal-group">
                        <strong className="athlete-date-divider">
                          {dateStr === todayKey
                            ? 'Hoy'
                            : dateStr === yesterdayKey
                              ? 'Ayer'
                              : new Date(`${dateStr}T12:00:00`).toLocaleDateString('es-MX', {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short',
                                })}
                        </strong>
                        {items.map((m) => (
                          <div key={m.id} className="athlete-item-row">
                            <div>
                              <strong>{m.mealName}</strong>
                              <span>{m.foods}</span>
                              <small>
                                {m.calories} kcal · P {m.proteinGrams}g · C {m.carbsGrams}g · G{' '}
                                {m.fatGrams}g
                              </small>
                            </div>
                            <div className="inline-actions">
                              <button
                                type="button"
                                className="icon-button"
                                title="Repetir hoy"
                                aria-label="Repetir esta comida hoy"
                                onClick={() =>
                                  void sendAction(
                                    {
                                      action: 'meal.save',
                                      mealName: m.mealName,
                                      foods: m.foods,
                                      calories: m.calories,
                                      proteinGrams: m.proteinGrams,
                                      carbsGrams: m.carbsGrams,
                                      fatGrams: m.fatGrams,
                                    },
                                    `"${m.mealName}" agregada a hoy.`,
                                  )
                                }
                              >
                                <Repeat size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                aria-label="Editar comida"
                                onClick={() => {
                                  setEditingMealId(m.id);
                                  setMealName(m.mealName);
                                  setMealFoods(m.foods);
                                  setMealCalories(String(m.calories));
                                  setMealProtein(String(m.proteinGrams));
                                  setMealCarbs(String(m.carbsGrams));
                                  setMealFat(String(m.fatGrams));
                                }}
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                aria-label="Eliminar comida"
                                onClick={() => {
                                  if (window.confirm(`¿Eliminar "${m.mealName}"?`)) {
                                    void sendAction(
                                      { action: 'meal.delete', id: m.id },
                                      'Comida eliminada.',
                                    );
                                  }
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="personal-muted">
                    No hay comidas registradas en este periodo. Agrega tu primera comida al lado.
                  </p>
                )}
              </article>

              <article className="personal-card personal-wide">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">COACH GYMIA · DIETA Y MACROS</span>
                    <h2>Mi plan de alimentación</h2>
                  </div>
                  <button
                    type="button"
                    className="button primary small"
                    disabled={busy}
                    onClick={() => void sendAction({ action: 'coach.generateDiet' })}
                  >
                    <Sparkles size={15} /> Generar y guardar dieta
                  </button>
                </div>
                <p className="personal-muted">
                  Coach GymIA arma un plan diario estimado con tu objetivo, peso y alergias, y lo
                  guarda aquí mismo para que lo consultes siempre.
                </p>
                <form
                  className="personal-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendAction(
                      { action: 'dietPlan.save', dietPlan: dietPlanDraft },
                      'Plan de alimentación guardado.',
                    );
                  }}
                >
                  <label className="personal-field">
                    Tu dieta guardada (editable)
                    <textarea
                      name="dietPlan"
                      rows={6}
                      maxLength={5000}
                      value={dietPlanDraft}
                      onChange={(e) => setDietPlanDraft(e.target.value)}
                      placeholder="Pulsa 'Generar y guardar dieta' o escribe aquí tu plan nutricional…"
                    />
                  </label>
                  <div className="inline-actions">
                    <button className="button primary" disabled={busy}>
                      Guardar cambios
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => void askCoach('¿Cuánto me falta hoy de proteína y calorías?')}
                    >
                      ¿Cuánto me falta hoy?
                    </button>
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={busy}
                      onClick={() => void askCoach('Calcula mis macros recomendados')}
                    >
                      Calcular mis macros
                    </button>
                  </div>
                </form>
                {data.messages.length > 0 && (
                  <div className="athlete-chat-box">
                    {data.messages.slice(-4).map((m) => (
                      <div key={m.id} className="athlete-chat-pair">
                        <div className="athlete-bubble user">{m.question}</div>
                        <div className="athlete-bubble coach">{m.answer}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form
                  className="athlete-chat-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askCoach(coachQuestion);
                  }}
                >
                  <input
                    value={coachQuestion}
                    onChange={(e) => setCoachQuestion(e.target.value)}
                    placeholder="Pregunta al Coach sobre calorías, proteína o alimentos…"
                    minLength={2}
                    maxLength={1000}
                    required
                  />
                  <button className="button primary" disabled={busy}>
                    <Send size={16} /> Preguntar
                  </button>
                </form>
              </article>
            </div>
          </section>
        )}

        {/* ======================== TAB 4: MI GYM ======================== */}
        {tab === 'gym' && (
          <section className="athlete-stack">
            {/* Identity: Permanent ID + Unique @username */}
            <article className="personal-card">
              <div className="personal-card-title">
                <div>
                  <span className="eyebrow">TU IDENTIDAD GYMIA</span>
                  <h2>Tu @usuario único e ID</h2>
                </div>
                <AtSign size={20} />
              </div>
              <p className="personal-muted">
                Elige un <strong>@usuario irrepetible</strong> vinculado a tu cuenta. Te sirve para
                vincular tu gimnasio rápido y registrar tus entradas/salidas en la pantalla del
                gimnasio sin escribir el ID largo.
              </p>

              <div className="athlete-identity-grid">
                <form
                  className="personal-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendAction({ action: 'username.set', username: usernameDraft }).then(
                      (ok) => ok && setUsernameStatus(null),
                    );
                  }}
                >
                  <label className="personal-field">
                    Tu @usuario único {data.user.canChangeUsername ? '' : '(definitivo)'}
                    <div className="athlete-username-input">
                      <span>@</span>
                      <input
                        value={usernameDraft}
                        onChange={(e) => checkUsername(e.target.value)}
                        placeholder="ej. carlos_fit"
                        minLength={3}
                        maxLength={24}
                        autoCapitalize="none"
                        autoCorrect="off"
                        disabled={!data.user.canChangeUsername}
                      />
                    </div>
                  </label>
                  {!data.user.canChangeUsername ? (
                    <small className="personal-muted">
                      <Lock size={12} /> Ya utilizaste tu único cambio de @usuario.
                    </small>
                  ) : (
                    <>
                      <small className="personal-muted">
                        {data.user.username
                          ? 'Te queda 1 único cambio disponible. Después quedará fijo.'
                          : 'Podrás cambiarlo una sola vez después de crearlo.'}
                      </small>
                      {usernameStatus && (
                        <small
                          className={
                            usernameStatus.available ? 'athlete-text-ok' : 'athlete-text-err'
                          }
                        >
                          {usernameStatus.available ? '✓ ' : '✕ '}
                          {usernameStatus.reason}
                        </small>
                      )}
                      <button
                        className="button primary small"
                        disabled={
                          busy ||
                          usernameChecking ||
                          !usernameDraft.trim() ||
                          (usernameStatus !== null && !usernameStatus.available) ||
                          usernameStatus?.isCurrent === true
                        }
                      >
                        {data.user.username ? 'Usar mi cambio único' : 'Guardar @usuario'}
                      </button>
                    </>
                  )}
                </form>

                <div className="personal-id athlete-id-box">
                  <span>
                    <Lock size={12} /> Tu ID permanente Gymia (no se modifica)
                  </span>
                  <strong>{data.profile.publicId}</strong>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => copyText(data.profile.publicId, 'publicId')}
                  >
                    {copiedKey === 'publicId' ? <Check size={15} /> : <Copy size={15} />}{' '}
                    {copiedKey === 'publicId' ? 'Copiado' : 'Copiar ID'}
                  </button>
                </div>
              </div>
            </article>

            {/* Linked Gymia Gyms */}
            {data.linkedGyms.length > 0 && (
              <div className="personal-grid">
                {data.linkedGyms.map((gym) => (
                  <article key={gym.tenantId} className="personal-card personal-wide">
                    <div className="personal-card-title">
                      <div>
                        <span className="eyebrow">GIMNASIO CONECTADO EN GYMIA</span>
                        <h2>{gym.tenantName}</h2>
                      </div>
                      <span className={`badge ${gym.openStatus.open ? 'green' : 'amber'}`}>
                        {gym.openStatus.open ? 'Abierto' : 'Cerrado'} · {gym.openStatus.label}
                      </span>
                    </div>

                    <div className="athlete-linked-grid">
                      <div className="athlete-pass-box">
                        <span className="eyebrow">ACCESO EN RECEPCIÓN / KIOSCO</span>
                        {gym.accessCode && (
                          <div className="athlete-short-code">
                            <small>Tu código corto (teclado)</small>
                            <strong>{gym.accessCode}</strong>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => copyText(gym.accessCode!, gym.tenantId)}
                            >
                              {copiedKey === gym.tenantId ? <Check size={14} /> : <Copy size={14} />}{' '}
                              {copiedKey === gym.tenantId ? 'Copiado' : 'Copiar código'}
                            </button>
                          </div>
                        )}
                        <div className="inline-actions">
                          <button
                            type="button"
                            className="button primary"
                            onClick={() =>
                              void openQr(
                                gym.tenantName,
                                `Credencial de ${gym.memberName}`,
                                gym.qrToken,
                                gym.accessCode ? `Código corto: ${gym.accessCode}` : undefined,
                              )
                            }
                          >
                            <QrCode size={17} /> Mostrar mi QR
                          </button>
                        </div>
                      </div>

                      <div className="athlete-membership-list">
                        <span className="eyebrow">MEMBRESÍA Y OCUPACIÓN</span>
                        {gym.occupancy !== null && (
                          <div className="athlete-occupancy-mini">
                            <div className="athlete-row-between">
                              <span>Personas dentro ahora</span>
                              <strong>
                                {gym.occupancy} / {gym.comfortableCapacity} cómodas
                              </strong>
                            </div>
                            <div className="athlete-progress">
                              <div
                                style={{
                                  width: `${Math.min(100, Math.round((gym.occupancy / Math.max(1, gym.capacity)) * 100))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                        {gym.memberships.map((m) => (
                          <div key={m.id} className="athlete-membership-box">
                            <div className="athlete-row-between">
                              <strong>{m.planName}</strong>
                              <span
                                className={`badge ${m.displayStatus === 'Activa' ? 'green' : 'amber'}`}
                              >
                                {m.displayStatus}
                              </span>
                            </div>
                            <small>
                              Del {new Date(m.startsAt).toLocaleDateString('es-MX')} al{' '}
                              {new Date(m.endsAt).toLocaleDateString('es-MX')}
                            </small>
                            {m.warning && (
                              <div className="athlete-warn-pill">
                                <AlertTriangle size={15} />
                                <span>{m.warning}</span>
                              </div>
                            )}
                            {(m.debtCents || 0) > 0 && (
                              <div className="athlete-warn-pill">
                                <AlertTriangle size={15} />
                                <span>
                                  Saldo pendiente en recepción: $
                                  {((m.debtCents || 0) / 100).toFixed(0)} MXN
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                        {!gym.memberships.length && (
                          <p className="personal-muted">
                            Aún no tienes una membresía asignada en este gimnasio.
                          </p>
                        )}
                      </div>
                    </div>

                    {gym.groupClasses && gym.groupClasses.length > 0 && (
                      <div style={{ marginTop: 18 }}>
                        <span className="eyebrow">CLASES GRUPALES DE TU GIMNASIO</span>
                        <div className="athlete-classes-grid" style={{ marginTop: 10 }}>
                          {gym.groupClasses.map((gc) => {
                            const full = gc.bookedCount >= gc.capacity && !gc.myBooked;
                            const isFixed = (gc.recurrenceDays || []).length > 0;
                            const dayLabels: Record<string, string> = {
                              LUN: 'Lun',
                              MAR: 'Mar',
                              MIE: 'Mié',
                              JUE: 'Jue',
                              VIE: 'Vie',
                              SAB: 'Sáb',
                              DOM: 'Dom',
                            };
                            const scheduleLabel = isFixed
                              ? `${(gc.recurrenceDays || []).map((d) => dayLabels[d] || d).join(' · ')} · ${gc.scheduleTime || ''}`
                              : new Date(gc.startsAt).toLocaleString('es-MX', {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                });
                            return (
                              <div key={gc.id} className="athlete-membership-box">
                                <div className="athlete-row-between">
                                  <strong>{gc.title}</strong>
                                  <span
                                    className={`badge ${
                                      gc.myBooked ? 'green' : !gc.canJoin ? 'amber' : full ? 'amber' : ''
                                    }`}
                                  >
                                    {gc.myBooked
                                      ? 'Vinculado ✓'
                                      : !gc.canJoin
                                        ? 'Requiere paquete'
                                        : `${gc.bookedCount}/${gc.capacity} lugares`}
                                  </span>
                                </div>
                                <small>
                                  {scheduleLabel} · {gc.durationMinutes} min
                                  {gc.room ? ` · ${gc.room}` : ''}
                                </small>
                                {gc.includedInPlans && gc.includedInPlans.length > 0 && (
                                  <small style={{ display: 'block', opacity: 0.85, marginTop: 2 }}>
                                    Paquetes: {gc.includedInPlans.join(', ')}
                                  </small>
                                )}
                                {gc.description && (
                                  <small style={{ display: 'block', opacity: 0.78, marginTop: 2 }}>
                                    {gc.description}
                                  </small>
                                )}
                                {!gc.myBooked && !gc.canJoin && gc.blockReason && (
                                  <div className="athlete-warn-pill" style={{ marginTop: 8 }}>
                                    <Lock size={14} />
                                    <span>{gc.blockReason}</span>
                                  </div>
                                )}
                                <div className="inline-actions" style={{ marginTop: 10 }}>
                                  {gc.myBooked ? (
                                    <button
                                      type="button"
                                      className="button secondary small"
                                      disabled={busy}
                                      onClick={() =>
                                        void sendAction(
                                          { action: 'class.unbook', classId: gc.id },
                                          'Te desvinculaste de la clase.',
                                        )
                                      }
                                    >
                                      Salir de la clase
                                    </button>
                                  ) : gc.canJoin ? (
                                    <button
                                      type="button"
                                      className="button primary small"
                                      disabled={busy || full}
                                      onClick={() =>
                                        void sendAction(
                                          { action: 'class.book', classId: gc.id },
                                          `¡Te vinculaste a ${gc.title}!`,
                                        )
                                      }
                                    >
                                      {full ? 'Clase llena' : 'Vincularme a esta clase'}
                                    </button>
                                  ) : (
                                    <button type="button" className="button secondary small" disabled>
                                      <Lock size={14} /> Adquiere paquete en recepción
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* Independent Gym Section (ALWAYS available even if gym is NOT registered!) */}
            <div className="personal-grid">
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">¿TU GYM NO ESTÁ EN GYMIA?</span>
                    <h2>Mi gimnasio independiente</h2>
                  </div>
                  <Building2 size={20} />
                </div>
                <p className="personal-muted">
                  Guarda los datos de tu gimnasio actual para llevar recordatorio de pago y tener tu
                  código de acceso a la mano.
                </p>
                <form
                  className="personal-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    void sendAction(
                      {
                        action: 'customGym.update',
                        customGymName: String(fd.get('customGymName') || ''),
                        customGymRenewalDate: String(fd.get('customGymRenewalDate') || '') || null,
                        customGymPassCode: String(fd.get('customGymPassCode') || ''),
                      },
                      'Datos de tu gimnasio guardados.',
                    );
                  }}
                >
                  <label className="personal-field">
                    Nombre de tu gimnasio
                    <input
                      name="customGymName"
                      defaultValue={data.profile.customGymName}
                      placeholder="Ej. Iron House, Smart Fit, Gym local…"
                    />
                  </label>
                  <label className="personal-field">
                    Fecha de próximo pago / corte
                    <input
                      name="customGymRenewalDate"
                      type="date"
                      defaultValue={toLocalDateInput(data.profile.customGymRenewalDate)}
                    />
                  </label>
                  <label className="personal-field">
                    Tu código o matrícula externa (opcional)
                    <input
                      name="customGymPassCode"
                      defaultValue={data.profile.customGymPassCode}
                      placeholder="Número de socio o texto de tu credencial"
                    />
                  </label>
                  <div className="inline-actions">
                    <button className="button primary" disabled={busy}>
                      Guardar mi gym
                    </button>
                    {data.profile.customGymPassCode && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() =>
                          void openQr(
                            data.profile.customGymName || 'Mi gimnasio',
                            'Tu código guardado',
                            data.profile.customGymPassCode,
                            `Código: ${data.profile.customGymPassCode}`,
                          )
                        }
                      >
                        <QrCode size={16} /> Ver como QR
                      </button>
                    )}
                  </div>
                </form>
              </article>

              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">ASISTENCIA Y RACHA</span>
                    <h2>Mis visitas al gym</h2>
                  </div>
                  <Flame size={20} />
                </div>
                <div className="athlete-checkin-stats">
                  <div>
                    <strong>{weekStats.visitsToday}</strong>
                    <small>Hoy</small>
                  </div>
                  <div>
                    <strong>{weekStats.visitsWeek}</strong>
                    <small>Últimos 7 días</small>
                  </div>
                  <div>
                    <strong>{weekStats.totalVisits}</strong>
                    <small>Total</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="button primary wide"
                  disabled={busy}
                  onClick={() =>
                    void sendAction(
                      { action: 'checkin.add' },
                      `Visita registrada en ${data.profile.customGymName || 'tu gimnasio'}.`,
                    )
                  }
                >
                  <CheckCircle2 size={18} /> Registrar visita manual de hoy
                </button>
                <div className="personal-list">
                  {data.gymVisits.slice(0, 8).map((v) => (
                    <div key={`gv-${v.id}`} className="athlete-item-row">
                      <div>
                        <strong>
                          {v.gymName}
                          {v.branchName ? ` · ${v.branchName}` : ''}
                        </strong>
                        <span>
                          Entrada:{' '}
                          {new Date(v.enteredAt).toLocaleString('es-MX', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {v.exitedAt
                            ? ` · Salida (${v.durationMinutes} min)`
                            : ' · Dentro ahora'}
                        </span>
                      </div>
                      <span className={`badge ${v.exitedAt ? 'neutral' : 'green'}`}>
                        {v.exitedAt ? 'Completada' : 'En gym'}
                      </span>
                    </div>
                  ))}
                  {data.checkins.slice(0, 8).map((c) => (
                    <div key={c.id} className="athlete-item-row">
                      <div>
                        <strong>{c.gymName}</strong>
                        <span>
                          {new Date(c.checkedAt).toLocaleString('es-MX', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Eliminar visita"
                        onClick={() =>
                          void sendAction(
                            { action: 'checkin.delete', id: c.id },
                            'Visita eliminada.',
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  {!data.gymVisits.length && !data.checkins.length && (
                    <small>
                      Tus entradas con QR/código en tu gimnasio y tus visitas manuales aparecerán
                      aquí.
                    </small>
                  )}
                </div>
              </article>
            </div>
          </section>
        )}

        {/* ======================== TAB 5: PERFIL ======================== */}
        {tab === 'profile' && (
          <section className="athlete-stack">
            <div className="personal-grid">
              {/* Profile Goals & Measures */}
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">TU PERFIL</span>
                    <h2>Objetivo y metas</h2>
                  </div>
                  <Activity size={20} />
                </div>
                <form
                  className="personal-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendAction(
                      {
                        action: 'profile.update',
                        goal: goalDraft,
                        weightKg: weightDraft === '' ? null : Number(weightDraft),
                        heightCm: heightDraft === '' ? null : Number(heightDraft),
                        dailyCalories: Number(calDraft),
                        proteinGrams: Number(protDraft),
                        carbsGrams: Number(carbsDraft),
                        fatGrams: Number(fatDraft),
                      },
                      'Metas actualizadas.',
                    );
                  }}
                >
                  <label className="personal-field">
                    Objetivo
                    <input
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      placeholder="Ej. Ganar masa muscular / Bajar grasa"
                      required
                    />
                  </label>
                  <div className="personal-form-grid">
                    <label className="personal-field">
                      Peso (kg)
                      <input
                        type="number"
                        min={20}
                        max={400}
                        step="0.1"
                        value={weightDraft}
                        onChange={(e) => setWeightDraft(e.target.value)}
                      />
                    </label>
                    <label className="personal-field">
                      Estatura (cm)
                      <input
                        type="number"
                        min={80}
                        max={250}
                        value={heightDraft}
                        onChange={(e) => setHeightDraft(e.target.value)}
                      />
                    </label>
                    <label className="personal-field">
                      Calorías / día
                      <input
                        type="number"
                        value={calDraft}
                        onChange={(e) => setCalDraft(e.target.value)}
                        required
                      />
                    </label>
                  </div>
                  <div className="personal-form-grid">
                    <label className="personal-field">
                      Proteína (g)
                      <input
                        type="number"
                        value={protDraft}
                        onChange={(e) => setProtDraft(e.target.value)}
                        required
                      />
                    </label>
                    <label className="personal-field">
                      Carbos (g)
                      <input
                        type="number"
                        value={carbsDraft}
                        onChange={(e) => setCarbsDraft(e.target.value)}
                        required
                      />
                    </label>
                    <label className="personal-field">
                      Grasas (g)
                      <input
                        type="number"
                        value={fatDraft}
                        onChange={(e) => setFatDraft(e.target.value)}
                        required
                      />
                    </label>
                  </div>
                  <div className="inline-actions">
                    <button className="button primary" disabled={busy}>
                      Guardar metas
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={autoSuggestMacros}
                    >
                      <Sparkles size={15} /> Sugerir macros
                    </button>
                  </div>
                </form>
              </article>

              {/* Weight Progress */}
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">PROGRESO CORPORAL</span>
                    <h2>Historial de peso</h2>
                  </div>
                  <Scale size={20} />
                </div>
                <form
                  className="athlete-chat-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!quickWeight) return;
                    void sendAction(
                      { action: 'weight.add', weightKg: Number(quickWeight) },
                      'Peso registrado.',
                    ).then((ok) => ok && setQuickWeight(''));
                  }}
                >
                  <input
                    type="number"
                    min={20}
                    max={400}
                    step="0.1"
                    placeholder="Peso hoy (ej. 74.5)"
                    value={quickWeight}
                    onChange={(e) => setQuickWeight(e.target.value)}
                    required
                  />
                  <button className="button primary" disabled={busy}>
                    <Plus size={16} /> Registrar
                  </button>
                </form>
                <div className="personal-list">
                  {data.weightLogs.slice(0, 8).map((entry, idx) => {
                    const prev = data.weightLogs[idx + 1];
                    const delta = prev ? +(entry.weightKg - prev.weightKg).toFixed(1) : null;
                    return (
                      <div key={entry.id} className="athlete-item-row">
                        <div>
                          <strong>
                            {entry.weightKg} kg{' '}
                            {delta !== null && delta !== 0 && (
                              <small className={delta < 0 ? 'athlete-text-ok' : 'personal-muted'}>
                                ({delta > 0 ? `+${delta}` : delta} kg)
                              </small>
                            )}
                          </strong>
                          <span>
                            {new Date(entry.loggedAt).toLocaleDateString('es-MX', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Eliminar registro de peso"
                          onClick={() =>
                            void sendAction(
                              { action: 'weight.delete', id: entry.id },
                              'Registro eliminado.',
                            )
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                  {!data.weightLogs.length && (
                    <small>Registra tu peso semanal para ver tu evolución.</small>
                  )}
                </div>
              </article>

              {/* Personal Notes (Full CRUD) */}
              <article className="personal-card">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">IDEAS Y RECORDATORIOS</span>
                    <h2>Notas personales</h2>
                  </div>
                  <NotebookPen size={20} />
                </div>
                <form className="personal-form" onSubmit={(e) => void saveNote(e)}>
                  <label className="personal-field">
                    Título
                    <input
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      required
                    />
                  </label>
                  <label className="personal-field">
                    Nota
                    <textarea
                      rows={3}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      required
                    />
                  </label>
                  <div className="inline-actions">
                    <button className="button primary" disabled={busy}>
                      <Plus size={16} /> {editingNoteId ? 'Actualizar nota' : 'Guardar nota'}
                    </button>
                    {editingNoteId && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => {
                          setEditingNoteId(null);
                          setNoteTitle('');
                          setNoteContent('');
                        }}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
                <div className="personal-list">
                  {data.notes.map((n) => (
                    <div key={n.id} className="athlete-item-row">
                      <div>
                        <strong>{n.title}</strong>
                        <span>{n.content}</span>
                      </div>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Editar nota"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setNoteTitle(n.title);
                            setNoteContent(n.content);
                          }}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Eliminar nota"
                          onClick={() =>
                            void sendAction({ action: 'note.delete', id: n.id }, 'Nota eliminada.')
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              {/* Subscription + Nutritionist */}
              <article className="personal-card personal-subscription">
                <div className="personal-card-title">
                  <div>
                    <span className="eyebrow">SUSCRIPCIÓN PERSONAL</span>
                    <h2>{data.profile.personalPlan === 'COACH' ? 'Gymia Plus' : 'Plan Gratis'}</h2>
                  </div>
                  <MessageCircle size={20} />
                </div>
                <p>Gratis: seguimiento personal, macros, escáner, check-ins y hasta 4 rutinas.</p>
                {data.profile.personalPlan === 'FREE' && (
                  <div className="billing-cycle-toggle" role="group" aria-label="Periodicidad">
                    <button
                      type="button"
                      className={plusBillingInterval === 'MONTHLY' ? 'active' : ''}
                      onClick={() => setPlusBillingInterval('MONTHLY')}
                    >
                      Mensual
                    </button>
                    <button
                      type="button"
                      className={plusBillingInterval === 'ANNUAL' ? 'active' : ''}
                      onClick={() => setPlusBillingInterval('ANNUAL')}
                    >
                      Anual <span className="billing-save-pill">1 mes gratis</span>
                    </button>
                  </div>
                )}
                <p>
                  <strong>
                    {plusBillingInterval === 'ANNUAL'
                      ? `Gymia Plus · $${(personalPlusPricing.annualCents / 100).toFixed(0)} MXN al año`
                      : `Gymia Plus · $${(personalPlusPricing.monthlyCents / 100).toFixed(0)} MXN al mes`}
                  </strong>
                  <br />
                  {plusBillingInterval === 'ANNUAL'
                    ? 'Pagas 11 meses y obtienes 12 (ahorras $99 MXN). '
                    : ''}
                  Rutinas ilimitadas e historial ampliado (90 días de comidas y 300 sesiones).
                </p>
                {data.profile.personalPlan === 'FREE' ? (
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() => setLegalCheckoutOpen(true)}
                  >
                    Continuar con Mercado Pago
                  </button>
                ) : (
                  <>
                    <span className="badge green">
                      {data.subscription?.status === 'CANCELLED'
                        ? 'Renovación cancelada'
                        : 'Plan activo'}
                    </span>
                    {data.subscription?.currentPeriodEnd && (
                      <small>
                        {data.subscription.status === 'CANCELLED' ? 'Acceso hasta ' : 'Vigente hasta '}
                        {new Date(data.subscription.currentPeriodEnd).toLocaleDateString('es-MX')}
                      </small>
                    )}
                    {data.subscription?.status !== 'CANCELLED' && (
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => void cancelPlan()}
                      >
                        Cancelar renovación
                      </button>
                    )}
                  </>
                )}
                <div className="personal-nutrition">
                  <strong>Nutriólogo humano</strong>
                  <p>
                    Deja una solicitud de interés para cuando activemos la red de nutriólogos (sin
                    costo ni compromiso).
                  </p>
                  <form
                    className="personal-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const fd = new FormData(el);
                      void sendAction(
                        {
                          action: 'nutritionist.request',
                          goal: String(fd.get('goal') || ''),
                          message: String(fd.get('message') || ''),
                        },
                        'Solicitud recibida.',
                      ).then((ok) => ok && el.reset());
                    }}
                  >
                    <label className="personal-field">
                      Tu objetivo
                      <input name="goal" required />
                    </label>
                    <label className="personal-field">
                      Qué necesitas
                      <textarea name="message" minLength={5} required rows={2} />
                    </label>
                    <button className="button secondary" disabled={busy}>
                      Solicitar información · sin costo
                    </button>
                  </form>
                  {data.requests.map((r) => (
                    <small key={r.id}>Solicitud recibida: {r.goal}</small>
                  ))}
                </div>
              </article>
            </div>
          </section>
        )}
        </div>

        <footer className="personal-footer">
          Tu cuenta personal de Gymia es tuya y funciona con o sin gimnasio registrado.
        </footer>
      </div>

      {/* Fixed Mobile Bottom Navigation */}
      <nav className="athlete-bottom-nav" aria-label="Menú inferior">
        {navItems.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Liquid Glass User Profile Sheet (Datos + QR + ID permanente + @usuario editable) */}
      {profileSheetOpen && (
        <div
          className="athlete-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setProfileSheetOpen(false);
          }}
        >
          <section
            className="athlete-modal athlete-profile-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Mi Perfil e Identidad Gymia"
          >
            <button
              type="button"
              className="icon-button athlete-modal-close"
              aria-label="Cerrar perfil"
              onClick={() => setProfileSheetOpen(false)}
            >
              <X size={20} />
            </button>

            <div className="profile-sheet-head">
              <div className="profile-avatar-uploader">
                <div className="profile-sheet-avatar">
                  {data.user.image ? (
                    <img src={data.user.image} alt={data.user.name} />
                  ) : (
                    data.user.name
                      .split(' ')
                      .slice(0, 2)
                      .map((n) => n[0])
                      .join('')
                      .toUpperCase()
                  )}
                </div>
                <label className="profile-avatar-cam" title="Subir o cambiar foto de perfil">
                  <Camera size={14} />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    disabled={avatarBusy}
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      if (picked) void uploadAvatar(picked);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
              <div className="profile-sheet-title">
                <span className="eyebrow">MI PERFIL Y CREDENCIAL</span>
                <h2>{data.user.name}</h2>
                <div className="athlete-inline-badges">
                  <span className="badge green">
                    {data.user.username ? `@${data.user.username}` : 'Sin @usuario aún'}
                  </span>
                  <span className="badge neutral">
                    {data.profile.personalPlan === 'COACH' ? 'Gymia Plus' : 'Plan Gratis'}
                  </span>
                  {data.user.image && (
                    <button
                      type="button"
                      className="text-button"
                      disabled={avatarBusy}
                      onClick={() => void removeAvatar()}
                      style={{ fontSize: 12, padding: 0 }}
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="athlete-subtabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={profileSheetTab === 'identity'}
                className={profileSheetTab === 'identity' ? 'active' : ''}
                onClick={() => setProfileSheetTab('identity')}
              >
                <QrCode size={14} /> Credencial, QR y @usuario
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileSheetTab === 'health'}
                className={profileSheetTab === 'health' ? 'active' : ''}
                onClick={() => setProfileSheetTab('health')}
              >
                <HeartPulse size={14} /> Mis datos, alergias y salud
              </button>
            </div>

            {profileSheetTab === 'identity' ? (
              <div className="profile-sheet-grid">
                {/* Left: Instant QR Pass */}
                <div className="profile-sheet-qr">
                  {data.linkedGyms.length > 1 && (
                    <select
                      className="ios-pill-select"
                      aria-label="Seleccionar gimnasio"
                      value={profileGymIndex}
                      onChange={(e) => setProfileGymIndex(Number(e.target.value))}
                    >
                      {data.linkedGyms.map((g, idx) => (
                        <option key={g.tenantId} value={idx}>
                          {g.tenantName}
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="eyebrow">
                    {data.linkedGyms[profileGymIndex]
                      ? data.linkedGyms[profileGymIndex].tenantName
                      : data.profile.customGymPassCode
                        ? data.profile.customGymName || 'CREDENCIAL GUARDADA'
                        : 'TU QR PERSONAL GYMIA'}
                  </span>
                  {profileQrUrl ? (
                    <img
                      src={profileQrUrl}
                      width={210}
                      height={210}
                      alt={`QR de ${data.user.name}`}
                      className="profile-sheet-qr-img"
                    />
                  ) : (
                    <div className="profile-sheet-qr-placeholder">Generando QR…</div>
                  )}
                  {data.linkedGyms[profileGymIndex]?.accessCode && (
                    <div className="profile-sheet-kiosk-code">
                      <small>Código corto para teclado</small>
                      <strong>{data.linkedGyms[profileGymIndex].accessCode}</strong>
                    </div>
                  )}
                  <small className="personal-muted">
                    Muestra este QR o ingresa tu <strong>@usuario</strong> en el teclado del
                    gimnasio. Tu foto ayuda a confirmar tu identidad.
                  </small>
                  {profileQrUrl && (
                    <a
                      className="button secondary small wide"
                      href={profileQrUrl}
                      download={`qr-${data.user.username || data.profile.publicId}.png`}
                    >
                      <QrCode size={15} /> Guardar QR
                    </a>
                  )}
                </div>

                {/* Right: 1-time editable unique @usuario + Immutable ID + Quick summary */}
                <div className="profile-sheet-details">
                  <form
                    className="profile-sheet-block"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendAction({ action: 'username.set', username: usernameDraft }).then(
                        (ok) => {
                          if (ok) setUsernameStatus(null);
                        },
                      );
                    }}
                  >
                    <div className="athlete-row-between">
                      <strong>Tu @usuario único</strong>
                      <small className="personal-muted">
                        {!data.user.canChangeUsername
                          ? 'Definitivo'
                          : data.user.username
                            ? '1 cambio disponible'
                            : 'Irrepetible'}
                      </small>
                    </div>
                    {!data.user.canChangeUsername ? (
                      <div className="profile-locked-handle">
                        <Lock size={15} />
                        <strong>@{data.user.username}</strong>
                        <small>Ya usaste tu único cambio permitido.</small>
                      </div>
                    ) : (
                      <>
                        <p className="personal-muted">
                          {data.user.username
                            ? 'Solo puedes cambiar tu @usuario una vez. El sistema verifica que nadie más lo tenga.'
                            : 'Elige tu @usuario irrepetible para entrar rápido al gym. Solo podrás cambiarlo una vez después.'}
                        </p>
                        <div className="athlete-username-input">
                          <span>@</span>
                          <input
                            value={usernameDraft}
                            onChange={(e) => checkUsername(e.target.value)}
                            placeholder="ej. carlos_fit"
                            minLength={3}
                            maxLength={24}
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            required
                          />
                        </div>
                        {usernameChecking && (
                          <small className="personal-muted">Verificando disponibilidad…</small>
                        )}
                        {!usernameChecking && usernameStatus && (
                          <small
                            className={
                              usernameStatus.available ? 'athlete-text-ok' : 'athlete-text-err'
                            }
                          >
                            {usernameStatus.available ? '✓ ' : '✕ '}
                            {usernameStatus.reason}
                          </small>
                        )}
                        <button
                          className="button primary small"
                          disabled={
                            busy ||
                            usernameChecking ||
                            !usernameDraft.trim() ||
                            (usernameStatus !== null && !usernameStatus.available) ||
                            usernameStatus?.isCurrent === true
                          }
                        >
                          <AtSign size={15} />{' '}
                          {data.user.username
                            ? 'Cambiar @usuario (última vez)'
                            : 'Guardar @usuario'}
                        </button>
                      </>
                    )}
                  </form>

                  {/* Immutable permanent ID */}
                  <div className="profile-sheet-block profile-sheet-id-lock">
                    <div className="athlete-row-between">
                      <span className="profile-lock-label">
                        <Lock size={14} /> ID permanente Gymia
                      </span>
                      <small className="personal-muted">No se modifica</small>
                    </div>
                    <div className="athlete-row-between">
                      <code className="profile-permanent-code">{data.profile.publicId}</code>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => copyText(data.profile.publicId, 'sheetPublicId')}
                      >
                        {copiedKey === 'sheetPublicId' ? <Check size={14} /> : <Copy size={14} />}{' '}
                        {copiedKey === 'sheetPublicId' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                  </div>

                  {/* Quick Summary of Contact & Health */}
                  <div className="profile-sheet-block">
                    <div className="athlete-row-between">
                      <strong>Resumen de cuenta</strong>
                      <button
                        type="button"
                        className="text-button"
                        style={{ fontSize: 12, padding: 0 }}
                        onClick={() => setProfileSheetTab('health')}
                      >
                        Editar todo
                      </button>
                    </div>
                    <div className="profile-data-list">
                      <div>
                        <span>
                          <Mail size={14} /> Correo
                        </span>
                        <strong>
                          {data.user.email}{' '}
                          <em className={data.user.emailVerified ? 'verified' : 'pending'}>
                            {data.user.emailVerified ? 'Verificado' : 'Pendiente'}
                          </em>
                        </strong>
                      </div>
                      <div>
                        <span>
                          <Phone size={14} /> Teléfono
                        </span>
                        <strong>
                          {data.user.phoneNumber || 'Sin teléfono'}{' '}
                          {data.user.phoneNumber && (
                            <em className={data.user.phoneNumberVerified ? 'verified' : 'pending'}>
                              {data.user.phoneNumberVerified ? 'Verificado' : 'Pendiente'}
                            </em>
                          )}
                        </strong>
                      </div>
                      {(data.profile.allergies || data.profile.medicalConditions) && (
                        <div>
                          <span>
                            <HeartPulse size={14} /> Ficha médica
                          </span>
                          <strong>
                            {[data.profile.allergies, data.profile.medicalConditions]
                              .filter(Boolean)
                              .join(' · ')}
                          </strong>
                        </div>
                      )}
                      <div>
                        <span>
                          <ShieldCheck size={14} /> Miembro desde
                        </span>
                        <strong>
                          {new Date(data.user.createdAt).toLocaleDateString('es-MX', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Editable Full Personal + Medical / Allergies / Disabilities / Emergency Form */
              <form
                className="profile-health-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void sendAction({
                    action: 'account.update',
                    name: String(fd.get('name') || ''),
                    email: String(fd.get('email') || ''),
                    phoneNumber: String(fd.get('phoneNumber') || ''),
                    birthDate: String(fd.get('birthDate') || '') || null,
                    gender: String(fd.get('gender') || ''),
                    bloodType: String(fd.get('bloodType') || ''),
                    experienceLevel: String(fd.get('experienceLevel') || 'Intermedio'),
                    allergies: String(fd.get('allergies') || ''),
                    medicalConditions: String(fd.get('medicalConditions') || ''),
                    emergencyContactName: String(fd.get('emergencyContactName') || ''),
                    emergencyContactPhone: String(fd.get('emergencyContactPhone') || ''),
                  });
                }}
              >
                <div className="profile-health-grid">
                  <label className="personal-field">
                    Nombre completo
                    <input name="name" defaultValue={data.user.name} required minLength={2} />
                  </label>
                  <label className="personal-field">
                    Correo electrónico
                    <input
                      name="email"
                      type="email"
                      defaultValue={data.user.email}
                      required
                      autoComplete="email"
                    />
                  </label>
                  <label className="personal-field">
                    Teléfono móvil
                    <input
                      name="phoneNumber"
                      type="tel"
                      defaultValue={data.user.phoneNumber || ''}
                      placeholder="+52 55 1234 5678"
                    />
                  </label>
                  <label className="personal-field">
                    Fecha de nacimiento
                    <input
                      name="birthDate"
                      type="date"
                      defaultValue={toLocalDateInput(data.profile.birthDate)}
                    />
                  </label>
                  <label className="personal-field">
                    Género (opcional)
                    <select name="gender" defaultValue={data.profile.gender}>
                      <option value="">Prefiero no decir</option>
                      <option value="Mujer">Mujer</option>
                      <option value="Hombre">Hombre</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </label>
                  <label className="personal-field">
                    Nivel de experiencia
                    <select
                      name="experienceLevel"
                      defaultValue={
                        data.profile.experienceLevel === 'BEGINNER'
                          ? 'Principiante'
                          : data.profile.experienceLevel === 'ADVANCED'
                            ? 'Avanzado'
                            : data.profile.experienceLevel === 'INTERMEDIATE'
                              ? 'Intermedio'
                              : data.profile.experienceLevel || 'Intermedio'
                      }
                    >
                      <option value="Principiante">Principiante</option>
                      <option value="Intermedio">Intermedio</option>
                      <option value="Avanzado">Avanzado</option>
                    </select>
                  </label>
                  <label className="personal-field">
                    Tipo de sangre (opcional)
                    <select name="bloodType" defaultValue={data.profile.bloodType}>
                      <option value="">Sin especificar</option>
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="personal-field">
                    Contacto de emergencia (nombre)
                    <input
                      name="emergencyContactName"
                      defaultValue={data.profile.emergencyContactName}
                      placeholder="Ej. Mamá / Pareja / Familiar"
                    />
                  </label>
                  <label className="personal-field">
                    Teléfono de emergencia
                    <input
                      name="emergencyContactPhone"
                      type="tel"
                      defaultValue={data.profile.emergencyContactPhone}
                      placeholder="+52 55 0000 0000"
                    />
                  </label>
                </div>

                <label className="personal-field">
                  Alergias (medicamentos, alimentos o ninguna)
                  <input
                    name="allergies"
                    defaultValue={data.profile.allergies}
                    placeholder="Ej. Penicilina, frutos secos, ninguna…"
                  />
                </label>

                <label className="personal-field">
                  Condiciones médicas, lesiones o alguna discapacidad
                  <textarea
                    name="medicalConditions"
                    rows={3}
                    defaultValue={data.profile.medicalConditions}
                    placeholder="Ej. Asma, lesión de rodilla, movilidad reducida, diabetes, ninguna…"
                  />
                </label>

                <div className="inline-actions">
                  <button className="button primary" disabled={busy}>
                    <Check size={16} /> Guardar mis datos y ficha médica
                  </button>
                </div>
              </form>
            )}

            <div className="profile-sheet-footer">
              {!data.user.emailVerified && !data.user.phoneNumberVerified && (
                <Link className="button secondary small" href="/verify-account">
                  Verificar correo / teléfono
                </Link>
              )}
              <button
                type="button"
                className="button secondary small"
                onClick={() => {
                  setProfileSheetOpen(false);
                  setTab('profile');
                }}
              >
                Editar metas y medidas
              </button>
              <button
                type="button"
                className="button secondary small profile-logout-btn"
                onClick={() => void authClient.signOut().then(() => location.assign('/login'))}
              >
                <LogOut size={15} /> Cerrar sesión
              </button>
            </div>
          </section>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div
          className="athlete-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQrModal(null);
          }}
        >
          <section className="athlete-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="icon-button athlete-modal-close"
              aria-label="Cerrar"
              onClick={() => setQrModal(null)}
            >
              <X size={20} />
            </button>
            <span className="eyebrow">CREDENCIAL DE ACCESO</span>
            <h2>{qrModal.title}</h2>
            <p className="personal-muted">{qrModal.subtitle}</p>
            <img src={qrModal.url} width={280} height={280} alt={`QR de acceso de ${qrModal.title}`} />
            {qrModal.codeLabel && <strong className="athlete-modal-code">{qrModal.codeLabel}</strong>}
            <div className="inline-actions">
              <a className="button primary" href={qrModal.url} download="credencial-gymia.png">
                Guardar imagen
              </a>
              <button type="button" className="button secondary" onClick={() => setQrModal(null)}>
                Cerrar
              </button>
            </div>
          </section>
        </div>
      )}

      <BarcodeFoodScanner
        open={barcodeScannerOpen}
        onClose={() => setBarcodeScannerOpen(false)}
        onFound={(item) => {
          selectFoodItem(item);
          setNotice(`Alimento detectado: ${item.name} (valores estimados).`);
        }}
      />

      <LegalCheckoutDialog
        open={legalCheckoutOpen}
        flow="PERSONAL_PLUS"
        planName="Gymia Plus personal"
        price={String(
          (plusBillingInterval === 'ANNUAL'
            ? personalPlusPricing.annualCents
            : personalPlusPricing.monthlyCents) / 100,
        )}
        billingInterval={plusBillingInterval}
        released={legalCheckoutReady}
        busy={busy}
        onClose={() => setLegalCheckoutOpen(false)}
        onConfirm={(acceptance) => void checkout(acceptance)}
      />
    </main>
  );
}
