const THEME_KEY = "imagePromptGallery.theme";
const RECENT_IMAGES_DB = "imagePromptGallery.db";
const RECENT_IMAGES_STORE = "recentImages";
const state = {
  prompts: [],
  session: null,
  activeView: "all",
  selectedTarget: null,
  selectedPrompt: null,
  pendingForwardUrl: "",
  pendingForwardText: "",
  selectedForwardSelfImage: "",
  selectedForwardReferenceImages: [],
  imageDraft: "",
  recentImages: [],
  theme: localStorage.getItem(THEME_KEY) || "dark"
};

const els = {
  routeLabel: document.querySelector("#routeLabel"),
  pageTitle: document.querySelector("#pageTitle"),
  topActions: document.querySelector("#topActions"),
  userView: document.querySelector("#userView"),
  adminView: document.querySelector("#adminView"),
  promptGrid: document.querySelector("#promptGrid"),
  adminList: document.querySelector("#adminList"),
  searchInput: document.querySelector("#searchInput"),
  topicFilter: document.querySelector("#topicFilter"),
  sortFilter: document.querySelector("#sortFilter"),
  form: document.querySelector("#promptForm"),
  titleInput: document.querySelector("#titleInput"),
  topicInput: document.querySelector("#topicInput"),
  promptInput: document.querySelector("#promptInput"),
  requiresSelfImageInput: document.querySelector("#requiresSelfImageInput"),
  requiresClothImageInput: document.querySelector("#requiresClothImageInput"),
  referenceTools: document.querySelector("#referenceTools"),
  referenceImageCountInput: document.querySelector("#referenceImageCountInput"),
  referenceTitlesEditor: document.querySelector("#referenceTitlesEditor"),
  imageInput: document.querySelector("#imageInput"),
  uploadHint: document.querySelector("#uploadHint"),
  previewImage: document.querySelector("#previewImage"),
  forwardDialog: document.querySelector("#forwardDialog"),
  forwardText: document.querySelector("#forwardText"),
  forwardImageBox: document.querySelector("#forwardImageBox"),
  forwardSelfImageBox: document.querySelector("#forwardSelfImageBox"),
  forwardSelfImageTitle: document.querySelector("#forwardSelfImageTitle"),
  forwardSelfImageInput: document.querySelector("#forwardSelfImageInput"),
  forwardSelfImageName: document.querySelector("#forwardSelfImageName"),
  forwardSelfImagePreview: document.querySelector("#forwardSelfImagePreview"),
  forwardSelfPreviewImage: document.querySelector("#forwardSelfPreviewImage"),
  recentSelfImages: document.querySelector("#recentSelfImages"),
  forwardReferenceImages: document.querySelector("#forwardReferenceImages"),
  confirmForward: document.querySelector("#confirmForward"),
  adminLoginDialog: document.querySelector("#adminLoginDialog"),
  adminLoginForm: document.querySelector("#adminLoginForm"),
  adminUsername: document.querySelector("#adminUsername"),
  adminPassword: document.querySelector("#adminPassword"),
  loginError: document.querySelector("#loginError"),
  userLoginDialog: document.querySelector("#userLoginDialog"),
  userLoginForm: document.querySelector("#userLoginForm"),
  userEmail: document.querySelector("#userEmail"),
  usernameField: document.querySelector("#usernameField"),
  userUsername: document.querySelector("#userUsername"),
  userPassword: document.querySelector("#userPassword"),
  userAuthMode: document.querySelector("#userAuthMode"),
  userLoginTitle: document.querySelector("#userLoginTitle"),
  userLoginCopy: document.querySelector("#userLoginCopy"),
  userLoginSubmit: document.querySelector("#userLoginSubmit"),
  userLoginSwitch: document.querySelector("#userLoginSwitch"),
  userLoginError: document.querySelector("#userLoginError"),
  pasteHelpDialog: document.querySelector("#pasteHelpDialog"),
  pasteHelpTitle: document.querySelector("#pasteHelpTitle"),
  pasteHelpText: document.querySelector("#pasteHelpText"),
  promptCopyBox: document.querySelector("#promptCopyBox"),
  promptCopyText: document.querySelector("#promptCopyText"),
  copySelfImageAgain: document.querySelector("#copySelfImageAgain"),
  copyReferenceImageButtons: document.querySelector("#copyReferenceImageButtons"),
  copyPromptAgain: document.querySelector("#copyPromptAgain"),
  openAiAfterHelp: document.querySelector("#openAiAfterHelp"),
  toast: document.querySelector("#toast"),
  savedNav: document.querySelector("#savedNav")
};

