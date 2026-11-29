"use client";

import * as XLSX from "xlsx";

export type ParsedUploadResult = {
  rows: Record<string, unknown>[];
  sourceFormat: string;
};

function normalizeKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeRowKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeKey(k);
    if (nk) out[nk] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Minimal PKZIP reader & writer for .docx (Word OOXML) with zero dependencies
// ---------------------------------------------------------------------------

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Your browser does not support DecompressionStream needed to read .docx files. Please use a modern Chrome, Edge, or Firefox browser, or upload .xlsx/.csv."
    );
  }
  const stream = new Blob([compressed as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function extractDocxDocumentXml(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid .docx file (ZIP directory not found).");
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");

  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(
      bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen)
    );
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (fileName === "word/document.xml") {
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error("Corrupted .docx entry header.");
      }
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        return decoder.decode(compressed);
      }
      if (method === 8) {
        const inflated = await inflateRaw(compressed);
        return decoder.decode(inflated);
      }
      throw new Error(`Unsupported .docx compression method (${method}).`);
    }
  }

  throw new Error("This .docx file does not contain word/document.xml.");
}

function isInsideWordTable(node: Element): boolean {
  let curr: Node | null = node.parentNode;
  while (curr && curr.nodeType === 1) {
    if ((curr as Element).localName === "tbl") return true;
    curr = curr.parentNode;
  }
  return false;
}

function getTextFromXmlParagraph(p: Element): string {
  const parts: string[] = [];
  const walk = (node: Element) => {
    const ln = node.localName;
    if (ln === "t" || ln === "delText") {
      parts.push(node.textContent ?? "");
      return;
    }
    if (ln === "tab") {
      parts.push("\t");
      return;
    }
    if (ln === "br" || ln === "cr") {
      parts.push("\n");
      return;
    }
    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i]);
    }
  };
  walk(p);
  return parts.join("").trim();
}

function parseTableRowsMatrix(matrix: string[][]): Record<string, unknown>[] {
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => normalizeKey(h));
  const out: Record<string, unknown>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    if (cells.every((c) => !c.trim())) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cells[idx] ?? "").trim();
    });
    out.push(obj);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Structured Question Text Parser (for .docx paragraphs, .doc, .txt, .md)
// ---------------------------------------------------------------------------

function normalizeOptionTokenToLetter(
  token: string,
  row: Record<string, unknown>
): string | null {
  const cleanTok = token.trim();
  const optNum = cleanTok.match(/^(?:option[\s_-]*)?([1-4])\b/i);
  if (optNum) {
    return ["A", "B", "C", "D"][Number(optNum[1]) - 1] ?? null;
  }
  const optLet = cleanTok.match(/^(?:option[\s_-]*)?([A-Da-d])(?:\s*[:).\-]|$)/i);
  if (optLet) {
    return optLet[1].toUpperCase();
  }
  // Try matching exact text against option_a..option_d
  const lowerVal = cleanTok.toLowerCase();
  for (const letter of ["a", "b", "c", "d"]) {
    const optVal = String(row[`option_${letter}`] ?? "")
      .trim()
      .toLowerCase();
    if (optVal && optVal === lowerVal) {
      return letter.toUpperCase();
    }
  }
  return null;
}

