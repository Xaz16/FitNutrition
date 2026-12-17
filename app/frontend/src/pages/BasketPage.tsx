import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useReferencePrices, useBaskets, usePrices, usePriceChoice, useSetBudget } from "../api/hooks";
import type { BasketComparison, ChainBasket } from "../api/types";
import { ErrorNotice, Field, Loading, Notice, NumberInput, fieldError } from "../components/ui";
import { UNIT_LABEL, formatDateTime, formatQty, formatRub } from "../format";

export function BasketPage() {
  const { planId = "" } = useParams();
  const baskets = useBaskets(planId);
  const [open, setOpen] = useState<string | null>(null);

  if (baskets.isPending) return <Loading label="Считаем корзины…" />;
  if (baskets.isError) return <ErrorNotice error={baskets.error} />;

  const data = baskets.data;
  const chainName = (code: string) => data.chains.find((c) => c.code === code)?.name ?? code;
  const sorted = [...data.baskets].sort(
    (a, b) => Number(b.complete) - Number(a.complete) || b.lines.length - a.lines.length || a.totalRub - b.totalRub,
  );

  return (
    <div className="stack">
      <header className="page__header page__header--row">
        <div>
          <h1>Сравнение корзин</h1>
          <p className="muted">{data.itemsCount} позиций к покупке · цены с учётом фасовки</p>
        </div>
        <Link to={`/plans/${planId}/shopping`} className="btn btn--ghost">
          ← Список покупок
        </Link>
      </header>

      <Notice tone={data.priceData.mode === "demo" ? "warn" : "info"}>
        {data.priceData.mode === "demo" ? "Учебные цены" : "Цены магазинов и ваши уточнения"} · {data.priceData.city}.
        {data.priceData.mode === "external" &&
          !data.manual.length &&
          data.itemsCount > 0 &&
          data.priceData.sources.length === 0 &&
          " Раскройте сеть и укажите цены с ценника или из каталога."}
      </Notice>
      {data.priceData.mode === "external" && <OfferList city={data.priceData.city} />}
      {data.priceData.mode === "external" && <ReferencePrices needs={data.needs} />}
      <BudgetPanel planId={planId} budget={data.budget} />

      {data.itemsCount === 0 && <Notice tone="ok">Всё уже куплено или есть дома — покупать нечего.</Notice>}

      {data.recommended ? (
        <Notice tone="ok">
          Выгоднее всего — <b>{chainName(data.recommended.chainCode)}</b>: {formatRub(data.recommended.totalRub)}
          {data.recommended.savingVsNextRub !== null && (
            <>, на {formatRub(data.recommended.savingVsNextRub)} дешевле следующей сети</>
          )}
          .
        </Notice>
      ) : (
        data.itemsCount > 0 && (
          <Notice tone="warn">
            Полных корзин пока нет.{" "}
            {data.forecastChain && (
              <>
                Учтено {data.baskets.find((b) => b.chainCode === data.forecastChain)?.lines.length} из {data.itemsCount} позиций в
                сети «{chainName(data.forecastChain)}». Остальные покупки увеличат сумму.
              </>
            )}
          </Notice>
        )
      )}

      {data.shared && data.shared.count < data.itemsCount && <SharedBasket data={data.shared} name={chainName} />}
      {data.split && (
        <Notice tone="info">
          <b>Совет:</b> купить часть в «{chainName(data.split.chains[0])}», часть в «{chainName(data.split.chains[1])}» —{" "}
          {formatRub(data.split.totalRub)}, экономия {formatRub(data.split.savingRub)}.
        </Notice>
      )}

      {data.itemsCount > 0 && (
        <div className="baskets">
          {sorted.map((b) => (
            <BasketCard
              key={b.chainCode}
              data={data}
              planId={planId}
              basket={b}
              name={chainName(b.chainCode)}
              recommended={data.recommended?.chainCode === b.chainCode}
              expanded={open === b.chainCode}
              onToggle={() => setOpen(open === b.chainCode ? null : b.chainCode)}
            />
          ))}
        </div>
      )}
      <p className="small muted">
        Неполная корзина не рекомендуется, даже если она дешевле. Цены старше 72 часов помечаются как устаревшие.
      </p>
    </div>
  );
}

