import type { Readable } from "node:stream";

/** Reads one raw-input line and removes only its own listeners when complete. */
export function readHiddenLine(input: Readable): Promise<string> {
  return new Promise((resolve, reject) => {
    let result = "";

    const cleanup = () => {
      input.off("data", onData);
      input.off("error", onError);
      input.off("end", onEnd);
    };

    const onData = (chunk: Buffer | string) => {
      const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      for (const character of text) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Prompt cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(result);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          result = Array.from(result).slice(0, -1).join("");
        } else if ((character.codePointAt(0) ?? 0) >= 32) {
          result += character;
        }
      }
    };

    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };

    const onEnd = () => {
      cleanup();
      resolve(result);
    };

    input.on("data", onData);
    input.once("error", onError);
    input.once("end", onEnd);
  });
}
