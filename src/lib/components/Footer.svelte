<footer class="footer">
	<div class="container footer-inner">
		<p class="footer-brand">AX Class System UNESA</p>
		<nav aria-label="Tautan bawah" class="footer-links">
			<a href="/">Beranda</a>
			<a href="/booking">Booking Ruang</a>
			<a href="/login">Masuk</a>
			<a href="/register">Daftar</a>
		</nav>
	</div>
</footer>

<style>
	.footer {
		margin-top: auto;
		border-top: 1px solid #e5e7eb;
		background-color: var(--color-surface);
		padding: 20px 0;
	}

	.footer-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
	}

	.footer-brand {
		font-size: 0.88rem;
		font-weight: 500;
		color: var(--color-muted);
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}

	.footer-links a {
		color: var(--color-muted);
		text-decoration: none;
		font-size: 0.88rem;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}

	.footer-links a:hover {
		color: var(--color-primary);
		text-decoration: underline;
	}
</style>
