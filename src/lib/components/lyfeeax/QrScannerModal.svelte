<script lang="ts">
	import { onDestroy } from 'svelte';
	import jsQR from 'jsqr';

	interface Props {
		open: boolean;
		roomCode: string;
		onscan: (decoded: string) => void;
		onclose: () => void;
	}

	let { open = false, roomCode = '', onscan, onclose }: Props = $props();

	let videoEl = $state<HTMLVideoElement | null>(null);
	let cameraState = $state<'idle' | 'starting' | 'active' | 'error'>('idle');
	let cameraError = $state('');
	let uploadError = $state('');

	let activeStream: MediaStream | null = null;
	let rafHandle = 0;
	let offscreenCanvas: HTMLCanvasElement | null = null;
	let detector: { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>> } | null =
		null;
	let busyDetect = false;

	function stopCamera() {
		if (rafHandle) {
			cancelAnimationFrame(rafHandle);
			rafHandle = 0;
		}
		if (activeStream) {
			for (const track of activeStream.getTracks()) {
				track.stop();
			}
			activeStream = null;
		}
		if (videoEl) {
			videoEl.srcObject = null;
		}
		busyDetect = false;
	}

	function handleDecodedText(rawText: string) {
		const clean = String(rawText ?? '').trim();
		if (!clean) return;
		stopCamera();
		cameraState = 'idle';
		onscan(clean);
		onclose();
	}

	async function scanFrameLoop() {
		if (!open || cameraState !== 'active' || !videoEl) return;
		if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && !busyDetect) {
			busyDetect = true;
			try {
				if (detector) {
					const results = await detector.detect(videoEl);
					const hit = results.find((r) => Boolean(r.rawValue));
					if (hit?.rawValue) {
						handleDecodedText(hit.rawValue);
						return;
					}
				} else {
					if (!offscreenCanvas) {
						offscreenCanvas = document.createElement('canvas');
					}
					offscreenCanvas.width = videoEl.videoWidth;
					offscreenCanvas.height = videoEl.videoHeight;
					const ctx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
					if (ctx) {
						ctx.drawImage(videoEl, 0, 0, offscreenCanvas.width, offscreenCanvas.height);
						const imgData = ctx.getImageData(0, 0, offscreenCanvas.width, offscreenCanvas.height);
						const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
							inversionAttempts: 'dontInvert'
						});
						if (decoded?.data) {
							handleDecodedText(decoded.data);
							return;
						}
					}
				}
			} catch {
				// Ignore transient frame decode failures.
			} finally {
				busyDetect = false;
			}
		}
		if (open && cameraState === 'active') {
			rafHandle = requestAnimationFrame(() => void scanFrameLoop());
		}
	}

	async function startCamera() {
		stopCamera();
		cameraError = '';
		uploadError = '';
		if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
			cameraState = 'error';
			cameraError =
				'Kamera browser tidak tersedia. Unggah foto QR dari layar Staff TU atau ketik 6 karakter kode aktif.';
			return;
		}
		cameraState = 'starting';
		try {
			const BD = (
				window as unknown as {
					BarcodeDetector?: new (opts: { formats: string[] }) => {
						detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
					};
				}
			).BarcodeDetector;
			if (BD && !detector) {
				try {
					detector = new BD({ formats: ['qr_code'] });
				} catch {
					detector = null;
				}
			}

			const stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: 'environment' } },
				audio: false
			});
			if (!open) {
				for (const track of stream.getTracks()) track.stop();
				return;
			}
			activeStream = stream;
			if (videoEl) {
				videoEl.srcObject = stream;
				await videoEl.play();
			}
			cameraState = 'active';
			rafHandle = requestAnimationFrame(() => void scanFrameLoop());
		} catch {
			cameraState = 'error';
			cameraError =
				'Izin kamera ditolak atau kamera sedang dipakai aplikasi lain. Anda tetap dapat mengunggah foto QR atau mengetik kode aktif.';
		}
	}

	async function handleImageUpload(event: Event) {
		uploadError = '';
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		try {
			const bitmap = await createImageBitmap(file);
			const canvas = document.createElement('canvas');
			canvas.width = bitmap.width;
			canvas.height = bitmap.height;
			const ctx = canvas.getContext('2d', { willReadFrequently: true });
			if (!ctx) {
				uploadError = 'Gagal membaca gambar di browser.';
				return;
			}
			ctx.drawImage(bitmap, 0, 0);
			bitmap.close();
			const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
			const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
				inversionAttempts: 'attemptBoth'
			});
			if (decoded?.data) {
				handleDecodedText(decoded.data);
			} else {
				uploadError = 'QR code tidak terbaca pada foto ini. Pastikan QR terlihat jelas dan tidak terpotong.';
			}
		} catch {
			uploadError = 'Format gambar tidak dapat diproses.';
		} finally {
			input.value = '';
		}
	}

	function handleClose() {
		stopCamera();
		cameraState = 'idle';
		onclose();
	}

	$effect(() => {
		if (open) {
			void startCamera();
		} else {
			stopCamera();
			cameraState = 'idle';
		}
	});

	onDestroy(() => {
		stopCamera();
	});
