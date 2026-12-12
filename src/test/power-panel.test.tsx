import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PowerPanel } from "@/components/makerlab/PowerPanel";

describe("PowerPanel low-power and LED lamp text", () => {
  it("reports below cut-in wind when wind is under 2 m/s", () => {
    render(<PowerPanel wind={1.5} blade={30} />);
    expect(screen.getByText(/Below 2 m\/s the wind is too weak/i)).toBeInTheDocument();
  });

  it("never prints 0 small 1 W LED lamps when electrical power is between 0 and 1 W", () => {
    render(<PowerPanel wind={2} blade={30} />);
    expect(screen.getByText(/Under 1 W — enough for a dim indicator LED/i)).toBeInTheDocument();
    expect(screen.queryByText(/about 0 small 1 W LED/i)).not.toBeInTheDocument();
  });

  it("uses singular 'lamp' when electrical power lights 1 lamp", () => {
    render(<PowerPanel wind={3} blade={30} />);
    expect(screen.getByText(/about 1 small 1 W LED lamp\./i)).toBeInTheDocument();
  });

  it("uses plural 'lamps' when electrical power lights multiple lamps", () => {
    render(<PowerPanel wind={6} blade={30} />);
    expect(screen.getByText(/about 8 small 1 W LED lamps\./i)).toBeInTheDocument();
  });
});