export function parseStructuredQuestionText(
  rawText: string
): Record<string, unknown>[] {
  const text = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!text) return [];

  const allLines = text.split("\n");

  // Detect document-level header metadata appearing before the first question
  const docDefaults: Record<string, string> = {};
  const firstQuestionIdx = allLines.findIndex((l) =>
    /^(?:Q(?:uestion)?\s*#?\s*\d+\b|Question\s*:)/i.test(l.trim())
  );
  const preambleLines =
    firstQuestionIdx > 0 ? allLines.slice(0, firstQuestionIdx) : [];

  for (const pLine of preambleLines) {
    const trimmed = pLine.trim();
    if (!trimmed) continue;
    const gradeHeader = trimmed.match(/\b((?:Grade|Class)\s+\d{1,2})\b/i);
    if (gradeHeader && !docDefaults.grades) {
      docDefaults.grades = gradeHeader[1];
    }
    const dashSubject = trimmed.match(
      /(?:Grade|Class)\s+\d{1,2}\s*[–—-]\s*([A-Za-z\s]+?)\s+Question\s+Bank/i
    );
    if (dashSubject && !docDefaults.subject) {
      docDefaults.subject = dashSubject[1].trim();
    }
    for (const seg of trimmed.split("|").map((s) => s.trim())) {
      const kv = seg.match(
        /^(Exam|Exams?\s*Tagged|Grades?|Class|Subject|Chapter|Topic(?:\s*Name)?|Marks)\s*:\s*(.+)$/i
      );
      if (kv) {
        const k = normalizeKey(kv[1]);
        const v = kv[2].trim();
        if (k === "grade" || k === "grades" || k === "class") docDefaults.grades = v;
        else if (k === "topic" || k === "topic_name") docDefaults.topic = v;
        else if (k === "exam" || k === "exams_tagged" || k === "exam_tagged")
          docDefaults.exam = v;
        else if (k === "marks") docDefaults.marks = v.replace(/\s*each$/i, "").trim();
        else docDefaults[k] = v;
      }
    }
  }

  const lines = firstQuestionIdx > 0 ? allLines.slice(firstQuestionIdx) : allLines;
  const blocks: string[][] = [];
  let current: string[] = [];

  const isQuestionMarkerOnly = (line: string) =>
    /^Q(?:uestion)?\s*#?\s*\d+\s*[.):\-]?$/i.test(line.trim());

  const isQuestionStartLine = (line: string) =>
    /^(?:Q(?:uestion)?\s*#?\s*\d+(?:\s*[.):\-]|\s*$)|Question\s*:)/i.test(
      line.trim()
    );

  const isSectionDividerLine = (line: string) =>
    /^(?:(?:Easy|Medium|Hard)\s+Level\b.*|Question\s+Distribution\s+Summary\b.*|Total\s+Questions\s*:.*)$/i.test(
      line.trim()
    );

  const pushCurrent = () => {
    const cleaned = current.map((l) => l.trimEnd());
    if (cleaned.some((l) => l.trim().length > 0)) {
      blocks.push(cleaned);
    }
    current = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^-{3,}$|^={3,}$/.test(trimmed) || isSectionDividerLine(trimmed)) {
      pushCurrent();
      continue;
    }
    if (!trimmed) {
      const joined = current.join("\n");
      if (
        current.length > 0 &&
        (/(?:^|\n)\s*(?:Answer|Correct|Answer_Text|Explanation|Option[\s-]*[A1]|A[.)])\s*/i.test(
          joined
        ) ||
          current.some(isQuestionStartLine))
      ) {
        pushCurrent();
      }
      continue;
    }

    // "Question 1" starts a new block ONLY if current already has content;
    // "Question:" on the immediate next line after "Question 1" stays in the same block!
    const startsNewNumberedQuestion = /^Q(?:uestion)?\s*#?\s*\d+(?:\s*[.):\-]|\s*$)/i.test(
      trimmed
    );
    const startsQuestionLabel = /^Question\s*:/i.test(trimmed);
    const currentIsJustMarker =
      current.length === 1 && isQuestionMarkerOnly(current[0]);

    if (
      current.some((l) => l.trim().length > 0) &&
      (startsNewNumberedQuestion ||
        (startsQuestionLabel && !currentIsJustMarker))
    ) {
      pushCurrent();
    }
    current.push(line);
  }
  pushCurrent();

  const parsed: Record<string, unknown>[] = [];

  for (const blockLines of blocks) {
    const row: Record<string, unknown> = {
      ...docDefaults,
      question_type: "SINGLE_CHOICE",
      difficulty: "MEDIUM",
      source_type: "IMPORTED",
      marks: docDefaults.marks ? Number(docDefaults.marks) || 1 : 4,
      negative_marks: 1,
    };

    const questionStemLines: string[] = [];
    let inQuestionStem = false;

    for (const rawLine of blockLines) {
      let line = rawLine.trim();
      if (!line) continue;

      // Pure "Question 1" header line
      if (isQuestionMarkerOnly(line)) {
        inQuestionStem = true;
        continue;
      }

      // "Q1. ..." or "Question: ..."
      const qHeaderMatch = line.match(
        /^(?:Q(?:uestion)?\s*#?\s*\d+\s*[.):\-]|Question\s*:)\s*(.*)$/i
      );
      if (qHeaderMatch) {
        inQuestionStem = true;
        line = qHeaderMatch[1].trim();
        const bracketMatches = [...line.matchAll(/\[([^\]]+)\]/g)];
        for (const m of bracketMatches) {
          const val = m[1].trim();
          const upper = val.toUpperCase().replace(/\s+/g, "_");
          if (
            [
              "SINGLE_CHOICE",
              "MULTIPLE_CHOICE",
              "NUMERICAL",
              "TRUE_FALSE",
            ].includes(upper)
          ) {
            row.question_type = upper;
            line = line.replace(m[0], "").trim();
          } else if (["EASY", "MEDIUM", "HARD"].includes(upper)) {
            row.difficulty = upper;
            line = line.replace(m[0], "").trim();
          } else if (/class|grade/i.test(val)) {
            row.grades = val;
            line = line.replace(m[0], "").trim();
          }
        }
        if (line) questionStemLines.push(line);
        continue;
      }

      // Pipe-separated metadata header
      if (
        line.includes("|") &&
        /^(?:exam|exams|grades?|subject|chapter|topic|type|difficulty|level|marks)/i.test(
          line
        )
      ) {
        const segments = line.split("|").map((s) => s.trim());
        for (const seg of segments) {
          const kv = seg.match(/^([A-Za-z_\s]+):\s*(.+)$/);
          if (kv) {
            assignLabeledField(row, kv[1], kv[2]);
          }
        }
        inQuestionStem = false;
        continue;
      }

      // Options: "Option-1: ...", "Option 1: ...", "Option A: ...", "A) ...", "A. ..."
      const optLetterMatch = line.match(
        /^(?:Option\s+)?([A-Da-d])\s*[.):\-]\s+(.+)$/i
      );
      if (optLetterMatch) {
        inQuestionStem = false;
        const letter = optLetterMatch[1].toLowerCase();
        row[`option_${letter}`] = optLetterMatch[2].trim();
        continue;
      }

      const optNumMatch = line.match(
        /^(?:Option[\s_-]*)([1-4])\s*[.):\-]\s*(.+)$/i
      );
      if (optNumMatch) {
        inQuestionStem = false;
        const letter = ["a", "b", "c", "d"][Number(optNumMatch[1]) - 1];
        if (letter) row[`option_${letter}`] = optNumMatch[2].trim();
        continue;
      }

      // Key: Value fields (including Topic Name:, Level:, Exams Tagged:)
      const kvMatch = line.match(
        /^(Exam(?:\s*Code)?|Exams?\s*Tagged|Grades?|Class|Subject|Chapter|Topics?(?:\s*Name)?|Question\s*Text|Type|Question\s*Type|Difficulty|Level|Source(?:\s*Type)?|Correct(?:\s*Options?)?|Answer(?:\s*Text)?|Explanation|Hint|Marks|Negative(?:\s*Marks)?|Tags)\s*:\s*(.+)$/i
      );
      if (kvMatch) {
        inQuestionStem = false;
        assignLabeledField(row, kvMatch[1], kvMatch[2]);
        continue;
      }

      if (
        inQuestionStem ||
        (!row.question_text && questionStemLines.length === 0)
      ) {
        inQuestionStem = true;
        questionStemLines.push(line);
      } else if (row.explanation) {
        row.explanation = `${String(row.explanation)} ${line}`.trim();
      } else {
        questionStemLines.push(line);
      }
    }

    if (!row.question_text && questionStemLines.length > 0) {
      row.question_text = questionStemLines.join(" ").trim();
    }

    // Re-resolve Answer text after all options have been parsed
    if (row._raw_answer) {
      const rawAns = String(row._raw_answer);
      const letter = normalizeOptionTokenToLetter(rawAns, row);
      if (letter) {
        row.correct_options = letter;
      } else {
        const cleanAns = rawAns.toUpperCase().replace(/\s+/g, "");
        if (/^[A-D](,[A-D])*$/.test(cleanAns)) {
          row.correct_options = cleanAns;
        } else {
          row.answer_text = rawAns;
        }
      }
      delete row._raw_answer;
    }

    if (String(row.question_text ?? "").trim()) {
      parsed.push(normalizeRowKeys(row));
    }
  }

  return parsed;
}

