import { http, HttpResponse } from "msw";
import {
  mockAccountProfile,
  mockAuthChallenge,
  mockAuthToken,
  mockKycStatus,
} from "../fixtures/auth";

export const authHandlers = [
  http.post("*/api/auth/challenge", () => {
    return HttpResponse.json(mockAuthChallenge);
  }),

  http.post("*/api/auth/verify", () => {
    return HttpResponse.json(mockAuthToken);
  }),

  http.get("*/api/kyc/status", () => {
    return HttpResponse.json(mockKycStatus);
  }),

  http.get("*/api/account/profile", () => {
    return HttpResponse.json(mockAccountProfile);
  }),
];
