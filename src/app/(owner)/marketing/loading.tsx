/** Skeleton while Marketing loads. The shimmer stops with Reduce Motion. */
export default function MarketingLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <header className="rounded-b-[36px] bg-panel px-5 pb-[22px] pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] md:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-[18px]">
          <div className="skeleton-dark h-9 w-40 rounded-full" />
          <div className="skeleton-dark h-12 rounded-full" />
          <div className="skeleton-dark h-10 rounded-full" />
          <div className="skeleton-dark mx-auto h-14 w-48 rounded-2xl" />
          <div className="grid grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="skeleton-dark h-[86px] rounded-[22px]" />
            ))}
          </div>
        </div>
      </header>
      <main className="flex flex-col gap-3 px-5 pt-[22px] md:px-8">
        <div className="skeleton h-[180px] rounded-[22px]" />
        <div className="skeleton h-[140px] rounded-[22px]" />
        <div className="skeleton h-[200px] rounded-[22px]" />
      </main>
    </div>
  );
}