function assignLabeledField(
  row: Record<string, unknown>,
  rawKey: string,
  rawVal: string
) {
  const key = normalizeKey(rawKey);
  const val = rawVal.trim();
  if (key === "grade" || key === "grades" || key === "class") row.grades = val;
  else if (key === "topic" || key === "topics" || key === "topic_name")
    row.topic = val;
  else if (key === "exam" || key === "exams_tagged" || key === "exam_tagged")
    row.exam = val;
  else if (key === "exam_code") row.exam_code = val;
  else if (key === "type" || key === "question_type")
    row.question_type = val.toUpperCase().replace(/\s+/g, "_");
  else if (key === "source" || key === "source_type")
    row.source_type = val.toUpperCase().replace(/\s+/g, "_");
  else if (key === "difficulty" || key === "level")
    row.difficulty = val.toUpperCase();
  else if (key === "correct" || key === "correct_options")
    row.correct_options = val.toUpperCase();
  else if (key === "answer") row._raw_answer = val;
  else if (key === "answer_text") row.answer_text = val;
  else if (key === "negative" || key === "negative_marks")
    row.negative_marks = val;
  else if (key === "question_text") row.question_text = val;
  else row[key] = val;
}

function extractReadableTextFromBinaryDoc(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder("latin1");
  const raw = decoder.decode(bytes);

  // If RTF
  if (raw.startsWith("{\\rtf")) {
    return raw
      .replace(/\\par\b/g, "\n")
      .replace(/\\line\b/g, "\n")
      .replace(/\\tab\b/g, "\t")
      .replace(/\\'[0-9a-fA-F]{2}/g, " ")
      .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
      .replace(/[{}]/g, "")
      .trim();
  }

  // Extract printable ASCII & UTF-16LE sequences from legacy binary .doc
  const chunks: string[] = [];
  let buf = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      buf += String.fromCharCode(b === 13 ? 10 : b);
    } else {
      if (buf.trim().length >= 4) chunks.push(buf);
      buf = "";
    }
  }
  if (buf.trim().length >= 4) chunks.push(buf);

  const utf16Chunks: string[] = [];
  let ubuf = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if ((code >= 32 && code <= 126) || code === 10 || code === 13 || code === 9) {
      ubuf += String.fromCharCode(code === 13 ? 10 : code);
    } else {
      if (ubuf.trim().length >= 6) utf16Chunks.push(ubuf);
      ubuf = "";
    }
  }
  if (ubuf.trim().length >= 6) utf16Chunks.push(ubuf);

  const combined = [...utf16Chunks, ...chunks].join("\n");
  return combined;
}

