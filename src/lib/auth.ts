import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { hasValidAuthSecret, isAuthorizedEmail } from "./auth-utils";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!hasValidAuthSecret()) {
        console.error(
          "[Auth] NEXTAUTH_SECRET is missing or shorter than 32 chars."
        );
        return false;
      }
      if (account?.provider !== "google") {
        console.warn("[Auth] Blocked non-Google provider sign-in attempt.");
        return false;
      }
      const emailVerified = (
        profile as { email_verified?: boolean } | undefined
      )?.email_verified;
      if (emailVerified !== true) {
        console.warn("[Auth] Blocked sign-in with unverified Google email.");
        return false;
      }
      if (!isAuthorizedEmail(user.email)) {
        console.warn("[Auth] Blocked unauthorized sign-in attempt.");
        return false;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.email = user.email;
        token.name = user.name;
        token.picture = user.image;
      }
      return token;
    },
    async session({ session, token }) {
      if (!isAuthorizedEmail(token.email as string | undefined)) {
        return { ...session, user: undefined };
      }
      if (session.user) {
        session.user.email = token.email as string;
        session.user.name = token.name as string;
        session.user.image = token.picture as string;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl) return url;
      } catch {
        // Invalid URL falls back to baseUrl
      }
      return baseUrl;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

export async function requireAuth() {
  if (!hasValidAuthSecret()) {
    throw new Error("UNAUTHORIZED");
  }
  const session = await getServerSession(authOptions);
  if (!isAuthorizedEmail(session?.user?.email)) {
    throw new Error("UNAUTHORIZED");
  }
  return session!;
}

export async function requirePageAuth() {
  if (!hasValidAuthSecret()) {
    redirect("/login");
  }
  const session = await getServerSession(authOptions);
  if (!isAuthorizedEmail(session?.user?.email)) {
    redirect("/login");
  }
  return session!;
}
