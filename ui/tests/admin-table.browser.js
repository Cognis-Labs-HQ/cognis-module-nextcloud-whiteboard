import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openChromium } from "./reuse/chromium.js";
import {
    renderCanvasRows,
    renderCanvasTable,
} from "../templates/administration.js";
const browser = await openChromium();
try {
    const page = await browser.newPage();
    const css = await readFile(
        new URL("../styles/administration.css", import.meta.url),
        "utf8",
    );
    const rows = renderCanvasRows(
        [
            {
                title: "Board",
                id: "a".repeat(36),
                createdBy: "admin",
                sourceId: "b".repeat(36),
                activeUsers: [],
                issues: [],
                updatedAt: "Dec 18, 2026",
            },
        ],
        "all",
        String,
        String,
        String,
    );
    const table = renderCanvasTable("all", String, String).replace(
        "<tbody></tbody>",
        "<tbody>" + rows + "</tbody>",
    );
    await page.setContent(
        `<style>td,th{overflow-wrap:anywhere;word-break:break-all} ${css}</style><main style="width:360px">${table}</main>`,
    );
    assert.ok(
        await page.evaluate(() => {
            const tableContainer = document.querySelector(
                ".whiteboard-admin-scroll",
            );
            const owner = document.querySelector("td:nth-child(2)");
            const range = document.createRange();
            range.selectNodeContents(owner);
            return (
                tableContainer.clientWidth <= 360 &&
                tableContainer.scrollWidth > tableContainer.clientWidth &&
                range.getClientRects().length === 1 &&
                getComputedStyle(document.querySelector("[data-delete-canvas]"))
                    .whiteSpace === "nowrap" &&
                [...tableContainer.querySelectorAll("td, th")].every((cell) =>
                    cell.classList.contains("whiteboard-admin-cell"),
                ) &&
                [...document.querySelectorAll("th")].every(
                    (cell) => getComputedStyle(cell).whiteSpace === "nowrap",
                )
            );
        }),
    );
} finally {
    await browser.close();
}