// ---------------------------------------------------------------------------
// Unified entry point for Excel / CSV / DOCX / DOC / TXT / JSON
// ---------------------------------------------------------------------------

export async function parseQuestionUploadFile(
  file: File
): Promise<ParsedUploadResult> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  if (["xlsx", "xls", "csv"].includes(ext)) {
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });
    return {
      sourceFormat: ext.toUpperCase(),
      rows: rows.map(normalizeRowKeys),
    };
  }

  if (ext === "json") {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed?.rows)
          ? parsed.rows
          : null;
    if (!arr) {
      throw new Error(
        "JSON file must contain an array of questions or { questions: [...] }."
      );
    }
    return {
      sourceFormat: "JSON",
      rows: arr.map((item: Record<string, unknown>) => normalizeRowKeys(item)),
    };
  }

  if (ext === "docx") {
    const buf = await file.arrayBuffer();
    const xmlStr = await extractDocxDocumentXml(buf);
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlStr, "application/xml");

    // 1. Check for Word tables first (preferred if tabular template was used)
    const tables = Array.from(doc.getElementsByTagNameNS("*", "tbl"));
    const tableRows: Record<string, unknown>[] = [];

    for (const tbl of tables) {
      const trs = Array.from(tbl.children).filter(
        (el) => el.localName === "tr"
      );
      const matrix = trs.map((tr) =>
        Array.from(tr.children)
          .filter((el) => el.localName === "tc")
          .map((tc) => {
            const ps = Array.from(tc.getElementsByTagNameNS("*", "p"));
            return ps.map(getTextFromXmlParagraph).filter(Boolean).join("\n");
          })
      );
      const parsedTbl = parseTableRowsMatrix(matrix);
      if (
        parsedTbl.length > 0 &&
        ("question_text" in parsedTbl[0] || "question" in parsedTbl[0])
      ) {
        tableRows.push(...parsedTbl);
      }
    }

    if (tableRows.length > 0) {
      return {
        sourceFormat: "DOCX (Table)",
        rows: tableRows.map((r) => {
          if (!r.question_text && r.question) r.question_text = r.question;
          return r;
        }),
      };
    }

    // 2. Fallback to paragraph-based structured question blocks (ignore table cells!)
    const allParagraphs = Array.from(
      doc.getElementsByTagNameNS("*", "p")
    ).filter((p) => !isInsideWordTable(p));
    const paragraphText = allParagraphs
      .map(getTextFromXmlParagraph)
      .join("\n");
    const structured = parseStructuredQuestionText(paragraphText);
    return {
      sourceFormat: "DOCX (Document)",
      rows: structured,
    };
  }

  if (ext === "doc") {
    const buf = await file.arrayBuffer();
    const rawText = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (/<(html|table|p|div|body)\b/i.test(rawText)) {
      const htmlDoc = new DOMParser().parseFromString(rawText, "text/html");
      const tables = Array.from(htmlDoc.querySelectorAll("table"));
      for (const tbl of tables) {
        const matrix = Array.from(tbl.querySelectorAll("tr")).map((tr) =>
          Array.from(tr.querySelectorAll("th,td")).map((cell) =>
            (cell.textContent ?? "").trim()
          )
        );
        const parsedTbl = parseTableRowsMatrix(matrix);
        if (parsedTbl.length > 0 && "question_text" in parsedTbl[0]) {
          return { sourceFormat: "DOC (HTML Table)", rows: parsedTbl };
        }
      }
      const structured = parseStructuredQuestionText(
        htmlDoc.body?.innerText || htmlDoc.body?.textContent || ""
      );
      return { sourceFormat: "DOC (Document)", rows: structured };
    }

    const extracted = extractReadableTextFromBinaryDoc(buf);
    return {
      sourceFormat: "DOC",
      rows: parseStructuredQuestionText(extracted),
    };
  }

  if (ext === "txt" || ext === "md") {
    const text = await file.text();
    return {
      sourceFormat: ext.toUpperCase(),
      rows: parseStructuredQuestionText(text),
    };
  }

  throw new Error(
    "Unsupported file type. Upload .xlsx, .xls, .csv, .docx, .doc, .txt, or .json."
  );
}

