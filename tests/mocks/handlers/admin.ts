import { http, HttpResponse } from "msw";
import {
  mockAdminInvoicesResponse,
  mockAdminUsersResponse,
  mockProtocolStatus,
} from "../fixtures/admin";

export const adminHandlers = [
  http.get("*/api/admin/users", () => {
    return HttpResponse.json(mockAdminUsersResponse);
  }),

  http.get("*/api/admin/invoices", () => {
    return HttpResponse.json(mockAdminInvoicesResponse);
  }),

  http.get("*/api/status", () => {
    return HttpResponse.json(mockProtocolStatus);
  }),
];
