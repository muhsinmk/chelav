import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { Card, CardContent } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <Card className="w-full max-w-md text-center">
        <CardContent className="p-8 space-y-4">
          <LogoMark className="mx-auto h-12 w-12" />
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">
            404
          </p>
          <h1 className="text-lg font-semibold">Page Not Found</h1>
          <p className="text-xs text-muted-foreground">
            The ledger view you requested does not exist.
          </p>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center gap-2 btn-red rounded-full px-5 text-sm font-medium hover:brightness-110"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Overview
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
