#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const destDir = join(repoRoot, 'static', 'tts', 'wasm');

const piperBuildDir = join(repoRoot, 'node_modules', '@diffusionstudio', 'piper-wasm', 'build');
const ortDistDir = join(repoRoot, 'node_modules', 'onnxruntime-web', 'dist');

const binaryAssets = [
	{
		src: join(piperBuildDir, 'piper_phonemize.wasm'),
		dest: join(destDir, 'piper_phonemize.wasm')
	},
	{
		src: join(piperBuildDir, 'piper_phonemize.data'),
		dest: join(destDir, 'piper_phonemize.data')
	},
	{
		src: join(ortDistDir, 'ort-wasm-simd-threaded.mjs'),
		dest: join(destDir, 'ort-wasm-simd-threaded.mjs')
	},
	{
		src: join(ortDistDir, 'ort-wasm-simd-threaded.wasm'),
		dest: join(destDir, 'ort-wasm-simd-threaded.wasm')
	}
];

const phonemizeJsSrc = join(piperBuildDir, 'piper_phonemize.js');
const phonemizeMjsDest = join(destDir, 'piper_phonemize.mjs');
const exportFooter = '\nexport { createPiperPhonemize };\n';

for (const asset of [{ src: phonemizeJsSrc }, ...binaryAssets]) {
	if (!existsSync(asset.src)) {
		console.error(`FAIL: missing required TTS runtime asset: ${asset.src}`);
		process.exit(1);
	}
}

mkdirSync(destDir, { recursive: true });

let copiedCount = 0;

// Wrap Emscripten's UMD global as an ESM export so Vite can load it from /tts/wasm/.
const srcStat = statSync(phonemizeJsSrc);
const needsPhonemizeWrite =
	!existsSync(phonemizeMjsDest) ||
	statSync(phonemizeMjsDest).mtimeMs < srcStat.mtimeMs ||
	!readFileSync(phonemizeMjsDest, 'utf8').includes('export { createPiperPhonemize }');

if (needsPhonemizeWrite) {
	const rawJs = readFileSync(phonemizeJsSrc, 'utf8');
	if (!rawJs.includes('var createPiperPhonemize')) {
		console.error(`FAIL: expected "var createPiperPhonemize" in ${phonemizeJsSrc}`);
		process.exit(1);
	}
	writeFileSync(phonemizeMjsDest, `${rawJs}${exportFooter}`, 'utf8');
	copiedCount += 1;
}

for (const { src, dest } of binaryAssets) {
	const sStat = statSync(src);
	const upToDate =
		existsSync(dest) &&
		statSync(dest).size === sStat.size &&
		statSync(dest).mtimeMs >= sStat.mtimeMs;
	if (!upToDate) {
		copyFileSync(src, dest);
		copiedCount += 1;
	}
}

console.log(`TTS WASM assets ready in ${destDir} (${copiedCount} updated)`);
