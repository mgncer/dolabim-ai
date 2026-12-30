import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const srcDir = join(process.cwd(), 'node_modules', 'onnxruntime-web', 'dist');
const dstDir = join(process.cwd(), 'public', 'ort');

if (!existsSync(srcDir)) {
  console.warn('[copy-ort-assets] onnxruntime-web/dist bulunamadı, atlanıyor.');
  process.exit(0);
}

mkdirSync(dstDir, { recursive: true });

let copied = 0;
for (const entry of readdirSync(srcDir)) {
  if (/^ort-wasm.*\.(wasm|mjs)$/.test(entry)) {
    copyFileSync(join(srcDir, entry), join(dstDir, entry));
    copied += 1;
  }
}

console.log(`[copy-ort-assets] ${copied} adet ORT WASM/MJS dosyası public/ort/ klasörüne kopyalandı.`);