function currentRoute() {
  return location.pathname.toLowerCase().includes("admin") ? "admin" : "user";
}

function recentImagesOwner() {
  return state.session?.role === "user" ? state.session.email : "";
}

function openRecentImagesDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(RECENT_IMAGES_DB, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RECENT_IMAGES_STORE)) {
        const store = db.createObjectStore(RECENT_IMAGES_STORE, { keyPath: "id", autoIncrement: true });
        store.createIndex("owner", "owner", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Could not open recent image storage."));
  });
}

function waitForTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Storage transaction failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Storage transaction aborted."));
  });
}

async function loadRecentImages() {
  const owner = recentImagesOwner();
  if (!owner) return [];

  const db = await openRecentImagesDb();
  try {
    const transaction = db.transaction(RECENT_IMAGES_STORE, "readonly");
    const store = transaction.objectStore(RECENT_IMAGES_STORE).index("owner");
    const rows = await new Promise((resolve, reject) => {
      const request = store.getAll(owner);
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(new Error("Could not load recent images."));
    });
    return rows
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((row) => row.image)
      .slice(0, 3);
  } finally {
    db.close();
  }
}

async function persistRecentImages() {
  const owner = recentImagesOwner();
  if (!owner) return;

  const db = await openRecentImagesDb();
  try {
    const transaction = db.transaction(RECENT_IMAGES_STORE, "readwrite");
    const store = transaction.objectStore(RECENT_IMAGES_STORE);
    const index = store.index("owner");
    const range = IDBKeyRange.only(owner);

    await new Promise((resolve, reject) => {
      const request = index.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        cursor.delete();
        cursor.continue();
      };
      request.onerror = () => reject(new Error("Could not clear previous recent images."));
    });

    state.recentImages.slice(0, 3).forEach((image, indexPosition) => {
      store.add({
        owner,
        image,
        updatedAt: Date.now() - indexPosition
      });
    });

    await waitForTransaction(transaction);
  } finally {
    db.close();
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  localStorage.setItem(THEME_KEY, state.theme);
}

function themeButtonMarkup() {
  return `<button class="theme-toggle" id="themeToggle" type="button" aria-label="Toggle theme">${state.theme === "dark" ? "Light" : "Dark"}</button>`;
}

function sessionLabel() {
  if (!state.session) return "";
  const username = state.session.username || "User";
  return `<span class="session-pill">${escapeHtml(username)}</span>`;
}

function promptNeedsSelfImage(prompt) {
  return Boolean(prompt?.requiresSelfImage);
}

function referenceImageTitles(prompt) {
  const titles = Array.isArray(prompt?.referenceImageTitles) ? prompt.referenceImageTitles : [];
  const fallbackCount = Math.max(Number(prompt?.referenceImageCount || 0), prompt?.requiresClothImage ? 1 : 0);
  const normalized = titles
    .map((title) => String(title || "").trim())
    .filter(Boolean)
    .slice(0, 6);

  if (normalized.length >= fallbackCount) {
    return normalized.slice(0, fallbackCount);
  }

  return Array.from({ length: fallbackCount }, (_, index) => normalized[index] || (fallbackCount === 1 ? "Reference image" : `Reference image ${index + 1}`));
}

function referenceImageCount(prompt) {
  return referenceImageTitles(prompt).length;
}

function promptNeedsClothImage(prompt) {
  return referenceImageCount(prompt) > 0 || Boolean(prompt?.requiresClothImage);
}

function promptNeedsAnyImage(prompt) {
  return promptNeedsSelfImage(prompt) || promptNeedsClothImage(prompt);
}

function imageSlots(prompt) {
  const slots = [];
  if (promptNeedsSelfImage(prompt)) {
    slots.push({ key: "self", title: "User's own photo" });
  }
  referenceImageTitles(prompt).forEach((title, index) => slots.push({ key: `reference-${index}`, title, index }));
  return slots;
}

function buildForwardPrompt(prompt) {
  const slots = imageSlots(prompt);
  if (!slots.length || slots.length === 1) return prompt.prompt;

  const slotLines = slots.map((slot, index) => `Image ${index + 1} is ${slot.title}.`);
  return `${slotLines.join("\n")}\n\n${prompt.prompt}`;
}

