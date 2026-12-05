import type { KeyboardEvent } from "react";
import { z } from "zod";

const ALLOWED_NAV_KEYS = new Set([
  "Backspace",
  "Delete",
  "Tab",
  "Escape",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
]);

export function blockNonNumericKey(e: KeyboardEvent<HTMLInputElement>) {
  if (e.ctrlKey || e.metaKey || e.altKey || ALLOWED_NAV_KEYS.has(e.key)) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

export function blockNonDecimalKey(e: KeyboardEvent<HTMLInputElement>) {
  if (e.ctrlKey || e.metaKey || e.altKey || ALLOWED_NAV_KEYS.has(e.key)) return;
  if (e.key === "." || e.key === ",") {
    if (e.currentTarget.value.includes(".")) {
      e.preventDefault();
    }
    return;
  }
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

export function sanitizeDecimalInput(raw: string): string {
  const normalized = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const dotIdx = normalized.indexOf(".");
  const cleaned =
    dotIdx === -1
      ? normalized
      : `${normalized.slice(0, dotIdx + 1)}${normalized.slice(dotIdx + 1).replace(/\./g, "")}`;
  return cleaned.replace(/^0+(?=\d)/, "");
}

const UNIT_ALIASES: Record<string, string> = {
  g: "gr",
  gram: "gr",
  grams: "gr",
  kilo: "kg",
  kilogram: "kg",
  ltr: "liter",
  lt: "liter",
  mililiter: "ml",
  bks: "bungkus",
  iket: "ikat",
};

export function normalizeUnit(unit: string): string {
  const clean = unit.trim().toLowerCase();
  if (!clean) return "gr";
  return UNIT_ALIASES[clean] ?? clean;
}

export function convertUnitQty(qty: number, fromUnit: string, toUnit: string): number {
  const from = normalizeUnit(fromUnit);
  const to = normalizeUnit(toUnit);
  if (from === to) return qty;

  const massInGrams: Record<string, number> = { gr: 1, ons: 100, kg: 1000 };
  if (from in massInGrams && to in massInGrams) {
    return (qty * massInGrams[from]) / massInGrams[to];
  }

  const volInMl: Record<string, number> = { ml: 1, liter: 1000 };
  if (from in volInMl && to in volInMl) {
    return (qty * volInMl[from]) / volInMl[to];
  }

  return qty;
}

export function blockNonPhoneKey(e: KeyboardEvent<HTMLInputElement>) {
  if (e.ctrlKey || e.metaKey || e.altKey || ALLOWED_NAV_KEYS.has(e.key)) return;
  if (e.key === "+" && e.currentTarget.selectionStart === 0 && !e.currentTarget.value.includes("+")) {
    return;
  }
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

export function sanitizePhoneInput(raw: string): string {
  const trimmed = raw.trimStart();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "").slice(0, 15);
  return hasPlus ? `+${digits}` : digits;
}

export function sanitizeNumericInput(raw: string, allowEmpty = true): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return allowEmpty ? "" : "0";
  return digits.replace(/^0+(?=\d)/, "");
}

const phoneRegex = /^(\+62|62|0)?[1-9][0-9]{7,13}$/;

export const loginSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(9, "Nomor WhatsApp minimal 9 digit")
    .max(16, "Nomor WhatsApp maksimal 15 digit")
    .regex(phoneRegex, "Gunakan format nomor Indonesia (contoh: 0812...)"),
  pin: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "PIN harus 6 digit angka"),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Nama supplier minimal 2 karakter"),
  category: z.string().trim().min(2, "Kategori minimal 2 karakter"),
  market: z.string().trim().min(2, "Nama pasar minimal 2 karakter"),
  phone: z
    .string()
    .trim()
    .min(9, "Nomor WA minimal 9 digit")
    .max(16, "Nomor WA maksimal 15 digit")
    .regex(phoneRegex, "Format nomor WA tidak valid (contoh: 0812...)"),
});

export const stockSchema = z.object({
  name: z.string().trim().min(2, "Nama bahan minimal 2 karakter"),
  qtyNum: z.number().min(0, "Jumlah stok tidak boleh negatif"),
  unit: z.string().trim().min(1, "Satuan wajib diisi"),
  minThreshold: z.number().min(0, "Batas menipis tidak boleh negatif"),
});

export const ingredientSchema = z.object({
  name: z.string().trim().min(2, "Nama bahan minimal 2 karakter"),
  unit: z.string().trim().min(1, "Satuan wajib diisi"),
  pricePerUnit: z.number().min(100, "Harga satuan minimal Rp 100"),
});

