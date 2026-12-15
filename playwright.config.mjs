import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, chromium } from '@playwright/test';

function resolveChromiumLaunchOptions() {
	try {
		const defaultPath = chromium.executablePath();
		if (defaultPath && existsSync(defaultPath)) {
			return {};
		}
	} catch {
		// Fall through to local preinstalled Chromium / Edge lookup.
	}

	const localAppData = process.env.LOCALAPPDATA || '';
	const candidates = [
		process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
		localAppData
			? join(localAppData, 'ms-playwright', 'chromium-1223', 'chrome-win64', 'chrome.exe')
			: '',
		localAppData
			? join(
					localAppData,
					'ms-playwright',
					'chromium_headless_shell-1223',
					'chrome-win64',
					'chrome_headless_shell.exe'
				)
			: ''
	].filter(Boolean);

	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return { executablePath: candidate };
		}
	}

	return { channel: 'msedge' };
}

export default defineConfig({
	testDir: './tests/e2e',
	timeout: 180_000,
	expect: {
		timeout: 30_000
	},
	fullyParallel: false,
	workers: 1,
	reporter: [['list']],
	use: {
		baseURL: 'http://127.0.0.1:4173',
		headless: true,
		launchOptions: resolveChromiumLaunchOptions()
	},
	webServer: {
		command: 'npm run build && npm run preview -- --port 4173 --host 127.0.0.1',
		url: 'http://127.0.0.1:4173/studio',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000
	}
});
