/**
 * Brian Joseph Njoroge — Capstone Portfolio Hub Controller (js/app.js)
 * Handles JSON/offline data loading, localStorage auto-save, Dual Mode switching,
 * dynamic rendering, YouTube embed parsing, and the 20-minute teleprompter.
 */

const STORAGE_KEY = 'bjn_capstone_portfolio_v1';
const TARGET_SECONDS = 20 * 60; // 20 minutes

// Application State
let portfolioData = null;
let currentResumeLang = 'en';
let currentVideoKey = 'video1';
let currentAbstractLang = 'en';
let isExaminerMode = false;

// Teleprompter State
let timerInterval = null;
let elapsedSeconds = 0;
let readerFontSize = 1.08;

// Final safety fallback if neither JSON nor portfolio-data.js is reachable
const MINIMAL_FALLBACK = {
  profile: {
    name: 'Brian Joseph Njoroge',
    subtitle: 'BBIT Finalist — Data file not loaded',
    bio: 'Click "Reset Defaults" or "Import JSON" and select data/portfolio-data.json.',
    program: 'Bachelor of Business Information Technology (BBIT)',
    university: '[Your University]',
    regNumber: '[Reg Number]',
    graduation: 'June / July 2027'
  },
  checklist: [],
  resumes: {
    en: { label: 'English Version', pdfUrl: '', content: '' },
    sw: { label: 'Kiswahili Version', pdfUrl: '', content: '' },
    ki: { label: 'Gĩkũyũ Version', pdfUrl: '', content: '' }
  },
  essay: { title: 'Autobiographical Essay', pageCount: 25, pdfUrl: '', chapters: [] },
  presentations: [],
  videos: {
    video1: { title: 'Video 1: Safe Beacon', youtubeUrl: '', abstracts: { en: '', sw: '', ki: '' }, script: '' },
    video2: { title: 'Video 2: Ũrũmwe & Gender', youtubeUrl: '', abstracts: { en: '', sw: '', ki: '' }, script: '' },
    video3: { title: 'Video 3: ElimuBora', youtubeUrl: '', abstracts: { en: '', sw: '', ki: '' }, script: '' }
  },
  photoEssay: { theme: 'The Last Mile of Connectivity', photos: [] },
  onlineAccounts: []
};

/* ==========================================================================
   INITIALIZATION & DATA LOADING
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
  portfolioData = await loadInitialData();
  bindGlobalEvents();
  renderAll();
});

async function loadInitialData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      // If an earlier broken fallback was cached with an empty checklist, reload fresh data
      if (parsed && Array.isArray(parsed.checklist) && parsed.checklist.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.warn('Corrupt localStorage data, loading fresh defaults.', err);
    }
  }
  return await fetchDefaultJson();
}

async function fetchDefaultJson() {
  // 1. Over http:// or https:// (Live Server, node server.js, GitHub Pages), load JSON
  if (window.location.protocol.startsWith('http')) {
    try {
      const res = await fetch('./data/portfolio-data.json');
      if (res.ok) return await res.json();
    } catch (err) {
      console.warn('JSON fetch failed, falling back to portfolio-data.js:', err);
    }
  }

  // 2. When opened offline via file://, use window.DEFAULT_PORTFOLIO_DATA
  if (window.DEFAULT_PORTFOLIO_DATA) {
    return JSON.parse(JSON.stringify(window.DEFAULT_PORTFOLIO_DATA));
  }

  // 3. Final safety net
  return JSON.parse(JSON.stringify(MINIMAL_FALLBACK));
}

function persistData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(portfolioData));
  const indicator = document.getElementById('saveIndicator');
  indicator.textContent = 'Saving...';
  clearTimeout(window._saveTimer);
  window._saveTimer = setTimeout(() => {
    indicator.textContent = 'Saved ✓';
  }, 400);
  updateReadinessProgress();
}

/* ==========================================================================
   GLOBAL EVENT BINDING
   ========================================================================== */
