import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

interface Row {
  id: string;
  name: string;
  amount: number;
}

const columns: DataTableColumn<Row>[] = [
  { id: "name", label: "Name", header: "Name", sortable: true, sortValue: (r) => r.name, cell: (r) => r.name },
  { id: "amount", label: "Amount", header: "Amount", align: "right", sortable: true, sortValue: (r) => r.amount, cell: (r) => r.amount },
];

const rows: Row[] = [
  { id: "b", name: "Beta", amount: 20 },
  { id: "a", name: "Alpha", amount: 30 },
  { id: "c", name: "Gamma", amount: 10 },
];

function bodyNames() {
  return screen
    .getAllByTestId(/^row-/)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
}

describe("DataTable (#847)", () => {
  it("sorts, announces sort state, and paginates", () => {
    render(
      <DataTable
        caption="Amounts"
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        rowTestId={(r) => `row-${r.id}`}
        pageSize={2}
      />
    );
    expect(screen.getByText("Amounts")).toBeInTheDocument();
    expect(bodyNames()).toEqual(["Beta", "Alpha"]);
    expect(screen.getByTestId("data-table-page")).toHaveTextContent("Page 1 of 2");

    fireEvent.click(screen.getByTestId("data-table-sort-amount"));
    expect(bodyNames()).toEqual(["Gamma", "Beta"]);
    expect(screen.getByText("Sorted by Amount, ascending")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Amount/ })).toHaveAttribute(
      "aria-sort",
      "ascending"
    );

    fireEvent.click(screen.getByTestId("data-table-next"));
    expect(bodyNames()).toEqual(["Alpha"]);
    expect(screen.getByTestId("data-table-page")).toHaveTextContent("Page 2 of 2");
  });

  it("shows consistent empty and loading states with mobile labels", () => {
    const { rerender } = render(
      <DataTable columns={columns} data={[]} getRowId={(r) => r.id} emptyMessage="Nothing here" />
    );
    expect(screen.getByTestId("data-table-empty")).toHaveTextContent("Nothing here");

    rerender(
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} rowTestId={(r) => `row-${r.id}`} />
    );
    const firstCell = within(screen.getByTestId("row-b")).getAllByRole("cell")[0];
    expect(firstCell).toHaveAttribute("data-label", "Name");

    rerender(<DataTable columns={columns} data={[]} getRowId={(r) => r.id} isLoading />);
    expect(screen.queryByTestId("data-table-empty")).not.toBeInTheDocument();
  });
});
