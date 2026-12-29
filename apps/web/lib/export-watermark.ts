"use client";

import * as XLSX from "xlsx";

export const PRAYAS_WATERMARK_LINE =
  "PRAYAS PREP · Official Platform Document · Unauthorized redistribution prohibited";

export function formatWatermarkTimestamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

/**
 * Adds Prayas Prep workbook metadata, a dedicated Watermark & Attribution sheet,
 * and optional footer watermark row on report sheets (never shifts Row 1 headers on templates).
 */
export function writeWatermarkedWorkbook(
  workbook: XLSX.WorkBook,
  filename: string,
  options?: {
    documentTitle?: string;
    isTemplate?: boolean;
    appendFooterToSheets?: boolean;
  }
) {
  const title = options?.documentTitle || filename.replace(/\.[^.]+$/, "");
  const timestamp = formatWatermarkTimestamp();

  workbook.Props = {
    ...(workbook.Props ?? {}),
    Title: title,
    Author: "Prayas Prep",
    Company: "Prayas Prep",
    Subject: PRAYAS_WATERMARK_LINE,
    Comments: `${PRAYAS_WATERMARK_LINE} | Generated: ${timestamp}`,
    CreatedDate: new Date(),
  };

  if (options?.appendFooterToSheets) {
    for (const sheetName of workbook.SheetNames) {
      const ws = workbook.Sheets[sheetName];
      if (!ws) continue;
      XLSX.utils.sheet_add_aoa(
        ws,
        [
          [],
          [PRAYAS_WATERMARK_LINE, `Generated: ${timestamp}`],
        ],
        { origin: -1 }
      );
    }
  }

  // Add a dedicated attribution & watermark sheet to every workbook
  const infoRows = [
    ["PRAYAS PREP — DOCUMENT WATERMARK & ATTRIBUTION"],
    ["Document", title],
    ["Source", "Prayas Prep Exam Preparation Platform"],
    ["Generated At", timestamp],
    [
      "Notice",
      options?.isTemplate
        ? "Official upload template. Fill data in the first sheet without renaming Row 1 headers."
        : "Confidential Prayas Prep report. Generated for authorized academic use only.",
    ],
    ["Copyright", "© Prayas Prep. All rights reserved."],
  ];
  const infoSheet = XLSX.utils.aoa_to_sheet(infoRows);
  infoSheet["!cols"] = [{ wch: 24 }, { wch: 76 }];

  const watermarkSheetName = "Prayas Prep Watermark";
  if (!workbook.SheetNames.includes(watermarkSheetName)) {
    XLSX.utils.book_append_sheet(workbook, infoSheet, watermarkSheetName);
  }

  XLSX.writeFile(workbook, filename);
}

/**
 * Generates and downloads a UTF-8 CSV file with a bottom Prayas Prep watermark footer
 * (preserving Row 1 column headers cleanly).
 */
export function downloadWatermarkedCsv(
  filename: string,
  rows: Array<Array<unknown>>,
  documentLabel?: string
) {
  const timestamp = formatWatermarkTimestamp();
  const watermarkRows: Array<Array<unknown>> = [
    [],
    [
      `${PRAYAS_WATERMARK_LINE} | ${documentLabel || filename} | Generated: ${timestamp}`,
    ],
  ];

  const csv = [...rows, ...watermarkRows]
    .map((line) =>
      line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")
    )
    .join("\r\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