function bindGlobalEvents() {
  // Sidebar Section Navigation
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.view-section').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`section-${btn.dataset.section}`).classList.add('active');
    });
  });

  // Dual Mode Switcher (Workspace vs Examiner View)
  const modeBtn = document.getElementById('modeToggleBtn');
  modeBtn.addEventListener('click', () => {
    isExaminerMode = !isExaminerMode;
    document.body.classList.toggle('mode-examiner', isExaminerMode);
    document.body.classList.toggle('mode-workspace', !isExaminerMode);
    modeBtn.textContent = isExaminerMode ? 'Switch to Workspace Mode' : 'Switch to Examiner View';
    renderAll();
  });

  // Profile Inputs
  document.querySelectorAll('[data-profile]').forEach((input) => {
    input.addEventListener('input', (e) => {
      portfolioData.profile[e.target.dataset.profile] = e.target.value;
      persistData();
    });
  });

  // Resume Language Tabs & Editors
  document.querySelectorAll('#resumeLangTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentResumeLang = btn.dataset.lang;
      document.querySelectorAll('#resumeLangTabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderResumeSection();
    });
  });

  document.getElementById('resumeEditor').addEventListener('input', (e) => {
    portfolioData.resumes[currentResumeLang].content = e.target.value;
    document.getElementById('resumePreview').textContent = e.target.value;
    persistData();
  });

  document.getElementById('resumePdfInput').addEventListener('input', (e) => {
    portfolioData.resumes[currentResumeLang].pdfUrl = e.target.value;
    document.getElementById('resumePdfLink').href = e.target.value || '#';
    persistData();
  });

  document.getElementById('printResumeBtn').addEventListener('click', () => window.print());

  // Essay Inputs
  document.getElementById('essayTitleInput').addEventListener('input', (e) => {
    portfolioData.essay.title = e.target.value;
    persistData();
  });

  document.getElementById('essayPagesInput').addEventListener('input', (e) => {
    portfolioData.essay.pageCount = Number(e.target.value) || 0;
    updateEssayBadge();
    persistData();
  });

  document.getElementById('essayPdfInput').addEventListener('input', (e) => {
    portfolioData.essay.pdfUrl = e.target.value;
    document.getElementById('essayPdfLink').href = e.target.value || '#';
    persistData();
  });

  // Video Tabs & Controls
  document.querySelectorAll('#videoSelectorTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentVideoKey = btn.dataset.video;
      document.querySelectorAll('#videoSelectorTabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      resetTimer();
      renderVideoSection();
    });
  });

  document.querySelectorAll('#abstractLangTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentAbstractLang = btn.dataset.ablang;
      document.querySelectorAll('#abstractLangTabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderAbstractBox();
    });
  });

  document.getElementById('videoUrlInput').addEventListener('input', (e) => {
    portfolioData.videos[currentVideoKey].youtubeUrl = e.target.value.trim();
    renderVideoEmbed();
    persistData();
  });

  document.getElementById('abstractEditor').addEventListener('input', (e) => {
    portfolioData.videos[currentVideoKey].abstracts[currentAbstractLang] = e.target.value;
    document.getElementById('abstractPreview').textContent = e.target.value;
    persistData();
  });

  document.getElementById('scriptEditor').addEventListener('input', (e) => {
    portfolioData.videos[currentVideoKey].script = e.target.value;
    document.getElementById('scriptReader').textContent = e.target.value;
    persistData();
  });

  // Teleprompter Timer & Font Size
  document.getElementById('timerStartBtn').addEventListener('click', toggleTimer);
  document.getElementById('timerResetBtn').addEventListener('click', resetTimer);
  document.getElementById('fontUpBtn').addEventListener('click', () => adjustReaderFont(0.1));
  document.getElementById('fontDownBtn').addEventListener('click', () => adjustReaderFont(-0.1));

  // Photo Essay Upload Form
  document.getElementById('addPhotoForm').addEventListener('submit', handleAddPhoto);

  // JSON Export / Import / Reset
  document.getElementById('exportJsonBtn').addEventListener('click', exportPortfolioJson);
  document.getElementById('importJsonInput').addEventListener('change', importPortfolioJson);
  document.getElementById('resetDataBtn').addEventListener('click', async () => {
    if (!confirm('Reset portfolio to default data/portfolio-data.json? Unexported edits will be cleared.')) return;
    localStorage.removeItem(STORAGE_KEY);
    portfolioData = await fetchDefaultJson();
    renderAll();
  });
}

