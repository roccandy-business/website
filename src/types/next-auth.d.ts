import "next-auth";
import "next-auth/jwt";

export type AdminRole = "viewer" | "seo" | "editor" | "production" | "admin";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      role: AdminRole;
      canWrite: boolean;
      canWriteSeo: boolean;
      canManageUsers: boolean;
      isBootstrap?: boolean;
    };
  }

  interface User {
    authVersion?: string;
    passkeyId?: string;
    signedInAt?: number;
    id: string;
    email?: string | null;
    name?: string | null;
    role: AdminRole;
    canWrite: boolean;
    canWriteSeo: boolean;
    canManageUsers: boolean;
    isBootstrap?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    authVersion?: string;
    passkeyId?: string;
    signedInAt?: number;
    id?: string;
    email?: string | null;
    name?: string | null;
    role?: AdminRole;
    canWrite?: boolean;
    canWriteSeo?: boolean;
    canManageUsers?: boolean;
    isBootstrap?: boolean;
  }
}
