import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/** Shared MSW server for Vitest unit and integration tests. */
export const server = setupServer(...handlers);
