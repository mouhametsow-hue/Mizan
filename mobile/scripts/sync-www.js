/**
 * Synchronise proprement les fichiers PWA de Mizan (dossier parent)
 * vers mobile/www/ et copie Adhan_Net.mp3 dans android/app/src/main/res/raw/adhan_net.mp3
 * pour les alarmes natives écran éteint.
 */
const fs = require('fs');
const path = require('path');

const MOBILE_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(MOBILE_DIR, '..');
const WWW_DIR = path.join(MOBILE_DIR, 'www');
const ANDROID_RAW_DIR = path.join(MOBILE_DIR, 'android', 'app', 'src', 'main', 'res', 'raw');

const ROOT_FILES = [
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'Adhan_Net.mp3',
  'quran-verses-short.json',
  'quran-timings-short.json',
  'privacy.html'
];

const ASSET_DIRS = ['fonts', 'quran-audio', 'duas-audio', 'dhikr-audio', 'coach-audio'];

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Reconstruire mobile/www proprement
fs.rmSync(WWW_DIR, { recursive: true, force: true });
fs.mkdirSync(WWW_DIR, { recursive: true });

let fileCount = 0;
for (const file of ROOT_FILES) {
  const src = path.join(ROOT_DIR, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Fichier source manquant : ${src}`);
  }
  fs.copyFileSync(src, path.join(WWW_DIR, file));
  fileCount++;
}

for (const dir of ASSET_DIRS) {
  const srcDir = path.join(ROOT_DIR, dir);
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Dossier source manquant : ${srcDir}`);
  }
  copyDirRecursive(srcDir, path.join(WWW_DIR, dir));
  fileCount += fs.readdirSync(srcDir).length;
}

// 2. Copier l'Adhan net dans Android res/raw/adhan_net.mp3 (son système natif écran verrouillé)
if (fs.existsSync(path.join(MOBILE_DIR, 'android', 'app', 'src', 'main'))) {
  fs.mkdirSync(ANDROID_RAW_DIR, { recursive: true });
  fs.copyFileSync(
    path.join(ROOT_DIR, 'Adhan_Net.mp3'),
    path.join(ANDROID_RAW_DIR, 'adhan_net.mp3')
  );
  console.log('✓ Adhan natif synchronisé -> android/app/src/main/res/raw/adhan_net.mp3');
}

console.log(`✓ ${fileCount} fichiers Mizan synchronisés vers mobile/www/`);
