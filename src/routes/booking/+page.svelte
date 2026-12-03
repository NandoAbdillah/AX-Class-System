<script>
  import { enhance } from "$app/forms";
  import FormField from "#lib/components/FormField.svelte";

  let { data, form } = $props();

  let tanggal = $state("2026-12-05");
  let jamMulai = $state("08:00");
  let jamSelesai = $state("10:00");
  let jumlahMahasiswa = $state("35");
  let catatan = $state("");
  let filterRuang = $state("semua");
  let loading = $state(false);

  let filteredBookings = $derived(
    filterRuang === "semua"
      ? data.peminjaman
      : data.peminjaman.filter((item) => item.kode_ruang === filterRuang),
  );

  /** @param {string | Date} value */
  function formatWaktu(value) {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date(value));
  }

  /** @param {string} status */
  function labelStatus(status) {
    return status.replaceAll("_", " ");
  }
</script>

<svelte:head>
  <title>Booking Ruang | KingClaX</title>
</svelte:head>

<div class="booking-page container">
  <div class="page-head">
    <h1>Booking Ruang Kelas</h1>
  </div>

  {#if data.dbError}
    <div class="alert alert-error" role="alert">{data.dbError}</div>
  {/if}

  <div class="booking-grid">
    <section class="form-card" aria-labelledby="form-heading">
      <h2 id="form-heading">Tambah Peminjaman</h2>

      {#if form?.error}
        <div class="alert alert-error" role="alert">{form.error}</div>
      {/if}

      {#if form?.success}
        <div class="alert alert-success" role="status">{form.success}</div>
      {/if}

      <form
        method="POST"
        action="?/create"
        class="booking-form"
        use:enhance={() => {
          loading = true;
          return async ({ result, update }) => {
            await update();
            loading = false;
            if (result.type === "success") {
              catatan = "";
            }
          };
        }}
      >
        <div class="field">
          <label for="id_ruang">Ruang Kelas</label>
          <select id="id_ruang" name="id_ruang" required>
            {#each data.ruang as r}
              <option value={r.id_ruang}>
                {r.kode_ruang} - {r.nama_ruang} (Kapasitas {r.kapasitas})
              </option>
            {/each}
          </select>
        </div>

        <div class="field">
          <label for="id_pemohon">Pemohon</label>
          <select id="id_pemohon" name="id_pemohon" required>
            {#if data.user}
              <option value={data.user.id_pengguna}>
                {data.user.nama_lengkap} ({data.user.peran})
              </option>
            {:else}
              <option value="">Login diperlukan untuk melanjutkan</option>
            {/if}
          </select>
        </div>

        <div class="field">
          <label for="id_kelas">Kelas / Mata Kuliah (Opsional)</label>
          <select id="id_kelas" name="id_kelas">
            <option value="">Tanpa mata kuliah khusus</option>
            {#each data.kelas as k}
              <option value={k.id_kelas}>
                {k.kode_matkul} - {k.nama_matkul} ({k.nama_kelas})
              </option>
            {/each}
          </select>
        </div>

        <div class="field">
          <label for="jenis">Jenis Peminjaman</label>
          <select id="jenis" name="jenis" required>
            <option value="tambahan">Tambahan</option>
            <option value="reguler">Reguler</option>
            <option value="pindah">Pindah Ruang</option>
            <option value="blokir">Blokir / Maintenance</option>
          </select>
        </div>

        <FormField
          id="tanggal"
          label="Tanggal Peminjaman"
          type="date"
          bind:value={tanggal}
          required
        />

        <div class="time-row">
          <FormField
            id="jam_mulai"
            label="Jam Mulai"
            type="time"
            bind:value={jamMulai}
            required
          />
          <FormField
            id="jam_selesai"
            label="Jam Selesai"
            type="time"
            bind:value={jamSelesai}
            required
          />
        </div>

        <FormField
          id="jumlah_mahasiswa"
          label="Jumlah Mahasiswa"
          type="number"
          bind:value={jumlahMahasiswa}
          placeholder="Contoh: 35"
        />

        <div class="field">
          <label for="catatan">Keperluan / Catatan</label>
          <textarea
            id="catatan"
            name="catatan"
            rows="3"
            bind:value={catatan}
            placeholder="Tuliskan alasan peminjaman ruang"
            required></textarea>
        </div>

        <button
          type="submit"
          class="btn btn-primary submit-btn"
          disabled={loading}
        >
          {loading ? "Menyimpan ke Neon..." : "Simpan Peminjaman"}
        </button>
      </form>
    </section>

    <section class="list-card" aria-labelledby="list-heading">
      <div class="list-head">
        <h2 id="list-heading">Daftar Peminjaman ({filteredBookings.length})</h2>
        <div class="filter-box">
          <label for="filter-ruang">Filter ruang</label>
          <select id="filter-ruang" bind:value={filterRuang}>
            <option value="semua">Semua ruang</option>
            {#each data.ruang as r}
              <option value={r.kode_ruang}>{r.kode_ruang}</option>
            {/each}
          </select>
        </div>
      </div>

      {#if loading}
        <p class="state-box" role="status">
          Memproses perubahan ke database Neon...
        </p>
      {:else if filteredBookings.length === 0}
        <div class="state-box">
          <p>Tidak ada data peminjaman yang sesuai.</p>
          <p class="state-hint">
            Gunakan formulir di samping untuk menambahkan jadwal baru.
          </p>
        </div>
      {:else}
        <ul class="booking-list">
          {#each filteredBookings as item (item.id_peminjaman)}
            <li class="booking-item">
              <div class="item-top">
                <p class="item-room">
                  #{item.id_peminjaman}
                  {item.kode_ruang} ({item.nama_ruang})
                </p>
                <span class="status-badge">{labelStatus(item.status)}</span>
              </div>

              <p class="item-meta">
                {formatWaktu(item.waktu_mulai)} s/d {formatWaktu(
                  item.waktu_selesai,
                )} WIB
              </p>
              <p class="item-user">
                Pemohon: {item.nama_pemohon ?? "-"} ({item.jenis})
                {#if item.nama_matkul}
                  | {item.nama_matkul} ({item.nama_kelas})
                {/if}
              </p>
              {#if item.catatan}
                <p class="item-note">{item.catatan}</p>
              {/if}

              <div class="item-actions">
                <form method="POST" action="?/updateStatus" use:enhance>
                  <input
                    type="hidden"
                    name="id_peminjaman"
                    value={item.id_peminjaman}
                  />
                  <input type="hidden" name="status" value="disetujui" />
                  <button
                    type="submit"
                    class="btn btn-outline btn-sm"
                    disabled={item.status === "disetujui"}
                  >
                    Setujui
                  </button>
                </form>

                <form method="POST" action="?/updateStatus" use:enhance>
                  <input
                    type="hidden"
                    name="id_peminjaman"
                    value={item.id_peminjaman}
                  />
                  <input type="hidden" name="status" value="selesai" />
                  <button
                    type="submit"
                    class="btn btn-outline btn-sm"
                    disabled={item.status === "selesai"}
                  >
                    Selesai
                  </button>
                </form>

                <form method="POST" action="?/delete" use:enhance>
                  <input
                    type="hidden"
                    name="id_peminjaman"
                    value={item.id_peminjaman}
                  />
                  <button type="submit" class="btn btn-danger btn-sm">
                    Hapus
                  </button>
                </form>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </div>
</div>

<style>
  .booking-page {
    padding-top: 28px;
    padding-bottom: 48px;
  }

  .page-head {
    margin-bottom: 24px;
  }

  .page-head h1 {
    font-size: clamp(1.4rem, 2.8vw, 1.85rem);
    margin-bottom: 6px;
  }

  .page-head p {
    color: var(--color-muted);
    font-size: 0.94rem;
  }

  .booking-grid {
    display: grid;
    grid-template-columns: 1fr 1.25fr;
    gap: 24px;
    align-items: start;
  }

  .form-card,
  .list-card {
    background-color: var(--color-surface);
    border: 1px solid #e5e7eb;
    border-radius: var(--radius-md);
    padding: 22px;
  }

  .form-card h2,
  .list-card h2 {
    font-size: 1.1rem;
    margin-bottom: 14px;
  }

  .booking-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .field label,
  .filter-box label {
    font-size: 0.88rem;
    font-weight: 500;
  }

  select,
  textarea {
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background-color: #ffffff;
    font-family: inherit;
    font-size: 0.92rem;
    color: var(--color-text);
  }

  textarea {
    resize: vertical;
  }

  .time-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .submit-btn {
    width: 100%;
  }

  .list-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
  }

  .list-head h2 {
    margin-bottom: 0;
  }

  .filter-box {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 170px;
  }

  .state-box {
    background-color: #ffffff;
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-sm);
    padding: 24px 18px;
    text-align: center;
    font-size: 0.92rem;
  }

  .state-hint {
    margin-top: 6px;
    color: var(--color-muted);
    font-size: 0.86rem;
  }

  .booking-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .booking-item {
    background-color: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: var(--radius-sm);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .item-room {
    font-weight: 600;
    color: var(--color-primary);
  }

  .status-badge {
    font-size: 0.78rem;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    background-color: var(--color-accent-bg);
    color: var(--color-accent-text);
    text-transform: capitalize;
  }

  .item-meta,
  .item-user {
    font-size: 0.88rem;
    color: var(--color-text);
  }

  .item-note {
    font-size: 0.86rem;
    color: var(--color-muted);
    overflow-wrap: anywhere;
  }

  .item-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }

  .btn-sm {
    padding: 8px 14px;
    font-size: 0.84rem;
  }

  @media (max-width: 860px) {
    .booking-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 520px) {
    .time-row {
      grid-template-columns: 1fr;
    }
  }
</style>