function syncAdminImageFields() {
  els.referenceTools.hidden = !els.requiresClothImageInput.checked;
  els.referenceImageCountInput.disabled = !els.requiresClothImageInput.checked;

  if (!els.requiresClothImageInput.checked) {
    els.referenceTitlesEditor.innerHTML = "";
    els.referenceImageCountInput.value = "1";
    return;
  }

  const count = Math.min(6, Math.max(1, Number(els.referenceImageCountInput.value || 1)));
  const existingValues = Array.from(els.referenceTitlesEditor.querySelectorAll("input[data-reference-title-input]")).map((input) => input.value.trim());
  els.referenceImageCountInput.value = String(count);
  els.referenceTitlesEditor.innerHTML = Array.from({ length: count }, (_, index) => `
    <label class="login-field inline-field">
      <span>Reference image ${index + 1} title</span>
      <input
        type="text"
        maxlength="40"
        data-reference-title-input="${index}"
        placeholder="Reference image ${index + 1}"
        value="${escapeHtml(existingValues[index] || (count === 1 ? "Reference image" : `Reference image ${index + 1}`))}"
      />
    </label>
  `).join("");
}

function missingImageMessage(slots) {
  const missingIndex = slots.findIndex((slot) => slot.key === "self" ? !state.selectedForwardSelfImage : !state.selectedForwardReferenceImages[slot.index]);
  if (missingIndex === -1) return "";

  const title = slots[missingIndex].title;
  if (slots.length === 1) {
    return `Please add image: ${title}.`;
  }
  return `Please add ${missingIndex === 0 ? "first" : "second"} image: ${title}.`;
}

function logoutMarkup() {
  return state.session ? '<button class="theme-toggle" id="logoutButton" type="button">Logout</button>' : "";
}

function bindTopActions() {
  const themeButton = document.querySelector("#themeToggle");
  if (themeButton) {
    themeButton.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      renderRoute();
    });
  }

  const logoutButton = document.querySelector("#logoutButton");
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      await api("/api/logout", { method: "POST" });
      state.session = null;
      state.prompts = [];
      state.recentImages = [];
      renderRoute();
    });
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function loadSession() {
  const data = await api("/api/me");
  state.session = data.session;
  state.recentImages = await loadRecentImages();
}

async function loadPrompts() {
  const data = await api("/api/prompts");
  state.prompts = data.prompts || [];
}

async function renderRoute() {
  const route = currentRoute();
  document.querySelectorAll(".rail-link[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route);
  });

  if (route === "admin" && state.session?.role !== "admin") {
    els.userView.hidden = true;
    els.adminView.hidden = true;
    els.routeLabel.textContent = "Restricted";
    els.pageTitle.textContent = "Admin Access";
    els.topActions.innerHTML = `${themeButtonMarkup()}<a class="cancel-link" href="/user">User Page</a>`;
    showAdminLogin();
    bindTopActions();
    return;
  }

  if (route === "user" && state.session?.role !== "user") {
    els.userView.hidden = true;
    els.adminView.hidden = true;
    els.routeLabel.textContent = "Welcome";
    els.pageTitle.textContent = "Login to Browse Prompts";
    els.topActions.innerHTML = themeButtonMarkup();
    showUserLogin("login");
    bindTopActions();
    return;
  }

  closeLoginDialogs();
  await loadPrompts();

  els.userView.hidden = route !== "user";
  els.adminView.hidden = route !== "admin";
  els.routeLabel.textContent = route === "admin" ? "Admin Studio" : state.activeView === "saved" ? "Saved Library" : "Prompt Library";
  els.pageTitle.textContent = route === "admin" ? "Add New Prompt" : state.activeView === "saved" ? "Saved Prompts" : "Discover Image Prompts";
  els.topActions.innerHTML = route === "admin"
    ? `${themeButtonMarkup()}${sessionLabel()}${logoutMarkup()}<a class="primary top-link" href="/user">View User Page</a>`
    : `${themeButtonMarkup()}${sessionLabel()}${logoutMarkup()}`;

  bindTopActions();
  renderCards();
  renderAdminList();
}

function showAdminLogin() {
  if (els.userLoginDialog.open) els.userLoginDialog.close();
  if (!els.adminLoginDialog.open) els.adminLoginDialog.showModal();
}

function showUserLogin(mode) {
  if (els.adminLoginDialog.open) els.adminLoginDialog.close();
  els.userAuthMode.value = mode;
  const isRegister = mode === "register";
  els.usernameField.hidden = !isRegister;
  els.userUsername.required = isRegister;
  els.userLoginTitle.textContent = isRegister ? "Create Account" : "User Login";
  els.userLoginCopy.textContent = isRegister
    ? "Create an account with a unique username to save your favorite prompts."
    : "Login with your email and password to browse prompts.";
  els.userLoginSubmit.textContent = isRegister ? "Create Account" : "Login";
  els.userLoginSwitch.textContent = isRegister ? "Already have an account? Login" : "New user? Create account";
  els.userLoginError.hidden = true;
  if (!els.userLoginDialog.open) els.userLoginDialog.showModal();
}