</script>

{#if open}
	<div class="scanner-backdrop" role="presentation" onclick={handleClose}>
		<div
			class="scanner-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="scanner-title"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={(e) => e.key === 'Escape' && handleClose()}
		>
			<header class="scanner-head">
				<div>
					<span class="code-tag">{roomCode}</span>
					<h2 id="scanner-title">Pindai QR Kelas Realtime</h2>
				</div>
				<button type="button" class="btn btn-outline btn-sm" onclick={handleClose}>
					Tutup
				</button>
			</header>

			<p class="scanner-sub">
				Arahkan kamera ke QR ruangan di layar Staff TU atau Layar Kelas. QR otomatis berganti setiap 30 detik.
			</p>

			<div class="viewfinder">
				<video bind:this={videoEl} playsinline muted autoplay class:is-hidden={cameraState !== 'active'}></video>
				{#if cameraState === 'starting'}
					<div class="viewfinder-state">Membuka kamera...</div>
				{:else if cameraState === 'error'}
					<div class="viewfinder-state is-error">{cameraError}</div>
				{:else if cameraState === 'active'}
					<div class="reticle" aria-hidden="true"></div>
				{/if}
			</div>

			{#if uploadError}
				<div class="alert alert-error" role="alert">{uploadError}</div>
			{/if}

			<div class="scanner-actions">
				<button type="button" class="btn btn-outline" onclick={() => startCamera()}>
					Coba Kamera Lagi
				</button>
				<label class="btn btn-primary upload-btn">
					<span>Unggah Foto QR</span>
					<input type="file" accept="image/*" onchange={handleImageUpload} />
				</label>
			</div>
		</div>
	</div>
{/if}

<style>
	.scanner-backdrop {
		position: fixed;
		inset: 0;
		z-index: 130;
		background: rgba(5, 8, 17, 0.8);
		display: grid;
		place-items: center;
		padding: 1rem;
	}

	.scanner-modal {
		width: min(440px, 100%);
		max-height: 90dvh;
		overflow-y: auto;
		background: var(--bg-surface);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-lg);
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}

	.scanner-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.scanner-head h2 {
		margin: 0.35rem 0 0;
		font-family: var(--font-display);
		font-size: 1.15rem;
	}

	.scanner-sub {
		margin: 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}

	.viewfinder {
		position: relative;
		width: 100%;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		background: var(--bg-sunken);
		border: 1px solid var(--border-strong);
		overflow: hidden;
		display: grid;
		place-items: center;
	}

	.viewfinder video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.viewfinder video.is-hidden {
		display: none;
	}

	.viewfinder-state {
		padding: 1rem;
		text-align: center;
		font-size: 0.86rem;
		color: var(--text-secondary);
	}

	.viewfinder-state.is-error {
		color: var(--state-danger);
	}

	.reticle {
		position: absolute;
		width: 58%;
		aspect-ratio: 1;
		border: 2px solid var(--accent-terracotta);
		border-radius: 14px;
		box-shadow: 0 0 0 999px rgba(5, 8, 17, 0.32);
		pointer-events: none;
	}

	.scanner-actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}

	.scanner-actions .btn {
		min-height: 44px;
		text-align: center;
		justify-content: center;
	}

	.upload-btn {
		position: relative;
		cursor: pointer;
	}

	.upload-btn input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	@media (max-width: 480px) {
		.scanner-actions {
			grid-template-columns: 1fr;
		}
	}
</style>