function BudgetPanel({ planId, budget }: { planId: string; budget: BasketComparison["budget"] }) {
  const setBudget = useSetBudget(planId);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<number | "">(budget.budgetRub);
  const over = (budget.overBudgetRub ?? 0) > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBudget.mutate(value === "" ? NaN : value, { onSuccess: () => setEditing(false) });
  };

  return (
    <section className={`card budget${budget.preliminary && !over ? "" : over ? " budget--over" : " budget--ok"}`}>
      <div className="budget__figures">
        <div>
          <span className="small muted">Бюджет на период</span>
          <b>{formatRub(budget.budgetRub)}</b>
        </div>
        <div>
          <span className="small muted">Прогноз{budget.preliminary ? " (предварительный)" : ""}</span>
          <b>{budget.forecastRub === null ? "Нет данных" : formatRub(budget.forecastRub)}</b>
        </div>
        <div>
          <span className="small muted">
            {over ? "Превышение" : budget.preliminary ? "Остаток после учтённых покупок" : "Остаётся"}
          </span>
          <b className={budget.preliminary && !over ? "muted" : over ? "text-danger" : "text-ok"}>
            {budget.forecastRub === null ? "Нет данных" : formatRub((over ? budget.overBudgetRub : budget.remainingRub) ?? 0)}
          </b>
        </div>
      </div>
      {over && (
        <p className="small">
          Превышение бюджета на {formatRub(budget.overBudgetRub ?? 0)}. Замените дорогие блюда в{" "}
          <Link to={`/plans/${planId}`}>рационе</Link> или отметьте продукты, которые уже есть дома.
        </p>
      )}
      {editing ? (
        <form className="row" onSubmit={submit} noValidate>
          <Field label="Новый бюджет, ₽" error={fieldError(setBudget.error, "budgetRub")}>
            <NumberInput value={value} onChange={setValue} min={1} autoFocus />
          </Field>
          <button type="submit" className="btn btn--primary" disabled={setBudget.isPending}>
            Сохранить
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>
            Отмена
          </button>
        </form>
      ) : (
        <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(true)}>
          Изменить бюджет
        </button>
      )}
    </section>
  );
}

