import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { ensure } from '@/lib/domain';
import { searchLocalFoods, type FoodNutritionItem } from '@/lib/foods-catalog';
import { errorResponse, json } from '@/server/http';

type OffProduct = {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string;
  serving_size?: string;
  nutriments?: Record<string, number | string | undefined>;
};

async function searchOpenFoodFacts(query: string): Promise<FoodNutritionItem[]> {
  if (query.trim().length < 2) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);
  try {
    const url = new URL('https://world.openfoodfacts.org/cgi/search.pl');
    url.searchParams.set('search_terms', query.trim());
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    url.searchParams.set('page_size', '6');
    url.searchParams.set('lc', 'es');
    url.searchParams.set(
      'fields',
      'code,product_name,product_name_es,brands,serving_size,nutriments',
    );
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'GymiaApp/1.0 (nutricion-estimada)' },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: OffProduct[] };
    const results: FoodNutritionItem[] = [];
    for (const p of data.products || []) {
      const name = (p.product_name_es || p.product_name || '').trim();
      if (!name || !p.nutriments) continue;
      const n = p.nutriments;
      const hasServing = n['energy-kcal_serving'] != null;
      const cal = Math.round(
        Number(hasServing ? n['energy-kcal_serving'] : n['energy-kcal_100g'] || 0),
      );
      if (!Number.isFinite(cal) || cal <= 0) continue;
      const prot = Math.round(
        Number(hasServing ? n.proteins_serving : n.proteins_100g || 0),
      );
      const carbs = Math.round(
        Number(hasServing ? n.carbohydrates_serving : n.carbohydrates_100g || 0),
      );
      const fat = Math.round(Number(hasServing ? n.fat_serving : n.fat_100g || 0));
      const brandSuffix = p.brands ? ` · ${p.brands.split(',')[0].trim()}` : '';
      const servingGramsMatch = (p.serving_size || '').match(/(\d+(?:\.\d+)?)\s*(g|ml)/i);
      const gramsPerServing = hasServing && servingGramsMatch ? Math.max(10, Math.round(Number(servingGramsMatch[1]))) : 100;
      results.push({
        id: `off-${p.code || name}`,
        name: `${name}${brandSuffix}`.slice(0, 80),
        servingLabel: hasServing && p.serving_size ? p.serving_size : '100 g',
        gramsPerServing,
        defaultUnit: 'grams',
        calories: cal,
        proteinGrams: Math.max(0, Number.isFinite(prot) ? prot : 0),
        carbsGrams: Math.max(0, Number.isFinite(carbs) ? carbs : 0),
        fatGrams: Math.max(0, Number.isFinite(fat) ? fat : 0),
        source: 'Open Food Facts (estimado)',
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function lookupOpenFoodFactsBarcode(barcode: string): Promise<FoodNutritionItem | null> {
  const clean = barcode.replace(/\D/g, '');
  if (clean.length < 6 || clean.length > 18) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=code,product_name,product_name_es,brands,serving_size,nutriments`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'GymiaApp/1.0 (nutricion-estimada)' },
        next: { revalidate: 3600 },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: number; product?: OffProduct };
    const p = data.product;
    if (!p || !p.nutriments) return null;
    const name = (p.product_name_es || p.product_name || '').trim();
    if (!name) return null;
    const n = p.nutriments;
    const hasServing = n['energy-kcal_serving'] != null;
    const cal = Math.round(
      Number(hasServing ? n['energy-kcal_serving'] : n['energy-kcal_100g'] || 0),
    );
    const prot = Math.round(Number(hasServing ? n.proteins_serving : n.proteins_100g || 0));
    const carbs = Math.round(
      Number(hasServing ? n.carbohydrates_serving : n.carbohydrates_100g || 0),
    );
    const fat = Math.round(Number(hasServing ? n.fat_serving : n.fat_100g || 0));
    const brandSuffix = p.brands ? ` · ${p.brands.split(',')[0].trim()}` : '';
    const servingGramsMatch = (p.serving_size || '').match(/(\d+(?:\.\d+)?)\s*(g|ml)/i);
    const gramsPerServing = hasServing && servingGramsMatch ? Math.max(10, Math.round(Number(servingGramsMatch[1]))) : 100;
    return {
      id: `barcode-${clean}`,
      name: `${name}${brandSuffix}`.slice(0, 80),
      servingLabel: hasServing && p.serving_size ? p.serving_size : '100 g',
      gramsPerServing,
      defaultUnit: 'grams',
      calories: Math.max(0, Number.isFinite(cal) ? cal : 0),
      proteinGrams: Math.max(0, Number.isFinite(prot) ? prot : 0),
      carbsGrams: Math.max(0, Number.isFinite(carbs) ? carbs : 0),
      fatGrams: Math.max(0, Number.isFinite(fat) ? fat : 0),
      source: `Código ${clean} · Open Food Facts (estimado)`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para consultar alimentos.', 401);
    const params = new URL(request.url).searchParams;
    const barcode = (params.get('barcode') || '').trim();
    if (barcode) {
      const item = await lookupOpenFoodFactsBarcode(barcode);
      return json({ items: item ? [item] : [], estimated: true, barcode });
    }
    const q = params.get('q') || '';
    const local = searchLocalFoods(q, 8);
    const remote = q.trim().length >= 3 ? await searchOpenFoodFacts(q) : [];

    // Merge local instant foods + Open Food Facts results without duplicates
    const seen = new Set(local.map((i) => i.name.toLowerCase()));
    const combined = [...local];
    for (const r of remote) {
      const key = r.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(r);
      }
    }
    return json({ items: combined.slice(0, 12), estimated: true });
  } catch (error) {
    return errorResponse(error);
  }
}
