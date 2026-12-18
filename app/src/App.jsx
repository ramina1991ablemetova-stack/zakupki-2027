import { useState } from 'react'
import Header from './components/Header.jsx'
import ProcurementCard from './components/ProcurementCard.jsx'
import ProcurementForm from './components/ProcurementForm.jsx'
import { formatAmount } from './formatAmount.js'

// Учебные закупки с суммами в целых тиынах.
const initialProcurements = [
  { id: 'desk-calendars', name: 'Настольные календари', quantity: 2310, amount: 500_000_000n },
  { id: 'promotional-leaflets', name: 'Рекламные листовки', quantity: 1000, amount: 30_000_000n },
  { id: 'modems', name: 'Модемы', quantity: 500, amount: 1_465_086_500n },
  { id: 'gift-certificates', name: 'Подарочные сертификаты', quantity: 50, amount: 250_000_000n },
]

// Показывает форму, итог и список учебных закупок.
function App() {
  const [procurements, setProcurements] = useState(initialProcurements)
  const [isListVisible, setIsListVisible] = useState(true)
  const total = procurements.reduce((sum, procurement) => sum + procurement.amount, 0n)

  // Добавляет закупку с новым идентификатором в конец массива.
  function addProcurement(procurement) {
    const newProcurement = { ...procurement, id: crypto.randomUUID() }
    setProcurements(currentProcurements => [...currentProcurements, newProcurement])
  }

  // Удаляет закупку с выбранным идентификатором из текущего списка.
  function removeProcurement(id) {
    setProcurements(currentProcurements =>
      currentProcurements.filter(procurement => procurement.id !== id),
    )
  }

  return (
    <main className="mx-auto max-w-[1060px] px-4 py-7 sm:px-6 sm:py-11">
      <Header title="График закупок 2027 на React" subtitle="" />

      <section
        aria-labelledby="procurements-heading"
        className="rounded-[14px] border border-[#dde6e7] bg-white p-4 shadow-[0_4px_18px_#203d4510] sm:p-6"
      >
        <h2 id="procurements-heading" className="mb-4 text-xl font-bold">
          Учебные закупки
        </h2>
        <ProcurementForm onAdd={addProcurement} />
        <p className="my-4 rounded-md bg-[#f2f8f7] px-3 py-2 font-bold text-[#075f59] tabular-nums">
          Итого без НДС: {formatAmount(total)}
        </p>
        <button
          type="button"
          aria-expanded={isListVisible}
          onClick={() => setIsListVisible(currentVisibility => !currentVisibility)}
          className="min-h-11 rounded-lg bg-[#075f59] px-4 py-2 font-semibold text-white hover:bg-[#064b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075f59]"
        >
          {isListVisible ? 'Скрыть закупки' : 'Показать закупки'}
        </button>
        {isListVisible && (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {procurements.map(({ id, name, quantity, amount }) => (
              <li key={id} className="h-full">
                <ProcurementCard id={id} name={name} quantity={quantity} amount={amount} onRemove={removeProcurement} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default App
