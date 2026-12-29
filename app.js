/* ==========================================================================
   LPPM PORTAL — UTBJ BANDUNG (Interactive Reviewer Prototype R01–R04)
   ========================================================================== */

const STORAGE_KEY = "lppm_utbj_reviewer_v1";
const PAGE_SIZE = 4;
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx"];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Simpan Blob URL sementara untuk unduhan file nyata selama sesi tab aktif
const uploadedFileBlobs = new Map();

function getUploadKey(route, id, slot) {
  return `${route}:${id}:${slot}`;
}

function formatFileSizeIndo(file) {
  const ext = (file.name.split(".").pop() || "FILE").toUpperCase();
  const bytes = file.size;
  if (bytes >= 1024 * 1024) {
    return `${ext} • ${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${ext} • ${kb} KB`;
}

function getSlotLabel(slot) {
  if (slot === "proposal") return "File Proposal";
  if (slot === "progressReport") return "Laporan Kemajuan";
  if (slot === "finalReport") return "Laporan Akhir";
  return "Laporan";
}

const state = {
  data: loadData(),
  route: "proposal", // "proposal" | "penelitian"
  view: "list", // "list" | "detail"
  activeId: null,
  draftScores: [null, null, null, null],
  draftNote: "",
  filters: {
    proposal: { search: "", scheme: "Semua", status: "Semua", year: "Semua", sort: "terlama", page: 1 },
    penelitian: { search: "", scheme: "Semua", status: "Semua", year: "Semua", sort: "terlama", page: 1 },
  },
  filterPopoverOpen: false,
  demoEmptyState: false,
  demoMissingReports: false,
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (err) {
    console.warn("LocalStorage unavailable, using initial dataset.");
  }
  return clone(INITIAL_DATA);
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch (err) {
    /* ignore quota errors */
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRupiah(amount) {
  return "Rp" + Number(amount).toLocaleString("id-ID");
}

function parseIndoDate(d) {
  const [day, month, year] = d.split("/").map(Number);
  return new Date(year, month - 1, day).getTime();
}

function getStatusBadgeClass(status) {
  if (status === "Sudah Dinilai") return "status-badge status-badge--done";
  if (status === "Sedang Direview") return "status-badge status-badge--review";
  return "status-badge status-badge--pending";
}

function getListCopy(route) {
  if (route === "proposal") {
    return {
      breadcrumb: "Daftar Proposal",
      title: "Daftar Proposal",
      subtitle: "Kelola dan review proposal penelitian yang ditugaskan kepada Anda.",
      searchPlaceholder: "Cari judul proposal...",
      colTitle: "JUDUL PROPOSAL",
      emptyTitle: "Belum Ada Proposal",
      emptyDesc: "Saat ini belum ada usulan proposal penelitian yang ditugaskan kepada Anda untuk dievaluasi.",
      unit: "proposal",
    };
  }
  return {
    breadcrumb: "Daftar Penelitian",
    title: "Daftar Penelitian",
    subtitle: "Kelola dan review penelitian yang ditugaskan kepada Anda.",
    searchPlaceholder: "Cari judul penelitian...",
    colTitle: "JUDUL PENELITIAN",
    emptyTitle: "Belum Ada Penelitian",
    emptyDesc: "Saat ini belum ada penelitian yang ditugaskan kepada Anda untuk dievaluasi.",
    unit: "penelitian",
  };
}

function getFilteredItems(route) {
  const f = state.filters[route];
  if (state.demoEmptyState) return [];

  let items = [...state.data[route]];

  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    items = items.filter(
      (item) =>
        `${item.titleTop} ${item.titleSub}`.toLowerCase().includes(q) ||
        item.fullTitle.toLowerCase().includes(q) ||
        item.lecturer.toLowerCase().includes(q)
    );
  }

  if (f.scheme !== "Semua") {
    items = items.filter((item) => item.scheme === f.scheme);
  }

  if (f.status !== "Semua") {
    items = items.filter((item) => item.status === f.status);
  }

  if (f.year !== "Semua") {
    items = items.filter((item) => String(item.year) === f.year);
  }

  items.sort((a, b) => {
    if (f.sort === "terbaru") return parseIndoDate(b.date) - parseIndoDate(a.date);
    if (f.sort === "judul") return a.titleTop.localeCompare(b.titleTop, "id");
    return parseIndoDate(a.date) - parseIndoDate(b.date);
  });

  return items;
}

/* ==========================================================================
   Toast Notifications (Figma Top-Right Notification Toast)
   ========================================================================== */
function showToast({ badge, messageHtml, variant = "success", duration = 5000 }) {
  const region = document.getElementById("toastRegion");
  const toast = document.createElement("div");
  const variantClass =
    variant === "error" ? "toast--error" : variant === "info" ? "toast--info" : "";
  toast.className = `toast ${variantClass}`;
  toast.setAttribute("role", "status");

  const iconSvg =
    badge === "INFO SISTEM"
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`
      : variant === "error"
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`;

  toast.innerHTML = `
    <div class="toast__icon" aria-hidden="true">${iconSvg}</div>
    <div class="toast__body">
      <div class="toast__header">
        <span class="toast__badge">${escapeHtml(badge)}</span>
        <span class="toast__time">Baru saja</span>
      </div>
      <p class="toast__text">${messageHtml}</p>
    </div>
    <button type="button" class="toast__close" aria-label="Tutup notifikasi">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>
  `;

  toast.querySelector(".toast__close").addEventListener("click", () => toast.remove());
  region.prepend(toast);

  if (duration > 0) {
    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, duration);
  }
}

/* ==========================================================================
   Navigation & Actions
   ========================================================================== */
function updateSidebarActive() {
  document.getElementById("navProposal").classList.toggle("is-active", state.route === "proposal");
  document.getElementById("navPenelitian").classList.toggle("is-active", state.route === "penelitian");
}

function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("is-open");
  document.getElementById("sidebarBackdrop").hidden = true;
}

