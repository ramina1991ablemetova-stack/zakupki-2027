// Показывает заголовок страницы и подзаголовок, если он передан.
export default function Header({ title, subtitle }) {
  return (
    <header className="mb-6 sm:mb-7">
      <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] leading-[1.15] font-bold">
        {title}
      </h1>
      {subtitle && <p className="mt-2 text-[#5c707b]">{subtitle}</p>}
    </header>
  )
}