function closeLoginDialogs() {
  if (els.adminLoginDialog.open) els.adminLoginDialog.close();
  if (els.userLoginDialog.open) els.userLoginDialog.close();
}

function filteredPrompts() {
  const query = els.searchInput.value.trim().toLowerCase();
  const topic = els.topicFilter.value;
  let prompts = state.prompts.filter((prompt) => {
    const matchesSaved = state.activeView !== "saved" || prompt.saved;
    const matchesTopic = topic === "all" || prompt.topic === topic;
    const matchesQuery = !query || `${prompt.title} ${prompt.prompt} ${prompt.author}`.toLowerCase().includes(query);
    return matchesSaved && matchesTopic && matchesQuery;
  });

  if (els.sortFilter.value === "title") {
    prompts.sort((a, b) => a.title.localeCompare(b.title));
  } else if (els.sortFilter.value === "saved") {
    prompts.sort((a, b) => Number(b.saved) - Number(a.saved));
  }

  return prompts;
}

function renderCards() {
  const prompts = filteredPrompts();
  const emptyText = state.activeView === "saved" ? "No saved prompts yet." : "No prompts found.";
  els.savedNav.classList.toggle("active", state.activeView === "saved");
  els.promptGrid.innerHTML = prompts.map((prompt) => `
    <article class="card">
      <div class="thumb">
        ${prompt.image ? `<img src="${prompt.image}" alt="${escapeHtml(prompt.title)} preview" />` : '<div class="placeholder">Prompt</div>'}
        <span class="badge">Prompt</span>
        ${promptNeedsAnyImage(prompt) ? `<span class="image-required">${imageSlots(prompt).length} image${imageSlots(prompt).length > 1 ? "s" : ""}</span>` : ""}
      </div>
      <h3 title="${escapeHtml(prompt.title)}">${escapeHtml(prompt.title)}</h3>
      <div class="meta">
        <span class="author"><span class="avatar">${escapeHtml(prompt.author[0] || "A")}</span>${escapeHtml(prompt.author)}</span>
        <span class="card-actions">
          <button class="tiny ${prompt.saved ? "saved" : ""}" type="button" data-action="save" data-id="${prompt.id}" title="Save">${prompt.saved ? "Saved" : "Save"}</button>
          <button class="tiny" type="button" data-action="gpt" data-id="${prompt.id}" title="Forward to ChatGPT">GPT</button>
        </span>
      </div>
    </article>
  `).join("") || `<p class="empty">${emptyText}</p>`;
}

function renderAdminList() {
  els.adminList.innerHTML = state.prompts.map((prompt) => `
    <article class="admin-item">
      ${prompt.image ? `<img src="${prompt.image}" alt="" />` : '<div class="admin-mini-placeholder">Prompt</div>'}
      <div>
        <h3>${escapeHtml(prompt.title)}</h3>
        <p>${escapeHtml(prompt.prompt.slice(0, 130))}${prompt.prompt.length > 130 ? "..." : ""}</p>
        <p class="admin-flag">${imageRequirementLabel(prompt)}</p>
      </div>
      <button class="tiny" type="button" data-action="delete" data-id="${prompt.id}" title="Delete">Delete</button>
    </article>
  `).join("");
}

