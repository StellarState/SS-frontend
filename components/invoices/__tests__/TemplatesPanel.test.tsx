import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TemplatesPanel } from "../TemplatesPanel";
import { ConfirmProvider } from "@/hooks/useConfirm";
import "@/src/i18n";

const { mockUseInvoiceTemplates, mockSaveTemplate, mockDeleteTemplate } = vi.hoisted(
  () => ({
    mockUseInvoiceTemplates: vi.fn(),
    mockSaveTemplate: vi.fn(),
    mockDeleteTemplate: vi.fn(),
  })
);

vi.mock("@/hooks/useInvoiceTemplates", () => ({
  useInvoiceTemplates: mockUseInvoiceTemplates,
}));

const TEMPLATE = {
  id: "tpl-1",
  name: "Client A",
  debtor: "Acme",
  terms: "Net 30",
  description: "Monthly services",
  createdAt: "2026-11-01T00:00:00Z",
};

let templates: typeof TEMPLATE[];
let onApply: ReturnType<
  typeof vi.fn<(values: { debtor: string; terms: string; description: string }) => void>
>;

beforeEach(() => {
  templates = [TEMPLATE];
  onApply = vi.fn<(values: { debtor: string; terms: string; description: string }) => void>();
  mockSaveTemplate.mockReset().mockResolvedValue(undefined);
  mockDeleteTemplate.mockReset().mockResolvedValue(undefined);
  mockUseInvoiceTemplates.mockImplementation(() => ({
    data: templates,
    isLoading: false,
    saveTemplate: mockSaveTemplate,
    deleteTemplate: mockDeleteTemplate,
    isSaving: false,
    isDeleting: false,
  }));
});

describe("TemplatesPanel (#609)", () => {
  it("applies a saved template to the form", () => {
    render(
      <ConfirmProvider>
        <TemplatesPanel
          values={{ debtor: "", terms: "", description: "" }}
          onApply={onApply}
        />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByTestId("template-apply-tpl-1"));
    expect(onApply).toHaveBeenCalledWith({
      debtor: "Acme",
      terms: "Net 30",
      description: "Monthly services",
    });
  });

  it("asks before replacing values already entered", async () => {
    render(
      <ConfirmProvider>
        <TemplatesPanel
          values={{ debtor: "Existing debtor", terms: "", description: "" }}
          onApply={onApply}
        />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByTestId("template-apply-tpl-1"));
    expect(await screen.findByTestId("confirm-dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("confirm-cancel"));
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("template-apply-tpl-1"));
    fireEvent.click(await screen.findByTestId("confirm-accept"));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
  });

  it("saves only the supported fields under a name", () => {
    render(
      <ConfirmProvider>
        <TemplatesPanel
        values={{ debtor: "Acme", terms: "Net 30", description: "Services" }}
          onApply={onApply}
        />
      </ConfirmProvider>
    );

    fireEvent.change(screen.getByTestId("template-name"), {
      target: { value: "Client B" },
    });
    fireEvent.click(screen.getByTestId("template-save"));

    expect(mockSaveTemplate).toHaveBeenCalledTimes(1);
    const saved = mockSaveTemplate.mock.calls[0][0];
    expect(saved.name).toBe("Client B");
    expect(saved).toMatchObject({
      debtor: "Acme",
      terms: "Net 30",
      description: "Services",
    });
    expect(saved).not.toHaveProperty("invoice_number");
    expect(saved).not.toHaveProperty("documentCid");
  });

  it("deletes a template from the list", () => {
    render(
      <ConfirmProvider>
        <TemplatesPanel values={{}} onApply={onApply} />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByTestId("template-delete-tpl-1"));
    expect(mockDeleteTemplate).toHaveBeenCalledWith("tpl-1");
  });
});
