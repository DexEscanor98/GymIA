export type FoodNutritionItem = {
  id: string;
  name: string;
  servingLabel: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  source: string;
};

const CATALOG: Omit<FoodNutritionItem, 'id' | 'source'>[] = [
  // Proteínas
  { name: 'Pechuga de pollo asada', servingLabel: '100 g', calories: 165, proteinGrams: 31, carbsGrams: 0, fatGrams: 4 },
  { name: 'Pollo deshebrado', servingLabel: '100 g', calories: 170, proteinGrams: 30, carbsGrams: 0, fatGrams: 5 },
  { name: 'Huevo entero', servingLabel: '1 pieza', calories: 72, proteinGrams: 6, carbsGrams: 1, fatGrams: 5 },
  { name: 'Huevos revueltos', servingLabel: '2 piezas', calories: 180, proteinGrams: 13, carbsGrams: 2, fatGrams: 13 },
  { name: 'Claras de huevo', servingLabel: '3 piezas (100 g)', calories: 52, proteinGrams: 11, carbsGrams: 1, fatGrams: 0 },
  { name: 'Atún en agua (lata drenada)', servingLabel: '1 lata (100 g)', calories: 116, proteinGrams: 26, carbsGrams: 0, fatGrams: 1 },
  { name: 'Atún en aceite', servingLabel: '1 lata (100 g)', calories: 198, proteinGrams: 29, carbsGrams: 0, fatGrams: 8 },
  { name: 'Salmón a la plancha', servingLabel: '120 g', calories: 250, proteinGrams: 26, carbsGrams: 0, fatGrams: 16 },
  { name: 'Filete de pescado blanco / tilapia', servingLabel: '120 g', calories: 135, proteinGrams: 28, carbsGrams: 0, fatGrams: 2 },
  { name: 'Carne de res magra / bistec', servingLabel: '100 g', calories: 190, proteinGrams: 26, carbsGrams: 0, fatGrams: 9 },
  { name: 'Carne molida de res magra', servingLabel: '100 g', calories: 215, proteinGrams: 25, carbsGrams: 0, fatGrams: 12 },
  { name: 'Pechuga de pavo en rebanadas', servingLabel: '2 rebanadas (60 g)', calories: 66, proteinGrams: 12, carbsGrams: 2, fatGrams: 1 },
  { name: 'Jamón de pavo', servingLabel: '2 rebanadas (50 g)', calories: 60, proteinGrams: 10, carbsGrams: 2, fatGrams: 1 },
  { name: 'Proteína Whey (scoop)', servingLabel: '1 scoop (30 g)', calories: 120, proteinGrams: 24, carbsGrams: 3, fatGrams: 2 },
  { name: 'Licuado de proteína con leche y plátano', servingLabel: '1 vaso (400 ml)', calories: 340, proteinGrams: 32, carbsGrams: 40, fatGrams: 6 },
  { name: 'Yogur griego natural sin azúcar', servingLabel: '1 taza (150 g)', calories: 100, proteinGrams: 15, carbsGrams: 6, fatGrams: 1 },
  { name: 'Queso panela', servingLabel: '50 g', calories: 125, proteinGrams: 10, carbsGrams: 2, fatGrams: 9 },
  { name: 'Queso cottage', servingLabel: '1/2 taza (110 g)', calories: 105, proteinGrams: 13, carbsGrams: 4, fatGrams: 4 },
  { name: 'Queso Oaxaca', servingLabel: '40 g', calories: 125, proteinGrams: 9, carbsGrams: 1, fatGrams: 9 },
  { name: 'Leche descremada / light', servingLabel: '1 taza (250 ml)', calories: 90, proteinGrams: 8, carbsGrams: 12, fatGrams: 1 },
  { name: 'Leche entera', servingLabel: '1 taza (250 ml)', calories: 150, proteinGrams: 8, carbsGrams: 12, fatGrams: 8 },
  { name: 'Leche de almendra sin azúcar', servingLabel: '1 taza (250 ml)', calories: 35, proteinGrams: 1, carbsGrams: 1, fatGrams: 3 },
  { name: 'Tofu firme', servingLabel: '100 g', calories: 144, proteinGrams: 16, carbsGrams: 3, fatGrams: 8 },

  // Carbohidratos y cereales
  { name: 'Arroz blanco cocido', servingLabel: '1 taza (150 g)', calories: 195, proteinGrams: 4, carbsGrams: 42, fatGrams: 0 },
  { name: 'Arroz integral cocido', servingLabel: '1 taza (150 g)', calories: 170, proteinGrams: 4, carbsGrams: 36, fatGrams: 1 },
  { name: 'Avena cocida / hojuelas', servingLabel: '1/2 taza seca (45 g)', calories: 170, proteinGrams: 6, carbsGrams: 29, fatGrams: 3 },
  { name: 'Tortilla de maíz', servingLabel: '1 pieza (30 g)', calories: 64, proteinGrams: 2, carbsGrams: 13, fatGrams: 1 },
  { name: 'Tortilla de harina', servingLabel: '1 pieza (40 g)', calories: 120, proteinGrams: 3, carbsGrams: 20, fatGrams: 3 },
  { name: 'Pan integral de caja', servingLabel: '1 rebanada (30 g)', calories: 75, proteinGrams: 3, carbsGrams: 13, fatGrams: 1 },
  { name: 'Pan blanco / bolillo', servingLabel: '1/2 bolillo (45 g)', calories: 125, proteinGrams: 4, carbsGrams: 25, fatGrams: 1 },
  { name: 'Pasta / espagueti cocido', servingLabel: '1 taza (140 g)', calories: 220, proteinGrams: 8, carbsGrams: 43, fatGrams: 1 },
  { name: 'Papa cocida o al horno', servingLabel: '1 mediana (150 g)', calories: 130, proteinGrams: 3, carbsGrams: 30, fatGrams: 0 },
  { name: 'Camote cocido', servingLabel: '1 mediano (150 g)', calories: 135, proteinGrams: 2, carbsGrams: 31, fatGrams: 0 },
  { name: 'Frijoles cocidos de la olla', servingLabel: '1/2 taza (90 g)', calories: 115, proteinGrams: 7, carbsGrams: 20, fatGrams: 1 },
  { name: 'Lentejas cocidas', servingLabel: '1 taza (190 g)', calories: 220, proteinGrams: 17, carbsGrams: 38, fatGrams: 1 },
  { name: 'Quinoa cocida', servingLabel: '1 taza (185 g)', calories: 222, proteinGrams: 8, carbsGrams: 39, fatGrams: 4 },
  { name: 'Tostada horneada de maíz', servingLabel: '1 pieza', calories: 50, proteinGrams: 1, carbsGrams: 10, fatGrams: 1 },
  { name: 'Galletas de arroz / tortitas', servingLabel: '2 piezas', calories: 70, proteinGrams: 2, carbsGrams: 15, fatGrams: 0 },
  { name: 'Granola', servingLabel: '1/2 taza (50 g)', calories: 220, proteinGrams: 5, carbsGrams: 32, fatGrams: 8 },
  { name: 'Hot cakes / pancakes de avena', servingLabel: '2 piezas medianas', calories: 260, proteinGrams: 11, carbsGrams: 38, fatGrams: 7 },

  // Frutas y verduras
  { name: 'Plátano / banana', servingLabel: '1 pieza mediana', calories: 105, proteinGrams: 1, carbsGrams: 27, fatGrams: 0 },
  { name: 'Manzana', servingLabel: '1 pieza mediana', calories: 95, proteinGrams: 0, carbsGrams: 25, fatGrams: 0 },
  { name: 'Fresas', servingLabel: '1 taza (150 g)', calories: 50, proteinGrams: 1, carbsGrams: 12, fatGrams: 0 },
  { name: 'Papaya picada', servingLabel: '1 taza (145 g)', calories: 62, proteinGrams: 1, carbsGrams: 16, fatGrams: 0 },
  { name: 'Mango', servingLabel: '1 taza (165 g)', calories: 99, proteinGrams: 1, carbsGrams: 25, fatGrams: 1 },
  { name: 'Naranja', servingLabel: '1 pieza', calories: 62, proteinGrams: 1, carbsGrams: 15, fatGrams: 0 },
  { name: 'Uvas', servingLabel: '1 taza (150 g)', calories: 104, proteinGrams: 1, carbsGrams: 27, fatGrams: 0 },
  { name: 'Brócoli cocido', servingLabel: '1 taza (150 g)', calories: 52, proteinGrams: 4, carbsGrams: 10, fatGrams: 0 },
  { name: 'Ensalada verde mixta', servingLabel: '1 plato (150 g)', calories: 35, proteinGrams: 2, carbsGrams: 6, fatGrams: 0 },
  { name: 'Nopales asados', servingLabel: '1 taza (150 g)', calories: 25, proteinGrams: 2, carbsGrams: 5, fatGrams: 0 },

  // Grasas saludables
  { name: 'Aguacate', servingLabel: '1/2 pieza (75 g)', calories: 120, proteinGrams: 2, carbsGrams: 6, fatGrams: 11 },
  { name: 'Crema de cacahuate / maní', servingLabel: '1 cucharada (16 g)', calories: 95, proteinGrams: 4, carbsGrams: 3, fatGrams: 8 },
  { name: 'Almendras', servingLabel: '1 puño (28 g)', calories: 165, proteinGrams: 6, carbsGrams: 6, fatGrams: 14 },
  { name: 'Nueces', servingLabel: '1 puño (28 g)', calories: 185, proteinGrams: 4, carbsGrams: 4, fatGrams: 18 },
  { name: 'Aceite de oliva', servingLabel: '1 cucharada (14 g)', calories: 120, proteinGrams: 0, carbsGrams: 0, fatGrams: 14 },
  { name: 'Semillas de chía', servingLabel: '1 cucharada (15 g)', calories: 73, proteinGrams: 3, carbsGrams: 6, fatGrams: 5 },

  // Platillos típicos y snacks
  { name: 'Tacos al pastor', servingLabel: '3 tacos', calories: 420, proteinGrams: 24, carbsGrams: 42, fatGrams: 18 },
  { name: 'Tacos de bistec / asada', servingLabel: '3 tacos', calories: 430, proteinGrams: 30, carbsGrams: 39, fatGrams: 17 },
  { name: 'Tacos de pollo', servingLabel: '3 tacos', calories: 360, proteinGrams: 28, carbsGrams: 38, fatGrams: 10 },
  { name: 'Quesadilla de queso', servingLabel: '1 pieza (tortilla maíz)', calories: 190, proteinGrams: 10, carbsGrams: 15, fatGrams: 10 },
  { name: 'Sincronizada de jamón y queso', servingLabel: '1 pieza', calories: 340, proteinGrams: 17, carbsGrams: 36, fatGrams: 14 },
  { name: 'Chilaquiles con pollo', servingLabel: '1 plato mediano', calories: 490, proteinGrams: 28, carbsGrams: 48, fatGrams: 21 },
  { name: 'Enchiladas verdes de pollo', servingLabel: '3 piezas', calories: 460, proteinGrams: 30, carbsGrams: 42, fatGrams: 19 },
  { name: 'Sándwich de pechuga de pavo', servingLabel: '1 pieza', calories: 290, proteinGrams: 22, carbsGrams: 30, fatGrams: 8 },
  { name: 'Hamburguesa sencilla de res', servingLabel: '1 pieza', calories: 480, proteinGrams: 27, carbsGrams: 40, fatGrams: 23 },
  { name: 'Pizza de pepperoni', servingLabel: '1 rebanada', calories: 295, proteinGrams: 13, carbsGrams: 34, fatGrams: 12 },
  { name: 'Ensalada César con pollo', servingLabel: '1 plato', calories: 380, proteinGrams: 32, carbsGrams: 16, fatGrams: 21 },
  { name: 'Bowl de pollo, arroz y aguacate', servingLabel: '1 bowl', calories: 520, proteinGrams: 38, carbsGrams: 52, fatGrams: 17 },
  { name: 'Café americano sin azúcar', servingLabel: '1 taza', calories: 5, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
  { name: 'Café con leche (latte)', servingLabel: '1 taza (300 ml)', calories: 130, proteinGrams: 7, carbsGrams: 12, fatGrams: 6 },
  { name: 'Barra de proteína', servingLabel: '1 barra (60 g)', calories: 210, proteinGrams: 20, carbsGrams: 20, fatGrams: 7 },
  { name: 'Jugo de naranja natural', servingLabel: '1 vaso (250 ml)', calories: 112, proteinGrams: 2, carbsGrams: 26, fatGrams: 0 },
  { name: 'Refresco regular', servingLabel: '1 lata (355 ml)', calories: 140, proteinGrams: 0, carbsGrams: 39, fatGrams: 0 },
  { name: 'Refresco sin azúcar / Zero', servingLabel: '1 lata (355 ml)', calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
];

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
    return CATALOG.slice(0, limit).map((item, idx) => ({
      ...item,
      id: `local-${idx}`,
      source: 'Catálogo Gymia (estimado)',
    }));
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

  return scored.map(({ item, idx }) => ({
    ...item,
    id: `local-${idx}`,
    source: 'Catálogo Gymia (estimado)',
  }));
}
