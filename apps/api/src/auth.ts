import { BearerTokenMap } from "@matrix-base/schemas";
import type { Context } from "hono";
import { ServiceError } from "./errors";

export type ReviewerRole = "submitter" | "reviewer" | "admin";

export interface AuthenticatedActor {
  actorId: string;
  role: ReviewerRole;
  authMethod?: "session" | "bearer";
  email?: string;
  name?: string;
}

export type ActorResolver = (
  c: Context,
) => Promise<AuthenticatedActor | null> | AuthenticatedActor | null;

export function createBearerActorResolver(
  rawJson: string | undefined,
): ActorResolver {
  let tokens: Record<string, { actorId: string; role: ReviewerRole }> = {};
  if (rawJson && rawJson.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawJson);
    } catch {
      throw new Error("REVIEWER_TOKENS must be valid JSON");
    }
    const parsed = BearerTokenMap.safeParse(parsedJson);
    if (!parsed.success) {
      throw new Error(
        "REVIEWER_TOKENS must be a JSON map of token (>=16 chars) to { actorId, role }",
      );
    }
    tokens = parsed.data;
  }

  return (c) => {
    const header = c.req.header("authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice("Bearer ".length).trim();
    if (!token || !Object.hasOwn(tokens, token)) return null;
    const entry = tokens[token];
    if (!entry) return null;
    return {
      actorId: entry.actorId,
      role: entry.role,
      authMethod: "bearer",
    };
  };
}

export function createCompositeActorResolver(
  resolvers: readonly ActorResolver[],
): ActorResolver {
  return async (c) => {
    for (const resolve of resolvers) {
      const actor = await resolve(c);
      if (actor) return actor;
    }
    return null;
  };
}

export async function requireRole(
  c: Context,
  resolveActor: ActorResolver,
  allowedRoles: readonly ReviewerRole[],
): Promise<AuthenticatedActor> {
  const actor = await resolveActor(c);
  if (!actor) {
    throw new ServiceError(401, "UNAUTHORIZED", "Authentication required");
  }
  if (!allowedRoles.includes(actor.role)) {
    throw new ServiceError(
      403,
      "FORBIDDEN",
      "Insufficient permissions for this operation",
    );
  }
  return actor;
}
