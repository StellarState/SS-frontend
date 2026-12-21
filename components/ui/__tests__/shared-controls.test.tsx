import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NativeSelect } from "@/components/ui/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Radio } from "@/components/ui/radio";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";

describe("shared form controls (#845)", () => {
  it("NativeSelect keeps label association and change events", () => {
    const onChange = vi.fn();
    render(
      <>
        <Label htmlFor="status">Status</Label>
        <NativeSelect id="status" name="status" defaultValue="open" onChange={onChange}>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </NativeSelect>
      </>
    );
    const select = screen.getByLabelText("Status");
    expect(select).toHaveAttribute("data-slot", "native-select");
    fireEvent.change(select, { target: { value: "closed" } });
    expect(onChange).toHaveBeenCalled();
    expect(select).toHaveValue("closed");
  });

  it("Checkbox, Radio and Slider keep native semantics and disabled state", () => {
    render(
      <>
        <Label htmlFor="agree">Agree</Label>
        <Checkbox id="agree" />
        <Label htmlFor="choice">Choice</Label>
        <Radio id="choice" name="choice" disabled />
        <Label htmlFor="amount">Amount</Label>
        <Slider id="amount" min={0} max={10} defaultValue={5} />
      </>
    );
    const checkbox = screen.getByLabelText("Agree");
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByLabelText("Choice")).toBeDisabled();
    expect(screen.getByLabelText("Amount")).toHaveValue("5");
  });
});
