import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fixture } from "./library-helpers";

test.beforeAll(() => {
  mkdirSync("artifacts/screenshots", { recursive: true });
});

test("dark theme and collection creation", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await page.screenshot({
    path: "artifacts/screenshots/settings-dark.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Library" }).click();
  await page
    .getByRole("textbox", { name: "Search your moves" })
    .fill("missing");
  await expect(page.getByText("A home for your dance videos")).toBeVisible();
  await page
    .getByRole("textbox", { name: "New collection" })
    .fill("Sunday basics");
  await page.getByRole("button", { name: "Create collection" }).click();
  await expect(page.getByText("Sunday basics")).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByText("A fresh collection")).toBeVisible();
});

test("artist and video-type labels can be created, reused, edited and retained after reload", async ({
  page,
}) => {
  await page.goto("/upload");
  const importVideo = async (title: string) => {
    const chooser = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Choose a video", exact: true })
      .click();
    await (await chooser).setFiles(fixture);
    await page
      .getByRole("textbox", { name: "Video title", exact: true })
      .fill(title);
    await page
      .getByRole("button", { name: "Choose labels", exact: true })
      .click();
  };
  await importVideo("Artist demo");
  for (const label of ["Partnerwork", "Daniel & Désirée"]) {
    await page
      .getByRole("textbox", { name: "Search labels", exact: true })
      .fill(label);
    await page
      .getByRole("button", {
        name:
          label === "Beginner" || label === "Partnerwork"
            ? `Select ${label}`
            : `Create “${label}”`,
        exact: true,
      })
      .click();
  }
  await page
    .getByRole("button", { name: "Done choosing labels", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add to my library", exact: true })
    .click();
  await page.waitForURL(/\/video\//);
  await expect(
    page.getByRole("button", {
      name: "Remove label Daniel & Désirée",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove label Partnerwork", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove label Partnerwork", exact: true })
    .click();
  await page.getByRole("button", { name: "Save details", exact: true }).click();
  await expect(page.getByText("Details saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Remove label Daniel & Désirée",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove label Partnerwork", exact: true }),
  ).toHaveCount(0);
  await page.goto("/upload");
  await importVideo("Second artist demo");
  await page
    .getByRole("textbox", { name: "Search labels", exact: true })
    .fill("daniel & désirée");
  await expect(page.getByRole("button", { name: /^Create / })).toHaveCount(0);
  await page.screenshot({
    path: "artifacts/screenshots/label-picker.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Select Daniel & Désirée", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Remove label Daniel & Désirée",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Done choosing labels", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add to my library", exact: true })
    .click();
  await page.waitForURL(/\/video\//);
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Remove label Daniel & Désirée",
      exact: true,
    }),
  ).toBeVisible();
});

test("Daily Picks chooses one rated video per style, supports a minimum rating and persists the daily mix", async ({
  page,
}) => {
  const add = async (
    title: string,
    style: "Salsa" | "Bachata",
    stars: number,
  ) => {
    await page.goto("/upload");
    const chooser = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Choose a video", exact: true })
      .click();
    await (await chooser).setFiles(fixture);
    await page
      .getByRole("textbox", { name: "Video title", exact: true })
      .fill(title);
    await page.getByRole("button", { name: style, exact: true }).click();
    await page.getByRole("button", { name: `${stars} ★`, exact: true }).click();
    await page
      .getByRole("button", { name: "Add to my library", exact: true })
      .click();
    await page.waitForURL(/\/video\//);
  };
  await add("Salsa five stars", "Salsa", 5);
  await add("Salsa three stars", "Salsa", 3);
  await add("Bachata four stars", "Bachata", 4);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Update today’s picks", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Play Salsa five stars", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Bachata four stars", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Salsa three stars", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Play Bachata four stars", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/screenshots/daily-salsa-bachata.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("switch", {
      name: "One video per selected dance or source",
      exact: true,
    }),
  ).toBeChecked();
  await page.getByRole("button", { name: "5★ or higher", exact: true }).click();
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Play Salsa five stars", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your Bachata pick is waiting", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Bachata four stars", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Skip today", exact: true }).click();
  await page.reload();
  await expect(
    page.getByText("A rest day counts, too.", { exact: true }),
  ).toBeVisible();
});
