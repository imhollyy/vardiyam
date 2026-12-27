// npm install/ci sonrası çalışır (postinstall). Yerel paketlerdeki bilinen derleme hatalarını
// geçici olarak yamalar. Her yama idempotent; hedef kod bulunamazsa sadece uyarır.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const patches = [
  {
    // expo/expo#52754: Xcode 26.x Swift 6.2 → "sending 'slot' risks causing data races"
    name: 'expo-modules-jsi JavaScriptObject.swift slot',
    file: 'node_modules/expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift',
    marker: 'let slotAddress = UInt(bitPattern: slot)',
    edits: [
      [
        'nonisolated(unsafe) let slot = buffer.baseAddress!',
        'let slot = buffer.baseAddress!\n    let slotAddress = UInt(bitPattern: slot)',
      ],
      [
        'try encode(JavaScriptValue.Slot(slot), runtime)',
        'let slot = UnsafeMutablePointer<facebook.jsi.Value>(bitPattern: slotAddress)!\n        try encode(JavaScriptValue.Slot(slot), runtime)',
      ],
    ],
  },
];

for (const patch of patches) {
  const path = join(process.cwd(), patch.file);
  if (!existsSync(path)) continue;
  let text = readFileSync(path, 'utf8');
  if (text.includes(patch.marker)) {
    console.log(`[patch] ${patch.name}: zaten uygulanmış`);
    continue;
  }
  const missing = patch.edits.filter(([from]) => text.split(from).length !== 2);
  if (missing.length > 0) {
    console.warn(`[patch] ${patch.name}: hedef kod bulunamadı, atlandı (paket güncellenmiş olabilir)`);
    continue;
  }
  for (const [from, to] of patch.edits) text = text.replace(from, to);
  writeFileSync(path, text);
  console.log(`[patch] ${patch.name}: uygulandı`);
}