function imageRequirementLabel(prompt) {
  const parts = [];
  if (promptNeedsSelfImage(prompt)) parts.push("user's own photo");
  const referenceTitles = referenceImageTitles(prompt);
  if (referenceTitles.length) {
    parts.push(`${referenceTitles.length} reference image${referenceTitles.length > 1 ? "s" : ""}: ${referenceTitles.join(", ")}`);
  }
  if (!parts.length) {
    return "No extra user images required";
  }
  return `Needs ${parts.join(" and ")}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(new Error("Could not read image.")));
    reader.readAsDataURL(file);
  });
}

async function copyText(text) {
  await navigator.clipboard?.writeText(text);
}

function openBlankTab() {
  const popup = window.open("", "_blank");
  if (popup) {
    try {
      popup.opener = null;
    } catch {
      // Ignore cross-window restrictions; the navigation fallback below still works.
    }
  }
  return popup;
}

function navigatePopup(popup, url) {
  if (popup && !popup.closed) {
    popup.location.href = url;
    return true;
  }

  window.open(url, "_blank", "noopener,noreferrer");
  return false;
}

async function copyImageDataUrl(dataUrl) {
  if (!(navigator.clipboard?.write && window.ClipboardItem)) {
    throw new Error("This browser cannot copy images to clipboard.");
  }

  const pngBlob = await dataUrlToPngBlob(dataUrl);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
}

function dataUrlToPngBlob(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not prepare image for clipboard."));
        return;
      }
      context.drawImage(image, 0, 0);
      canvas.toBlob((blob) => {
        blob ? resolve(blob) : reject(new Error("Could not convert image for clipboard."));
      }, "image/png");
    };
    image.onerror = () => reject(new Error("Could not load image for clipboard."));
    image.src = dataUrl;
  });
}

function rememberRecentImage(image) {
  if (!image) return;
  state.recentImages = [image, ...state.recentImages.filter((item) => item !== image)].slice(0, 3);
  persistRecentImages().catch((error) => {
    showToast(error.message);
  });
}

function renderRecentImages(slot) {
  const container = slot === "self"
    ? els.recentSelfImages
    : els.forwardReferenceImages.querySelector(`[data-reference-recent="${slot}"]`);
  const activeImage = slot === "self"
    ? state.selectedForwardSelfImage
    : state.selectedForwardReferenceImages[Number(String(slot).replace("reference-", ""))] || "";
  const needsImages = slot === "self"
    ? promptNeedsSelfImage(state.selectedPrompt)
    : referenceImageTitles(state.selectedPrompt).length > 0;
  if (!container) return;
  const shouldShow = needsImages && state.recentImages.length > 0;
  container.hidden = !shouldShow;
  if (!shouldShow) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = state.recentImages.map((image, index) => `
    <button class="recent-image ${activeImage === image ? "active" : ""}" type="button" data-image-slot="${slot}" data-image-index="${index}" title="Use recent image ${index + 1}">
      <img src="${image}" alt="Recent upload ${index + 1}" />
    </button>
  `).join("");
}

function renderForwardSelection(slot, label, image) {
  const nameEl = slot === "self"
    ? els.forwardSelfImageName
    : els.forwardReferenceImages.querySelector(`[data-reference-name="${slot}"]`);
  const previewEl = slot === "self"
    ? els.forwardSelfImagePreview
    : els.forwardReferenceImages.querySelector(`[data-reference-preview="${slot}"]`);
  const imageEl = slot === "self"
    ? els.forwardSelfPreviewImage
    : els.forwardReferenceImages.querySelector(`[data-reference-preview-image="${slot}"]`);
  if (!nameEl || !previewEl || !imageEl) return;
  nameEl.textContent = label;
  if (image) {
    imageEl.src = image;
    previewEl.hidden = false;
  } else {
    imageEl.removeAttribute("src");
    previewEl.hidden = true;
  }
}

function renderReferenceForwardInputs(prompt) {
  const titles = referenceImageTitles(prompt);
  els.forwardReferenceImages.hidden = titles.length === 0;
  if (!titles.length) {
    els.forwardReferenceImages.innerHTML = "";
    return;
  }

  els.forwardReferenceImages.innerHTML = titles.map((title, index) => `
    <label class="forward-upload">
      <span>Upload ${escapeHtml(title)}</span>
      <input type="file" accept="image/*" data-reference-input="${index}" />
      <small data-reference-name="reference-${index}">Choose ${escapeHtml(title)} to continue.</small>
      <div class="forward-image-preview" data-reference-preview="reference-${index}" hidden>
        <img data-reference-preview-image="reference-${index}" alt="${escapeHtml(title)} preview" />
      </div>
      <small>Choose a fresh image or reuse one of your recent images below.</small>
      <div class="recent-images" data-reference-recent="reference-${index}" hidden></div>
    </label>
  `).join("");

  titles.forEach((_, index) => renderRecentImages(`reference-${index}`));
}

function askForward(prompt, target) {
  state.selectedPrompt = prompt;
  state.selectedTarget = target;
  els.forwardSelfImageInput.value = "";
  state.selectedForwardSelfImage = "";
  state.selectedForwardReferenceImages = Array(referenceImageCount(prompt)).fill("");
  els.forwardSelfImageTitle.textContent = "Upload your own photo";
  renderForwardSelection("self", "Choose your own photo to continue.", "");
  els.forwardImageBox.hidden = !promptNeedsAnyImage(prompt);
  els.forwardSelfImageBox.hidden = !promptNeedsSelfImage(prompt);
  renderReferenceForwardInputs(prompt);
  els.confirmForward.disabled = Boolean(promptNeedsAnyImage(prompt));
  els.promptCopyBox.hidden = true;
  els.copySelfImageAgain.hidden = true;
  els.copyReferenceImageButtons.innerHTML = "";
  renderRecentImages("self");
  const slots = imageSlots(prompt);
  els.forwardText.textContent = promptNeedsAnyImage(prompt)
    ? `Admin marked "${prompt.title}" with ${slots.length} required image${slots.length > 1 ? "s" : ""}: ${slots.map((slot, index) => `Image ${index + 1} is ${slot.title}`).join(", ")}.`
    : `This will copy "${prompt.title}" and open ChatGPT. Continue?`;
  els.forwardDialog.showModal();
}

async function forwardSelected() {
  const prompt = state.selectedPrompt;
  if (!prompt) return;
  const slots = imageSlots(prompt);
  const missingMessage = missingImageMessage(slots);
  if (missingMessage) {
    showToast(missingMessage);
    return;
  }

  els.confirmForward.disabled = true;
  els.confirmForward.textContent = promptNeedsAnyImage(prompt) ? "Preparing..." : "Opening...";
  const popup = promptNeedsAnyImage(prompt) ? null : openBlankTab();

  state.pendingForwardText = buildForwardPrompt(prompt);
  state.pendingForwardUrl = `https://chatgpt.com/?q=${encodeURIComponent(state.pendingForwardText)}`;

  try {
    if (promptNeedsAnyImage(prompt)) {
      const firstImage = state.selectedForwardSelfImage || state.selectedForwardReferenceImages.find(Boolean);
      await copyImageDataUrl(firstImage);
      if (state.selectedForwardSelfImage) rememberRecentImage(state.selectedForwardSelfImage);
      state.selectedForwardReferenceImages.filter(Boolean).forEach(rememberRecentImage);
      els.forwardDialog.close();
      els.openAiAfterHelp.textContent = "Open ChatGPT";
      els.pasteHelpTitle.textContent = "Image copied";
      els.pasteHelpText.innerHTML = imageSlots(prompt).length > 1
        ? `Click <strong>Open ChatGPT</strong>. The prompt will open there. Press <strong>Ctrl+V</strong> to paste image 1, then use the copy buttons here for the remaining images.`
        : `Click <strong>Open ChatGPT</strong>. The prompt will open there. Press <strong>Ctrl+V</strong> to paste the image.`;
      els.promptCopyText.value = state.pendingForwardText;
      const multipleImages = imageSlots(prompt).length > 1;
      els.promptCopyBox.hidden = !multipleImages;
      els.copySelfImageAgain.hidden = !multipleImages || !state.selectedForwardSelfImage;
      els.copySelfImageAgain.textContent = "Copy user's own photo";
      els.copyReferenceImageButtons.innerHTML = multipleImages
        ? referenceImageTitles(prompt).map((title, index) => {
            const hidden = state.selectedForwardReferenceImages[index] ? "" : "hidden";
            return `<button class="theme-toggle" type="button" data-copy-reference-image="${index}" ${hidden}>Copy ${escapeHtml(title)}</button>`;
          }).join("")
        : "";
      els.pasteHelpDialog.showModal();
      showToast("Image copied. Follow the popup steps.");
    } else {
      await copyText(state.pendingForwardText);
      navigatePopup(popup, "https://chatgpt.com/");
      els.forwardDialog.close();
      showToast("Prompt copied. Opened ChatGPT, then press Ctrl+V.");
    }
  } catch (error) {
    try {
      await copyText(state.pendingForwardText);
    } catch {
      // Ignore clipboard fallback errors here.
    }
    if (promptNeedsAnyImage(prompt)) {
      els.forwardDialog.close();
      els.openAiAfterHelp.textContent = "Open ChatGPT";
      els.pasteHelpTitle.textContent = "Open ChatGPT";
      els.pasteHelpText.innerHTML = `Click <strong>Open ChatGPT</strong>. The prompt has been copied. Paste images and prompt manually with <strong>Ctrl+V</strong>.`;
      els.promptCopyText.value = state.pendingForwardText;
      const multipleImages = imageSlots(prompt).length > 1;
      els.promptCopyBox.hidden = !multipleImages;
      els.copySelfImageAgain.hidden = !multipleImages || !state.selectedForwardSelfImage;
      els.copySelfImageAgain.textContent = "Copy user's own photo";
      els.copyReferenceImageButtons.innerHTML = multipleImages
        ? referenceImageTitles(prompt).map((title, index) => {
            const hidden = state.selectedForwardReferenceImages[index] ? "" : "hidden";
            return `<button class="theme-toggle" type="button" data-copy-reference-image="${index}" ${hidden}>Copy ${escapeHtml(title)}</button>`;
          }).join("")
        : "";
      els.pasteHelpDialog.showModal();
    } else {
      navigatePopup(popup, "https://chatgpt.com/");
      els.forwardDialog.close();
    }
    showToast(error.message || "Forwarding failed. Prompt copied as fallback.");
  } finally {
    els.confirmForward.disabled = false;
    els.confirmForward.textContent = "Confirm";
  }
}

