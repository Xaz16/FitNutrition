import {readReferences} from '../prices/reference.js';
import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { searchCatalog } from '../prices/catalog/search-catalog.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { num, numOrNull } from '../common/decimal.js';

const dishId = z.coerce.number().int().positive();
const catalogQuery = z.object({
  city: z.string().trim().min(1).max(100),
  search: z.string().trim().max(100).optional(),
  chainCode: z.string().max(50).optional(),
  ingredientId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const servingsQuery = z.object({ servings: z.coerce.number().min(0.25).max(48).optional() });

@Controller()
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('allergens')
  allergens() {
    return this.prisma.allergen.findMany({ orderBy: { name: 'asc' } });
  }

  @Get('ingredients')
  async ingredients() {
    const rows = await this.prisma.ingredient.findMany({ orderBy: { name: 'asc' } });
    return rows.map((i) => ({ id: i.id, name: i.name, category: i.category, baseUnit: i.baseUnit }));
  }

  @Get('prices/reference')
  references(){return readReferences()}

  @Get('prices/history')
  history(){
    return this.prisma.priceRefresh.findMany({where:{startedAt:{gte:new Date(Date.now()-7*86400000)}},orderBy:{startedAt:'desc'}});
  }

  @Get('prices/catalog')
  searchCatalog(@Query({ schema: catalogQuery }) query: z.infer<typeof catalogQuery>) {
    return searchCatalog(this.prisma, query);
  }

  @Get('prices')
  async prices(@Query({ schema: z.object({ city: z.string().trim().min(1).max(100) }) }) query: { city: string }) {
    const rows = await this.prisma.product.findMany({
      where: { city: query.city, sourceKind: 'external' },
      include: { chain: true, ingredient: true },
      orderBy: [{ chainCode: 'asc' }, { title: 'asc' }],
    });
    return rows.map((p) => ({
      id: p.id,
      store: p.store,
      chain: p.chain.name,
      title: p.title,
      ingredient: p.ingredient.name,
      url: p.sourceUrl,
      packSize: num(p.packSize),
      unit: p.packUnit,
      priceRub: num(p.priceRub),
      inStock: p.inStock,
      updated: p.priceUpdatedAt,
    }));
  }

  @Get('chains')
  chains() {
    return this.prisma.retailChain.findMany({ orderBy: { name: 'asc' } });
  }

  @Get('dishes/:id')
  async recipe(
    @Param('id', { schema: dishId }) id: number,
    @Query({ schema: servingsQuery }) query: z.infer<typeof servingsQuery>,
  ) {
    const dish = await this.prisma.dish.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: { include: { allergens: true } } } } },
    });
    if (!dish) {
      throw new NotFoundException({ code: 'DISH_NOT_FOUND', message: 'Блюдо не найдено' });
    }
    const servings = query.servings ?? dish.baseServings;
    const scale = servings / dish.baseServings;
    return {
      id: dish.id,
      name: dish.name,
      mealType: dish.mealType,
      baseServings: dish.baseServings,
      servings,
      cookTimeMin: dish.cookTimeMin,
      steps: dish.steps,
      perServing: {
        kcal: dish.kcalPerServing,
        proteinG: numOrNull(dish.proteinG),
        fatG: numOrNull(dish.fatG),
        carbsG: numOrNull(dish.carbsG),
      },
      ingredients: dish.ingredients.map((di) => ({
        ingredientId: di.ingredientId,
        name: di.ingredient.name,
        unit: di.unit,
        quantity: Math.round(num(di.quantity) * scale * 10) / 10,
        allergens: di.ingredient.allergens.map((a) => a.allergenCode),
      })),
    };
  }
}
