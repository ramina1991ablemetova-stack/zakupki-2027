const integerFormatter = new Intl.NumberFormat('ru-KZ')

// Форматирует сумму из целых тиынов в тенге.
function formatAmount(amount) {
  const tenge = integerFormatter.format(amount / 100n)
  const tiyn = (amount % 100n).toString().padStart(2, '0')
  return `${tenge},${tiyn}\u00a0₸`
}

// Показывает наименование, количество и сумму одной закупки.
export default function ProcurementCard({ name, quantity, amount }) {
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
    </article>
  )
}