function navigateToList(route) {
  state.route = route;
  state.view = "list";
  state.activeId = null;
  state.filterPopoverOpen = false;
  closeMobileSidebar();
  updateSidebarActive();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openDetail(route, id) {
  const item = state.data[route].find((x) => x.id === id);
  if (!item) return;

  // Highlight selected row
  state.data[route].forEach((x) => (x.highlighted = x.id === id));

  // Auto-transition from "Belum Dinilai" to "Sedang Direview" + INFO SISTEM toast (matching R01/R03 state 3)
  let autoTransitioned = false;
  if (item.status === "Belum Dinilai") {
    item.status = "Sedang Direview";
    autoTransitioned = true;
    saveData();
  }

  state.route = route;
  state.view = "detail";
  state.activeId = id;
  state.draftScores = [...(item.review?.scores || [null, null, null, null])];
  state.draftNote = item.review?.note || "";
  state.filterPopoverOpen = false;
  updateSidebarActive();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (autoTransitioned) {
    const label = item.toastLabel || `${item.titleTop} ${item.titleSub}`;
    const noun = route === "proposal" ? "proposal" : "penelitian";
    showToast({
      badge: "INFO SISTEM",
      messageHtml: `Status ${noun} &ldquo;${escapeHtml(label)}&rdquo; otomatis diperbarui dari Belum Dinilai menjadi <strong>Sedang Direview</strong>.`,
      variant: "success",
      duration: 6000,
    });
  }
}

/* ==========================================================================
   Modal Logic (R02 & R04 Confirmation Modal)
   ========================================================================== */
function openConfirmModal() {
  const modal = document.getElementById("confirmModal");
  const msg = document.getElementById("confirmModalMessage");
  msg.textContent =
    state.route === "proposal"
      ? "Kirim penilaian untuk proposal ini?"
      : "Kirim penilaian untuk penelitian ini?";
  modal.hidden = false;
  document.getElementById("confirmSubmitBtn").focus();
}

function closeConfirmModal() {
  document.getElementById("confirmModal").hidden = true;
}

function submitConfirmedReview() {
  const item = state.data[state.route].find((x) => x.id === state.activeId);
  if (!item) return;

  item.status = "Sudah Dinilai";
  item.review = {
    scores: [...state.draftScores],
    note: state.draftNote.trim(),
    submittedAt: new Date().toLocaleDateString("id-ID"),
  };
  saveData();

  closeConfirmModal();
  const isProposal = state.route === "proposal";
  navigateToList(state.route);

  showToast({
    badge: "BERHASIL",
    messageHtml: isProposal
      ? "Penilaian proposal berhasil dikirim dan daftar proposal telah diperbarui."
      : "Penilaian penelitian berhasil dikirim dan status review diperbarui menjadi <strong>Sudah Dinilai</strong>.",
    variant: "success",
    duration: 5500,
  });
}

/* ==========================================================================
   Render: List View (R01 & R03)
   ========================================================================== */
function renderListView(container) {
  const copy = getListCopy(state.route);
  const f = state.filters[state.route];
  const filtered = getFilteredItems(state.route);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (f.page > totalPages) f.page = totalPages;

  const startIdx = (f.page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const totalAll = state.demoEmptyState ? 0 : state.data[state.route].length;

  const emptyIcon =
    state.route === "proposal"
      ? `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
      : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;

  const tableRowsHtml = pageItems
    .map(
      (item) => `
      <tr class="${item.highlighted ? "is-highlighted" : ""}">
        <td>
          <div class="proposal-title">${escapeHtml(item.titleTop)}</div>
          <div class="proposal-subtitle">${escapeHtml(item.titleSub)}</div>
        </td>
        <td class="cell-muted">${escapeHtml(item.scheme)}</td>
        <td>${escapeHtml(item.lecturer)}</td>
        <td class="cell-date">${escapeHtml(item.date)}</td>
        <td>
          <span class="${getStatusBadgeClass(item.status)}">${escapeHtml(item.status)}</span>
        </td>
        <td>
          <button type="button" class="btn btn--secondary btn--sm" data-detail-id="${escapeHtml(item.id)}">
            Detail
          </button>
        </td>
      </tr>
    `
    )
    .join("");

  const paginationBtns = Array.from({ length: totalPages }, (_, i) => i + 1)
    .map(
      (p) =>
        `<button type="button" class="page-btn ${p === f.page ? "is-active" : ""}" data-page="${p}">${p}</button>`
    )
    .join("");

  const isFilteredEmpty = !state.demoEmptyState && filtered.length === 0;

  container.innerHTML = `
    <div class="page-header">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <span class="breadcrumb__current">${copy.breadcrumb}</span>
      </nav>
      <h1 class="page-title">${copy.title}</h1>
      <p class="page-subtitle">${copy.subtitle}</p>
    </div>

    <section class="table-card" aria-label="${copy.title}">
      <div class="toolbar">
        <div class="search-box">
          <svg class="search-box__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="search"
            id="searchInput"
            class="search-box__input"
            placeholder="${copy.searchPlaceholder}"
            value="${escapeHtml(f.search)}"
            aria-label="${copy.searchPlaceholder}"
          />
        </div>

        <div class="toolbar__filters">
          <div class="filter-group">
            <label class="filter-group__label" for="schemeFilter">SKEMA:</label>
            <select id="schemeFilter" class="select-input">
              ${["Semua", "Dasar", "Terapan", "Pengembangan"]
                .map((opt) => `<option value="${opt}" ${f.scheme === opt ? "selected" : ""}>${opt}</option>`)
                .join("")}
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-group__label" for="statusFilter">STATUS:</label>
            <select id="statusFilter" class="select-input">
              ${["Semua", "Belum Dinilai", "Sedang Direview", "Sudah Dinilai"]
                .map((opt) => `<option value="${opt}" ${f.status === opt ? "selected" : ""}>${opt}</option>`)
                .join("")}
            </select>
          </div>

          <div class="advanced-filter-wrap">
            <button type="button" class="btn btn--secondary btn--sm" id="advFilterBtn" style="height: 34px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/>
                <line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/>
                <line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>
                <line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>
              </svg>
              <span>Filter Lanjutan</span>
            </button>

            <div class="filter-popover" id="filterPopover" ${state.filterPopoverOpen ? "" : "hidden"}>
              <h3 class="filter-popover__title">Filter Lanjutan</h3>
              <div class="filter-popover__field">
                <label for="yearFilter">Tahun Pengajuan</label>
                <select id="yearFilter" class="select-input" style="width: 100%;">
                  ${["Semua", "2026", "2025"]
                    .map((y) => `<option value="${y}" ${f.year === y ? "selected" : ""}>${y}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="filter-popover__field">
                <label for="sortFilter">Urutkan</label>
                <select id="sortFilter" class="select-input" style="width: 100%;">
                  <option value="terlama" ${f.sort === "terlama" ? "selected" : ""}>Tanggal Masuk (Terlama)</option>
                  <option value="terbaru" ${f.sort === "terbaru" ? "selected" : ""}>Tanggal Masuk (Terbaru)</option>
                  <option value="judul" ${f.sort === "judul" ? "selected" : ""}>Judul (A – Z)</option>
                </select>
              </div>
              <div class="filter-popover__actions">
                <button type="button" class="btn btn--secondary btn--sm" id="resetFiltersBtn">Reset</button>
                <button type="button" class="btn btn--primary btn--sm" id="applyFiltersBtn">Terapkan</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>${copy.colTitle}</th>
              <th>SKEMA<br />PENELITIAN</th>
              <th>DOSEN</th>
              <th>TANGGAL<br />MASUK TUGAS</th>
              <th>STATUS REVIEW</th>
              <th>AKSI</th>
            </tr>
          </thead>
          ${pageItems.length ? `<tbody>${tableRowsHtml}</tbody>` : ""}
        </table>
      </div>

      ${
        pageItems.length === 0
          ? `
        <div class="empty-state">
          <div class="empty-state__icon" aria-hidden="true">${emptyIcon}</div>
          <h2 class="empty-state__title">${isFilteredEmpty ? "Data Tidak Ditemukan" : copy.emptyTitle}</h2>
          <p class="empty-state__desc">
            ${
              isFilteredEmpty
                ? `Tidak ada ${copy.unit} yang cocok dengan pencarian atau filter yang dipilih.`
                : copy.emptyDesc
            }
          </p>
          ${
            isFilteredEmpty
              ? `<button type="button" class="btn btn--secondary btn--sm" id="emptyResetBtn" style="margin-top: 16px;">Reset Pencarian &amp; Filter</button>`
              : ""
          }
        </div>
      `
          : `
        <div class="table-footer">
          <span class="table-footer__info">Menampilkan ${pageItems.length} dari ${filtered.length} ${copy.unit}${
            filtered.length !== totalAll ? ` (filter aktif)` : ""
          }</span>
          <div class="pagination" role="navigation" aria-label="Navigasi halaman">
            <button type="button" class="page-btn" data-page="${f.page - 1}" ${f.page <= 1 ? "disabled" : ""}>Sebelumnya</button>
            ${paginationBtns}
            <button type="button" class="page-btn" data-page="${f.page + 1}" ${f.page >= totalPages ? "disabled" : ""}>Berikutnya</button>
          </div>
        </div>
      `
      }
    </section>
  `;

  // Event bindings
  const searchInput = document.getElementById("searchInput");
  searchInput.addEventListener("input", (e) => {
    const pos = e.target.selectionStart;
    f.search = e.target.value;
    f.page = 1;
    render();
    const nextInput = document.getElementById("searchInput");
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  document.getElementById("schemeFilter").addEventListener("change", (e) => {
    f.scheme = e.target.value;
    f.page = 1;
    render();
  });

  document.getElementById("statusFilter").addEventListener("change", (e) => {
    f.status = e.target.value;
    f.page = 1;
    render();
  });

  document.getElementById("advFilterBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    state.filterPopoverOpen = !state.filterPopoverOpen;
    document.getElementById("filterPopover").hidden = !state.filterPopoverOpen;
  });

  document.getElementById("filterPopover").addEventListener("click", (e) => e.stopPropagation());

  document.getElementById("applyFiltersBtn").addEventListener("click", () => {
    f.year = document.getElementById("yearFilter").value;
    f.sort = document.getElementById("sortFilter").value;
    f.page = 1;
    state.filterPopoverOpen = false;
    render();
  });

  document.getElementById("resetFiltersBtn").addEventListener("click", () => {
    Object.assign(f, { search: "", scheme: "Semua", status: "Semua", year: "Semua", sort: "terlama", page: 1 });
    state.filterPopoverOpen = false;
    render();
  });

  const emptyResetBtn = document.getElementById("emptyResetBtn");
  if (emptyResetBtn) {
    emptyResetBtn.addEventListener("click", () => {
      Object.assign(f, { search: "", scheme: "Semua", status: "Semua", year: "Semua", sort: "terlama", page: 1 });
      render();
    });
  }

  container.querySelectorAll("[data-detail-id]").forEach((btn) => {
    btn.addEventListener("click", () => openDetail(state.route, btn.getAttribute("data-detail-id")));
  });

  container.querySelectorAll("[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.getAttribute("data-page"));
      if (target >= 1 && target <= totalPages) {
        f.page = target;
        render();
      }
    });
  });
}

/* ==========================================================================
   Render: Detail & Penilaian View (R02 & R04)
   ========================================================================== */
function getCriteriaAverage() {
  const filled = state.draftScores.filter((v) => v !== null);
  if (!filled.length) return null;
  const sum = filled.reduce((a, b) => a + b, 0);
  return (sum / filled.length).toFixed(2);
}

function isFormComplete() {
  return (
    state.draftScores.every((v) => v !== null) &&
    state.draftNote.trim().length > 0 &&
    state.draftNote.length <= 500
  );
}

function updateFormControlsUI() {
  const charCountEl = document.getElementById("charCount");
  const avgEl = document.getElementById("avgScoreValue");
  const hintEl = document.getElementById("formHint");
  const submitBtn = document.getElementById("submitReviewBtn");

  if (charCountEl) charCountEl.textContent = `${state.draftNote.length} / 500`;
  if (avgEl) {
    const avg = getCriteriaAverage();
    avgEl.textContent = avg ? `${avg} / 5.00` : "–";
  }

  const allScored = state.draftScores.every((v) => v !== null);
  const hasNote = state.draftNote.trim().length > 0;
  if (hintEl) {
    if (!allScored) {
      hintEl.textContent = "Pilih semua 4 poin penilaian.";
      hintEl.className = "notes-hint";
    } else if (!hasNote) {
      hintEl.textContent = "Isi catatan sebelum mengirim.";
      hintEl.className = "notes-hint notes-hint--warn";
    } else {
      hintEl.textContent = "Siap dikirim.";
      hintEl.className = "notes-hint";
    }
  }

  if (submitBtn) {
    submitBtn.disabled = !isFormComplete();
  }
}

function renderFileCard(fileObj, emptyText, slot) {
  const inputId = `uploadInput-${slot}`;
  const slotLabel = getSlotLabel(slot);
  const fileInputHtml = `<input type="file" id="${inputId}" class="file-card__input" data-upload-slot="${escapeHtml(slot)}" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-label="Unggah ${escapeHtml(slotLabel)}" />`;

  if (!fileObj) {
    return `
      <div class="file-card file-card--empty">
        <span>${escapeHtml(emptyText)}</span>
        <div class="file-card__actions">
          <button type="button" class="btn btn--secondary btn--sm" data-trigger-upload="${escapeHtml(slot)}" title="Upload ${escapeHtml(slotLabel)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <span>Upload</span>
          </button>
          ${fileInputHtml}
        </div>
      </div>
    `;
  }

  return `
    <div class="file-card">
      <div class="file-card__left">
        <div class="file-card__icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
          </svg>
        </div>
        <div class="file-card__meta">
          <div class="file-card__name" title="${escapeHtml(fileObj.name)}">${escapeHtml(fileObj.name)}</div>
          <div class="file-card__size">${escapeHtml(fileObj.size)}</div>
        </div>
      </div>
      <div class="file-card__actions">
        <button type="button" class="btn btn--secondary btn--sm file-card__download-btn" data-download="${escapeHtml(fileObj.name)}" data-download-slot="${escapeHtml(slot)}" title="Unduh ${escapeHtml(fileObj.name)}" aria-label="Unduh ${escapeHtml(fileObj.name)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          <span class="file-card__download-label">Unduh</span>
        </button>
        <button type="button" class="file-card__icon-btn" data-trigger-upload="${escapeHtml(slot)}" title="Ganti ${escapeHtml(slotLabel)}" aria-label="Ganti ${escapeHtml(slotLabel)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
        </button>
        <button type="button" class="file-card__icon-btn file-card__icon-btn--danger" data-remove-slot="${escapeHtml(slot)}" title="Hapus ${escapeHtml(slotLabel)}" aria-label="Hapus ${escapeHtml(slotLabel)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6"/>
            <path d="M14 11v6"/>
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
          </svg>
        </button>
        ${fileInputHtml}
      </div>
    </div>
  `;
}

function handleFileUpload(item, slot, file) {
  if (!file) return;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    showToast({
      badge: "GAGAL",
      messageHtml: `Format file <strong>${escapeHtml(file.name)}</strong> tidak didukung. Gunakan file PDF, DOC, atau DOCX.`,
      variant: "error",
      duration: 5000,
    });
    return;
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    showToast({
      badge: "GAGAL",
      messageHtml: `Ukuran file <strong>${escapeHtml(file.name)}</strong> melebihi batas maksimal 10 MB.`,
      variant: "error",
      duration: 5000,
    });
    return;
  }

  const key = getUploadKey(state.route, item.id, slot);
  const oldUrl = uploadedFileBlobs.get(key);
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  uploadedFileBlobs.set(key, URL.createObjectURL(file));

  const uploadedAt = new Date().toLocaleDateString("id-ID");
  const sizeFormatted = formatFileSizeIndo(file);

  if (slot === "proposal") {
    const hadPrevious = Boolean(item.fileName);
    item.fileName = file.name;
    item.fileSize = sizeFormatted;
    item.proposalMeta = { uploadedAt, userUploaded: true };
    saveData();
    render();
    showToast({
      badge: "BERHASIL",
      messageHtml: hadPrevious
        ? `File Proposal berhasil diganti menjadi <strong>${escapeHtml(file.name)}</strong> (${escapeHtml(sizeFormatted)}).`
        : `File Proposal <strong>${escapeHtml(file.name)}</strong> berhasil diunggah (${escapeHtml(sizeFormatted)}).`,
      variant: "success",
      duration: 4500,
    });
  } else {
    const hadPrevious = Boolean(item[slot]);
    item[slot] = {
      name: file.name,
      size: sizeFormatted,
      uploadedAt,
      userUploaded: true,
    };
    saveData();
    render();
    showToast({
      badge: "BERHASIL",
      messageHtml: hadPrevious
        ? `${escapeHtml(getSlotLabel(slot))} berhasil diganti menjadi <strong>${escapeHtml(file.name)}</strong> (${escapeHtml(sizeFormatted)}).`
        : `${escapeHtml(getSlotLabel(slot))} <strong>${escapeHtml(file.name)}</strong> berhasil diunggah (${escapeHtml(sizeFormatted)}).`,
      variant: "success",
      duration: 4500,
    });
  }
}

function handleFileRemove(item, slot) {
  const key = getUploadKey(state.route, item.id, slot);
  const oldUrl = uploadedFileBlobs.get(key);
  if (oldUrl) {
    URL.revokeObjectURL(oldUrl);
    uploadedFileBlobs.delete(key);
  }

  if (slot === "proposal") {
    item.fileName = "";
    item.fileSize = "";
    item.proposalMeta = null;
  } else {
    item[slot] = null;
  }

  saveData();
  render();
  showToast({
    badge: "INFO SISTEM",
    messageHtml: `${escapeHtml(getSlotLabel(slot))} telah dihapus. Anda dapat mengunggah file baru kapan saja.`,
    variant: "info",
    duration: 4000,
  });
}

function renderDetailView(container) {
  const isProposal = state.route === "proposal";
  const item = state.data[state.route].find((x) => x.id === state.activeId);
  if (!item) {
    navigateToList(state.route);
    return;
  }

  const criteria = isProposal ? PROPOSAL_CRITERIA : RESEARCH_CRITERIA;
  const noteLabel = isProposal ? "CATATAN PROPOSAL" : "CATATAN PENELITIAN";
  const notePlaceholder = isProposal
    ? "Tuliskan catatan dan masukan penilaian proposal di sini..."
    : "Tuliskan catatan atau masukan penilaian penelitian di sini...";
  const isDone = item.status === "Sudah Dinilai";

  const proposalFileObj = item.fileName
    ? {
        name: item.fileName,
        size: item.fileSize,
        uploadedAt: item.proposalMeta?.uploadedAt || null,
        userUploaded: Boolean(item.proposalMeta?.userUploaded),
      }
    : null;

  const progressFileObj =
    state.demoMissingReports && !item.progressReport?.userUploaded
      ? null
      : item.progressReport;

  const finalFileObj =
    state.demoMissingReports && !item.finalReport?.userUploaded
      ? null
      : item.finalReport;

  const reportsSectionHtml = isProposal
    ? `
      <div class="field-label">FILE PROPOSAL</div>
      ${renderFileCard(proposalFileObj, "File proposal belum diunggah", "proposal")}
    `
    : `
      <div class="report-grid">
        <div>
          <div class="field-label">LAPORAN KEMAJUAN</div>
          ${renderFileCard(progressFileObj, "Laporan belum diunggah", "progressReport")}
        </div>
        <div>
          <div class="field-label">LAPORAN AKHIR</div>
          ${renderFileCard(finalFileObj, "Laporan belum diunggah", "finalReport")}
        </div>
      </div>
    `;

  const criteriaHtml = criteria
    .map(
      (label, idx) => `
      <div class="criterion">
        <span class="criterion__label">${escapeHtml(label)}</span>
        <div class="scale-group" role="radiogroup" aria-label="${escapeHtml(label)}">
          ${[1, 2, 3, 4, 5]
            .map(
              (val) => `
              <label class="scale-option">
                <input
                  type="radio"
                  name="criterion-${idx}"
                  value="${val}"
                  ${state.draftScores[idx] === val ? "checked" : ""}
                  data-criterion="${idx}"
                />
                <span class="scale-option__circle" aria-hidden="true"></span>
                <span class="scale-option__num">${val}</span>
              </label>
            `
            )
            .join("")}
        </div>
      </div>
    `
    )
    .join("");

  container.innerHTML = `
    <div class="page-header page-header--detail">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <button type="button" class="breadcrumb__link" id="breadcrumbBack">${isProposal ? "Daftar Proposal" : "Daftar Penelitian"}</button>
        <span aria-hidden="true">&rsaquo;</span>
        <span class="breadcrumb__current">${isProposal ? "Detail Proposal" : "Detail Penelitian"}</span>
      </nav>
      <div class="page-title-row">
        <button type="button" class="back-btn" id="backToListBtn" aria-label="Kembali ke daftar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
          </svg>
        </button>
        <h1 class="page-title" style="font-size: 28px;">${isProposal ? "Detail & Penilaian Proposal" : "Detail & Penilaian Penelitian"}</h1>
      </div>
    </div>

    <div class="detail-grid">
      <!-- Left Information Column -->
      <div class="detail-col">
        <section class="card">
          <div class="card__section-label">${isProposal ? "INFORMASI UTAMA" : "INFORMASI UTAMA & LAPORAN"}</div>
          <div class="field-label">JUDUL PENELITIAN</div>
          <h2 class="${!isProposal && state.demoMissingReports ? "detail-title detail-title--boxed" : "detail-title"}">${escapeHtml(item.fullTitle)}</h2>
          ${reportsSectionHtml}
        </section>

        <section class="card">
          <div class="card__section-label">PENDANAAN &amp; LUARAN</div>
          <div class="funding-grid">
            <div class="sub-card">
              <div class="funding-head">
                <span class="field-label" style="margin: 0;">RINCIAN DANA</span>
                <span class="chip-outline">HR ${item.hrPct}% dari maks. 30%</span>
              </div>
              <div class="funding-bar" aria-label="Persentase Honorarium ${item.hrPct}%">
                <div class="funding-bar__fill" style="width: ${item.hrPct}%;"></div>
              </div>
              <div class="funding-bar__labels">
                <span>HR (${item.hrPct}%)</span>
                <span>Non-HR (${item.nonHrPct}%)</span>
              </div>
              <div class="funding-row">
                <span class="funding-row__label">Honorarium (HR)</span>
                <span class="funding-row__val">${formatRupiah(item.hrAmount)} <span class="funding-row__pct">&middot; ${item.hrPct}%</span></span>
              </div>
              <div class="funding-row">
                <span class="funding-row__label">Non-HR</span>
                <span class="funding-row__val">${formatRupiah(item.nonHrAmount)} <span class="funding-row__pct">&middot; ${item.nonHrPct}%</span></span>
              </div>
              <div class="funding-total">
                <span class="funding-total__label">Total Usulan</span>
                <span class="funding-total__val">${formatRupiah(item.totalAmount)}</span>
              </div>
            </div>

            <div class="sub-card">
              <div class="field-label" style="margin-bottom: 4px;">USULAN LUARAN</div>
              <ul class="output-list">
                <li class="output-list__item">
                  <span class="output-dot" aria-hidden="true"></span>
                  <span>${escapeHtml(item.output)}</span>
                </li>
                <li class="output-list__item">
                  <span class="output-dot output-dot--muted" aria-hidden="true"></span>
                  <span>Target selesai: ${escapeHtml(item.targetDate)}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card__section-label">PROFIL &amp; INFORMASI UMUM</div>
          <div class="info-pair">
            <div>
              <div class="field-label">SKEMA</div>
              <div class="info-box">${escapeHtml(item.scheme)}</div>
            </div>
            <div>
              <div class="field-label">BIDANG PENELITIAN</div>
              <div class="info-box">${escapeHtml(item.field)}</div>
            </div>
          </div>

          <div class="field-label">TIM PENELITI</div>
          <div class="team-list">
            ${item.team
              .map(
                (member) => `
                <div class="team-member">
                  <div class="team-member__left">
                    <div class="team-member__avatar" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                      </svg>
                    </div>
                    <div>
                      <div class="team-member__name">${escapeHtml(member.name)}</div>
                      <div class="team-member__nidn">NIDN ${escapeHtml(member.nidn)}</div>
                    </div>
                  </div>
                  <span class="chip-outline">${escapeHtml(member.role)}</span>
                </div>
              `
              )
              .join("")}
          </div>

          <div class="field-label">DESKRIPSI SINGKAT</div>
          <div class="desc-box">${escapeHtml(item.description)}</div>
        </section>
      </div>

      <!-- Right Sticky Penilaian Card -->
      <aside class="card card--sticky" aria-label="Formulir Penilaian">
        <h2 class="rating-card__title">Penilaian</h2>

        ${
          isDone
            ? `<div class="readonly-banner">Penilaian sudah dikirim${
                item.review?.submittedAt ? ` pada ${escapeHtml(item.review.submittedAt)}` : ""
              }. Anda tetap dapat memperbarui penilaian bila diperlukan.</div>`
            : ""
        }

        <div class="rating-legend-head">
          <span class="field-label" style="margin: 0;">POIN PENILAIAN</span>
          <span class="rating-legend-scale">(Skala 1 – 5)</span>
        </div>
        <div class="rating-legend" aria-label="Keterangan skala penilaian">
          <div><strong>1:</strong><br />Sangat Kurang</div>
          <div><strong>2:</strong><br />Kurang</div>
          <div><strong>3:</strong><br />Cukup</div>
          <div><strong>4:</strong> Baik</div>
          <div><strong>5:</strong><br />Sangat Baik</div>
        </div>

        <form id="reviewForm" novalidate>
          ${criteriaHtml}

          <div class="score-summary">
            <span>Rata-rata Skor</span>
            <strong id="avgScoreValue">${getCriteriaAverage() ? `${getCriteriaAverage()} / 5.00` : "–"}</strong>
          </div>

          <div class="notes-field">
            <label class="field-label" for="reviewNotes">${noteLabel}</label>
            <textarea
              id="reviewNotes"
              class="notes-textarea"
              maxlength="500"
              placeholder="${notePlaceholder}"
            >${escapeHtml(state.draftNote)}</textarea>
            <div class="notes-meta">
              <span class="notes-hint" id="formHint"></span>
              <span id="charCount">${state.draftNote.length} / 500</span>
            </div>
          </div>

          <button type="submit" class="btn btn--primary btn--full" id="submitReviewBtn" ${isFormComplete() ? "" : "disabled"}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
            <span>Kirim Penilaian</span>
          </button>
        </form>
      </aside>
    </div>
  `;

  updateFormControlsUI();

  // Events
  document.getElementById("breadcrumbBack").addEventListener("click", () => navigateToList(state.route));
  document.getElementById("backToListBtn").addEventListener("click", () => navigateToList(state.route));

  container.querySelectorAll("[data-download]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fileName = btn.getAttribute("data-download");
      const slot = btn.getAttribute("data-download-slot");
      const blobUrl = uploadedFileBlobs.get(getUploadKey(state.route, item.id, slot));
      if (blobUrl) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast({
          badge: "INFO SISTEM",
          messageHtml: `Mengunduh file <strong>${escapeHtml(fileName)}</strong>.`,
          variant: "info",
          duration: 3000,
        });
      } else {
        showToast({
          badge: "INFO SISTEM",
          messageHtml: `Simulasi unduhan file <strong>${escapeHtml(fileName)}</strong> berhasil dimulai.`,
          variant: "info",
          duration: 3500,
        });
      }
    });
  });

  container.querySelectorAll("[data-trigger-upload]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slot = btn.getAttribute("data-trigger-upload");
      const input = document.getElementById(`uploadInput-${slot}`);
      if (input) input.click();
    });
  });

  container.querySelectorAll("[data-upload-slot]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const slot = input.getAttribute("data-upload-slot");
      const file = e.target.files?.[0];
      if (file) handleFileUpload(item, slot, file);
      input.value = "";
    });
  });

  container.querySelectorAll("[data-remove-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slot = btn.getAttribute("data-remove-slot");
      handleFileRemove(item, slot);
    });
  });

  container.querySelectorAll("[data-criterion]").forEach((radio) => {
    radio.addEventListener("change", (e) => {
      const idx = Number(e.target.getAttribute("data-criterion"));
      state.draftScores[idx] = Number(e.target.value);
      updateFormControlsUI();
    });
  });

  document.getElementById("reviewNotes").addEventListener("input", (e) => {
    state.draftNote = e.target.value;
    updateFormControlsUI();
  });

  document.getElementById("reviewForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (isFormComplete()) openConfirmModal();
  });
}

