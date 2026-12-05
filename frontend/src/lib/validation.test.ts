import { describe, expect, it } from "bun:test";
import { parseQtyNumber } from "./api";
import {
  convertUnitQty,
  decimalRegisterOptions,
  getFirstZodError,
  normalizeUnit,
  numericRegisterOptions,
  orderEditSchema,
  purchaseEditSchema,
  saleEditSchema,
  sanitizeDecimalInput,
  shoppingItemSchema,
} from "./validation";

describe("PawonAI CRUD Validation Schemas", () => {
  it("validates shoppingItemSchema for both integer and decimal qty edits", () => {
    const valid = shoppingItemSchema.safeParse({
      name: "Bawang Merah",
      qtyAmount: 1.5,
      unit: "kg",
      estimatedCost: 45000,
      supplier: "Pak Slamet",
    });
    expect(valid.success).toBe(true);

    const badZeroQty = shoppingItemSchema.safeParse({
      name: "Bawang Merah",
      qtyAmount: 0,
      unit: "kg",
      estimatedCost: 10000,
    });
    expect(badZeroQty.success).toBe(false);

    const badNegativeCost = shoppingItemSchema.safeParse({
      name: "Bawang Merah",
      qtyAmount: 2,
      unit: "kg",
      estimatedCost: -100,
    });
    expect(badNegativeCost.success).toBe(false);
  });

  it("validates orderEditSchema for customer rename and item updates", () => {
    const valid = orderEditSchema.safeParse({
      customerName: "Bu Ratna UGM",
      rawText: "Koreksi tambah porsi",
      items: [{ productId: "prod-1", qty: 4 }],
    });
    expect(valid.success).toBe(true);

    const emptyItems = orderEditSchema.safeParse({
      customerName: "Bu Ratna",
      items: [],
    });
    expect(emptyItems.success).toBe(false);
    if (!emptyItems.success) {
      expect(getFirstZodError(emptyItems.error)).toContain("1 menu");
    }

    const shortCustomer = orderEditSchema.safeParse({
      customerName: "A",
      items: [{ productId: "prod-1", qty: 1 }],
    });
    expect(shortCustomer.success).toBe(false);
  });

  it("validates saleEditSchema for cashier transaction correction", () => {
    const valid = saleEditSchema.safeParse({
      note: "GoFood Mas Dimas",
      items: [
        { productId: "prod-1", qty: 2 },
        { productId: "prod-2", qty: 3 },
      ],
    });
    expect(valid.success).toBe(true);

    const zeroQty = saleEditSchema.safeParse({
      note: "",
      items: [{ productId: "prod-1", qty: 0 }],
    });
    expect(zeroQty.success).toBe(false);
  });

  it("validates purchaseEditSchema for decimal receipt quantities and unit price", () => {
    const valid = purchaseEditSchema.safeParse({
      rawTranscript: "Nota Kios Pak Slamet",
      items: [{ ingredientId: "ing-1", qty: 2.5, unitPrice: 14500 }],
    });
    expect(valid.success).toBe(true);

    const negativePrice = purchaseEditSchema.safeParse({
      rawTranscript: "Nota Kios",
      items: [{ ingredientId: "ing-1", qty: 1, unitPrice: -500 }],
    });
    expect(negativePrice.success).toBe(false);

    const emptyTranscript = purchaseEditSchema.safeParse({
      rawTranscript: " ",
      items: [{ ingredientId: "ing-1", qty: 1, unitPrice: 1000 }],
    });
    expect(emptyTranscript.success).toBe(false);
  });

  it("parses shopping quantity strings accurately with parseQtyNumber", () => {
    expect(parseQtyNumber("2.5 kg")).toEqual({ qty: 2.5, unit: "kg" });
    expect(parseQtyNumber("1,5 liter")).toEqual({ qty: 1.5, unit: "liter" });
    expect(parseQtyNumber("3 box")).toEqual({ qty: 3, unit: "box" });
    expect(parseQtyNumber("tidak valid")).toEqual({ qty: 1, unit: "gram" });
  });

  it("sanitizes decimal inputs, normalizes unit aliases, and converts metric quantities", () => {
    expect(sanitizeDecimalInput("0,25")).toBe("0.25");
    expect(sanitizeDecimalInput("00.2.5kg")).toBe("0.25");
    expect(normalizeUnit("gram")).toBe("gr");
    expect(normalizeUnit("Kilogram")).toBe("kg");
    expect(convertUnitQty(200, "gr", "kg")).toBe(0.2);
    expect(convertUnitQty(0.2, "kg", "gram")).toBe(200);
    expect(convertUnitQty(500, "ml", "liter")).toBe(0.5);
    expect(numericRegisterOptions.setValueAs("150.000")).toBe(150000);
    expect(Number.isNaN(numericRegisterOptions.setValueAs("abc"))).toBe(false);
    expect(decimalRegisterOptions.setValueAs("2,5")).toBe(2.5);
    expect(Number.isNaN(decimalRegisterOptions.setValueAs("abc"))).toBe(false);
  });
});
