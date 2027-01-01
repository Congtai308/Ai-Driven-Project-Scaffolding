/** Ghép và gỡ câu gợi ý trong ô Yêu cầu bổ sung (S2-148). */
export const addAdvice = (text: string, piece: string): string => (text.includes(piece) ? text : [text.trim(), piece].filter(Boolean).join('\n'));
export const dropAdvice = (text: string, piece: string): string => text.split(piece).join('').replace(/\n{2,}/g, '\n').trim();
