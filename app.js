const THEME_KEY = "imagePromptGallery.theme";
const state = {
  prompts: [],
  session: null,
  activeView: "all",
  selectedTarget: null,
  selectedPrompt: null,
  pendingForwardUrl: "",
  pendingForwardText: "",
  selectedForwardImage: "",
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
  requiresImageInput: document.querySelector("#requiresImageInput"),
  imageInput: document.querySelector("#imageInput"),
  uploadHint: document.querySelector("#uploadHint"),
  previewImage: document.querySelector("#previewImage"),
  forwardDialog: document.querySelector("#forwardDialog"),
  forwardText: document.querySelector("#forwardText"),
  forwardImageBox: document.querySelector("#forwardImageBox"),
  forwardImageInput: document.querySelector("#forwardImageInput"),
  forwardImageName: document.querySelector("#forwardImageName"),
  recentImages: document.querySelector("#recentImages"),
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
  copyPromptAgain: document.querySelector("#copyPromptAgain"),
  openAiAfterHelp: document.querySelector("#openAiAfterHelp"),
  toast: document.querySelector("#toast"),
  savedNav: document.querySelector("#savedNav")
};

function currentRoute() {
  return location.pathname.toLowerCase().includes("admin") ? "admin" : "user";
}

function recentImagesKey() {
  const userKey = state.session?.role === "user" ? state.session.email : "guest";
  return `imagePromptGallery.recentImages.${userKey}`;
}

function loadRecentImages() {
  try {
    const parsed = JSON.parse(localStorage.getItem(recentImagesKey()) || "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
}

function persistRecentImages() {
  localStorage.setItem(recentImagesKey(), JSON.stringify(state.recentImages.slice(0, 3)));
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
  if (state.session.role === "admin") return `<span class="session-pill">${escapeHtml(state.session.username)}</span>`;
  return `<span class="session-pill">${escapeHtml(state.session.username || "User")}</span>`;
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
  state.recentImages = loadRecentImages();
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
        ${prompt.requiresImage ? '<span class="image-required">Image needed</span>' : ""}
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
        <p class="admin-flag">${prompt.requiresImage ? "User image required" : "No user image required"}</p>
      </div>
      <button class="tiny" type="button" data-action="delete" data-id="${prompt.id}" title="Delete">Delete</button>
    </article>
  `).join("");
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
  persistRecentImages();
}

function renderRecentImages() {
  const shouldShow = state.selectedPrompt?.requiresImage && state.recentImages.length > 0;
  els.recentImages.hidden = !shouldShow;
  if (!shouldShow) {
    els.recentImages.innerHTML = "";
    return;
  }

  els.recentImages.innerHTML = state.recentImages.map((image, index) => `
    <button class="recent-image ${state.selectedForwardImage === image ? "active" : ""}" type="button" data-image-index="${index}" title="Use recent image ${index + 1}">
      <img src="${image}" alt="Recent upload ${index + 1}" />
    </button>
  `).join("");
}

function askForward(prompt, target) {
  state.selectedPrompt = prompt;
  state.selectedTarget = target;
  els.forwardImageInput.value = "";
  els.forwardImageName.textContent = "No image selected";
  state.selectedForwardImage = "";
  els.forwardImageBox.hidden = !prompt.requiresImage;
  els.confirmForward.disabled = Boolean(prompt.requiresImage);
  renderRecentImages();
  els.forwardText.textContent = prompt.requiresImage
    ? `Admin marked "${prompt.title}" as an image prompt. Choose the image you want to use, then continue to ChatGPT.`
    : `This will copy "${prompt.title}" and open ChatGPT. Continue?`;
  els.forwardDialog.showModal();
}

async function forwardSelected() {
  const prompt = state.selectedPrompt;
  if (!prompt) return;
  if (prompt.requiresImage && !state.selectedForwardImage) {
    showToast("Please choose an image before forwarding this prompt.");
    return;
  }

  els.confirmForward.disabled = true;
  els.confirmForward.textContent = prompt.requiresImage ? "Preparing..." : "Opening...";

  state.pendingForwardText = prompt.prompt;
  state.pendingForwardUrl = `https://chatgpt.com/?q=${encodeURIComponent(prompt.prompt)}`;

  try {
    if (prompt.requiresImage) {
      await copyImageDataUrl(state.selectedForwardImage);
      rememberRecentImage(state.selectedForwardImage);
      els.forwardDialog.close();
      els.openAiAfterHelp.textContent = "Open ChatGPT";
      els.pasteHelpTitle.textContent = "Image copied";
      els.pasteHelpText.innerHTML = `Click <strong>Open ChatGPT</strong>. When ChatGPT opens, press <strong>Ctrl+V</strong> to paste the image.`;
      els.promptCopyText.value = prompt.prompt;
      els.promptCopyBox.hidden = true;
      els.pasteHelpDialog.showModal();
      showToast("Image copied. Follow the popup steps.");
    } else {
      await copyText(prompt.prompt);
      window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
      els.forwardDialog.close();
      showToast("Prompt copied. Opened ChatGPT, then press Ctrl+V.");
    }
  } catch (error) {
    showToast(error.message || "Forwarding failed.");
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
    const data = await api("/api/prompts", {
      method: "POST",
      body: JSON.stringify({
        title,
        topic: els.topicInput.value,
        prompt,
        image: state.imageDraft,
        requiresImage: els.requiresImageInput.checked
      })
    });
    state.prompts = data.prompts || [];
    state.imageDraft = "";
    els.form.reset();
    els.previewImage.hidden = true;
    els.previewImage.removeAttribute("src");
    els.uploadHint.hidden = false;
    renderRoute();
    showToast("New prompt saved to SQLite.");
  } catch (error) {
    showToast(error.message);
  }
});

els.forwardImageInput.addEventListener("change", async () => {
  const file = els.forwardImageInput.files?.[0];
  if (!file) {
    els.forwardImageName.textContent = "No image selected";
    state.selectedForwardImage = "";
    els.confirmForward.disabled = Boolean(state.selectedPrompt?.requiresImage);
    renderRecentImages();
    return;
  }

  try {
    const dataUrl = await fileToDataUrl(file);
    state.selectedForwardImage = dataUrl;
    rememberRecentImage(dataUrl);
    els.forwardImageName.textContent = file.name;
    els.confirmForward.disabled = false;
    renderRecentImages();
  } catch (error) {
    showToast(error.message);
  }
});

els.recentImages.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-image-index]");
  if (!button) return;
  const image = state.recentImages[Number(button.dataset.imageIndex)];
  if (!image) return;
  state.selectedForwardImage = image;
  els.forwardImageInput.value = "";
  els.forwardImageName.textContent = `Recent image ${Number(button.dataset.imageIndex) + 1}`;
  els.confirmForward.disabled = false;
  renderRecentImages();
});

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

els.confirmForward.addEventListener("click", forwardSelected);
els.openAiAfterHelp.addEventListener("click", () => {
  if (!state.pendingForwardUrl) return;
  window.open(state.pendingForwardUrl, "_blank", "noopener,noreferrer");
  showToast("ChatGPT opened. Paste image first, then copy the prompt.");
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
loadSession().then(renderRoute).catch(() => renderRoute());
