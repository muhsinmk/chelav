"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { Button, Card, CardContent } from "@/components/ui/primitives";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <Card className="w-full max-w-lg border-rose-500/30">
        <CardContent className="p-6 space-y-4">
          <LogoMark className="h-11 w-11" />
          <div className="flex items-center gap-3 text-rose-500">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <h2 className="text-base font-semibold">
              Unable to Load Financial Ledger
            </h2>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {error.message === "UNAUTHORIZED"
              ? "Your session is unauthorized or expired. Please sign in with your whitelisted Google account."
              : "An unexpected error occurred while connecting to Google Sheets."}
          </p>
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">Checklist:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                Verify <code className="text-foreground">GOOGLE_SHEET_ID</code>,{" "}
                <code className="text-foreground">
                  GOOGLE_SERVICE_ACCOUNT_EMAIL
                </code>
                , and{" "}
                <code className="text-foreground">GOOGLE_PRIVATE_KEY</code> in{" "}
                <code className="text-foreground">.env.local</code>.
              </li>
              <li>
                Ensure your Google Sheet is shared with the service account
                email as <strong>Editor</strong>.
              </li>
              <li>
                Ensure the Google Sheets API is enabled in your Google Cloud
                project.
              </li>
            </ul>
          </div>
          <div className="flex justify-end">
            <Button onClick={reset} size="sm">
              <RefreshCw className="h-3.5 w-3.5" />
              Try Again
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
