/** Placeholders shaped like the real layout, shown while products load. */
export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[4/5] bg-graphite-2 border border-white/[0.06]" />
          <div className="mt-5 h-5 w-2/3 bg-white/[0.06]" />
          <div className="mt-2 h-4 w-1/3 bg-white/[0.04]" />
        </div>
      ))}
    </div>
  );
}

export function ProductPageSkeleton() {
  return (
    <div className="min-h-screen pt-32 px-6 md:px-12 max-w-[1400px] mx-auto grid lg:grid-cols-[1fr_1.05fr] gap-16 items-center animate-pulse" aria-busy="true" aria-label="Loading product">
      <div className="space-y-5 order-2 lg:order-1">
        <div className="h-4 w-24 bg-white/[0.06]" />
        <div className="h-16 w-4/5 bg-white/[0.08]" />
        <div className="h-16 w-3/5 bg-white/[0.08]" />
        <div className="h-5 w-2/3 bg-white/[0.05]" />
        <div className="h-10 w-40 bg-white/[0.07] mt-8" />
        <div className="h-14 w-full max-w-md bg-white/[0.07] mt-8" />
      </div>
      <div className="order-1 lg:order-2 w-full max-w-lg mx-auto aspect-[4/5] bg-graphite-2 border border-white/[0.06]" />
    </div>
  );
}
