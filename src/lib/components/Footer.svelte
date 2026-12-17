<script lang="ts">
	import AxIcon from '#lib/components/AxIcon.svelte';
	import { OFFICIAL_PRODI, PRODI_SHORT } from '#lib/prodi.js';
	import { JTIF_LOGO, PRODI_LOGOS, UNESA_LOGO } from '#lib/prodiLogos.js';
</script>

<footer class="footer">
	<div class="container footer-inner">
		<div class="footer-identity">
			<div class="footer-brand-row">
				<img src={UNESA_LOGO} alt="Logo UNESA" width="26" height="28" loading="lazy" decoding="async" data-a11y-keep="true" />
				<img src={JTIF_LOGO} alt="Logo JTIF" width="26" height="25" loading="lazy" decoding="async" data-a11y-keep="true" />
				<strong class="footer-brand font-display">
					<AxIcon name="cube-map" size={16} />
					<span>LyfeeAX</span>
				</strong>
			</div>
			<p class="footer-note">
				Gedung A10 Jurusan Teknik Informatika (JTIF), Fakultas Teknik UNESA Ketintang.
			</p>
		</div>

		<div class="footer-prodi-group" aria-label="Program studi di bawah Jurusan Teknik Informatika">
			{#each OFFICIAL_PRODI as prodi (prodi)}
				<span class="footer-prodi-item">
					<img
						src={PRODI_LOGOS[prodi]}
						alt={`Logo Prodi ${prodi}`}
						width="22"
						height="22"
						loading="lazy"
						decoding="async"
						data-a11y-keep="true"
					/>
					<span class="footer-prodi-code font-mono">{PRODI_SHORT[prodi]}</span>
					<span class="footer-prodi-name">{prodi}</span>
				</span>
			{/each}
		</div>
	</div>
</footer>

<style>
	.footer {
		margin-top: auto;
		border-top: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		padding: 24px 0 96px;
	}

	.footer-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 16px;
	}

	.footer-identity {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.footer-brand-row {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.footer-brand-row img {
		width: 26px;
		height: 26px;
		object-fit: contain;
	}

	.footer-brand {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 1rem;
		color: var(--text-primary);
	}

	.footer-note {
		font-size: 0.84rem;
		color: var(--text-muted);
	}

	.footer-prodi-group {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}

	.footer-prodi-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		font-size: 0.78rem;
		color: var(--text-secondary);
	}

	.footer-prodi-item img {
		width: 20px;
		height: 20px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.footer-prodi-code {
		font-weight: 700;
		color: var(--accent-terracotta);
	}

	@media (max-width: 680px) {
		.footer-prodi-name {
			display: none;
		}
	}
</style>
