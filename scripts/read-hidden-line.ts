import type { Readable } from "node:stream";

/** Reads one raw-input line without allowing iterator completion to destroy stdin. */
export async function readHiddenLine(input: Readable): Promise<string> {
  const iterator = input.iterator({ destroyOnReturn: false });
  let result = "";

  try {
    while (true) {
      const { value, done } = await iterator.next();
      if (done) return result;

      const chunk = typeof value === "string" ? value : String(value);
      for (const character of chunk) {
        if (character === "\u0003") throw new Error("Prompt cancelled.");
        if (character === "\r" || character === "\n") {
          await iterator.return?.();
          return result;
        }
        if (character === "\u007f" || character === "\b") {
          result = Array.from(result).slice(0, -1).join("");
        } else if ((character.codePointAt(0) ?? 0) >= 32) {
          result += character;
        }
      }
    }
  } catch (error) {
    await iterator.return?.();
    throw error;
  }
}
