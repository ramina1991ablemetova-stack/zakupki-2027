import { useState } from 'react'

const fieldClass = 'mt-1 min-h-11 w-full rounded-md border border-[#dde6e7] bg-[#f2f8f7] px-3 py-2 font-normal'

// Переводит десятичную строку в целые тиыны, сохраняя точность.
function parseAmount(amount) {
  const normalizedAmount = amount.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(normalizedAmount)) return 0n

  const [tenge, tiyn = ''] = normalizedAmount.split('.')
  return BigInt(tenge || '0') * 100n + BigInt(tiyn.padEnd(2, '0'))
}

// Собирает данные закупки и передаёт их родительскому компоненту.
export default function ProcurementForm({ onAdd }) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [amount, setAmount] = useState('')
  const [errors, setErrors] = useState({})

  // Проверяет поля, добавляет закупку и очищает форму после успеха.
  function handleSubmit(e) {
    e.preventDefault()
    const trimmedName = name.trim()
    const parsedQuantity = Number(quantity)
    const parsedAmount = parseAmount(amount)
    const nextErrors = {}

    if (!trimmedName) nextErrors.name = 'Введите наименование закупки.'
    if (!Number.isSafeInteger(parsedQuantity) || parsedQuantity <= 0) {
      nextErrors.quantity = 'Введите положительное целое количество.'
    }
    if (parsedAmount <= 0n) {
      nextErrors.amount = 'Введите сумму больше нуля, до двух знаков после запятой.'
    }

    setErrors(nextErrors)
    const [firstInvalidField] = Object.keys(nextErrors)
    if (firstInvalidField) {
      e.currentTarget.elements.namedItem(firstInvalidField).focus()
      return
    }

    onAdd({ name: trimmedName, quantity: parsedQuantity, amount: parsedAmount })
    setName('')
    setQuantity('')
    setAmount('')
  }

  return (
    <form aria-labelledby="add-procurement-heading" onSubmit={handleSubmit} noValidate className="rounded-lg border border-[#dde6e7] p-4">
      <h3 id="add-procurement-heading" className="mb-3 text-base font-bold">Добавить закупку</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="procurement-name" className="block text-sm font-semibold">Наименование закупки</label>
          <input
            id="procurement-name"
            name="name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'procurement-name-error' : undefined}
            className={fieldClass}
          />
          {errors.name && <p id="procurement-name-error" role="alert" className="mt-1 text-sm text-red-700">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="procurement-quantity" className="block text-sm font-semibold">Количество</label>
          <input
            id="procurement-quantity"
            name="quantity"
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={e => setQuantity(e.target.value)}
            aria-invalid={Boolean(errors.quantity)}
            aria-describedby={errors.quantity ? 'procurement-quantity-error' : undefined}
            className={fieldClass}
          />
          {errors.quantity && <p id="procurement-quantity-error" role="alert" className="mt-1 text-sm text-red-700">{errors.quantity}</p>}
        </div>
        <div>
          <label htmlFor="procurement-amount" className="block text-sm font-semibold">Общая сумма без НДС, ₸</label>
          <input
            id="procurement-amount"
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? 'procurement-amount-error' : undefined}
            className={fieldClass}
          />
          {errors.amount && <p id="procurement-amount-error" role="alert" className="mt-1 text-sm text-red-700">{errors.amount}</p>}
        </div>
      </div>
      <button
        type="submit"
        className="mt-3 min-h-11 rounded-lg bg-[#075f59] px-4 py-2 font-semibold text-white hover:bg-[#064b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075f59]"
      >
        Добавить
      </button>
    </form>
  )
}