export const storeProfileSchema = z.object({
  name: z.string().trim().min(2, "Nama toko minimal 2 karakter"),
  owner: z.string().trim().min(2, "Nama pemilik minimal 2 karakter"),
  location: z.string().trim().min(2, "Lokasi minimal 2 karakter"),
  market: z.string().trim().min(2, "Pasar utama minimal 2 karakter"),
  targetMargin: z
    .number()
    .min(5, "Target margin minimal 5%")
    .max(95, "Target margin maksimal 95%"),
});

export const menuFormSchema = z.object({
  name: z.string().trim().min(2, "Nama menu minimal 2 karakter"),
  category: z.string().trim().min(1, "Kategori wajib dipilih"),
  sellPrice: z.number().min(1000, "Harga jual minimal Rp 1.000"),
  ingredients: z
    .array(
      z.object({
        item: z.string().trim().min(1, "Nama bahan resep wajib diisi"),
        qty: z.string().trim().min(1, "Takaran wajib diisi"),
        cost: z.number().min(0, "Biaya bahan tidak boleh negatif"),
      })
    )
    .min(1, "Minimal harus ada 1 bahan resep"),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter"),
});

export const shoppingItemSchema = z.object({
  name: z.string().trim().min(2, "Nama bahan minimal 2 karakter"),
  qtyAmount: z.number().positive("Jumlah minimal lebih dari 0"),
  unit: z.string().trim().min(1, "Satuan wajib dipilih"),
  estimatedCost: z.number().min(0, "Estimasi harga tidak boleh negatif"),
  supplier: z.string().trim().optional(),
});

export const orderEditSchema = z.object({
  customerName: z.string().trim().min(2, "Nama pemesan minimal 2 karakter").max(120),
  rawText: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Menu wajib dipilih"),
        qty: z.number().positive("Jumlah porsi minimal 1"),
      })
    )
    .min(1, "Pesanan minimal memiliki 1 menu"),
});

export const saleEditSchema = z.object({
  note: z.string().trim().max(240).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Menu wajib dipilih"),
        qty: z.number().positive("Jumlah porsi minimal 1"),
      })
    )
    .min(1, "Transaksi minimal memiliki 1 menu"),
});

export const purchaseEditSchema = z.object({
  rawTranscript: z.string().trim().min(2, "Catatan nota minimal 2 karakter").max(500),
  items: z
    .array(
      z.object({
        ingredientId: z.string().min(1, "Bahan wajib dipilih"),
        qty: z.number().positive("Jumlah bahan harus lebih dari 0"),
        unitPrice: z.number().min(0, "Harga satuan tidak boleh negatif"),
      })
    )
    .min(1, "Nota minimal memiliki 1 bahan"),
});

export const authProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, "Nama akun minimal 2 karakter").max(120),
    currentPin: z.string().trim().optional(),
    newPin: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    const cur = val.currentPin?.trim() || "";
    const next = val.newPin?.trim() || "";
    if (!cur && !next) return;
    if (!/^[0-9]{6}$/.test(cur)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currentPin"],
        message: "PIN lama harus 6 digit angka",
      });
    }
    if (!/^[0-9]{6}$/.test(next)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPin"],
        message: "PIN baru harus 6 digit angka",
      });
    }
  });

export function getFirstFormError(
  errors: Record<string, { message?: string } | undefined>
): string | null {
  for (const key of Object.keys(errors)) {
    const msg = errors[key]?.message;
    if (msg) return msg;
  }
  return null;
}

export const numericRegisterOptions = {
  onChange: (e: { target: HTMLInputElement }) => {
    e.target.value = sanitizeNumericInput(e.target.value);
  },
  setValueAs: (v: unknown) => {
    if (v === "" || v === null || v === undefined) return 0;
    const cleaned = sanitizeNumericInput(String(v), false);
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  },
};

export const decimalRegisterOptions = {
  onChange: (e: { target: HTMLInputElement }) => {
    e.target.value = sanitizeDecimalInput(e.target.value);
  },
  setValueAs: (v: unknown) => {
    if (v === "" || v === null || v === undefined) return 0;
    const parsed = Number(String(v).replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  },
};

export const pinRegisterOptions = {
  onChange: (e: { target: HTMLInputElement }) => {
    e.target.value = sanitizeNumericInput(e.target.value).slice(0, 6);
  },
};

export const phoneRegisterOptions = {
  onChange: (e: { target: HTMLInputElement }) => {
    e.target.value = sanitizePhoneInput(e.target.value);
  },
};

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

export function getFirstZodError(err: z.ZodError): string {
  return err.issues[0]?.message || "Input tidak valid";
}