els.promptGrid.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const prompt = state.prompts.find((item) => String(item.id) === button.dataset.id);
  if (!prompt) return;

  if (button.dataset.action === "save") {
    try {
      const data = await api(`/api/saved/${prompt.id}`, { method: prompt.saved ? "DELETE" : "POST" });
      state.prompts = data.prompts || [];
      showToast(prompt.saved ? "Removed from saved prompts." : "Prompt saved.");
      renderCards();
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  askForward(prompt, button.dataset.action);
});

els.adminList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action='delete']");
  if (!button) return;

  try {
    const data = await api(`/api/prompts/${button.dataset.id}`, { method: "DELETE" });
    state.prompts = data.prompts || [];
    renderRoute();
    showToast("Prompt deleted.");
  } catch (error) {
    showToast(error.message);
  }
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = els.titleInput.value.trim();
  const prompt = els.promptInput.value.trim();
  if (!title || !prompt) return;

  try {
    const referenceImageTitlesPayload = Array.from(els.referenceTitlesEditor.querySelectorAll("input[data-reference-title-input]"))
      .map((input) => input.value.trim())
      .filter(Boolean);
    const data = await api("/api/prompts", {
      method: "POST",
      body: JSON.stringify({
        title,
        topic: els.topicInput.value,
        prompt,
        image: state.imageDraft,
        requiresSelfImage: els.requiresSelfImageInput.checked,
        requiresClothImage: els.requiresClothImageInput.checked,
        referenceImageCount: els.requiresClothImageInput.checked ? Number(els.referenceImageCountInput.value || 1) : 0,
        referenceImageTitles: referenceImageTitlesPayload
      })
    });
    state.prompts = data.prompts || [];
    state.imageDraft = "";
    els.form.reset();
    syncAdminImageFields();
    els.previewImage.hidden = true;
    els.previewImage.removeAttribute("src");
    els.uploadHint.hidden = false;
    renderRoute();
    showToast("New prompt saved to SQLite.");
  } catch (error) {
    showToast(error.message);
  }
});

