export default function OwnerLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="rounded-b-[36px] bg-panel px-5 pb-6 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))]">
        <div className="skeleton-dark h-8 w-32 rounded-xl" />
        <div className="skeleton-dark mt-5 h-11 rounded-full" />
        <div className="skeleton-dark mx-auto mt-6 h-14 w-48 rounded-2xl" />
        <div className="skeleton-dark mt-6 h-24 rounded-[22px]" />
      </div>
      <div className="space-y-3 px-5 pt-[22px]">
        <div className="skeleton h-16 rounded-[22px]" />
        <div className="skeleton h-40 rounded-[22px]" />
      </div>
      <p className="sr-only">Cargando · Loading</p>
    </div>
  );
}
