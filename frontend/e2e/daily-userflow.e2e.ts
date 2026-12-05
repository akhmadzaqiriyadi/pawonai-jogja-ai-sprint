import { expect, test, type Page } from "@playwright/test";

test.describe.serial("PawonAI Daily User Flow (Pagi -> Siang -> Sore -> Malam)", () => {
  let page: Page;
  let authToken: string | null = null;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      permissions: ["notifications"],
    });
    await context.grantPermissions(["notifications"], {
      origin: "http://127.0.0.1:3100",
    });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    if (authToken) {
      const headers = { Authorization: `Bearer ${authToken}` };
      await page.request
        .patch("/api/v1/pawon/demo-clock", {
          headers,
          data: { demoTimeOverride: null },
        })
        .catch(() => {});
      const shopRes = await page.request
        .get("/api/v1/pawon/shopping-items?limit=100", { headers })
        .catch(() => null);
      if (shopRes?.ok()) {
        const body = (await shopRes.json()) as { items?: { id: string; name: string }[] };
        for (const it of body.items ?? []) {
          if (it.name.startsWith("E2E ")) {
            await page.request.delete(`/api/v1/pawon/shopping-items/${it.id}`, { headers }).catch(() => {});
          }
        }
      }
      const catRes = await page.request
        .get("/api/v1/pawon/categories?limit=100", { headers })
        .catch(() => null);
      if (catRes?.ok()) {
        const body = (await catRes.json()) as { items?: { id: string; name: string }[] };
        for (const c of body.items ?? []) {
          if (c.name.startsWith("E2E ")) {
            await page.request.delete(`/api/v1/pawon/categories/${c.id}`, { headers }).catch(() => {});
          }
        }
      }
      const saleRes = await page.request
        .get("/api/v1/pawon/sales?limit=50", { headers })
        .catch(() => null);
      if (saleRes?.ok()) {
        const body = (await saleRes.json()) as { items?: { id: string; note: string }[] };
        for (const s of body.items ?? []) {
          if ((s.note || "").startsWith("E2E ")) {
            await page.request.delete(`/api/v1/pawon/sales/${s.id}`, { headers }).catch(() => {});
          }
        }
      }
      const propRes = await page.request
        .get("/api/v1/pawon/ai/proposals?limit=20&status=pending", { headers })
        .catch(() => null);
      if (propRes?.ok()) {
        const body = (await propRes.json()) as { items?: { id: string; transcript?: string }[] };
        for (const pr of body.items ?? []) {
          if ((pr.transcript || "").includes("E2E_HITL")) {
            await page.request
              .post(`/api/v1/pawon/ai/proposals/${pr.id}/reject`, { headers })
              .catch(() => {});
          }
        }
      }
    }
    await page.context().close();
  });

  async function setDemoClockPreset(label: string, expectedTimeBadge: string, expectedGreeting: string) {
    await page.goto("/admin");
    await expect(page.getByText("SIMULASI JAM UNIVERSAL (HH:MM:SS)")).toBeVisible();

    const patchPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/demo-clock") &&
        res.request().method() === "PATCH"
    );
    await page.getByRole("button", { name: label }).click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(200);

    await expect(page.getByText(expectedTimeBadge)).toBeVisible();
    await expect(page.locator("header")).toContainText(expectedGreeting);
  }

  test("1. Login dan cek Home Dashboard terhubung ke backend live", async () => {
    await page.goto("/");
    // Verify demo clock simulator is hidden on regular user /akun page
    await page.goto("/akun");
    await expect(page.getByText("SIMULASI WAKTU DEMO (WIB)")).toHaveCount(0);
    await page.goto("/");

    await expect(page.getByText("Masuk ke PawonAI")).toBeVisible();

    const loginPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/auth/login") &&
        res.request().method() === "POST"
    );
    const summaryPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/dashboard/summary") &&
        res.request().method() === "GET"
    );

    await page.getByRole("button", { name: "Masuk ke Warung" }).click();

    const loginRes = await loginPromise;
    expect(loginRes.status()).toBe(200);
    const loginBody = (await loginRes.json()) as { token?: string };
    authToken = loginBody.token ?? null;
    expect(authToken).toBeTruthy();

    const summaryRes = await summaryPromise;
    expect(summaryRes.status()).toBe(200);

    await expect(page.locator("header")).toContainText("Sari");
    await expect(page.getByText("Rata-rata Margin")).toBeVisible();
    await expect(page.getByText("Stok Dapur")).toBeVisible();
    await expect(page.getByText("Catat Jualan")).toBeVisible();
    await expect(page.getByText("Laporan & SiBakul")).toBeVisible();
    await expect(page.getByText("Aktivitas Terkini")).toBeVisible();
  });

  test("2. Pagi (05:00): Simulasi jam, Notifikasi & Pengingat, Belanja CRUD, dan Master Kategori/Menu", async () => {
    await setDemoClockPreset("05:00 Pagi (04:59:58)", "Simulasi 04:59", "Halo Pagi");

    // Notifikasi & Pengingat otomatis
    await page.goto("/notifikasi");
    await expect(page.getByText("Pengingat Otomatis AI")).toBeVisible();
    const triggerButtons = page.getByRole("button", { name: "Tes", exact: true });
    if ((await triggerButtons.count()) > 0) {
      const triggerPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/pawon/reminders/") &&
          res.url().endsWith("/trigger") &&
          res.request().method() === "POST"
      );
      await triggerButtons.first().click();
      const trigRes = await triggerPromise;
      expect(trigRes.status()).toBe(200);
    }

    // Belanja CRUD + Draft WA Supplier
    await page.goto("/belanja");
    await expect(page.getByText("Daftar Belanja Supplier")).toBeVisible();

    const itemName = `E2E Bawang Uji ${Date.now()}`;
    await page.getByPlaceholder("Misal: Bawang Merah").fill(itemName);

    const createShopPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/shopping-items") &&
        res.request().method() === "POST"
    );
    const refetchShopAfterCreate = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/shopping-items") &&
        res.request().method() === "GET"
    );
    await page.getByRole("button", { name: "+ Tambah ke Daftar Belanja" }).click();
    expect((await createShopPromise).status()).toBe(200);
    await refetchShopAfterCreate;

    await expect(page.getByText(itemName).first()).toBeVisible();
    await expect(page.getByText("Draft Pesan WhatsApp")).toBeVisible();

    // Toggle item belanja (PATCH /shopping-items/{id})
    const togglePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/shopping-items/") &&
        res.request().method() === "PATCH"
    );
    const refetchShopAfterToggle = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/shopping-items") &&
        res.request().method() === "GET"
    );
    await page.locator("button", { hasText: itemName }).first().click();
    expect((await togglePromise).status()).toBe(200);
    await refetchShopAfterToggle;

    // Delete item belanja (DELETE /shopping-items/{id})
    const deleteShopPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/shopping-items/") &&
        res.request().method() === "DELETE"
    );
    await page.getByRole("button", { name: `Hapus ${itemName}` }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Hapus" }).click();
    expect((await deleteShopPromise).status()).toBe(200);
    await expect(page.getByRole("button", { name: `Hapus ${itemName}` })).toHaveCount(0);

    // Master Kategori CRUD
    await page.goto("/kategori");
    const catName = `E2E Kategori ${Date.now()}`;
    await page.getByPlaceholder("Misal: Paket Hemat, Sambal, Minuman").fill(catName);

    const createCatPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/categories") &&
        res.request().method() === "POST"
    );
    const refetchCatAfterCreate = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/categories") &&
        res.request().method() === "GET"
    );
    await page.getByRole("button", { name: "+ Tambah Kategori" }).click();
    expect((await createCatPromise).status()).toBe(200);
    await refetchCatAfterCreate;
    await expect(page.getByText(catName, { exact: true })).toBeVisible();

    const deleteCatPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/categories/") &&
        res.request().method() === "DELETE"
    );
    await page.getByRole("button", { name: `Hapus ${catName}` }).click();
    const catDialog = page.getByRole("alertdialog");
    await expect(catDialog).toBeVisible();
    await catDialog.getByRole("button", { name: "Hapus" }).click();
    expect((await deleteCatPromise).status()).toBe(200);

    // Dapur & detail produk (/products/{id})
    await page.goto("/dapur");
    await expect(page.getByPlaceholder(/Cari menu/)).toBeVisible();
    const firstMenuDetailBtn = page.getByRole("button", { name: "Detail Bahan" }).first();
    await expect(firstMenuDetailBtn).toBeVisible();
    const prodDetailPromise = page.waitForResponse(
      (res) =>
        /\/api\/v1\/pawon\/products\/[0-9a-f-]+$/i.test(res.url()) &&
        res.request().method() === "GET"
    );
    await firstMenuDetailBtn.click();
    expect((await prodDetailPromise).status()).toBe(200);
    await expect(page.getByText("Detail Menu")).toBeVisible();

    // Supplier & detail supplier (/suppliers/{id})
    await page.goto("/supplier");
    await expect(page.getByPlaceholder(/Cari nama supplier/)).toBeVisible();
    const firstSupplierBtn = page.locator("button", { hasText: /Pasar|Agen|Percetakan/i }).first();
    await expect(firstSupplierBtn).toBeVisible();
    const supDetailPromise = page.waitForResponse(
      (res) =>
        /\/api\/v1\/pawon\/suppliers\/[0-9a-f-]+$/i.test(res.url()) &&
        res.request().method() === "GET"
    );
    await firstSupplierBtn.click();
    expect((await supDetailPromise).status()).toBe(200);
    await expect(page.getByText("Detail Supplier")).toBeVisible();
  });

  test("3. Pagi: AI Copilot chat (/ai/copilot), Feedback (/ai/feedback), dan Halaman Scan", async () => {
    await page.goto("/");

    await page.getByRole("button", { name: "Buka Asisten PawonAI" }).click();
    await expect(page.getByPlaceholder("Pesan ke PawonAI...")).toBeVisible();

    const copilotPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/ai/copilot") &&
        res.request().method() === "POST"
    );

    await page
      .getByPlaceholder("Pesan ke PawonAI...")
      .fill("Stok bahan apa saja yang menipis hari ini?");
    await page.getByRole("button", { name: "Kirim pesan" }).click();

    const copilotRes = await copilotPromise;
    expect(copilotRes.status()).toBe(200);

    await expect(page.getByText("PawonAI sedang memikirkan jawaban...")).toHaveCount(0);

    // Feedback on latest assistant message
    const feedbackPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/ai/feedback") &&
        res.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Jawaban membantu" }).last().click();
    expect((await feedbackPromise).status()).toBe(200);

    // Persistent pending proposal across reload (Konfirmasi mode)
    const propCopilotPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/ai/copilot") &&
        res.request().method() === "POST"
    );
    await page
      .getByPlaceholder("Pesan ke PawonAI...")
      .fill("Catat jualan Ayam Goreng Kremes 1 porsi catatan E2E_HITL");
    await page.getByRole("button", { name: "Kirim pesan" }).click();
    const propCopilotRes = await propCopilotPromise;
    expect(propCopilotRes.status()).toBe(200);
    const propCopilotJson = (await propCopilotRes.json()) as {
      executed?: boolean;
      proposal?: { id: string } | null;
    };

    if (!propCopilotJson.executed && propCopilotJson.proposal?.id) {
      const proposalsGetPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/pawon/ai/proposals") &&
          res.request().method() === "GET"
      );
      await page.reload();
      await page.getByRole("button", { name: "Buka Asisten PawonAI" }).click();
      expect((await proposalsGetPromise).status()).toBe(200);

      await expect(page.getByText(/Menunggu Konfirmasi \(/)).toBeVisible();
      const rejectPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/v1/pawon/ai/proposals/${propCopilotJson.proposal?.id}/reject`) &&
          res.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Tolak" }).first().click();
      expect((await rejectPromise).status()).toBe(200);
    }

    await page.getByRole("button", { name: "Kembali" }).click();

    // Scan nota page & media tray
    await page.goto("/scan");
    await expect(page.getByPlaceholder("Pesan ke PawonAI...")).toBeVisible();
    await page.getByRole("button", { name: "Foto nota atau pilih media" }).click();
    await expect(page.getByText("Scan Foto Nota Belanja")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pilih Galeri" })).toBeVisible();
  });

  test("4. Siang (12:30): Kasir POS + AI POS Suggest (/ai/pos-suggest) + Pesanan Masuk", async () => {
    await setDemoClockPreset("12:30 Siang", "Simulasi 12:30", "Halo Siang");

    await page.goto("/kasir");
    await expect(
      page.getByText("Tap Menu Terjual (Otomatis Hitung Laba & Potong Stok)")
    ).toBeVisible();

    // Tap '+' on first menu and verify AI POS Suggest fires
    const suggestPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/ai/pos-suggest") &&
        res.request().method() === "POST"
    );
    await page.locator('button[aria-label^="Tambah "]').first().click();
    const suggestRes = await suggestPromise;
    expect(suggestRes.status()).toBe(200);

    await expect(page.getByText(/Saran AI ·/)).toBeVisible();
    await page.getByRole("button", { name: "+1 Tambah" }).click();

    // Toggle profit privacy eye icon
    await page.getByRole("button", { name: "Sembunyikan profit bersih" }).click();
    await expect(page.getByText("Rp ••••••").first()).toBeVisible();
    await page.getByRole("button", { name: "Tampilkan profit bersih" }).click();

    // Save sale to live backend
    await page
      .getByPlaceholder("Catatan singkat (opsional, misal: Pesanan GoFood / Pak RT)")
      .fill("E2E Siang POS");

    const createSalePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/sales") &&
        res.request().method() === "POST"
    );
    const refetchSalesPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/sales") &&
        res.request().method() === "GET"
    );
    await page
      .getByRole("button", { name: /Simpan Jualan & Potong Stok/ })
      .click();
    expect((await createSalePromise).status()).toBe(200);
    await refetchSalesPromise;

    await expect(page.getByText(/E2E Siang POS/).first()).toBeVisible();

    // Switch to Pesanan Masuk tab
    await page.getByRole("tab", { name: /Pesanan Masuk/ }).click();
    await expect(page.getByText(/Pesen|Order|Pesanan/i).first()).toBeVisible();
  });

  test("5. Sore (18:00): Cek Stok Dapur dan Koreksi/Hapus Transaksi Kasir", async () => {
    await setDemoClockPreset("18:00 Sore", "Simulasi 18:00", "Halo Sore");

    // Audit Stok
    await page.goto("/stok");
    await expect(page.getByText("Stok Bahan Dapur")).toBeVisible();
    await page.getByPlaceholder("Cari bahan dapur...").fill("Bakpia");
    await page.getByPlaceholder("Cari bahan dapur...").fill("");

    // Koreksi & hapus transaksi kasir dari langkah sebelumnya
    await page.goto("/kasir");
    await page.getByRole("tab", { name: "Catat Jualan" }).click();
    await page.getByRole("button", { name: "Edit transaksi E2E Siang POS" }).click();
    await expect(page.getByText("KOREKSI TRANSAKSI KASIR")).toBeVisible();

    await page.getByPlaceholder("Catatan (opsional)...").fill("E2E Sore Koreksi");

    const patchSalePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/sales/") &&
        res.request().method() === "PATCH"
    );
    const refetchSalesAfterPatch = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/sales") &&
        res.request().method() === "GET"
    );
    await page
      .getByRole("button", { name: "Simpan Koreksi & Sesuaikan Stok" })
      .click();
    expect((await patchSalePromise).status()).toBe(200);
    await refetchSalesAfterPatch;
    await expect(page.getByText(/E2E Sore Koreksi/).first()).toBeVisible();

    const deleteSalePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/sales/") &&
        res.request().method() === "DELETE"
    );
    await page.getByRole("button", { name: "Hapus transaksi E2E Sore Koreksi" }).click();
    const saleDialog = page.getByRole("alertdialog");
    await expect(saleDialog).toBeVisible();
    await saleDialog.getByRole("button", { name: "Hapus" }).click();
    expect((await deleteSalePromise).status()).toBe(200);
  });

  test("6. Malam (20:30): Laporan Analitik + Menu Engineering Matrix, Activity Logs & Reset Live WIB", async () => {
    await setDemoClockPreset("20:30 Malam", "Simulasi 20:30", "Halo Malam");

    // Laporan Analitik & Menu Engineering Matrix
    const report7dPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/analytics/report?days=7") &&
        res.request().method() === "GET"
    );
    await page.goto("/laporan");
    expect((await report7dPromise).status()).toBe(200);

    await expect(page.getByText("Ringkasan Cerdas AI")).toBeVisible();
    await expect(page.getByText(/Skor Usaha/)).toBeVisible();
    await expect(page.getByText("MENU ENGINEERING MATRIX")).toBeVisible();

    const report30dPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/analytics/report?days=30") &&
        res.request().method() === "GET"
    );
    await page.getByRole("tab", { name: "30 Hari" }).click();
    expect((await report30dPromise).status()).toBe(200);

    // Activity Logs + Detail
    await page.goto("/aktivitas");
    await expect(page.getByText("Semua Aktivitas")).toBeVisible();

    // Reset Demo Clock ke Live WIB
    await page.goto("/akun");
    const resetClockPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/pawon/demo-clock") &&
        res.request().method() === "PATCH"
    );
    await page.getByRole("button", { name: "Live WIB" }).click();
    expect((await resetClockPromise).status()).toBe(200);
    await expect(page.getByText(/^Live \d{2}:\d{2}$/)).toBeVisible();
  });
});
