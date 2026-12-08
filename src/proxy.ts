import { withAuth } from "next-auth/middleware";
import { hasValidAuthSecret, isAuthorizedEmail } from "@/lib/auth-utils";

export const proxy = withAuth({
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    authorized: ({ token }) =>
      Boolean(
        hasValidAuthSecret() &&
        token &&
        isAuthorizedEmail(token.email as string | undefined)
      ),
  },
});

export const config = {
  matcher: [
    "/((?!login|api/auth|api/cron|_next/static|_next/image|favicon.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|sw\\.js|offline\\.html|icons/|brand/).*)",
  ],
};