/* ==========================================================================
   RENDERING FUNCTIONS
   ========================================================================== */
function renderAll() {
  renderOverview();
  renderResumeSection();
  renderEssaySection();
  renderPresentationsSection();
  renderVideoSection();
  renderPhotoEssaySection();
  renderOnlineAccountsSection();
  updateReadinessProgress();
}

function renderOverview() {
  const { profile, checklist } = portfolioData;
  document.getElementById('heroName').textContent = profile.name;
  document.getElementById('heroSubtitle').textContent = profile.subtitle;
  document.getElementById('heroBio').textContent = profile.bio;

  document.querySelectorAll('[data-profile]').forEach((input) => {
    input.value = profile[input.dataset.profile] || '';
  });

  const grid = document.getElementById('checklistGrid');
  grid.innerHTML = '';

  checklist.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = `checklist-item ${item.done ? 'done' : ''}`;
    card.innerHTML = `
      <div>
        <h4>${item.code} ${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.desc)}</p>
      </div>
      <input type="checkbox" ${item.done ? 'checked' : ''} ${isExaminerMode ? 'disabled' : ''} aria-label="Mark ${item.title} complete" />
    `;
    card.querySelector('input').addEventListener('change', (e) => {
      portfolioData.checklist[index].done = e.target.checked;
      card.classList.toggle('done', e.target.checked);
      persistData();
    });
    grid.appendChild(card);
  });
}

function updateReadinessProgress() {
  const total = portfolioData.checklist.length || 1;
  const completed = portfolioData.checklist.filter((i) => i.done).length;
  const pct = Math.round((completed / total) * 100);
  document.getElementById('readinessPercent').textContent = `${pct}%`;
  document.getElementById('readinessBar').style.width = `${pct}%`;
}

function renderResumeSection() {
  const current = portfolioData.resumes[currentResumeLang];
  document.getElementById('resumeLangLabel').textContent = current.label;
  document.getElementById('resumeEditor').value = current.content;
  document.getElementById('resumePreview').textContent = current.content;
  document.getElementById('resumePdfInput').value = current.pdfUrl || '';
  document.getElementById('resumePdfLink').href = current.pdfUrl || '#';
}

function renderEssaySection() {
  const { essay } = portfolioData;
  document.getElementById('essayTitleInput').value = essay.title;
  document.getElementById('essayPagesInput').value = essay.pageCount;
  document.getElementById('essayPdfInput').value = essay.pdfUrl || '';
  document.getElementById('essayPdfLink').href = essay.pdfUrl || '#';
  updateEssayBadge();

  const list = document.getElementById('essayChaptersList');
  list.innerHTML = '';
  essay.chapters.forEach((ch, idx) => {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    row.innerHTML = `
      <span>${escapeHtml(ch.name)}</span>
      <input type="checkbox" ${ch.done ? 'checked' : ''} ${isExaminerMode ? 'disabled' : ''} />
    `;
    row.querySelector('input').addEventListener('change', (e) => {
      portfolioData.essay.chapters[idx].done = e.target.checked;
      persistData();
    });
    list.appendChild(row);
  });
}