function forwardSelectionComplete() {
  return !missingImageMessage(imageSlots(state.selectedPrompt));
}

async function handleForwardImageChange(slot, file) {
  if (!file) {
    if (slot === "self") {
      state.selectedForwardSelfImage = "";
      renderForwardSelection("self", "Choose your own photo to continue.", "");
    } else {
      const index = Number(String(slot).replace("reference-", ""));
      state.selectedForwardReferenceImages[index] = "";
      renderForwardSelection(slot, `Choose ${referenceImageTitles(state.selectedPrompt)[index]} to continue.`, "");
    }
    els.confirmForward.disabled = !forwardSelectionComplete();
    renderRecentImages(slot);
    return;
  }

  try {
    const dataUrl = await fileToDataUrl(file);
    rememberRecentImage(dataUrl);
    if (slot === "self") {
      state.selectedForwardSelfImage = dataUrl;
      renderForwardSelection("self", `Selected user's own photo: ${file.name}`, dataUrl);
    } else {
      const index = Number(String(slot).replace("reference-", ""));
      state.selectedForwardReferenceImages[index] = dataUrl;
      renderForwardSelection(slot, `Selected ${referenceImageTitles(state.selectedPrompt)[index]}: ${file.name}`, dataUrl);
    }
    els.confirmForward.disabled = !forwardSelectionComplete();
    renderRecentImages("self");
    referenceImageTitles(state.selectedPrompt).forEach((_, index) => renderRecentImages(`reference-${index}`));
  } catch (error) {
    showToast(error.message);
  }
}

els.forwardSelfImageInput.addEventListener("change", async () => {
  await handleForwardImageChange("self", els.forwardSelfImageInput.files?.[0]);
});

els.forwardReferenceImages.addEventListener("change", async (event) => {
  const input = event.target.closest("input[data-reference-input]");
  if (!input) return;
  await handleForwardImageChange(`reference-${input.dataset.referenceInput}`, input.files?.[0]);
});

