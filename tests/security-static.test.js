import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN_TARGETS = ['src', 'scripts', '.env.example', 'static', 'tests'];
const TEXT_EXTS = new Set([
	'.js',
	'.mjs',
	'.cjs',
	'.ts',
	'.svelte',
	'.html',
	'.css',
	'.json',
	'.md',
	'.txt',
	'.example'
]);

const SKIP_DIRS = new Set(['node_modules', '.git', '.svelte-kit', 'build']);
const SKIP_REL_PREFIXES = ['static/tts/wasm/', 'static/tts/models/'];

// Build forbidden patterns dynamically so this file never contains literal secrets or forbidden URLs.
const FORBIDDEN_RULES = [
	{
		name: 'Hardcoded Google/Gemini AQ key',
		regex: new RegExp(['A', 'Q', '\\.Ab8RN6[A-Za-z0-9_-]{10,}'].join(''))
	},
	{
		name: 'Hardcoded AIza API key',
		regex: new RegExp(['A', 'I', 'za[0-9A-Za-z_-]{20,}'].join(''))
	},
	{
		name: 'Google Translate TTS URL/domain',
		regex: new RegExp(['translate', '\\.', 'google', '\\.com'].join(''), 'i')
	},
	{
		name: 'Web Speech API reference',
		regex: new RegExp(['\\b(?:window\\.)?speech', 'Synthesis\\b'].join(''))
	}
];

function collectFiles(entryPath, out = []) {
	const rel = relative(ROOT, entryPath).replace(/\\/g, '/');
	if (SKIP_REL_PREFIXES.some((prefix) => rel.startsWith(prefix) || `${rel}/` === prefix)) {
		return out;
	}

	const st = statSync(entryPath);
	if (st.isDirectory()) {
		for (const entry of readdirSync(entryPath)) {
			if (SKIP_DIRS.has(entry)) continue;
			collectFiles(join(entryPath, entry), out);
		}
		return out;
	}

	const dotIdx = entryPath.lastIndexOf('.');
	const ext = dotIdx >= 0 ? entryPath.slice(dotIdx).toLowerCase() : '';
	if (TEXT_EXTS.has(ext) || rel === '.env.example') {
		out.push({ abs: entryPath, rel });
	}
	return out;
}

test('committed source, scripts, static, .env.example, and tests contain zero hardcoded keys, Google Translate TTS, or Web Speech TTS API', () => {
	const files = [];
	for (const target of SCAN_TARGETS) {
		collectFiles(join(ROOT, target), files);
	}

	assert.ok(files.length > 0, 'Expected files to scan');

	/** @type {string[]} */
	const violations = [];
	for (const file of files) {
		const content = readFileSync(file.abs, 'utf8');
		for (const rule of FORBIDDEN_RULES) {
			if (rule.regex.test(content)) {
				violations.push(`${file.rel}: matched ${rule.name}`);
			}
		}
	}

	assert.deepEqual(violations, []);
});

test('.gitignore excludes .env and generated static TTS wasm/model directories, and .env.example uses placeholders only', () => {
	const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
	const lines = gitignore.split(/\r?\n/).map((line) => line.trim());

	assert.ok(lines.includes('.env'), '.gitignore must exclude .env');
	assert.ok(lines.includes('/static/tts/wasm/'), '.gitignore must exclude /static/tts/wasm/');
	assert.ok(lines.includes('/static/tts/models/'), '.gitignore must exclude /static/tts/models/');

	const envExample = readFileSync(join(ROOT, '.env.example'), 'utf8');
	assert.match(envExample, /^GEMINI_API_KEYS=your_/m);
	assert.match(envExample, /^GEMINI_MODEL=gemini-3\.5-flash-lite$/m);
});