function updateEssayBadge() {
  const pages = portfolioData.essay.pageCount;
  const badge = document.getElementById('pageComplianceBadge');
  if (pages >= 20 && pages <= 30) {
    badge.textContent = `✓ Compliant (${pages} / 20–30 pages)`;
    badge.className = 'compliance-badge compliance-ok';
  } else {
    badge.textContent = `⚠ Out of Range (${pages} pages — Must be 20–30)`;
    badge.className = 'compliance-badge compliance-warn';
  }
}

function renderPresentationsSection() {
  const grid = document.getElementById('decksGrid');
  grid.innerHTML = '';

  portfolioData.presentations.forEach((deck, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <span class="pill-teal">${escapeHtml(deck.code)}</span>
      <h3 class="mt-sm">${escapeHtml(deck.title)}</h3>
      <p class="muted-text mt-sm">${escapeHtml(deck.desc)}</p>
      <div class="workspace-only form-row mt-sm">
        <label>Slide Deck Link / Path</label>
        <input type="text" class="form-control deck-url" value="${escapeAttr(deck.url)}" />
      </div>
      <div class="mt-sm">
        <a href="${escapeAttr(deck.url || '#')}" target="_blank" rel="noopener" class="btn btn-navy btn-sm">Open Presentation</a>
      </div>
    `;
    const urlInput = card.querySelector('.deck-url');
    if (urlInput) {
      urlInput.addEventListener('input', (e) => {
        portfolioData.presentations[idx].url = e.target.value;
        card.querySelector('a').href = e.target.value || '#';
        persistData();
      });
    }
    grid.appendChild(card);
  });
}

function renderVideoSection() {
  const video = portfolioData.videos[currentVideoKey];
  document.getElementById('videoTitleDisplay').textContent = video.title;
  document.getElementById('videoUrlInput').value = video.youtubeUrl || '';
  document.getElementById('scriptEditor').value = video.script;
  document.getElementById('scriptReader').textContent = video.script;
  renderVideoEmbed();
  renderAbstractBox();
}

function renderAbstractBox() {
  const text = portfolioData.videos[currentVideoKey].abstracts[currentAbstractLang] || '';
  document.getElementById('abstractEditor').value = text;
  document.getElementById('abstractPreview').textContent = text;
}

function renderVideoEmbed() {
  const url = portfolioData.videos[currentVideoKey].youtubeUrl;
  const container = document.getElementById('videoEmbedContainer');
  const embedUrl = toYouTubeEmbedUrl(url);

  if (embedUrl) {
    container.innerHTML = `<iframe src="${escapeAttr(embedUrl)}" allowfullscreen title="Capstone Video Presentation"></iframe>`;
  } else {
    container.innerHTML = `
      <div>
        <p><strong>No Video Linked Yet</strong></p>
        <p style="font-size:0.82rem; margin-top:6px;">Record using the 20-minute teleprompter below, upload to YouTube, and paste the link in Workspace Mode.</p>
      </div>`;
  }
}

function renderPhotoEssaySection() {
  document.getElementById('photoEssayTheme').textContent = portfolioData.photoEssay.theme;
  const grid = document.getElementById('photoGalleryGrid');
  grid.innerHTML = '';

  portfolioData.photoEssay.photos.forEach((photo, idx) => {
    const card = document.createElement('article');
    card.className = 'photo-card';
    const imgSrc = photo.url || 'https://placehold.co/600x400/0F2537/C88A2E?text=Upload+Original+Photo';
    card.innerHTML = `
      <img src="${escapeAttr(imgSrc)}" alt="${escapeAttr(photo.title)}" />
      <div class="photo-card-body">
        <h4>${escapeHtml(photo.title)}</h4>
        <p>${escapeHtml(photo.caption)}</p>
        <button class="btn btn-outline btn-sm mt-sm workspace-only delete-photo-btn">Remove</button>
      </div>
    `;
    const delBtn = card.querySelector('.delete-photo-btn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        portfolioData.photoEssay.photos.splice(idx, 1);
        persistData();
        renderPhotoEssaySection();
      });
    }
    grid.appendChild(card);
  });
}

function renderOnlineAccountsSection() {
  const grid = document.getElementById('accountsGrid');
  grid.innerHTML = '';

  portfolioData.onlineAccounts.forEach((acc, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-toolbar">
        <strong>${escapeHtml(acc.platform)}</strong>
        <span class="pill-teal">${acc.active ? 'Verified Active' : 'Pending Setup'}</span>
      </div>
      <p class="muted-text">${escapeHtml(acc.purpose)}</p>
      <div class="workspace-only form-row mt-sm">
        <label>Profile Handle / URL</label>
        <input type="text" class="form-control acc-url" value="${escapeAttr(acc.url)}" />
      </div>
      <div class="workspace-only form-row">
        <label><input type="checkbox" class="acc-active" ${acc.active ? 'checked' : ''} /> Mark as professionally curated</label>
      </div>
      <a href="${escapeAttr(acc.url || '#')}" target="_blank" rel="noopener" class="btn btn-gold btn-sm mt-sm">Visit ${escapeHtml(acc.platform)}</a>
    `;

    card.querySelector('.acc-url')?.addEventListener('input', (e) => {
      portfolioData.onlineAccounts[idx].url = e.target.value;
      card.querySelector('a').href = e.target.value || '#';
      persistData();
    });

    card.querySelector('.acc-active')?.addEventListener('change', (e) => {
      portfolioData.onlineAccounts[idx].active = e.target.checked;
      persistData();
      renderOnlineAccountsSection();
    });

    grid.appendChild(card);
  });
}

