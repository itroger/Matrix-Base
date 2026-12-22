import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  type Database,
} from "@matrixbase/database";
import { ActorRoleSchema } from "@matrixbase/schemas";
import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import type { ActorResolver } from "./auth";

export interface MatrixBaseAuthOptions {
  db: Database;
  secret: string;
  baseURL?: string;
  trustedOrigins?: string[];
}

const DEFAULT_TRUSTED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3080",
  "http://127.0.0.1:3080",
];

export function createMatrixBaseAuth(options: MatrixBaseAuthOptions) {
  const secret = options.secret.trim();
  if (secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET must be at least 32 characters when Better Auth is enabled",
    );
  }

  return betterAuth({
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    secret,
    baseURL: options.baseURL ?? "http://localhost:3080",
    basePath: "/api/auth",
    trustedOrigins: options.trustedOrigins ?? DEFAULT_TRUSTED_ORIGINS,
    emailAndPassword: {
      enabled: true,
    },
    plugins: [bearer()],
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "submitter",
          input: false,
        },
      },
    },
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
    },
  });
}

export type MatrixBaseAuth = ReturnType<typeof createMatrixBaseAuth>;

export function createBetterAuthActorResolver(
  auth: MatrixBaseAuth,
): ActorResolver {
  return async (c) => {
    try {
      const session = await auth.api.getSession({
        headers: c.req.raw.headers,
      });
      if (!session?.user) return null;
      const roleParsed = ActorRoleSchema.safeParse(session.user.role);
      if (!roleParsed.success) return null;
      return {
        actorId: session.user.id,
        role: roleParsed.data,
        authMethod: "session",
        email: session.user.email,
        name: session.user.name,
      };
    } catch {
      return null;
    }
  };
}
