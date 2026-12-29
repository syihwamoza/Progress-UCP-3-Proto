/* ==========================================================================
   Built-in Usability Testing Tool (T01–T08) for LPPM Portal Reviewer
   Features: Stopwatch per task, Auto-click counter, Error counter, Pass/Fail,
   SEQ 1-5 rating, Notes, Summary KPI Dashboard, Copy Markdown, Export CSV, Print PDF
   ========================================================================== */

(function () {
  const UT_STORAGE_KEY = "lppm_utbj_usability_test_v1";

  const TASKS = [
    {
      id: "T01",
      screen: "R01 — Daftar Proposal",
      prompt: 'Cari proposal dengan skema "Terapan" yang statusnya "Belum Dinilai".',
      expected: "Responden memakai filter SKEMA → Terapan & STATUS → Belum Dinilai; tabel sesuai kriteria.",
    },
    {
      id: "T02",
      screen: "R01 — Pencarian & Empty State",
      prompt: 'Cari proposal berjudul "Blockchain", amati tampilan kosongnya, lalu reset filter.',
      expected: 'Muncul "Data Tidak Ditemukan" dan tombol reset mengembalikan seluruh daftar proposal.',
    },
    {
      id: "T03",
      screen: "R01 → R02 — Status Otomatis",
      prompt: 'Buka detail proposal "Sistem Irigasi Berbasis IoT untuk Pertanian" yang berstatus Belum Dinilai.',
      expected: 'Halaman Detail terbuka, status otomatis jadi Sedang Direview, & toast INFO SISTEM muncul.',
    },
    {
      id: "T04",
      screen: "R02 — Validasi Form Penilaian",
      prompt: "Perhatikan tombol Kirim Penilaian saat belum lengkap, lalu isi 4 skala (1–5) & catatan.",
      expected: "Tombol disabled saat belum lengkap, counter karakter berjalan, dan aktif saat sudah lengkap.",
    },
    {
      id: "T05",
      screen: "R02 — Konfirmasi & Submit",
      prompt: "Tekan Kirim Penilaian, coba klik Batal dulu, lalu kirim ulang dan klik Ya.",
      expected: "Batal menjaga isian form. Ya mengembalikan ke R01, status Sudah Dinilai & toast BERHASIL.",
    },
    {
      id: "T06",
      screen: "R03 — Daftar Penelitian",
      prompt: "Pindah ke menu Daftar Penelitian di sidebar lalu buka halaman ke-2.",
      expected: "Menu aktif pindah ke Daftar Penelitian dan pagination 2 menampilkan 4 data berikutnya.",
    },
    {
      id: "T07",
      screen: "R04 — Detail & Unduh Laporan",
      prompt: 'Buka penelitian "Penerapan Analisis Deteksi Dini Hama Padi", lalu unduh 2 file laporan.',
      expected: "File card Kemajuan.pdf & Akhir.pdf jelas dan tombol Unduh menampilkan toast simulasi.",
    },
    {
      id: "T08",
      screen: "R04 — Laporan Kosong & Nilai",
      prompt: 'Aktifkan "Simulasi Laporan Kosong (R04)" di sidebar, amati, lalu selesaikan penilaian.',
      expected: 'Muncul "Laporan belum diunggah" dengan rapi; penilaian tetap tersimpan & Sudah Dinilai.',
    },
  ];

  function createEmptySession() {
    return {
      participantName: "",
      participantRole: "",
      debriefNote: "",
      currentIdx: 0,
      results: TASKS.map((t) => ({
        id: t.id,
        elapsedMs: 0,
        clicks: 0,
        errors: 0,
        status: null, // "pass" | "fail" | null
        ease: null, // 1..5 | null
        note: "",
      })),
    };
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(UT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.results) && parsed.results.length === TASKS.length) {
          return parsed;
        }
      }
    } catch (e) {
      /* ignore */
    }
    return createEmptySession();
  }

  function saveSession() {
    try {
      localStorage.setItem(UT_STORAGE_KEY, JSON.stringify(ut.session));
    } catch (e) {
      /* ignore */
    }
  }

  const ut = {
    session: loadSession(),
    open: false,
    running: false,
    tickStartedAt: 0,
    intervalId: null,
  };

  function getCurrentResult() {
    return ut.session.results[ut.session.currentIdx];
  }

  function getLiveElapsedMs(res) {
    if (ut.running && res === getCurrentResult()) {
      return res.elapsedMs + (Date.now() - ut.tickStartedAt);
    }
    return res.elapsedMs;
  }

  function formatMs(ms, showTenths = true) {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const base = `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    if (!showTenths) return base;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${base}.${tenths}`;
  }

  function startTimer() {
    if (ut.running) return;
    ut.running = true;
    ut.tickStartedAt = Date.now();
    ut.intervalId = setInterval(updateTimerDisplays, 100);
    renderPanelControls();
    updateLauncher();
  }

  function pauseTimer() {
    if (!ut.running) return;
    const cur = getCurrentResult();
    cur.elapsedMs += Date.now() - ut.tickStartedAt;
    ut.running = false;
    clearInterval(ut.intervalId);
    ut.intervalId = null;
    saveSession();
    renderPanelControls();
    updateLauncher();
  }

  function resetCurrentTask() {
    if (ut.running) pauseTimer();
    const cur = getCurrentResult();
    cur.elapsedMs = 0;
    cur.clicks = 0;
    cur.errors = 0;
    cur.status = null;
    cur.ease = null;
    saveSession();
    renderPanel();
    updateLauncher();
  }

  function selectTask(idx) {
    if (idx < 0 || idx >= TASKS.length || idx === ut.session.currentIdx) return;
    if (ut.running) pauseTimer();
    ut.session.currentIdx = idx;
    saveSession();
    renderPanel();
    updateLauncher();
  }

  function updateTimerDisplays() {
    const cur = getCurrentResult();
    const ms = getLiveElapsedMs(cur);
    const display = document.getElementById("utTimerDisplay");
    if (display) display.textContent = formatMs(ms, true);
    const launchTime = document.getElementById("utLauncherTime");
    if (launchTime) launchTime.textContent = formatMs(ms, false);
  }

  function updateLauncher() {
    const launcher = document.getElementById("utLauncher");
    if (!launcher) return;
    launcher.hidden = ut.open;
    const cur = getCurrentResult();
    const time = formatMs(getLiveElapsedMs(cur), false);
    const doneCount = ut.session.results.filter((r) => r.status !== null).length;
    launcher.innerHTML = `
      ${ut.running ? `<span class="ut-launcher__dot" aria-hidden="true"></span>` : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M10 2h4"/></svg>`}
      <span>${ut.running ? `${TASKS[ut.session.currentIdx].id} Berjalan` : "Mode Testing"}</span>
      <span class="ut-launcher__time" id="utLauncherTime">${ut.running ? time : `${doneCount}/8`}</span>
    `;
  }

  function renderPanelControls() {
    const startBtn = document.getElementById("utStartPauseBtn");
    if (!startBtn) return;
    startBtn.textContent = ut.running ? "Jeda" : getCurrentResult().elapsedMs > 0 ? "Lanjut" : "Mulai";
    startBtn.className = ut.running ? "btn btn--secondary btn--sm" : "btn btn--primary btn--sm";
  }

  function renderPanel() {
    const panel = document.getElementById("utPanel");
    if (!panel) return;
    panel.hidden = !ut.open;
    if (!ut.open) return;

    const idx = ut.session.currentIdx;
    const task = TASKS[idx];
    const res = ut.session.results[idx];
    const doneCount = ut.session.results.filter((r) => r.status !== null).length;

    const pillsHtml = TASKS.map((t, i) => {
      const r = ut.session.results[i];
      const cls = [
        "ut-task-pill",
        r.status === "pass" ? "is-pass" : r.status === "fail" ? "is-fail" : "",
        i === idx ? "is-current" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<button type="button" class="${cls}" data-ut-idx="${i}" title="${t.id}: ${t.screen}">${t.id}</button>`;
    }).join("");

    const seqHtml = [1, 2, 3, 4, 5]
      .map(
        (v) =>
          `<button type="button" class="ut-seq-pill ${res.ease === v ? "is-selected" : ""}" data-ut-ease="${v}" title="Skor ${v}">${v}</button>`
      )
      .join("");

    panel.innerHTML = `
      <div class="ut-panel__header">
        <div class="ut-panel__title-wrap">
          <h2 class="ut-panel__title">Usability Testing</h2>
          <span class="ut-panel__badge">${doneCount}/8 selesai</span>
        </div>
        <div class="ut-panel__head-btns">
          <button type="button" class="ut-icon-btn" id="utOpenSummaryBtn" title="Lihat Ringkasan & Ekspor Hasil" aria-label="Ringkasan hasil">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>
          </button>
          <button type="button" class="ut-icon-btn" id="utMinimizeBtn" title="Sembunyikan panel" aria-label="Sembunyikan panel">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
        </div>
      </div>

      <div class="ut-panel__body">
        <div class="ut-participant">
          <input type="text" class="ut-mini-input" id="utPartName" placeholder="Nama responden" value="${escapeAttr(ut.session.participantName)}" />
          <input type="text" class="ut-mini-input" id="utPartRole" placeholder="Peran (mis. Dosen)" value="${escapeAttr(ut.session.participantRole)}" />
        </div>

        <div class="ut-task-pills" role="tablist" aria-label="Pilih skenario tugas">${pillsHtml}</div>

        <div class="ut-task-card">
          <div class="ut-task-card__meta">
            <span>${task.id}</span>
            <span class="ut-task-card__screen">${task.screen}</span>
          </div>
          <p class="ut-task-card__prompt">&ldquo;${task.prompt}&rdquo;</p>
          <p class="ut-task-card__expected"><strong>Target:</strong> ${task.expected}</p>
        </div>

        <div class="ut-timer-box">
          <div class="ut-timer-top">
            <div class="ut-timer-display" id="utTimerDisplay">${formatMs(getLiveElapsedMs(res), true)}</div>
            <div class="ut-timer-actions">
              <button type="button" class="btn btn--primary btn--sm" id="utStartPauseBtn"></button>
              <button type="button" class="btn btn--secondary btn--sm" id="utResetTaskBtn" title="Reset waktu & log tugas ini">Reset</button>
            </div>
          </div>
          <div class="ut-metrics-row">
            <span>Klik UI: <strong id="utClickCount">${res.clicks}</strong></span>
            <span class="ut-counter">
              Salah/Bantuan:
              <button type="button" class="ut-counter-btn" id="utErrDec" aria-label="Kurangi error">−</button>
              <strong id="utErrCount">${res.errors}</strong>
              <button type="button" class="ut-counter-btn" id="utErrInc" aria-label="Tambah error">+</button>
            </span>
          </div>
        </div>

        <div class="ut-eval-row">
          <button type="button" class="ut-status-btn ut-status-btn--pass ${res.status === "pass" ? "is-selected" : ""}" id="utMarkPass">
            ✓ Lulus
          </button>
          <button type="button" class="ut-status-btn ut-status-btn--fail ${res.status === "fail" ? "is-selected" : ""}" id="utMarkFail">
            ✕ Gagal
          </button>
        </div>

        <div class="ut-seq-wrap">
          <span class="ut-seq-label">Kemudahan (1–5)</span>
          <div class="ut-seq-pills">${seqHtml}</div>
        </div>

        <textarea class="ut-note" id="utTaskNote" placeholder="Catatan temuan / komentar responden pada ${task.id}...">${escapeHtmlLocal(res.note)}</textarea>
      </div>

      <div class="ut-panel__footer">
        <button type="button" class="btn btn--secondary btn--sm" id="utPrevBtn" ${idx === 0 ? "disabled" : ""}>← Prev</button>
        <button type="button" class="btn btn--primary btn--sm" id="utNextBtn">${idx === TASKS.length - 1 ? "Lihat Hasil" : "Lanjut →"}</button>
      </div>
    `;

    renderPanelControls();

    // Event bindings
    document.getElementById("utMinimizeBtn").addEventListener("click", () => {
      ut.open = false;
      renderPanel();
      updateLauncher();
    });
    document.getElementById("utOpenSummaryBtn").addEventListener("click", openSummaryModal);

    document.getElementById("utPartName").addEventListener("input", (e) => {
      ut.session.participantName = e.target.value;
      saveSession();
    });
    document.getElementById("utPartRole").addEventListener("input", (e) => {
      ut.session.participantRole = e.target.value;
      saveSession();
    });

    panel.querySelectorAll("[data-ut-idx]").forEach((btn) => {
      btn.addEventListener("click", () => selectTask(Number(btn.getAttribute("data-ut-idx"))));
    });

    document.getElementById("utStartPauseBtn").addEventListener("click", () => {
      if (ut.running) pauseTimer();
      else startTimer();
    });
    document.getElementById("utResetTaskBtn").addEventListener("click", resetCurrentTask);

    document.getElementById("utErrInc").addEventListener("click", () => {
      res.errors += 1;
      document.getElementById("utErrCount").textContent = res.errors;
      saveSession();
    });
    document.getElementById("utErrDec").addEventListener("click", () => {
      res.errors = Math.max(0, res.errors - 1);
      document.getElementById("utErrCount").textContent = res.errors;
      saveSession();
    });

    document.getElementById("utMarkPass").addEventListener("click", () => {
      if (ut.running) pauseTimer();
      res.status = "pass";
      saveSession();
      renderPanel();
      updateLauncher();
    });
    document.getElementById("utMarkFail").addEventListener("click", () => {
      if (ut.running) pauseTimer();
      res.status = "fail";
      saveSession();
      renderPanel();
      updateLauncher();
    });

    panel.querySelectorAll("[data-ut-ease]").forEach((btn) => {
      btn.addEventListener("click", () => {
        res.ease = Number(btn.getAttribute("data-ut-ease"));
        saveSession();
        renderPanel();
      });
    });

    document.getElementById("utTaskNote").addEventListener("input", (e) => {
      res.note = e.target.value;
      saveSession();
    });

    document.getElementById("utPrevBtn").addEventListener("click", () => selectTask(idx - 1));
    document.getElementById("utNextBtn").addEventListener("click", () => {
      if (idx === TASKS.length - 1) openSummaryModal();
      else selectTask(idx + 1);
    });
  }

  /* ==========================================================================
     Summary Modal & Exports (Markdown, CSV, Print PDF)
     ========================================================================== */
  function computeStats() {
    const results = ut.session.results;
    const passed = results.filter((r) => r.status === "pass").length;
    const failed = results.filter((r) => r.status === "fail").length;
    const totalMs = results.reduce((sum, r) => sum + getLiveElapsedMs(r), 0);
    const timedCount = results.filter((r) => getLiveElapsedMs(r) > 0).length;
    const avgMs = timedCount ? totalMs / timedCount : 0;
    const totalErrors = results.reduce((sum, r) => sum + r.errors, 0);
    const easeVals = results.map((r) => r.ease).filter((v) => v !== null);
    const avgEase = easeVals.length
      ? (easeVals.reduce((a, b) => a + b, 0) / easeVals.length).toFixed(2)
      : "–";
    const tcr = Math.round((passed / TASKS.length) * 100);
    return { passed, failed, totalMs, avgMs, totalErrors, avgEase, tcr };
  }

  function buildMarkdownTable() {
    const s = computeStats();
    const lines = [
      `### Hasil Usability Testing — Modul Reviewer`,
      `- **Responden:** ${ut.session.participantName || "-"} (${ut.session.participantRole || "-"})`,
      `- **Tanggal:** ${new Date().toLocaleDateString("id-ID")}`,
      `- **Task Completion Rate (TCR):** ${s.tcr}% (${s.passed}/${TASKS.length} Lulus)`,
      `- **Total Waktu:** ${formatMs(s.totalMs, false)} | **Rata-rata/Tugas:** ${formatMs(s.avgMs, false)}`,
      `- **Total Kesalahan/Bantuan:** ${s.totalErrors} | **Rata-rata Kemudahan:** ${s.avgEase} / 5`,
      ``,
      `| ID | Layar / Tugas | Waktu | Klik | Salah/Bantuan | Status | Kemudahan | Catatan Temuan |`,
      `| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |`,
    ];

    TASKS.forEach((t, i) => {
      const r = ut.session.results[i];
      const statusTxt = r.status === "pass" ? "Lulus" : r.status === "fail" ? "Gagal" : "Belum";
      const note = (r.note || "-").replace(/\n/g, " ").replace(/\|/g, "/");
      lines.push(
        `| ${t.id} | ${t.screen} | ${formatMs(getLiveElapsedMs(r), true)} | ${r.clicks} | ${r.errors} | ${statusTxt} | ${r.ease ? `${r.ease}/5` : "-"} | ${note} |`
      );
    });

    if (ut.session.debriefNote.trim()) {
      lines.push("", `**Catatan Debriefing:** ${ut.session.debriefNote.trim()}`);
    }
    return lines.join("\n");
  }

  function exportCsv() {
    const headers = ["Responden", "Peran", "ID", "Layar", "Waktu (detik)", "Waktu (mm:ss)", "Klik", "Salah/Bantuan", "Status", "Kemudahan (1-5)", "Catatan"];
    const rows = TASKS.map((t, i) => {
      const r = ut.session.results[i];
      const ms = getLiveElapsedMs(r);
      const statusTxt = r.status === "pass" ? "Lulus" : r.status === "fail" ? "Gagal" : "Belum";
      return [
        ut.session.participantName || "-",
        ut.session.participantRole || "-",
        t.id,
        t.screen,
        (ms / 1000).toFixed(1),
        formatMs(ms, true),
        r.clicks,
        r.errors,
        statusTxt,
        r.ease || "",
        (r.note || "").replace(/\n/g, " "),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (ut.session.participantName || "responden").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `hasil-testing-lppm-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openSummaryModal() {
    if (ut.running) pauseTimer();
    const modal = document.getElementById("utSummaryModal");
    const s = computeStats();

    const rowsHtml = TASKS.map((t, i) => {
      const r = ut.session.results[i];
      const badge =
        r.status === "pass"
          ? `<span class="status-badge status-badge--done">Lulus</span>`
          : r.status === "fail"
          ? `<span class="status-badge status-badge--pending">Gagal</span>`
          : `<span class="chip-outline">Belum</span>`;
      return `
        <tr>
          <td class="num"><strong>${t.id}</strong></td>
          <td>${t.screen}</td>
          <td class="num">${formatMs(getLiveElapsedMs(r), true)}</td>
          <td class="num">${r.clicks}</td>
          <td class="num">${r.errors}</td>
          <td class="num">${badge}</td>
          <td class="num">${r.ease ? `${r.ease}/5` : "–"}</td>
          <td>${escapeHtmlLocal(r.note || "–")}</td>
        </tr>
      `;
    }).join("");

    modal.innerHTML = `
      <div class="ut-modal-card" role="dialog" aria-modal="true" aria-labelledby="utSummaryTitle">
        <div class="ut-modal-card__head">
          <div>
            <h2 class="ut-modal-card__title" id="utSummaryTitle">Ringkasan Hasil Usability Testing</h2>
            <p class="ut-modal-card__sub">Responden: <strong>${escapeHtmlLocal(ut.session.participantName || "Belum diisi")}</strong> &middot; Peran: <strong>${escapeHtmlLocal(ut.session.participantRole || "–")}</strong> &middot; ${new Date().toLocaleDateString("id-ID")}</p>
          </div>
          <button type="button" class="modal-card__close" id="utSummaryClose" aria-label="Tutup ringkasan">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="ut-modal-card__body">
          <div class="ut-kpi-grid">
            <div class="ut-kpi">
              <div class="ut-kpi__label">Task Completion</div>
              <div class="ut-kpi__value">${s.tcr}%</div>
              <div class="ut-kpi__sub">${s.passed} lulus · ${s.failed} gagal</div>
            </div>
            <div class="ut-kpi">
              <div class="ut-kpi__label">Total Waktu</div>
              <div class="ut-kpi__value">${formatMs(s.totalMs, false)}</div>
              <div class="ut-kpi__sub">Durasi seluruh tugas</div>
            </div>
            <div class="ut-kpi">
              <div class="ut-kpi__label">Rata-rata Waktu</div>
              <div class="ut-kpi__value">${formatMs(s.avgMs, false)}</div>
              <div class="ut-kpi__sub">Per tugas tercatat</div>
            </div>
            <div class="ut-kpi">
              <div class="ut-kpi__label">Salah / Bantuan</div>
              <div class="ut-kpi__value">${s.totalErrors}</div>
              <div class="ut-kpi__sub">Total insiden</div>
            </div>
            <div class="ut-kpi">
              <div class="ut-kpi__label">Skor Kemudahan</div>
              <div class="ut-kpi__value">${s.avgEase}</div>
              <div class="ut-kpi__sub">Skala 1 – 5</div>
            </div>
          </div>

          <div style="overflow-x: auto;">
            <table class="ut-summary-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Layar / Tugas</th>
                  <th>Waktu</th>
                  <th>Klik</th>
                  <th>Salah</th>
                  <th>Status</th>
                  <th>SEQ</th>
                  <th>Catatan Temuan</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>

          <div>
            <div class="field-label">CATATAN DEBRIEFING / REKOMENDASI UMUM</div>
            <textarea class="ut-note" id="utDebriefNote" style="min-height: 70px;" placeholder="Tuliskan rangkuman masukan responden di akhir sesi testing...">${escapeHtmlLocal(ut.session.debriefNote)}</textarea>
          </div>
        </div>

        <div class="ut-modal-card__foot">
          <button type="button" class="btn btn--secondary btn--sm" id="utResetAllBtn">Reset Semua Sesi</button>
          <div class="ut-export-btns">
            <button type="button" class="btn btn--secondary btn--sm" id="utCopyMdBtn">Salin Markdown</button>
            <button type="button" class="btn btn--secondary btn--sm" id="utExportCsvBtn">Unduh CSV (Excel)</button>
            <button type="button" class="btn btn--primary btn--sm" id="utPrintBtn">Cetak / Simpan PDF</button>
          </div>
        </div>
      </div>
    `;

    modal.hidden = false;

    document.getElementById("utSummaryClose").addEventListener("click", () => {
      modal.hidden = true;
    });
    modal.onclick = (e) => {
      if (e.target === modal) modal.hidden = true;
    };

    document.getElementById("utDebriefNote").addEventListener("input", (e) => {
      ut.session.debriefNote = e.target.value;
      saveSession();
    });

    document.getElementById("utCopyMdBtn").addEventListener("click", async () => {
      const md = buildMarkdownTable();
      try {
        await navigator.clipboard.writeText(md);
        if (typeof showToast === "function") {
          showToast({
            badge: "BERHASIL",
            messageHtml: "Tabel hasil testing disalin dalam format <strong>Markdown</strong> (siap ditempel ke laporan).",
            variant: "success",
            duration: 3500,
          });
        }
      } catch (e) {
        window.prompt("Salin tabel Markdown berikut:", md);
      }
    });

    document.getElementById("utExportCsvBtn").addEventListener("click", () => {
      exportCsv();
      if (typeof showToast === "function") {
        showToast({
          badge: "BERHASIL",
          messageHtml: "File <strong>CSV</strong> hasil usability testing berhasil diunduh.",
          variant: "success",
          duration: 3500,
        });
      }
    });

    document.getElementById("utPrintBtn").addEventListener("click", () => window.print());

    document.getElementById("utResetAllBtn").addEventListener("click", () => {
      if (window.confirm("Hapus semua rekaman stopwatch & hasil testing saat ini?")) {
        ut.session = createEmptySession();
        saveSession();
        modal.hidden = true;
        renderPanel();
        updateLauncher();
      }
    });
  }

  function escapeHtmlLocal(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeAttr(str) {
    return escapeHtmlLocal(str).replace(/"/g, "&quot;");
  }

  function mount() {
    const launcher = document.createElement("button");
    launcher.type = "button";
    launcher.id = "utLauncher";
    launcher.className = "ut-launcher";
    launcher.addEventListener("click", () => {
      ut.open = true;
      renderPanel();
      updateLauncher();
    });

    const panel = document.createElement("aside");
    panel.id = "utPanel";
    panel.className = "ut-panel";
    panel.hidden = true;
    panel.setAttribute("aria-label", "Panel Usability Testing");

    const modal = document.createElement("div");
    modal.id = "utSummaryModal";
    modal.className = "modal-overlay";
    modal.hidden = true;

    document.body.appendChild(launcher);
    document.body.appendChild(panel);
    document.body.appendChild(modal);

    // Auto-count clicks inside main workspace / sidebar / confirm modal while stopwatch is running
    document.addEventListener(
      "click",
      (e) => {
        if (!ut.running) return;
        if (e.target.closest("#utPanel") || e.target.closest("#utLauncher") || e.target.closest("#utSummaryModal")) {
          return;
        }
        const cur = getCurrentResult();
        cur.clicks += 1;
        const clickEl = document.getElementById("utClickCount");
        if (clickEl) clickEl.textContent = cur.clicks;
      },
      true
    );

    // Keyboard shortcut: Space to toggle stopwatch when panel is open and not typing in a field
    document.addEventListener("keydown", (e) => {
      if (!ut.open) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" && document.getElementById("utSummaryModal").hidden) {
        e.preventDefault();
        if (ut.running) pauseTimer();
        else startTimer();
      }
    });

    updateLauncher();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
