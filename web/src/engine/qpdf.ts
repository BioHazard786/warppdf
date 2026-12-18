import createModule from "@neslinesli93/qpdf-wasm";

async function open(bytes: Uint8Array, wasmUrl: string) {
  // The shipped types only declare locateFile; noInitialRun is a standard Emscripten option.
  const qpdf = await (createModule as unknown as (o: object) => ReturnType<typeof createModule>)({
    locateFile: () => wasmUrl,
    noInitialRun: true,
  });
  const fs = qpdf.FS as unknown as {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
  };
  fs.writeFile("/in.pdf", bytes);
  const exec = (args: string[]): number => {
    try {
      return qpdf.callMain(args);
    } catch (e) {
      return (e as { status?: number }).status ?? 2;
    }
  };
  const transform = (args: string[]) => {
    const code = exec([...args, "/in.pdf", "/out.pdf"]);
    // 3 is "succeeded with warnings".
    if (code !== 0 && code !== 3)
      throw new Error("This file couldn't be processed as a PDF. It may be damaged.");
    return fs.readFile("/out.pdf");
  };
  return { exec, transform };
}

export async function protect(bytes: Uint8Array, wasmUrl: string, password: string) {
  if (!password) throw new Error("Choose a password first.");
  // A random owner password: with owner = user, anyone who can open the file could also lift its permissions.
  const owner = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return (await open(bytes, wasmUrl)).transform([
    "--encrypt",
    `--user-password=${password}`,
    `--owner-password=${owner}`,
    "--bits=256",
    "--",
  ]);
}

export const isEncrypted = (bytes: Uint8Array) =>
  new TextDecoder("latin1").decode(bytes).includes("/Encrypt");

export async function unlock(bytes: Uint8Array, wasmUrl: string, password: string) {
  // This build reports a wrong password and a damaged file with the same exit code, so look for the marker.
  if (!isEncrypted(bytes)) throw new Error("This PDF isn't password protected.");
  const qpdf = await open(bytes, wasmUrl);
  try {
    return qpdf.transform([`--password=${password}`, "--decrypt"]);
  } catch {
    throw new Error(password ? "That password isn't right." : "Type the PDF's password.");
  }
}

// shortcut: clears the Info dictionary and the document's XMP only, walk objects too if per-page XMP or image EXIF must go
export const stripMetadata = async (bytes: Uint8Array, wasmUrl: string) =>
  (await open(bytes, wasmUrl)).transform(["--remove-info", "--remove-metadata"]);

export const optimize = async (bytes: Uint8Array, wasmUrl: string) =>
  (await open(bytes, wasmUrl)).transform([
    "--object-streams=generate",
    "--recompress-flate",
    "--compression-level=9",
  ]);