export async function parseSyllabusUploadFile(
  file: File
): Promise<ParsedUploadResult> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  if (["xlsx", "xls", "csv"].includes(ext)) {
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });
    return {
      sourceFormat: ext.toUpperCase(),
      rows: rows.map(normalizeRowKeys),
    };
  }

  if (ext === "json") {
    const parsed = JSON.parse(await file.text());
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.rows)
        ? parsed.rows
        : null;
    if (!arr) {
      throw new Error("JSON must contain an array of syllabus rows.");
    }
    return {
      sourceFormat: "JSON",
      rows: arr.map((item: Record<string, unknown>) => normalizeRowKeys(item)),
    };
  }

  if (ext === "docx" || ext === "doc" || ext === "txt" || ext === "md") {
    let paragraphText = "";
    if (ext === "docx") {
      const buf = await file.arrayBuffer();
      const xmlStr = await extractDocxDocumentXml(buf);
      const doc = new DOMParser().parseFromString(xmlStr, "application/xml");
      const tables = Array.from(doc.getElementsByTagNameNS("*", "tbl"));
      const tableRows: Record<string, unknown>[] = [];
      for (const tbl of tables) {
        const trs = Array.from(tbl.children).filter(
          (el) => el.localName === "tr"
        );
        const matrix = trs.map((tr) =>
          Array.from(tr.children)
            .filter((el) => el.localName === "tc")
            .map((tc) =>
              Array.from(tc.getElementsByTagNameNS("*", "p"))
                .map(getTextFromXmlParagraph)
                .filter(Boolean)
                .join(" ")
            )
        );
        const parsedTbl = parseTableRowsMatrix(matrix);
        // Only treat table as syllabus table if it actually has subject/chapter/topic columns
        if (
          parsedTbl.length > 0 &&
          ("subject" in parsedTbl[0] ||
            "subject_name" in parsedTbl[0] ||
            "chapter" in parsedTbl[0] ||
            "chapter_name" in parsedTbl[0] ||
            "topic" in parsedTbl[0] ||
            "topic_name" in parsedTbl[0])
        ) {
          tableRows.push(...parsedTbl);
        }
      }
      if (tableRows.length > 0) {
        return { sourceFormat: "DOCX (Table)", rows: tableRows };
      }

      paragraphText = Array.from(doc.getElementsByTagNameNS("*", "p"))
        .filter((p) => !isInsideWordTable(p))
        .map(getTextFromXmlParagraph)
        .join("\n");
    } else if (ext === "doc") {
      const buf = await file.arrayBuffer();
      paragraphText = extractReadableTextFromBinaryDoc(buf);
    } else {
      paragraphText = await file.text();
    }

    // Extract unique syllabus rows from structured question bank text!
    const qRows = parseStructuredQuestionText(paragraphText);
    const uniqueMap = new Map<string, Record<string, unknown>>();
    for (const r of qRows) {
      const exams = String(r.exam || "")
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const examList = exams.length > 0 ? exams : [""];
      for (const ex of examList) {
        const entry = {
          exam_name: ex,
          grade_name: String(r.grades || r.grade || "").trim(),
          subject_name: String(r.subject || "").trim(),
          chapter_name: String(r.chapter || "").trim(),
          topic_name: String(r.topic || "").trim(),
        };
        const key = `${entry.exam_name}|${entry.grade_name}|${entry.subject_name}|${entry.chapter_name}|${entry.topic_name}`.toLowerCase();
        if (
          (entry.subject_name || entry.chapter_name || entry.topic_name) &&
          !uniqueMap.has(key)
        ) {
          uniqueMap.set(key, entry);
        }
      }
    }

    if (uniqueMap.size > 0) {
      return {
        sourceFormat: `${ext.toUpperCase()} (Extracted Syllabus)`,
        rows: Array.from(uniqueMap.values()),
      };
    }

    throw new Error(
      "No syllabus table or subject/chapter/topic metadata found in this document. Please use the downloadable template or select default Exam & Grade above."
    );
  }

  throw new Error(
    "Unsupported file format. Upload .xlsx, .xls, .csv, .docx, .doc, .txt, or .json."
  );
}

