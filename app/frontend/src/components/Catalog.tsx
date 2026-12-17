import { useState } from "react";
import { useCatalog } from "../api/hooks";
import type { CatalogItem } from "../api/types";
import { formatDateTime, formatQty, formatRub } from "../format";
import { ErrorNotice } from "./ui";

const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");
const packText = (item: CatalogItem) =>
  item.packSize !== null && item.unit !== null ? `${item.weighted ? "≈ " : ""}${formatQty(item.packSize, item.unit)}` : "—";

function Nutrition({ item }: { item: CatalogItem }) {
  const { kcal, protein, fat, carbs } = item.nutrition;
  if (kcal === null) return null;
  const value = (n: number | null) => n ?? "—";
  return (
    <div className="muted">
      На 100 г: {kcal} ккал · Б {value(protein)} · Ж {value(fat)} · У {value(carbs)}
    </div>
  );
}

function Price({ item }: { item: CatalogItem }) {
  return (
    <>
      <b>{formatRub(item.priceRub)}</b>
      {item.regularPriceRub && (
        <div className="muted">
          <s>{formatRub(item.regularPriceRub)}</s>
          {item.discountUntil && <> до {day(item.discountUntil)}</>}
        </div>
      )}
    </>
  );
}

export function CatalogPanel({ city }: { city: string }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const catalog = useCatalog({ city, search: search.trim(), page });
  if (catalog.isError) return <ErrorNotice error={catalog.error} />;
  if (!catalog.data || (!search && catalog.data.total === 0)) return null;
  const { items, total, pages } = catalog.data;
  return (
    <details className="card">
      <summary style={{ cursor: "pointer" }}>Каталог магазина · {total} товаров</summary>
      <p className="small muted">
        {items[0] && <>{items[0].store}. Проверено {formatDateTime(items[0].updated)}. </>}
        Остаток указан на момент проверки.
      </p>
      <input
        type="search"
        aria-label="Найти товар в каталоге"
        placeholder="Например, гречка"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      {items.length === 0 && <p>Ничего не найдено.</p>}
      <div style={{ overflow: "auto", maxHeight: "28rem" }}>
        <table className="table small">
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>{item.imageUrl && <img src={item.imageUrl} alt="" width={48} height={48} loading="lazy" />}</td>
                <td>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.title}
                  </a>
                  <div className="muted">
                    {item.category}
                    {item.rating !== null && <> · ★ {item.rating}</>}
                  </div>
                  <Nutrition item={item} />
                </td>
                <td className="num">{packText(item)}</td>
                <td className="num">
                  <Price item={item} />
                </td>
                <td className="num muted">
                  {item.weighted ? "в наличии" : `${Math.floor(item.stockQty)} шт`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="row">
          <button type="button" className="btn btn--ghost btn--small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Назад
          </button>
          <span className="small muted">
            {page} из {pages}
          </span>
          <button type="button" className="btn btn--ghost btn--small" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Дальше
          </button>
        </div>
      )}
    </details>
  );
}

export function CatalogChoice({
  city,
  chainCode,
  ingredientId,
  disabled,
  onChoose,
}: {
  city: string;
  chainCode: string;
  ingredientId: number;
  disabled: boolean;
  onChoose: (offer: { title: string; packSize: number; priceRub: number }) => void;
}) {
  const catalog = useCatalog({ city, chainCode, ingredientId });
  const items = catalog.data?.items.filter((item) => item.packSize !== null) ?? [];
  if (!items.length) return null;
  return (
    <div style={{ overflow: "auto", maxHeight: "16rem" }}>
      <table className="table small">
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.title}
                <Nutrition item={item} />
              </td>
              <td className="num">{packText(item)}</td>
              <td className="num">
                <Price item={item} />
              </td>
              <td>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  disabled={disabled}
                  onClick={() =>
                    onChoose({ title: item.title.slice(0, 200), packSize: item.packSize ?? 0, priceRub: item.priceRub })
                  }
                >
                  Выбрать
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
