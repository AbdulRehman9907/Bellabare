const block = "animate-pulse rounded-md bg-sand";

export function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-4 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i}>
          <div className="aspect-[4/5] animate-pulse bg-sand" />
          <div className={`${block} mt-3 h-4 w-3/4`} />
          <div className={`${block} mt-2 h-4 w-1/3`} />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" className="mx-auto min-h-[70vh] max-w-[1400px] px-4 py-10 md:px-8">
      <span className="sr-only">Loading</span>
      <div className={`${block} mb-10 h-12 w-56`} />
      <GridSkeleton />
    </div>
  );
}

export function ProductSkeleton() {
  return (
    <div role="status" className="mx-auto min-h-[70vh] max-w-[1400px] px-4 py-14 md:px-8">
      <span className="sr-only">Loading product</span>
      <div className="grid gap-10 md:grid-cols-12">
        <div className="aspect-[4/5] animate-pulse bg-sand md:col-span-7" />
        <div className="space-y-4 md:col-span-5">
          <div className={`${block} h-10 w-3/4`} />
          <div className={`${block} h-5 w-1/3`} />
          <div className={`${block} h-24 w-full`} />
          <div className="h-12 w-full animate-pulse rounded-full bg-sand" />
        </div>
      </div>
    </div>
  );
}