// ---------------------------------------------------------------------------
// Minimal valid .docx generator (PKZIP stored + OOXML) for downloadable templates
// ---------------------------------------------------------------------------

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildZipStored(entries: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const cdChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localChunks.push(lh, dataBytes);
    cdChunks.push(cd);
    offset += lh.length + dataBytes.length;
  }

  const cdSize = cdChunks.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localChunks, ...cdChunks, eocd] as BlobPart[], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export function downloadDocxTemplate(
  filename: string,
  title: string,
  introLines: string[],
  tableHeaders: string[],
  tableRows: string[][],
  textSampleLines: string[] = []
) {
  const paragraphsXml = [
    `<w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${xmlEscape(title)}</w:t></w:r></w:p>`,
    ...introLines.map(
      (line) => `<w:p><w:r><w:t>${xmlEscape(line)}</w:t></w:r></w:p>`
    ),
  ].join("");

  const makeRowXml = (cells: string[], isHeader = false) =>
    `<w:tr>${cells
      .map(
        (c) =>
          `<w:tc><w:p><w:r>${isHeader ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t>${xmlEscape(
            c
          )}</w:t></w:r></w:p></w:tc>`
      )
      .join("")}</w:tr>`;

  const tableXml =
    tableHeaders.length > 0
      ? `<w:tbl>${makeRowXml(tableHeaders, true)}${tableRows
          .map((r) => makeRowXml(r))
          .join("")}</w:tbl>`
      : "";

  const extraParagraphs = textSampleLines
    .map((line) => `<w:p><w:r><w:t>${xmlEscape(line)}</w:t></w:r></w:p>`)
    .join("");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml}
    ${tableXml}
    ${extraParagraphs}
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const blob = buildZipStored([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: relsXml },
    { name: "word/document.xml", content: documentXml },
  ]);

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
