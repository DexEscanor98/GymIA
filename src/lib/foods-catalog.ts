export type MealMeasureUnit = 'grams' | 'serving' | 'plate' | 'cup' | 'piece' | 'tbsp';

export const MEAL_MEASURE_UNITS: {
  key: MealMeasureUnit;
  label: string;
  short: string;
  defaultAmount: number;
  step: number;
  presets: number[];
}[] = [
  { key: 'grams', label: 'Gramos (g)', short: 'g', defaultAmount: 150, step: 25, presets: [50, 100, 150, 200, 250] },
  { key: 'serving', label: 'Porción', short: 'porción(es)', defaultAmount: 1, step: 0.5, presets: [0.5, 1, 1.5, 2] },
  { key: 'plate', label: 'Plato', short: 'plato(s)', defaultAmount: 1, step: 0.5, presets: [0.5, 1, 1.5, 2] },
  { key: 'cup', label: 'Taza', short: 'taza(s)', defaultAmount: 1, step: 0.5, presets: [0.5, 1, 1.5, 2] },
  { key: 'piece', label: 'Pieza', short: 'pieza(s)', defaultAmount: 1, step: 1, presets: [1, 2, 3, 4] },
  { key: 'tbsp', label: 'Cucharada', short: 'cda(s)', defaultAmount: 1, step: 1, presets: [1, 2, 3] },
];

export type FoodNutritionItem = {
  id: string;
  name: string;
  servingLabel: string;
  gramsPerServing: number;
  defaultUnit?: MealMeasureUnit;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  source: string;
};

type RawCatalogItem = Omit<FoodNutritionItem, 'id' | 'source' | 'gramsPerServing'> & {
  gramsPerServing?: number;
};

function inferGramsFromLabel(servingLabel: string): number {
  const m = servingLabel.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
  if (m) return Math.max(10, Math.round(Number(m[1])));
  if (/plato|bowl/i.test(servingLabel)) return 300;
  if (/tacos|piezas|enchiladas/i.test(servingLabel)) return 210;
  if (/taza|vaso/i.test(servingLabel)) return 200;
  if (/cucharada/i.test(servingLabel)) return 15;
  if (/rebanada|tostada|tortilla/i.test(servingLabel)) return 35;
  if (/huevo|plátano|manzana|naranja|pieza/i.test(servingLabel)) return 100;
  return 100;
}

