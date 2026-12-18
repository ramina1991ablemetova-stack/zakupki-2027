const integerFormatter = new Intl.NumberFormat('ru-KZ')

// Форматирует сумму из целых тиынов в тенге.
export function formatAmount(amount) {
  const tenge = integerFormatter.format(amount / 100n)
  const tiyn = (amount % 100n).toString().padStart(2, '0')
  return `${tenge},${tiyn}\u00a0₸`
}
