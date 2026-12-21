import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

/**
 * Shared MSW browser worker for local development.
 * Never imported or started in production builds.
 */
export const worker = setupWorker(...handlers);
