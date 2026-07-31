import { createGzip } from "node:zlib";
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const source = new URL(
  "../node_modules/@matbee/libreoffice-converter/",
  import.meta.url,
);
const target = new URL("../public/libreoffice-wasm/", import.meta.url);

await mkdir(target, { recursive: true });

await Promise.all([
  copyFile(new URL("wasm/soffice.js", source), new URL("soffice.js", target)),
  copyFile(
    new URL("wasm/soffice.worker.js", source),
    new URL("soffice.worker.js", target),
  ),
  copyFile(
    new URL("dist/browser.worker.global.js", source),
    new URL("browser.worker.global.js", target),
  ),
  pipeline(
    createReadStream(new URL("wasm/soffice.wasm", source)),
    createGzip({ level: 9 }),
    createWriteStream(new URL("soffice.wasm.gz", target)),
  ),
  pipeline(
    createReadStream(new URL("wasm/soffice.data", source)),
    createGzip({ level: 9 }),
    createWriteStream(new URL("soffice.data.gz", target)),
  ),
]);