const CATALOG: RawCatalogItem[] = [
  // Proteínas
  { name: 'Pechuga de pollo asada', servingLabel: '100 g', gramsPerServing: 100, defaultUnit: 'grams', calories: 165, proteinGrams: 31, carbsGrams: 0, fatGrams: 4 },
  { name: 'Pollo deshebrado', servingLabel: '100 g', gramsPerServing: 100, defaultUnit: 'grams', calories: 170, proteinGrams: 30, carbsGrams: 0, fatGrams: 5 },
  { name: 'Huevo entero', servingLabel: '1 pieza (50 g)', gramsPerServing: 50, defaultUnit: 'piece', calories: 72, proteinGrams: 6, carbsGrams: 1, fatGrams: 5 },
  { name: 'Huevos revueltos', servingLabel: '2 piezas (110 g)', gramsPerServing: 110, defaultUnit: 'serving', calories: 180, proteinGrams: 13, carbsGrams: 2, fatGrams: 13 },
  { name: 'Claras de huevo', servingLabel: '3 piezas (100 g)', gramsPerServing: 100, defaultUnit: 'grams', calories: 52, proteinGrams: 11, carbsGrams: 1, fatGrams: 0 },
  { name: 'Atún en agua (lata drenada)', servingLabel: '1 lata (100 g)', gramsPerServing: 100, defaultUnit: 'grams', calories: 116, proteinGrams: 26, carbsGrams: 0, fatGrams: 1 },
  { name: 'Atún en aceite', servingLabel: '1 lata (100 g)', gramsPerServing: 100, defaultUnit: 'grams', calories: 198, proteinGrams: 29, carbsGrams: 0, fatGrams: 8 },
  { name: 'Salmón a la plancha', servingLabel: '120 g', gramsPerServing: 120, defaultUnit: 'grams', calories: 250, proteinGrams: 26, carbsGrams: 0, fatGrams: 16 },
  { name: 'Filete de pescado blanco / tilapia', servingLabel: '120 g', gramsPerServing: 120, defaultUnit: 'grams', calories: 135, proteinGrams: 28, carbsGrams: 0, fatGrams: 2 },
  { name: 'Carne de res magra / bistec', servingLabel: '100 g', gramsPerServing: 100, defaultUnit: 'grams', calories: 190, proteinGrams: 26, carbsGrams: 0, fatGrams: 9 },
  { name: 'Carne molida de res magra', servingLabel: '100 g', gramsPerServing: 100, defaultUnit: 'grams', calories: 215, proteinGrams: 25, carbsGrams: 0, fatGrams: 12 },
  { name: 'Pechuga de pavo en rebanadas', servingLabel: '2 rebanadas (60 g)', gramsPerServing: 60, defaultUnit: 'grams', calories: 66, proteinGrams: 12, carbsGrams: 2, fatGrams: 1 },
  { name: 'Jamón de pavo', servingLabel: '2 rebanadas (50 g)', gramsPerServing: 50, defaultUnit: 'grams', calories: 60, proteinGrams: 10, carbsGrams: 2, fatGrams: 1 },
  { name: 'Proteína Whey (scoop)', servingLabel: '1 scoop (30 g)', gramsPerServing: 30, defaultUnit: 'serving', calories: 120, proteinGrams: 24, carbsGrams: 3, fatGrams: 2 },
  { name: 'Licuado de proteína con leche y plátano', servingLabel: '1 vaso (400 ml)', gramsPerServing: 400, defaultUnit: 'serving', calories: 340, proteinGrams: 32, carbsGrams: 40, fatGrams: 6 },
  { name: 'Yogur griego natural sin azúcar', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 100, proteinGrams: 15, carbsGrams: 6, fatGrams: 1 },
  { name: 'Queso panela', servingLabel: '50 g', gramsPerServing: 50, defaultUnit: 'grams', calories: 125, proteinGrams: 10, carbsGrams: 2, fatGrams: 9 },
  { name: 'Queso cottage', servingLabel: '1/2 taza (110 g)', gramsPerServing: 110, defaultUnit: 'grams', calories: 105, proteinGrams: 13, carbsGrams: 4, fatGrams: 4 },
  { name: 'Queso Oaxaca', servingLabel: '40 g', gramsPerServing: 40, defaultUnit: 'grams', calories: 125, proteinGrams: 9, carbsGrams: 1, fatGrams: 9 },
  { name: 'Leche descremada / light', servingLabel: '1 taza (250 ml)', gramsPerServing: 250, defaultUnit: 'cup', calories: 90, proteinGrams: 8, carbsGrams: 12, fatGrams: 1 },
  { name: 'Leche entera', servingLabel: '1 taza (250 ml)', gramsPerServing: 250, defaultUnit: 'cup', calories: 150, proteinGrams: 8, carbsGrams: 12, fatGrams: 8 },
  { name: 'Leche de almendra sin azúcar', servingLabel: '1 taza (250 ml)', gramsPerServing: 250, defaultUnit: 'cup', calories: 35, proteinGrams: 1, carbsGrams: 1, fatGrams: 3 },
  { name: 'Tofu firme', servingLabel: '100 g', gramsPerServing: 100, defaultUnit: 'grams', calories: 144, proteinGrams: 16, carbsGrams: 3, fatGrams: 8 },

  // Carbohidratos y cereales
  { name: 'Arroz blanco cocido', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 195, proteinGrams: 4, carbsGrams: 42, fatGrams: 0 },
  { name: 'Arroz integral cocido', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 170, proteinGrams: 4, carbsGrams: 36, fatGrams: 1 },
  { name: 'Avena cocida / hojuelas', servingLabel: '1/2 taza seca (45 g)', gramsPerServing: 45, defaultUnit: 'grams', calories: 170, proteinGrams: 6, carbsGrams: 29, fatGrams: 3 },
  { name: 'Tortilla de maíz', servingLabel: '1 pieza (30 g)', gramsPerServing: 30, defaultUnit: 'piece', calories: 64, proteinGrams: 2, carbsGrams: 13, fatGrams: 1 },
  { name: 'Tortilla de harina', servingLabel: '1 pieza (40 g)', gramsPerServing: 40, defaultUnit: 'piece', calories: 120, proteinGrams: 3, carbsGrams: 20, fatGrams: 3 },
  { name: 'Pan integral de caja', servingLabel: '1 rebanada (30 g)', gramsPerServing: 30, defaultUnit: 'piece', calories: 75, proteinGrams: 3, carbsGrams: 13, fatGrams: 1 },
  { name: 'Pan blanco / bolillo', servingLabel: '1/2 bolillo (45 g)', gramsPerServing: 45, defaultUnit: 'piece', calories: 125, proteinGrams: 4, carbsGrams: 25, fatGrams: 1 },
  { name: 'Pasta / espagueti cocido', servingLabel: '1 taza (140 g)', gramsPerServing: 140, defaultUnit: 'cup', calories: 220, proteinGrams: 8, carbsGrams: 43, fatGrams: 1 },
  { name: 'Papa cocida o al horno', servingLabel: '1 mediana (150 g)', gramsPerServing: 150, defaultUnit: 'grams', calories: 130, proteinGrams: 3, carbsGrams: 30, fatGrams: 0 },
  { name: 'Camote cocido', servingLabel: '1 mediano (150 g)', gramsPerServing: 150, defaultUnit: 'grams', calories: 135, proteinGrams: 2, carbsGrams: 31, fatGrams: 0 },
  { name: 'Frijoles cocidos de la olla', servingLabel: '1/2 taza (90 g)', gramsPerServing: 90, defaultUnit: 'cup', calories: 115, proteinGrams: 7, carbsGrams: 20, fatGrams: 1 },
  { name: 'Lentejas cocidas', servingLabel: '1 taza (190 g)', gramsPerServing: 190, defaultUnit: 'cup', calories: 220, proteinGrams: 17, carbsGrams: 38, fatGrams: 1 },
  { name: 'Quinoa cocida', servingLabel: '1 taza (185 g)', gramsPerServing: 185, defaultUnit: 'cup', calories: 222, proteinGrams: 8, carbsGrams: 39, fatGrams: 4 },
  { name: 'Tostada horneada de maíz', servingLabel: '1 pieza (14 g)', gramsPerServing: 14, defaultUnit: 'piece', calories: 50, proteinGrams: 1, carbsGrams: 10, fatGrams: 1 },
  { name: 'Galletas de arroz / tortitas', servingLabel: '2 piezas (18 g)', gramsPerServing: 18, defaultUnit: 'piece', calories: 70, proteinGrams: 2, carbsGrams: 15, fatGrams: 0 },
  { name: 'Granola', servingLabel: '1/2 taza (50 g)', gramsPerServing: 50, defaultUnit: 'grams', calories: 220, proteinGrams: 5, carbsGrams: 32, fatGrams: 8 },
  { name: 'Hot cakes / pancakes de avena', servingLabel: '2 piezas (120 g)', gramsPerServing: 120, defaultUnit: 'serving', calories: 260, proteinGrams: 11, carbsGrams: 38, fatGrams: 7 },

  // Frutas y verduras
  { name: 'Plátano / banana', servingLabel: '1 pieza mediana (118 g)', gramsPerServing: 118, defaultUnit: 'piece', calories: 105, proteinGrams: 1, carbsGrams: 27, fatGrams: 0 },
  { name: 'Manzana', servingLabel: '1 pieza mediana (180 g)', gramsPerServing: 180, defaultUnit: 'piece', calories: 95, proteinGrams: 0, carbsGrams: 25, fatGrams: 0 },
  { name: 'Fresas', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 50, proteinGrams: 1, carbsGrams: 12, fatGrams: 0 },
  { name: 'Papaya picada', servingLabel: '1 taza (145 g)', gramsPerServing: 145, defaultUnit: 'cup', calories: 62, proteinGrams: 1, carbsGrams: 16, fatGrams: 0 },
  { name: 'Mango', servingLabel: '1 taza (165 g)', gramsPerServing: 165, defaultUnit: 'cup', calories: 99, proteinGrams: 1, carbsGrams: 25, fatGrams: 1 },
  { name: 'Naranja', servingLabel: '1 pieza (130 g)', gramsPerServing: 130, defaultUnit: 'piece', calories: 62, proteinGrams: 1, carbsGrams: 15, fatGrams: 0 },
  { name: 'Uvas', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 104, proteinGrams: 1, carbsGrams: 27, fatGrams: 0 },
  { name: 'Brócoli cocido', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 52, proteinGrams: 4, carbsGrams: 10, fatGrams: 0 },
  { name: 'Ensalada verde mixta', servingLabel: '1 plato (150 g)', gramsPerServing: 150, defaultUnit: 'plate', calories: 35, proteinGrams: 2, carbsGrams: 6, fatGrams: 0 },
  { name: 'Nopales asados', servingLabel: '1 taza (150 g)', gramsPerServing: 150, defaultUnit: 'cup', calories: 25, proteinGrams: 2, carbsGrams: 5, fatGrams: 0 },

  // Grasas saludables
  { name: 'Aguacate', servingLabel: '1/2 pieza (75 g)', gramsPerServing: 75, defaultUnit: 'grams', calories: 120, proteinGrams: 2, carbsGrams: 6, fatGrams: 11 },
  { name: 'Crema de cacahuate / maní', servingLabel: '1 cucharada (16 g)', gramsPerServing: 16, defaultUnit: 'tbsp', calories: 95, proteinGrams: 4, carbsGrams: 3, fatGrams: 8 },
  { name: 'Almendras', servingLabel: '1 puño (28 g)', gramsPerServing: 28, defaultUnit: 'grams', calories: 165, proteinGrams: 6, carbsGrams: 6, fatGrams: 14 },
  { name: 'Nueces', servingLabel: '1 puño (28 g)', gramsPerServing: 28, defaultUnit: 'grams', calories: 185, proteinGrams: 4, carbsGrams: 4, fatGrams: 18 },
  { name: 'Aceite de oliva', servingLabel: '1 cucharada (14 g)', gramsPerServing: 14, defaultUnit: 'tbsp', calories: 120, proteinGrams: 0, carbsGrams: 0, fatGrams: 14 },
  { name: 'Semillas de chía', servingLabel: '1 cucharada (15 g)', gramsPerServing: 15, defaultUnit: 'tbsp', calories: 73, proteinGrams: 3, carbsGrams: 6, fatGrams: 5 },

  // Platillos típicos y snacks
  { name: 'Tacos al pastor', servingLabel: '3 tacos (210 g)', gramsPerServing: 210, defaultUnit: 'serving', calories: 420, proteinGrams: 24, carbsGrams: 42, fatGrams: 18 },
  { name: 'Tacos de bistec / asada', servingLabel: '3 tacos (220 g)', gramsPerServing: 220, defaultUnit: 'serving', calories: 430, proteinGrams: 30, carbsGrams: 39, fatGrams: 17 },
  { name: 'Tacos de pollo', servingLabel: '3 tacos (210 g)', gramsPerServing: 210, defaultUnit: 'serving', calories: 360, proteinGrams: 28, carbsGrams: 38, fatGrams: 10 },
  { name: 'Quesadilla de queso', servingLabel: '1 pieza (90 g)', gramsPerServing: 90, defaultUnit: 'piece', calories: 190, proteinGrams: 10, carbsGrams: 15, fatGrams: 10 },
  { name: 'Sincronizada de jamón y queso', servingLabel: '1 pieza (140 g)', gramsPerServing: 140, defaultUnit: 'piece', calories: 340, proteinGrams: 17, carbsGrams: 36, fatGrams: 14 },
  { name: 'Chilaquiles con pollo', servingLabel: '1 plato (300 g)', gramsPerServing: 300, defaultUnit: 'plate', calories: 490, proteinGrams: 28, carbsGrams: 48, fatGrams: 21 },
  { name: 'Enchiladas verdes de pollo', servingLabel: '3 piezas (280 g)', gramsPerServing: 280, defaultUnit: 'plate', calories: 460, proteinGrams: 30, carbsGrams: 42, fatGrams: 19 },
  { name: 'Sándwich de pechuga de pavo', servingLabel: '1 pieza (160 g)', gramsPerServing: 160, defaultUnit: 'piece', calories: 290, proteinGrams: 22, carbsGrams: 30, fatGrams: 8 },
  { name: 'Hamburguesa sencilla de res', servingLabel: '1 pieza (220 g)', gramsPerServing: 220, defaultUnit: 'piece', calories: 480, proteinGrams: 27, carbsGrams: 40, fatGrams: 23 },
  { name: 'Pizza de pepperoni', servingLabel: '1 rebanada (110 g)', gramsPerServing: 110, defaultUnit: 'piece', calories: 295, proteinGrams: 13, carbsGrams: 34, fatGrams: 12 },
  { name: 'Ensalada César con pollo', servingLabel: '1 plato (280 g)', gramsPerServing: 280, defaultUnit: 'plate', calories: 380, proteinGrams: 32, carbsGrams: 16, fatGrams: 21 },
  { name: 'Bowl de pollo, arroz y aguacate', servingLabel: '1 plato / bowl (350 g)', gramsPerServing: 350, defaultUnit: 'plate', calories: 520, proteinGrams: 38, carbsGrams: 52, fatGrams: 17 },
  { name: 'Café americano sin azúcar', servingLabel: '1 taza (240 ml)', gramsPerServing: 240, defaultUnit: 'cup', calories: 5, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
  { name: 'Café con leche (latte)', servingLabel: '1 taza (300 ml)', gramsPerServing: 300, defaultUnit: 'cup', calories: 130, proteinGrams: 7, carbsGrams: 12, fatGrams: 6 },
  { name: 'Barra de proteína', servingLabel: '1 barra (60 g)', gramsPerServing: 60, defaultUnit: 'piece', calories: 210, proteinGrams: 20, carbsGrams: 20, fatGrams: 7 },
  { name: 'Jugo de naranja natural', servingLabel: '1 vaso (250 ml)', gramsPerServing: 250, defaultUnit: 'cup', calories: 112, proteinGrams: 2, carbsGrams: 26, fatGrams: 0 },
  { name: 'Refresco regular', servingLabel: '1 lata (355 ml)', gramsPerServing: 355, defaultUnit: 'serving', calories: 140, proteinGrams: 0, carbsGrams: 39, fatGrams: 0 },
  { name: 'Refresco sin azúcar / Zero', servingLabel: '1 lata (355 ml)', gramsPerServing: 355, defaultUnit: 'serving', calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
];

export const QUICK_FOOD_PRESETS = [
  'Pechuga de pollo asada',
  'Huevo entero',
  'Arroz blanco cocido',
  'Avena cocida / hojuelas',
  'Atún en agua (lata drenada)',
  'Tortilla de maíz',
  'Plátano / banana',
  'Aguacate',
  'Proteína Whey (scoop)',
  'Tacos de bistec / asada',
];

function toItem(item: RawCatalogItem, idx: number): FoodNutritionItem {
  return {
    ...item,
    id: `local-${idx}`,
    gramsPerServing: item.gramsPerServing ?? inferGramsFromLabel(item.servingLabel),
    source: 'Catálogo Gymia (estimado)',
  };
}

/**
 * Calcula calorías y macros exactos según unidad elegida (gramos, porción, plato, taza, pieza o cucharada).
 */
export function computeFoodForUnit(
  item: FoodNutritionItem,
  unit: MealMeasureUnit,
  amount: number,
): {
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  estimatedGrams: number;
  label: string;
} {
  const safeAmt = Math.max(0.1, Math.min(5000, Number.isFinite(amount) ? amount : 1));
  const baseGrams = Math.max(10, item.gramsPerServing || inferGramsFromLabel(item.servingLabel));

  let factor = safeAmt;
  let estimatedGrams = Math.round(baseGrams * safeAmt);
  let unitText = `${safeAmt} porción(es)`;

  if (unit === 'grams') {
    factor = safeAmt / baseGrams;
    estimatedGrams = Math.round(safeAmt);
    unitText = `${estimatedGrams} g`;
  } else if (unit === 'plate') {
    const plateGrams = item.defaultUnit === 'plate' ? baseGrams : Math.max(baseGrams, 260);
    factor = (safeAmt * plateGrams) / baseGrams;
    estimatedGrams = Math.round(safeAmt * plateGrams);
    unitText = `${safeAmt} plato${safeAmt === 1 ? '' : 's'} (~${estimatedGrams} g)`;
  } else if (unit === 'cup') {
    const cupGrams = item.defaultUnit === 'cup' ? baseGrams : 160;
    factor = (safeAmt * cupGrams) / baseGrams;
    estimatedGrams = Math.round(safeAmt * cupGrams);
    unitText = `${safeAmt} taza${safeAmt === 1 ? '' : 's'} (~${estimatedGrams} g)`;
  } else if (unit === 'piece') {
    factor = safeAmt;
    estimatedGrams = Math.round(safeAmt * baseGrams);
    unitText = `${safeAmt} pieza${safeAmt === 1 ? '' : 's'} (~${estimatedGrams} g)`;
  } else if (unit === 'tbsp') {
    const tbspGrams = item.defaultUnit === 'tbsp' ? baseGrams : 15;
    factor = (safeAmt * tbspGrams) / baseGrams;
    estimatedGrams = Math.round(safeAmt * tbspGrams);
    unitText = `${safeAmt} cda${safeAmt === 1 ? '' : 's'} (~${estimatedGrams} g)`;
  } else {
    factor = safeAmt;
    estimatedGrams = Math.round(safeAmt * baseGrams);
    unitText = `${safeAmt} porción${safeAmt === 1 ? '' : 'es'} (${item.servingLabel})`;
  }

  return {
    calories: Math.max(0, Math.round(item.calories * factor)),
    proteinGrams: Math.max(0, Math.round(item.proteinGrams * factor)),
    carbsGrams: Math.max(0, Math.round(item.carbsGrams * factor)),
    fatGrams: Math.max(0, Math.round(item.fatGrams * factor)),
    estimatedGrams,
    label: `${item.name} · ${unitText}`,
  };
}

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function searchLocalFoods(query: string, limit = 8): FoodNutritionItem[] {
  const clean = stripAccents(query);
  if (!clean) {
    return CATALOG.slice(0, limit).map(toItem);
  }
  const tokens = clean.split(/\s+/).filter(Boolean);
  const scored = CATALOG.map((item, idx) => {
    const hay = stripAccents(`${item.name} ${item.servingLabel}`);
    let score = 0;
    if (hay === clean) score += 100;
    if (hay.startsWith(clean)) score += 50;
    if (hay.includes(clean)) score += 30;
    for (const t of tokens) {
      if (hay.includes(t)) score += 12;
    }
    return { item, idx, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ item, idx }) => toItem(item, idx));
}

/**
 * Estima automáticamente macros desde texto libre (ej. "200g pollo, 1 taza arroz y 2 tortillas").
 */
export function estimateNutritionFromText(text: string): {
  matched: boolean;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  matchedNames: string[];
} {
  const parts = text
    .split(/[,+\n]|\s+y\s+|\s+con\s+/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  if (!parts.length) {
    return { matched: false, calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0, matchedNames: [] };
  }
  let calories = 0;
  let proteinGrams = 0;
  let carbsGrams = 0;
  let fatGrams = 0;
  const matchedNames: string[] = [];

  for (const part of parts) {
    const gramMatch = part.match(/(\d+(?:\.\d+)?)\s*(?:g|gr|gramos|ml)\b/i);
    const cupMatch = part.match(/(\d+(?:\.\d+)?|1\/2)\s*taza/i);
    const plateMatch = part.match(/(\d+(?:\.\d+)?|1\/2)\s*plato/i);
    const tbspMatch = part.match(/(\d+(?:\.\d+)?|1\/2)\s*(?:cda|cucharada)/i);
    const countMatch = part.match(/^(\d+(?:\.\d+)?|1\/2)\s+/);

    const cleanedQuery = part
      .replace(/\b(\d+(?:\.\d+)?|1\/2)\s*(g|gr|gramos|ml|tazas?|platos?|cdas?|cucharadas?|piezas?|porci[oó]n(?:es)?)\b/gi, '')
      .replace(/^(\d+(?:\.\d+)?|1\/2)\s+/, '')
      .replace(/\bde\b/gi, '')
      .trim();

    const hits = searchLocalFoods(cleanedQuery || part, 1);
    if (!hits.length) continue;
    const food = hits[0];
    const parseNum = (raw?: string) => (!raw ? 1 : raw === '1/2' ? 0.5 : Number(raw) || 1);

    let unit: MealMeasureUnit = food.defaultUnit || 'serving';
    let amount = 1;
    if (gramMatch) {
      unit = 'grams';
      amount = parseNum(gramMatch[1]);
    } else if (cupMatch) {
      unit = 'cup';
      amount = parseNum(cupMatch[1]);
    } else if (plateMatch) {
      unit = 'plate';
      amount = parseNum(plateMatch[1]);
    } else if (tbspMatch) {
      unit = 'tbsp';
      amount = parseNum(tbspMatch[1]);
    } else if (countMatch) {
      unit = food.defaultUnit === 'grams' ? 'serving' : food.defaultUnit || 'piece';
      amount = parseNum(countMatch[1]);
    }

    const calc = computeFoodForUnit(food, unit, amount);
    calories += calc.calories;
    proteinGrams += calc.proteinGrams;
    carbsGrams += calc.carbsGrams;
    fatGrams += calc.fatGrams;
    matchedNames.push(food.name);
  }

  return {
    matched: matchedNames.length > 0,
    calories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    matchedNames,
  };
}
