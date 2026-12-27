import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { passkeyMode } from "./passkeyMode";
import { rateLimit } from "./rateLimit";
import { recordAdminLogin, getRolePermissions, hasAnyAdminUsers, verifyAdminUserPassword } from "@/lib/adminUsers";
import type { AdminRole } from "@/types/next-auth";

const bootstrapAdminEmail = process.env.ADMIN_BOOTSTRAP_EMAIL ?? process.env.ADMIN_EMAIL;
const bootstrapAdminEmails = (process.env.ADMIN_BOOTSTRAP_EMAILS ?? process.env.ADMIN_EMAILS ?? bootstrapAdminEmail ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);
const bootstrapAdminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? process.env.ADMIN_PASSWORD;
const nextAuthSecret = process.env.NEXTAUTH_SECRET;

if (!nextAuthSecret) {
  console.warn("NEXTAUTH_SECRET must be set for admin auth.");
}

export const authOptions: NextAuthOptions = {
  secret: nextAuthSecret,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  providers: [
    Credentials({
      name: "Admin",
      credentials: {
        email: {
          label: "Email",
          type: "email",
          value: bootstrapAdminEmails[0] ?? bootstrapAdminEmail ?? "admin@example.com",
        },
        assertion: { label: "Passkey response", type: "hidden" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials, request) => {
        const mode = passkeyMode();
        const ip = String(request.headers?.["x-forwarded-for"] ?? "unknown").split(",")[0].trim();
        if (!rateLimit(`admin-login:${ip}`, { max: 20, windowMs: 300_000 }).ok) return null;
        const email = (credentials?.email ?? "").trim().toLowerCase();
        const password = credentials?.password ?? "";
        if (!email || !password) {
          return null;
        }

        const matchedUser = await verifyAdminUserPassword(email, password);
        if (matchedUser) {
          let passkeyId: string | undefined;
          if (mode !== "off") {
            if (!matchedUser.auth_version) return null;
            if (credentials?.assertion) {
              const { verifyLogin } = await import("./adminPasskeys");
              passkeyId = await verifyLogin(matchedUser, credentials.assertion);
              if (!passkeyId) return null;
            } else if (mode === "required") return null;
          }
          await recordAdminLogin(matchedUser.id);
          const permissions = getRolePermissions(matchedUser.role);
          return {
            id: matchedUser.id,
            authVersion: matchedUser.auth_version,
            passkeyId,
            email: matchedUser.email,
            name: matchedUser.display_name,
            role: matchedUser.role,
            canWrite: permissions.canWrite,
            canWriteSeo: permissions.canWriteSeo,
            canManageUsers: permissions.canManageUsers,
            isBootstrap: false,
          };
        }

        if (mode !== "off") return null;
        const hasUsers = await hasAnyAdminUsers();
        if (!hasUsers && bootstrapAdminPassword) {
          const emailOk = bootstrapAdminEmails.length ? bootstrapAdminEmails.includes(email) : true;
          const passwordOk = password === bootstrapAdminPassword;
          if (emailOk && passwordOk) {
            const role: AdminRole = "admin";
            const permissions = getRolePermissions(role);
            return {
              id: "bootstrap-admin",
              email,
              name: "Bootstrap admin",
              role,
              canWrite: permissions.canWrite,
              canWriteSeo: permissions.canWriteSeo,
              canManageUsers: permissions.canManageUsers,
              isBootstrap: true,
            };
          }
        }

        return null;
      },
    }),
  ],
  pages: {
    signIn: "/admin/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.authVersion = user.authVersion;
        token.passkeyId = user.passkeyId;
        token.signedInAt = Date.now();
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        token.role = user.role;
        token.canWrite = user.canWrite;
        token.canWriteSeo = user.canWriteSeo;
        token.canManageUsers = user.canManageUsers;
        token.isBootstrap = user.isBootstrap;
      }
      const mode = passkeyMode();
      if (mode !== "off") {
        if (!token.id || !token.authVersion || !token.signedInAt || token.isBootstrap ||
            Date.now() - token.signedInAt >= 12 * 60 * 60 * 1000 ||
            (mode === "required" && !token.passkeyId)) throw new Error("Sign in again");
        const { currentAdmin } = await import("./adminPasskeys");
        const active = await currentAdmin(token.id, token.authVersion, token.passkeyId);
        if (!active || active.role !== token.role || active.email !== token.email) throw new Error("Sign in again");
        Object.assign(token, getRolePermissions(active.role));
      }
      return token;
    },
    async session({ session, token }) {
      const role = (token.role as AdminRole | undefined) ?? "viewer";
      const permissions = getRolePermissions(role);
      session.user = {
        ...session.user,
        id: token.id ?? "",
        email: token.email ?? session.user?.email ?? null,
        name: token.name ?? session.user?.name ?? null,
        role,
        canWrite: token.canWrite ?? permissions.canWrite,
        canWriteSeo: token.canWriteSeo ?? permissions.canWriteSeo,
        canManageUsers: token.canManageUsers ?? permissions.canManageUsers,
        isBootstrap: Boolean(token.isBootstrap),
      };
      return session;
    },
  },
};