function bindRecentImagePicker(container) {
  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-image-index][data-image-slot]");
    if (!button) return;
    const slot = button.dataset.imageSlot;
    const image = state.recentImages[Number(button.dataset.imageIndex)];
    if (!image) return;

    if (slot === "self") {
      state.selectedForwardSelfImage = image;
      els.forwardSelfImageInput.value = "";
      renderForwardSelection("self", `Using recent image ${Number(button.dataset.imageIndex) + 1} for your own photo`, image);
    } else {
      const index = Number(String(slot).replace("reference-", ""));
      state.selectedForwardReferenceImages[index] = image;
      const input = els.forwardReferenceImages.querySelector(`[data-reference-input="${index}"]`);
      if (input) input.value = "";
      renderForwardSelection(slot, `Using recent image ${Number(button.dataset.imageIndex) + 1} for ${referenceImageTitles(state.selectedPrompt)[index]}`, image);
    }

    els.confirmForward.disabled = !forwardSelectionComplete();
    renderRecentImages("self");
    referenceImageTitles(state.selectedPrompt).forEach((_, index) => renderRecentImages(`reference-${index}`));
  });
}

bindRecentImagePicker(els.recentSelfImages);
bindRecentImagePicker(els.forwardReferenceImages);

els.imageInput.addEventListener("change", () => {
  const file = els.imageInput.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    state.imageDraft = reader.result;
    els.previewImage.src = reader.result;
    els.previewImage.hidden = false;
    els.uploadHint.hidden = true;
  });
  reader.readAsDataURL(file);
});

els.requiresSelfImageInput.addEventListener("change", syncAdminImageFields);
els.requiresClothImageInput.addEventListener("change", syncAdminImageFields);
els.referenceImageCountInput.addEventListener("input", syncAdminImageFields);

els.confirmForward.addEventListener("click", forwardSelected);
els.openAiAfterHelp.addEventListener("click", () => {
  if (!state.pendingForwardUrl) return;
  window.open(state.pendingForwardUrl, "_blank", "noopener,noreferrer");
  showToast("ChatGPT opened. Paste the copied image with Ctrl+V.");
});
els.copySelfImageAgain.addEventListener("click", async () => {
  if (!state.selectedForwardSelfImage) return;
  await copyImageDataUrl(state.selectedForwardSelfImage);
  showToast("Self image copied.");
});
els.copyReferenceImageButtons.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-copy-reference-image]");
  if (!button) return;
  const index = Number(button.dataset.copyReferenceImage);
  const image = state.selectedForwardReferenceImages[index];
  if (!image) return;
  await copyImageDataUrl(image);
  showToast(`${referenceImageTitles(state.selectedPrompt)[index]} copied.`);
});
els.copyPromptAgain.addEventListener("click", async () => {
  if (!state.pendingForwardText) return;
  await copyText(state.pendingForwardText);
  showToast("Prompt copied.");
});

els.adminLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        username: els.adminUsername.value.trim(),
        password: els.adminPassword.value
      })
    });
    await loadSession();
    els.loginError.hidden = true;
    els.adminPassword.value = "";
    renderRoute();
    showToast("Admin access granted.");
  } catch (error) {
    showError(els.loginError, error.message);
    els.adminPassword.select();
  }
});

els.userLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const mode = els.userAuthMode.value;
  try {
    const body = {
      email: els.userEmail.value.trim(),
      password: els.userPassword.value
    };
    if (mode === "register") {
      body.username = els.userUsername.value.trim();
    }

    await api(mode === "register" ? "/api/user/register" : "/api/user/login", {
      method: "POST",
      body: JSON.stringify(body)
    });
    await loadSession();
    els.userPassword.value = "";
    renderRoute();
    showToast(mode === "register" ? "Account created." : "Logged in.");
  } catch (error) {
    showError(els.userLoginError, error.message);
    els.userPassword.select();
  }
});

els.userLoginSwitch.addEventListener("click", () => {
  showUserLogin(els.userAuthMode.value === "register" ? "login" : "register");
});

els.searchInput.addEventListener("input", renderCards);
els.topicFilter.addEventListener("change", renderCards);
els.sortFilter.addEventListener("change", renderCards);

els.savedNav.addEventListener("click", () => {
  history.pushState(null, "", "/user");
  state.activeView = state.activeView === "saved" ? "all" : "saved";
  renderRoute();
});

window.addEventListener("popstate", renderRoute);

applyTheme();
syncAdminImageFields();
loadSession().then(renderRoute).catch(() => renderRoute());
