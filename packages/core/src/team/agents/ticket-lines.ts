/** Phiếu của Phản biện và G1 gộp nhiều lỗi, mỗi lỗi một dòng: tách ra để mỗi lô chỉ nhận đúng lỗi của mình (L-49). */
export function feedbackLines(feedback: string[]): string[] {
  return feedback.flatMap((f) => f.split('\n')).map((l) => l.replace(/^\[(?:critical|major|minor)\] [^[\n]*?: (?=\[)/, '').trim()).filter(Boolean);
}

/** Mã đứng đầu dòng lỗi ("[Mâu thuẫn, critical] R07: …" → R07); dòng dạng khác thì null. */
export const lineTarget = (line: string): string | null => /^\[[^\]]+\] ((?:R|F|NFR-|ROLE-|ENT-|BR-|ST-|AC-)[\w-]*)/.exec(line)?.[1] ?? null;

/** Mọi mã requirement được nhắc trong dòng (kể cả trong AC-R20-2). */
export const reqIdsIn = (s: string): string[] => [...new Set([...s.matchAll(/\bR\d{2,}\b/g)].map((m) => m[0]))];
