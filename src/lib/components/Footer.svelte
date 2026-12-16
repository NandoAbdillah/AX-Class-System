<footer class="footer">
	<div class="container footer-inner">
		<div class="footer-identity">
			<strong class="footer-brand font-display">LyfeeAX</strong>
			<p class="footer-note">
				Virtual Gedung A10 Teknik Informatika, Fakultas Teknik UNESA Ketintang.
			</p>
		</div>
		<nav aria-label="Tautan bawah" class="footer-links">
			<a href="/">Beranda</a>
			<a href="/studio">Virtual Gedung A10</a>
			<a href="/booking">Jadwal &amp; Booking</a>
			<a href="/login">Masuk</a>
		</nav>
	</div>
</footer>

<style>
	.footer {
		margin-top: auto;
		border-top: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		padding: 24px 0 84px;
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
		font-size: 1rem;
		color: var(--text-primary);
	}

	.footer-note {
		font-size: 0.84rem;
		color: var(--text-muted);
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		gap: 18px;
	}

	.footer-links a {
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.88rem;
		font-weight: 500;
		min-width: 44px;
		min-height: 44px;
		padding: 0 6px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.footer-links a:hover {
		color: var(--brand-cobalt);
		text-decoration: underline;
	}
</style>
