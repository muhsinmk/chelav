import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md text-center">
        <CardContent className="p-8 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
            404
          </p>
          <h1 className="text-lg font-semibold">Page Not Found</h1>
          <p className="text-xs text-muted-foreground">
            The ledger view you requested does not exist.
          </p>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:opacity-90"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Overview
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
