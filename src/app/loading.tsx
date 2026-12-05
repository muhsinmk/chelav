import { Skeleton } from "@/components/ui/primitives";

export default function Loading() {
  return (
    <div className="mx-auto w-full space-y-6 px-4 pt-[max(5rem,calc(env(safe-area-inset-top)+3.5rem))] lg:max-w-5xl">
      <Skeleton className="mx-auto h-16 w-56 rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-[24px]" />
      <Skeleton className="h-[102px] w-full rounded-[22px]" />
      <Skeleton className="h-72 w-full rounded-[24px]" />
    </div>
  );
}
