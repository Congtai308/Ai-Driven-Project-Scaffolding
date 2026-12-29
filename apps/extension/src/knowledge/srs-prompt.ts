/** Phần để dán vào AI trong docs/PROMPT-VIET-SRS.md (khối ````text); không thấy khối thì lấy cả file. */
export const srsPrompt = (doc: string): string => /^````text\r?\n([\s\S]*?)\r?\n````/m.exec(doc)?.[1] ?? doc;
