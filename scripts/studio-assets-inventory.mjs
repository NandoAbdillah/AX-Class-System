#!/usr/bin/env node
/**
 * A10 Studio asset inventory.
 * Dependency-free: walks static/studio, prints PNG dimensions (from the IHDR
 * chunk) and sizes, and fails when the Gedung A10 GLB is missing.
 *
 * Usage: node scripts/studio-assets-inventory.mjs
 */
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const studioRoot = join(repoRoot, 'static', 'studio');
const glbPath = join(studioRoot, 'models', 'A10.glb');

function walk(directory) {
	const files = [];
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const fullPath = join(directory, entry.name);
		if (entry.isDirectory()) files.push(...walk(fullPath));
		else if (entry.isFile()) files.push(fullPath);
	}
	return files;
}

/** Reads width/height from a PNG IHDR chunk without loading the whole file. */
function pngDimensions(filePath) {
	const fd = openSync(filePath, 'r');
	try {
		const header = Buffer.alloc(24);
		if (readSync(fd, header, 0, 24, 0) < 24) return null;
		const isPng = header.readUInt32BE(0) === 0x89504e47 && header.toString('ascii', 12, 16) === 'IHDR';
		if (!isPng) return null;
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	} finally {
		closeSync(fd);
	}
}

function formatBytes(bytes) {
	if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${bytes} B`;
}

if (!existsSync(studioRoot)) {
	console.error(`FAIL: studio asset root not found: ${studioRoot}`);
	process.exit(1);
}

const files = walk(studioRoot).sort((a, b) => a.localeCompare(b));
let totalBytes = 0;
let pngCount = 0;
const rows = [];

for (const filePath of files) {
	const { size } = statSync(filePath);
	totalBytes += size;
	const relPath = relative(studioRoot, filePath).split(sep).join('/');
	let dimensions = '';
	if (filePath.toLowerCase().endsWith('.png')) {
		pngCount += 1;
		const size2d = pngDimensions(filePath);
		dimensions = size2d ? `${size2d.width}x${size2d.height}` : 'invalid PNG';
	}
	rows.push({ relPath, size, dimensions });
}

const relWidth = Math.max(...rows.map((row) => row.relPath.length), 4);
const sizeWidth = Math.max(...rows.map((row) => formatBytes(row.size).length), 4);
const dimWidth = Math.max(...rows.map((row) => row.dimensions.length), 4);

console.log('A10 Studio asset inventory');
console.log(`root: ${studioRoot}`);
console.log('-'.repeat(relWidth + sizeWidth + dimWidth + 8));
console.log(`${'SIZE'.padStart(sizeWidth)}  ${'DIM'.padStart(dimWidth)}  ${'FILE'.padEnd(relWidth)}`);
console.log('-'.repeat(relWidth + sizeWidth + dimWidth + 8));
for (const row of rows) {
	console.log(`${formatBytes(row.size).padStart(sizeWidth)}  ${row.dimensions.padStart(dimWidth)}  ${row.relPath}`);
}
console.log('-'.repeat(relWidth + sizeWidth + dimWidth + 8));
console.log(`${rows.length} files (${pngCount} PNG) — total ${formatBytes(totalBytes)}`);

if (!existsSync(glbPath)) {
	console.error(`FAIL: missing ${glbPath}`);
	process.exit(1);
}
console.log(`GLB: OK — ${glbPath} (${formatBytes(statSync(glbPath).size)})`);
