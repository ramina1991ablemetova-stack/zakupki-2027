import { formatAmount } from '../formatAmount.js'

const integerFormatter = new Intl.NumberFormat('ru-KZ')

// Показывает данные закупки и кнопку её удаления.
export default function ProcurementCard({ id, name, quantity, amount, onRemove }) {
  return (
    <article className="h-full rounded-lg border border-[#dde6e7] p-4">
      <h3 className="mb-3 text-base font-bold wrap-anywhere">{name}</h3>
      <dl className="grid gap-2">
        <div className="rounded-md bg-[#f2f8f7] px-3 py-2">
          <dt className="text-sm text-[#5c707b]">Количество</dt>
          <dd className="font-bold tabular-nums">{integerFormatter.format(quantity)} шт.</dd>
        </div>
        <div className="rounded-md bg-[#f2f8f7] px-3 py-2">
          <dt className="text-sm text-[#5c707b]">Сумма без НДС</dt>
          <dd className="font-bold text-[#075f59] tabular-nums">{formatAmount(amount)}</dd>
        </div>
      </dl>
      <button
        type="button"
        aria-label={`Удалить закупку «${name}»`}
        onClick={() => onRemove(id)}
        className="mt-3 min-h-11 rounded-md border border-[#dde6e7] px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        Удалить
      </button>
    </article>
  )
}