/* ==========================================================================
   TELEPROMPTER, PHOTO UPLOAD & JSON BACKUP HELPERS
   ========================================================================== */
function toggleTimer() {
  const btn = document.getElementById('timerStartBtn');
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    btn.textContent = 'Resume';
    return;
  }
  btn.textContent = 'Pause';
  timerInterval = setInterval(() => {
    elapsedSeconds++;
    updateTimerDisplay();
  }, 1000);
}

function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  elapsedSeconds = 0;
  document.getElementById('timerStartBtn').textContent = 'Start';
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');
  document.getElementById('timerDisplay').textContent = `${mins}:${secs} / 20:00`;
  const pct = Math.min((elapsedSeconds / TARGET_SECONDS) * 100, 100);
  document.getElementById('timerProgressBar').style.width = `${pct}%`;
}

function adjustReaderFont(delta) {
  readerFontSize = Math.min(Math.max(readerFontSize + delta, 0.85), 1.8);
  document.getElementById('scriptReader').style.fontSize = `${readerFontSize}rem`;
}

function handleAddPhoto(e) {
  e.preventDefault();
  const title = document.getElementById('photoTitleInput').value.trim();
  const urlInput = document.getElementById('photoUrlInput').value.trim();
  const caption = document.getElementById('photoCaptionInput').value.trim();
  const file = document.getElementById('photoFileInput').files[0];

  const savePhoto = (finalUrl) => {
    portfolioData.photoEssay.photos.push({ id: `p_${Date.now()}`, title, url: finalUrl, caption });
    persistData();
    renderPhotoEssaySection();
    e.target.reset();
  };

  if (file) {
    const reader = new FileReader();
    reader.onload = () => savePhoto(reader.result);
    reader.readAsDataURL(file);
  } else {
    savePhoto(urlInput);
  }
}

function exportPortfolioJson() {
  const blob = new Blob([JSON.stringify(portfolioData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'portfolio-data.json';
  a.click();
  URL.revokeObjectURL(url);
}

function importPortfolioJson(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      portfolioData = JSON.parse(reader.result);
      persistData();
      renderAll();
    } catch {
      alert('Invalid JSON file. Please select a valid portfolio-data.json backup.');
    }
  };
  reader.readAsText(file);
}

function toYouTubeEmbedUrl(url) {
  if (!url) return '';
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : '';
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function escapeAttr(str = '') {
  return escapeHtml(str);
}