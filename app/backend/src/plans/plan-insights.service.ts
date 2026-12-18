import { BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { num, numOrNull } from '../common/decimal.js';
import { buildShoppingList, type ShoppingGroup } from '../domain/shopping-list.js';
import { budgetVerdict, compareBaskets, type BasketNeed } from '../domain/basket.js';
import { dayDeviation } from '../domain/day-deviation.js';
import {
  AI_ADVISOR,
  AiAdvisorUnavailableError,
  MEDICAL_DISCLAIMER,
  type AiAdvisor,
  type Recommendation,
} from '../ai/ai-advisor.js';
import { catalogOffers } from '../prices/catalog/catalog-offers.js';
import { PlanContextService, type PlanRow } from './plan-context.service.js';
import type { ChoiceInput, ShoppingMarkInput } from './plans.schemas.js';

@Injectable()
export class PlanInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: PlanContextService,
    @Inject(AI_ADVISOR) private readonly advisor: AiAdvisor,
  ) {}

  async shoppingList(userId: string, planId: string): Promise<ShoppingGroup[]> {
    const plan = await this.context.plan(userId, planId);
    return this.buildList(plan);
  }

  async mark(userId: string, planId: string, ingredientId: number, input: ShoppingMarkInput) {
    const plan = await this.context.plan(userId, planId);
    const inPlan = plan.meals.some((m) => m.dish.ingredients.some((di) => di.ingredientId === ingredientId));
    if (!inPlan) {
      throw new NotFoundException({ code: 'ITEM_NOT_FOUND', message: 'Этого продукта нет в списке покупок' });
    }
    await this.prisma.shoppingMark.upsert({
      where: { planId_ingredientId: { planId, ingredientId } },
      create: { planId, ingredientId, bought: input.bought ?? false, atHomeQty: input.atHomeQty ?? 0 },
      update: {
        ...(input.bought !== undefined && { bought: input.bought }),
        ...(input.atHomeQty !== undefined && { atHomeQty: input.atHomeQty }),
      },
    });
    return this.buildList(plan);
  }

  async choice(userId: string, planId: string, input: ChoiceInput) {
    const plan = await this.context.plan(userId, planId);
    const { settings } = await this.context.household(userId);
    const { chainCode, ingredientId, offer } = input;
    const item = (await this.buildList(plan)).flatMap((g) => g.lines).find((l) => l.ingredientId === ingredientId);
    if (
      !item ||
      !(await this.prisma.retailChain.findUnique({ where: { code: chainCode } })) ||
      (offer && "packSize" in offer && item.unit === 'PCS' && !Number.isInteger(offer.packSize))
    ) {
      throw new BadRequestException({ code: 'INVALID_OFFER', message: 'Проверьте сеть, продукт и размер упаковки' });
    }
    const key = { planId, chainCode, city: settings.city, ingredientId };
    const preference = { userId, chainCode, city: settings.city, ingredientId };
    if (offer && 'externalId' in offer) {
      await this.prisma.$transaction(async (tx) => {
        const product = await tx.storeProduct.findUnique({
          where: { chainCode_city_externalId: { chainCode, city: settings.city, externalId: offer.externalId } },
        });
        if (!product || !product.inStock || product.ingredientId !== ingredientId || product.packUnit !== item.unit || !product.packSize) {
          throw new BadRequestException({ code: 'INVALID_OFFER', message: 'Выберите доступный товар для этого продукта' });
        }
        await tx.userProductChoice.upsert({
          where: { userId_chainCode_city_ingredientId: preference },
          create: { ...preference, externalId: offer.externalId },
          update: { externalId: offer.externalId },
        });
        await tx.planPrice.deleteMany({ where: key });
      });
    } else if (offer) {
      await this.prisma.planPrice.upsert({
        where: { planId_chainCode_city_ingredientId: key },
        create: { ...key, ...offer },
        update: { ...offer, priceUpdatedAt: new Date() },
      });
    } else {
      await this.prisma.$transaction([
        this.prisma.planPrice.deleteMany({ where: key }),
        this.prisma.userProductChoice.deleteMany({ where: preference }),
      ]);
    }
    return this.baskets(userId, planId);
  }

  async baskets(userId: string, planId: string) {
    const plan = await this.context.plan(userId, planId);
    const { settings } = await this.context.household(userId);
    const mode = process.env.PRICE_DATA_MODE === 'demo' ? 'demo' : 'external';
    const groups = await this.buildList(plan);
    const needs: BasketNeed[] = groups
      .flatMap((g) => g.lines)
      .filter((l) => !l.bought && l.toBuy > 0)
      .map((l) => ({ ingredientId: l.ingredientId, name: l.name, unit: l.unit, quantity: l.toBuy }));
    const [chains, products, choices, catalog, preferences] = await Promise.all([
      this.prisma.retailChain.findMany({ where:mode==='demo'?{code:{not:'taumart'}}:undefined,orderBy: { name: 'asc' } }),
      this.prisma.product.findMany({
        where: { ingredientId: { in: needs.map((n) => n.ingredientId) }, city: settings.city, sourceKind: mode },
      }),
      this.prisma.planPrice.findMany({
        where: { planId, city: settings.city, ingredientId: { in: needs.map((n) => n.ingredientId) } },
      }),
      mode === 'demo' ? [] : catalogOffers(this.prisma, settings.city, needs.map((n) => n.ingredientId)),
      mode === 'demo' ? [] : this.prisma.userProductChoice.findMany({
        where: { userId, city: settings.city, ingredientId: { in: needs.map((n) => n.ingredientId) } },
      }),
    ]);
    const pinnedCatalog = catalog.map((offer) => ({
      ...offer,
      pinned: preferences.some((p) => p.chainCode === offer.chainCode && p.ingredientId === offer.ingredientId && p.externalId === offer.externalId),
    }));
    const manual = choices.map((c) => ({
      ...c,
      packSize: num(c.packSize),
      priceRub: num(c.priceRub),
      packUnit: needs.find((n) => n.ingredientId === c.ingredientId)!.unit,
      inStock: true,
      pinned: true,
    }));
    const comparison = compareBaskets(
      chains.map((c) => c.code),
      needs,
      [
        ...manual,
        ...pinnedCatalog,
        ...products.map((p) => ({
          chainCode: p.chainCode,
          ingredientId: p.ingredientId,
          title: p.title,
          packSize: num(p.packSize),
          packUnit: p.packUnit,
          priceRub: num(p.priceRub),
          inStock: p.inStock,
          priceUpdatedAt: p.priceUpdatedAt,
        })),
      ],
      new Date(),
    );
    const bestPartial = comparison.baskets
      .filter((b) => b.lines.length)
      .sort((a, b) => b.lines.length - a.lines.length || a.totalRub - b.totalRub)[0];
    const forecast = needs.length === 0 ? 0 : (comparison.recommended?.totalRub ?? bestPartial?.totalRub ?? null);
    return {
      chains: chains.map((c) => ({ code: c.code, name: c.name })),
      itemsCount: needs.length,
      needs,
      manual,
      preferences: preferences.map(({ chainCode, ingredientId, externalId }) => ({ chainCode, ingredientId, externalId })),
      forecastChain: comparison.recommended?.chainCode ?? bestPartial?.chainCode ?? null,
      origins: products.map((p) => ({ chainCode: p.chainCode, ingredientId: p.ingredientId, store: p.store, url: p.sourceUrl })),
      priceData: {
        mode,
        city: settings.city,
        stores: [...new Set([...products.map((p) => p.store), ...catalog.map((o) => o.source.store)])],
        sources: [...new Set([...products.map((p) => p.sourceUrl), ...catalog.map((o) => o.source.url)].filter(Boolean))],
      },
      ...comparison,
      budget: budgetVerdict(num(plan.budgetRub), forecast, needs.length > 0 && comparison.recommended === null),
    };
  }

  async latestAnalysis(userId: string, planId: string) {
    await this.context.plan(userId, planId);
    const latest = await this.prisma.aiAnalysis.findFirst({
      where: { planId, status: 'READY' },
      orderBy: { createdAt: 'desc' },
    });
    return latest
      ? {
          provider: latest.provider,
          createdAt: latest.createdAt,
          recommendations: latest.recommendations,
          disclaimer: MEDICAL_DISCLAIMER,
        }
      : null;
  }

  async analyse(userId: string, planId: string) {
    const plan = await this.context.plan(userId, planId);
    const { norm } = await this.context.household(userId);
    const days = Array.from({ length: plan.days }, (_, dayIndex) =>
      dayDeviation(
        dayIndex,
        plan.meals
          .filter((m) => m.dayIndex === dayIndex)
          .map((m) => ({
            dishId: m.dish.id,
            dishName: m.dish.name,
            servings: num(m.servings),
            kcalPerServing: m.dish.kcalPerServing,
            proteinG: numOrNull(m.dish.proteinG),
            fatG: numOrNull(m.dish.fatG),
            carbsG: numOrNull(m.dish.carbsG),
          })),
        norm,
      ),
    );
    const catalogDishIds = new Set(plan.meals.map((m) => m.dish.id));
    let recommendations: Recommendation[];
    try {
      recommendations = await this.advisor.recommend({ norm, days, catalogDishIds: [...catalogDishIds] });
    } catch (error) {
      if (!(error instanceof AiAdvisorUnavailableError)) {
        throw error;
      }
      await this.prisma.aiAnalysis.create({ data: { planId, status: 'FAILED', recommendations: [] } });
      throw new ServiceUnavailableException({
        code: 'AI_UNAVAILABLE',
        message: 'Сервис анализа временно недоступен. Рацион не изменён, попробуйте позже.',
        retryAfterSec: 60,
      });
    }
    const safe = recommendations.filter((r) => r.dishId === null || catalogDishIds.has(r.dishId));
    const saved = await this.prisma.aiAnalysis.create({
      data: {
        planId,
        provider: process.env.AI_ADVISOR_MODE === 'ollama' ? 'ollama' : 'rules',
        status: 'READY',
        recommendations: safe as unknown as object[],
      },
    });
    return { provider: saved.provider, createdAt: saved.createdAt, days, recommendations: safe, disclaimer: MEDICAL_DISCLAIMER };
  }

  private async buildList(plan: PlanRow): Promise<ShoppingGroup[]> {
    const marks = await this.prisma.shoppingMark.findMany({ where: { planId: plan.id } });
    return buildShoppingList(
      plan.meals.map((m) => ({
        servings: num(m.servings),
        baseServings: m.dish.baseServings,
        ingredients: m.dish.ingredients.map((di) => ({
          quantity: num(di.quantity),
          unit: di.unit,
          ingredient: {
            id: di.ingredient.id,
            name: di.ingredient.name,
            category: di.ingredient.category,
            baseUnit: di.ingredient.baseUnit,
            gramsPerPiece: numOrNull(di.ingredient.gramsPerPiece),
          },
        })),
      })),
      marks.map((m) => ({ ingredientId: m.ingredientId, bought: m.bought, atHomeQty: num(m.atHomeQty) })),
    );
  }
}