function BasketCard({
  basket,
  data,
  planId,
  name,
  recommended,
  expanded,
  onToggle,
}: {
  data: BasketComparison;
  planId: string;
  basket: ChainBasket;
  name: string;
  recommended: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <article className={`card basket${recommended ? " basket--best" : ""}${basket.complete ? "" : " basket--incomplete"}`}>
      <header className="basket__header">
        <div>
          <h3>
            {name} {recommended && <span className="badge badge--ok">выгоднее всего</span>}
          </h3>
          <p className="small muted">
            {basket.oldestPriceAt ? `Цены от ${formatDateTime(basket.oldestPriceAt)}` : "Нет цен"}
            {basket.hasStalePrices && <span className="badge badge--warn">устарели</span>}
          </p>
        </div>
        <b className="basket__total">
          {basket.lines.length === 0 && basket.missing.length > 0 ? "Нет данных" : formatRub(basket.totalRub)}
        </b>
      </header>
      {basket.complete ? (
        <p className="small text-ok">Полная корзина</p>
      ) : (
        <p className="small text-danger">Нет подходящей цены или товара: {basket.missing.map((m) => m.name).join(", ")}</p>
      )}
      <button type="button" className="btn btn--ghost btn--small" onClick={onToggle} aria-expanded={expanded}>
        {expanded ? "Скрыть состав" : "Состав корзины"}
      </button>
      {expanded && (
        <>
          <PriceEditor planId={planId} data={data} code={basket.chainCode} />
          <table className="table small">
            <tbody>
              {basket.lines.map((l) => (
                <tr key={l.ingredientId}>
                  <td>
                    {l.title}
                    <div className="small muted">
                      {data.manual.some((m) => m.chainCode === basket.chainCode && m.ingredientId === l.ingredientId)
                        ? "Ваша цена"
                        : data.origins.find((o) => o.chainCode === basket.chainCode && o.ingredientId === l.ingredientId)
                            ?.store}{" "}
                      · {formatDateTime(l.priceUpdatedAt)}
                    </div>
                  </td>
                  <td className="num">
                    {l.packs} × {formatQty(l.packSize, l.unit)}
                  </td>
                  <td className="num">{formatRub(l.costRub)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </article>
  );
}

function PriceEditor({ planId, data, code }: { planId: string; data: BasketComparison; code: string }) {
  const change = usePriceChoice(planId);
  const [id, setId] = useState(0);
  const need = data.needs.find((n) => n.ingredientId === id) ?? data.needs[0];
  if (!need) return null;
  const { ingredientId, unit } = need;
  const chosen = data.manual.find((m) => m.chainCode === code && m.ingredientId === ingredientId);
  const source = data.origins.find((m) => m.chainCode === code && m.ingredientId === ingredientId);
  return (
    <details>
      <summary className="btn btn--ghost">Выбрать товар и уточнить цену</summary>
      <p className="small">Только для этого плана · {data.priceData.city}. Укажите цену одной упаковки.</p>
      <label>
        Продукт{" "}
        <select
          value={ingredientId}
          onChange={(e) => {
            setId(Number(e.target.value));
            change.reset();
          }}
        >
          {data.needs.map((n) => (
            <option key={n.ingredientId} value={n.ingredientId}>
              {n.name} · {formatQty(n.quantity, n.unit)}
            </option>
          ))}
        </select>
      </label>
      {source?.url && /^https?:\/\//.test(source.url) && (
        <p>
          <a href={source.url} target="_blank" rel="noreferrer">
            Источник · {source.store}
          </a>
        </p>
      )}
      <form
        className="row"
        key={[ingredientId, chosen?.title, chosen?.priceRub, chosen?.packSize].join(":")}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          change.mutate({
            chainCode: code,
            ingredientId,
            offer: { title: String(f.get("title")), packSize: Number(f.get("size")), priceRub: Number(f.get("price")) },
          });
        }}
      >
        <Field label="Название на упаковке">
          <input name="title" defaultValue={chosen?.title ?? need.name} maxLength={200} required />
        </Field>
        <Field label={"В упаковке, " + UNIT_LABEL[unit]}>
          <input
            type="number"
            min={unit === "PCS" ? 1 : 0.1}
            step={unit === "PCS" ? 1 : 0.1}
            max={999999}
            name="size"
            defaultValue={chosen?.packSize}
            required
          />
        </Field>
        <Field label="Цена, ₽">
          <input type="number" min="0.01" step="0.01" max="99999999" name="price" defaultValue={chosen?.priceRub} required />
        </Field>
        <button disabled={change.isPending} className="btn btn--primary">
          Пересчитать
        </button>
        {chosen && (
          <button
            type="button"
            className="btn btn--ghost"
            disabled={change.isPending}
            onClick={() => change.mutate({ chainCode: code, ingredientId, offer: null })}
          >
            Сбросить выбор
          </button>
        )}
      </form>
      {change.isError && <ErrorNotice error={change.error} />}
      {change.isSuccess && <p role="status">Корзина пересчитана</p>}
    </details>
  );
}

function OfferList({ city }: { city: string }) {
  const prices = usePrices(city);
  if (prices.isError) return <ErrorNotice error={prices.error} />;
  if (!prices.data?.length) return null;
  return (
    <details className="card">
      <summary style={{ cursor: "pointer" }}>
        Загруженные товары · {prices.data.length} · {city}
      </summary>
      <p className="small muted">На момент проверки товар можно было заказать онлайн. Остаток на полке не подтверждён.</p>
      <div style={{ overflowX: "auto" }}>
        <table className="table small">
          <thead>
            <tr>
              <th>Товар</th>
              <th>Фасовка</th>
              <th>Цена</th>
              <th>Проверено</th>
            </tr>
          </thead>
          <tbody>
            {prices.data.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.url && /^https?:\/\//.test(p.url) ? (
                    <a href={p.url} rel="noreferrer" target="_blank">
                      {p.title}
                    </a>
                  ) : (
                    p.title
                  )}
                  <div className="muted">
                    {p.chain} · {p.store}
                  </div>
                </td>
                <td>{formatQty(p.packSize, p.unit)}</td>
                <td>{p.inStock ? formatRub(p.priceRub) : "Нет в наличии"}</td>
                <td>{formatDateTime(p.updated)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function SharedBasket({ data, name }: { data: NonNullable<BasketComparison["shared"]>; name: (code: string) => string }) {
  const [first, second] = data.stores;
  return (
    <section className="card stack">
      <h2>Одинаковый список в разных магазинах</h2>
      <div className="budget__figures">
        {data.stores.map((s) => (
          <div key={s.chainCode}>
            <span className="small muted">{name(s.chainCode)}</span>
            <b>{formatRub(s.totalRub)}</b>
          </div>
        ))}
      </div>
      <p>
        {data.differenceRub > 0 ? (
          <>
            В «{name(first.chainCode)}» на <b>{formatRub(data.differenceRub)}</b> дешевле, чем в «{name(second.chainCode)}».
          </>
        ) : (
          "У двух лучших предложений одинаковая сумма."
        )}
      </p>
      <div className="small muted">
        Сравниваем только общие позиции ({data.count}). Для каждой сети берём целые упаковки. Доставка и скидки по карте не
        учтены. Весовые товары могут изменить итог.
      </div>
      <details>
        <summary style={{ cursor: "pointer" }}>Показать расчёт по продуктам</summary>
        <div style={{ overflowX: "auto" }}>
          <table className="table small">
            <thead>
              <tr>
                <th>Продукт</th>
                {data.stores.map((s) => (
                  <th key={s.chainCode}>{name(s.chainCode)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {first.lines.map((l, i) => (
                <tr key={l.ingredientId + "-" + l.unit}>
                  <td>{l.name}</td>
                  {data.stores.map((s) => {
                    const x = s.lines[i];
                    return (
                      <td key={s.chainCode}>
                        {formatRub(x.costRub)}
                        <div className="muted">
                          {x.packs} × {formatQty(x.packSize, x.unit)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function ReferencePrices({ needs }: { needs: BasketComparison["needs"] }) {
  const list = useReferencePrices();
  const [chain, pick] = useState("");
  const [search, query] = useState("");
  const [only, filter] = useState(false);
  if (list.isError) return <ErrorNotice error={list.error} />;
  if (!list.data?.length) return null;
  const chains = [...new Set(list.data.map((x) => x.chain))];
  const estimate = needs.flatMap((n) => {
    const ref = list.data.find((r) => r.chain === "Ашан" && r.ingredient === n.name && r.unit === n.unit);
    if (!ref) return [];
    const amount = ref.weighted ? n.quantity / ref.size : Math.ceil(n.quantity / ref.size - 1e-9);
    return [
      {
        name: n.name,
        qty: formatQty(n.quantity, n.unit),
        purchase: ref.weighted ? "по весу" : amount + " × " + formatQty(ref.size, ref.unit),
        cost: Math.round(ref.priceRub * amount * 100) / 100,
      },
    ];
  });
  const entries = list.data
    .filter(
      (x) =>
        (!only || needs.some((n) => n.name === x.ingredient)) &&
        (!chain || chain === x.chain) &&
        (x.ingredient + " " + x.title).toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => a.ingredient.localeCompare(b.ingredient, "ru") || a.pricePerUnit - b.pricePerUnit);
  return (
    <details className="card">
      <summary style={{ cursor: "pointer" }}>Цены для справки · {chains.join(", ")}</summary>
      <p className="small">
        Город и наличие в Ижевске не подтверждены. Эти цены не входят в бюджет и выбор магазина. Дата относится к проверке
        источника.
      </p>
      {!chain && estimate.length > 0 && (
        <details>
          <summary style={{ cursor: "pointer" }}>
            Ашан · ориентир по списку: {formatRub(estimate.reduce((v, r) => v + r.cost, 0))} · {estimate.length} из {needs.length}{" "}
            позиций
          </summary>
          <p className="small muted">
            Справочная сумма без доставки. Штучные товары считаются упаковками, весовые по точной массе рецепта. Реальный шаг
            заказа может отличаться.
          </p>
          <div style={{ overflow: "auto", maxHeight: "20rem" }}>
            <table className="table small">
              <thead>
                <tr>
                  <th>Продукт</th>
                  <th>Нужно</th>
                  <th>Расчёт</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {estimate.map((r) => (
                  <tr key={r.name}>
                    <td>{r.name}</td>
                    <td>{r.qty}</td>
                    <td>{r.purchase}</td>
                    <td>{formatRub(r.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <div className="row">
        <select aria-label="Торговая сеть" value={chain} onChange={(e) => pick(e.target.value)}>
          <option value="">Все сети</option>
          {chains.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Найти продукт"
          placeholder="Например, рис"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={only} onChange={(e) => filter(e.target.checked)} /> Из списка покупок
        </label>
      </div>
      {!entries.length ? (
        <p>Нет подходящих товаров. Попробуйте изменить фильтры.</p>
      ) : (
        <div style={{ overflow: "auto", maxHeight: "28rem" }}>
          <table className="table small">
            <thead>
              <tr>
                <th>Товар</th>
                <th>Цена</th>
                <th>За кг, л или штуку</th>
                <th>Источник</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((x) => (
                <tr key={x.url}>
                  <td>
                    <a href={x.url} target="_blank" rel="noreferrer">
                      {x.title}
                    </a>
                    <div className="muted">
                      {x.chain} · {x.ingredient}
                    </div>
                  </td>
                  <td>
                    {formatRub(x.priceRub)}
                    <div className="muted">
                      {x.weighted ? "за " : ""}
                      {formatQty(x.size, x.unit)}
                    </div>
                  </td>
                  <td>
                    {formatRub(x.pricePerUnit)} / {x.unit === "G" ? "кг" : x.unit === "ML" ? "л" : "шт"}
                  </td>
                  <td>
                    {x.source}
                    <div className="muted">{x.observed.split("-").reverse().join(".")}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
