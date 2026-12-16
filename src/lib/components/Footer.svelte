<script lang="ts">
	import AxIcon from '#lib/components/AxIcon.svelte';
</script>

<footer class="footer">
	<div class="container footer-inner">
		<div class="footer-identity">
			<strong class="footer-brand font-display">
				<AxIcon name="cube-map" size={16} />
				<span>LyfeeAX</span>
			</strong>
			<p class="footer-note">
				Gedung A10 Teknik Informatika, Fakultas Teknik UNESA Ketintang.
			</p>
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
		gap: 4px;
	}

	.footer-brand {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: 1rem;
		color: var(--text-primary);
	}

	.footer-note {
		font-size: 0.84rem;
		color: var(--text-muted);
	}
</style>