/* ==========================================================================
   Main Render Dispatcher & Global Listeners
   ========================================================================== */
function render() {
  const main = document.getElementById("mainWorkspace");
  if (state.view === "detail") {
    renderDetailView(main);
  } else {
    renderListView(main);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Sidebar navigation
  document.getElementById("navProposal").addEventListener("click", () => navigateToList("proposal"));
  document.getElementById("navPenelitian").addEventListener("click", () => navigateToList("penelitian"));
  document.getElementById("brandHome").addEventListener("click", (e) => {
    e.preventDefault();
    navigateToList("proposal");
  });

  // Mobile sidebar drawer
  document.getElementById("sidebarToggle").addEventListener("click", () => {
    const sb = document.getElementById("sidebar");
    const bd = document.getElementById("sidebarBackdrop");
    const open = sb.classList.toggle("is-open");
    bd.hidden = !open;
  });
  document.getElementById("sidebarBackdrop").addEventListener("click", closeMobileSidebar);

  // Close filter popover when clicking outside
  document.addEventListener("click", () => {
    if (state.filterPopoverOpen) {
      state.filterPopoverOpen = false;
      const pop = document.getElementById("filterPopover");
      if (pop) pop.hidden = true;
    }
  });

  // Modal controls
  document.getElementById("confirmModalClose").addEventListener("click", closeConfirmModal);
  document.getElementById("confirmCancelBtn").addEventListener("click", closeConfirmModal);
  document.getElementById("confirmSubmitBtn").addEventListener("click", submitConfirmedReview);
  document.getElementById("confirmModal").addEventListener("click", (e) => {
    if (e.target.id === "confirmModal") closeConfirmModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.getElementById("confirmModal").hidden) {
      closeConfirmModal();
    }
  });

  updateSidebarActive();
  render();
});
