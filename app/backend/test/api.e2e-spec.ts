process.env.PRICE_AUTO_REFRESH = '0';
process.env.PRICE_DATA_MODE = 'demo';
import 'dotenv/config';
import {importPrices} from '../src/prices/import-prices.js';
import {PriceProvider} from '../src/prices/price-provider.js';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { validationPipe } from '../src/common/validation.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Fit Nutrition Supply API (e2e, needs seeded Postgres)', () => {
  let app: INestApplication<App>;
  let token: string;
  const email = `e2e-${Date.now()}@fitnutrition.local`;
  const date = new Date();
  const birthDate = (date.getUTCFullYear() - 30) + date.toISOString().slice(4, 10).replace('-02-29', '-02-28');
  const profile = {
    name: 'Тест',
    sex: 'MALE',
    birthDate,
    heightCm: 180,
    weightKg: 80,
    activityFactor: 1.55,
    goal: 'LOSE',
    allergens: ['peanuts'],
    excludedIngredientIds: [],
    mealsPerDay: 3,
    repeatLimitPerWeek: 2,
    monthlyBudgetRub: 30000,
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(validationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.get(PrismaService).user.deleteMany({ where: { email } });
    await app.close();
  });

  const api = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  it('rejects a short password with a field-level error (FR-01)', async () => {
    const res = await api().post('/api/auth/register').send({ email, password: '123', birthDate }).expect(400);
    expect(res.body.fields).toContainEqual(expect.objectContaining({ field: 'password' }));
  });

  it('registers, rejects a duplicate email and logs in', async () => {
    await api().post('/api/auth/register').send({ email, password: 'secret123' }).expect(400);
    const registered = await api().post('/api/auth/register').send({ email, password: 'secret123', birthDate }).expect(201);
    expect(registered.body.user.onboardingBirthDate).toBe(birthDate);
    await api().post('/api/auth/register').send({ email, password: 'secret123', birthDate }).expect(409);
    const res = await api().post('/api/auth/login').send({ email, password: 'secret123' }).expect(200);
    token = res.body.accessToken;
  });

  it('refuses to build a plan before the profile is filled', async () => {
    const res = await api().post('/api/plans').set(auth()).send({ startDate: '2026-11-10', days: 7 }).expect(422);
    expect(res.body.code).toBe('PROFILE_REQUIRED');
  });

  it('rejects an out-of-range age naming the field (FR-02)', async () => {
    const res = await api().put('/api/profile').set(auth()).send({ ...profile, birthDate: "2099-01-01" }).expect(400);
    expect(res.body.fields[0].field).toBe('birthDate');
  });

  it('saves the profile and returns the FR-02 norm', async () => {
    const res = await api().put('/api/profile').set(auth()).send(profile).expect(200);
    expect(res.body.householdNorm.kcal).toBe(2345);
    expect(res.body.members[0]).toMatchObject({ birthDate, age: 30 });
    const me = await api().get("/api/auth/me").set(auth()).expect(200);
    expect(me.body.onboardingBirthDate).toBeNull();
  });

  it('runs the main flow: plan → replace → shopping list → baskets → AI analysis', async () => {
    const plan = await api().post('/api/plans').set(auth()).send({ startDate: '2026-11-10', days: 7 }).expect(201);
    const meals = plan.body.schedule.flatMap((d: { meals: unknown[] }) => d.meals);
    expect(meals).toHaveLength(21);
    expect(plan.body.schedule.every((d: { withinTolerance: boolean }) => d.withinTolerance)).toBe(true);

    const first = plan.body.schedule[0].meals[0];
    const alternatives = await api().get(`/api/plans/${plan.body.id}/meals/${first.id}/alternatives`).set(auth()).expect(200);
    expect(alternatives.body.length).toBeGreaterThanOrEqual(3);
    expect(alternatives.body.some((a: { name: string }) => a.name.includes('арахис'))).toBe(false);

    const replaced = await api()
      .put(`/api/plans/${plan.body.id}/meals/${first.id}`)
      .set(auth())
      .send({ dishId: alternatives.body[0].dishId })
      .expect(200);
    expect(replaced.body.schedule[0].meals[0].dish.id).toBe(alternatives.body[0].dishId);
    expect(replaced.body.schedule[0].withinTolerance).toBe(true);
    expect(replaced.body.schedule[0].meals.slice(1)).toEqual(plan.body.schedule[0].meals.slice(1));

    const list = await api().get(`/api/plans/${plan.body.id}/shopping-list`).set(auth()).expect(200);
    expect(list.body.length).toBeGreaterThan(0);

    const reference=await api().get('/api/prices/reference').set(auth()).expect(200);
    expect(reference.body.every((r:{localAvailability:unknown})=>r.localAvailability===null)).toBe(true);
    expect(reference.body.some((r:{chain:string})=>r.chain==='Ашан')).toBe(false);
    const baskets = await api().get(`/api/plans/${plan.body.id}/baskets`).set(auth()).expect(200);
    expect(baskets.body.baskets).toHaveLength(5);
    expect(baskets.body.budget.budgetRub).toBe(7000);

    const need = baskets.body.needs[0];
    const path = '/api/plans/'+plan.body.id+'/baskets';
    const body = {chainCode:'lenta',ingredientId:need.ingredientId,offer:{title:'Своя упаковка',priceRub:39.99,packSize:2}};
    await api().put(path+'/choice').set(auth()).send({...body,offer:{...body.offer,priceRub:0}}).expect(400);
    await api().put(path+'/choice').set(auth()).send(body).expect(200);
    const saved = await api().get(path).set(auth()).expect(200);
    expect(saved.body.manual).toHaveLength(1);
    const chain = saved.body.baskets.find((b:{chainCode:string})=>b.chainCode==='lenta');
    expect(chain.lines).toContainEqual(expect.objectContaining({title:body.offer.title,packs: Math.ceil(need.quantity/2)}));
    const reset = await api().put(path+'/choice').set(auth()).send({...body,offer:null}).expect(200);
    expect(reset.body.manual).toEqual([]);
    expect(reset.body.budget).toEqual(baskets.body.budget);
    process.env.PRICE_DATA_MODE='external';
    try {
      const external=await api().get(path).set(auth()).expect(200);
      expect(external.body.priceData.mode).toBe('external');
      expect(external.body.priceData.stores).not.toContain('Учебный магазин');
      const otherCity=await api().get('/api/prices').query({city:'Тестовый город'}).set(auth()).expect(200);
      expect(otherCity.body).toEqual([]);
    } finally {process.env.PRICE_DATA_MODE='demo'}
    const analysis = await api().post(`/api/plans/${plan.body.id}/analysis`).set(auth()).expect(201);
    expect(analysis.body.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(analysis.body.disclaimer).toContain('не являются медицинскими');
  });

  it('retains the original price and timestamp after an outdated feed or failed request',async()=>{
    const db=app.get(PrismaService);
    const row=await db.product.findFirstOrThrow({where:{city:'Ижевск'}});
    const city='e2e-'+Date.now();
    class Feed extends PriceProvider {
      constructor(private time:string,private priceRub:number){super()}
      protected async read(){
        if(!this.time)throw Error('HTTP 503');
        return {city,chainCode:row.chainCode,store:'Test',sourceUrl:'https://example.org/item',observedAt:this.time,
        offers:[{ingredientId:row.ingredientId,title:'Test',externalId:'1',packUnit:row.packUnit,packSize:1,inStock:true,priceRub:this.priceRub}]}
      }
    }
    const now=new Date().toISOString();
    try{
      await importPrices(db,new Feed(now,89));
      await expect(importPrices(db,new Feed('2020-01-01T00:00:00Z',1))).rejects.toThrow('старее');
      await expect(importPrices(db,new Feed('',1))).rejects.toThrow('503');
      const saved=await db.product.findFirstOrThrow({where:{city}});
      expect(Number(saved.priceRub)).toBe(89);
      expect(saved.priceUpdatedAt.toISOString()).toBe(now);
    }finally{await db.product.deleteMany({where:{city}})}
  });

  it('carries a product selection across plans and catalog refreshes by external ID', async () => {
    const db = app.get(PrismaService);
    await api().put('/api/profile').set(auth()).send(profile).expect(200);
    const plan = await api().post('/api/plans').set(auth()).send({ startDate: '2026-11-10', days: 7 }).expect(201);
    const other = await api().post('/api/plans').set(auth()).send({ startDate: '2026-11-17', days: 7 }).expect(201);
    const path = '/api/plans/' + plan.body.id + '/baskets';
    const otherPath = '/api/plans/' + other.body.id + '/baskets';
    const first = await api().get(path).set(auth()).expect(200);
    const second = await api().get(otherPath).set(auth()).expect(200);
    const need = first.body.needs.find((n: { ingredientId: number }) =>
      second.body.needs.some((m: { ingredientId: number }) => m.ingredientId === n.ingredientId));
    expect(need).toBeDefined();
    const externalId = 'choice-test-' + plan.body.id;
    const product = {
      city: first.body.priceData.city, chainCode: 'auchan', store: 'Тестовый магазин', externalId,
      title: 'Выбранная тестовая упаковка', category: 'Тест', categoryCodes: [], url: 'https://example.org/item',
      priceRub: 24, stockQty: 9999, packSize: 1, weighted: false,
      packUnit: need.unit, ingredientId: need.ingredientId, priceUpdatedAt: new Date(),
    };
    process.env.PRICE_DATA_MODE = 'external';
    try {
      const row = await db.storeProduct.create({ data: product });
      const payload = { chainCode: 'auchan', ingredientId: need.ingredientId, offer: { externalId } };
      await api().put(path + '/choice').set(auth()).send(payload).expect(200);
      await db.storeProduct.delete({ where: { id: row.id } });
      await db.storeProduct.create({ data: { ...product, priceRub: 30, title: 'Обновлённая упаковка' } });
      const basket = await api().get(otherPath).set(auth()).expect(200);
      expect(basket.body.preferences).toContainEqual({ ...payload.offer, chainCode: payload.chainCode, ingredientId: payload.ingredientId });
      expect(basket.body.baskets.find((b: { chainCode: string }) => b.chainCode === 'auchan').lines)
        .toContainEqual(expect.objectContaining({ title: 'Обновлённая упаковка', costRub: expect.any(Number) }));
      await db.storeProduct.updateMany({ where: { externalId }, data: { inStock: false } });
      const unavailable = await api().get(otherPath).set(auth()).expect(200);
      expect(unavailable.body.baskets.find((b: { chainCode: string }) => b.chainCode === 'auchan').lines)
        .not.toContainEqual(expect.objectContaining({ title: 'Обновлённая упаковка' }));
      await api().put(otherPath + '/choice').set(auth()).send({ ...payload, offer: null }).expect(200);
      expect((await api().get(path).set(auth()).expect(200)).body.preferences).toEqual([]);
    } finally {
      process.env.PRICE_DATA_MODE = 'demo';
      await db.storeProduct.deleteMany({ where: { externalId } });
    }
  });
});
