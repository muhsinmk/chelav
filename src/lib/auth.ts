import { cache } from "react";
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
      authorization: {
        params: {
          scope: "openid email profile",
        },
      },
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
    async jwt({ token, user, account }) {
      if (account) {
        token.oauthAt = Date.now();
      }
      if (user) {
        token.email = user.email?.trim().toLowerCase();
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
        session.user.email = (token.email as string).trim().toLowerCase();
        session.user.name = token.name as string;
        session.user.image = token.picture as string;
      }
      if (typeof token.oauthAt === "number") {
        (session as typeof session & { oauthAt?: number }).oauthAt =
          token.oauthAt;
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

const getCachedServerSession = cache(() => getServerSession(authOptions));

export async function requireAuth() {
  if (!hasValidAuthSecret()) {
    throw new Error("UNAUTHORIZED");
  }
  const session = await getCachedServerSession();
  if (!isAuthorizedEmail(session?.user?.email)) {
    throw new Error("UNAUTHORIZED");
  }
  return session!;
}

export async function requireUserEmail(): Promise<string> {
  const session = await requireAuth();
  const email = session.user?.email?.trim().toLowerCase();
  if (!email) {
    throw new Error("UNAUTHORIZED");
  }
  return email;
}

export async function requirePageAuth() {
  if (!hasValidAuthSecret()) {
    redirect("/login");
  }
  const session = await getCachedServerSession();
  if (!isAuthorizedEmail(session?.user?.email)) {
    redirect("/login");
  }
  return session!;
}
