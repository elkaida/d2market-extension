/* D2Market — popup: localize the UI, then read/write the enabled flag. */
(() => {
  "use strict";

  // Localize static UI text. chrome.i18n serves the ru locale to Russian
  // browsers and falls back to the default locale (en) for every other
  // language, so the UI is RU for RU browsers and EN for all the rest.
  const uiLang = chrome.i18n.getUILanguage();
  document.documentElement.lang = uiLang.startsWith("ru") ? "ru" : "en";
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const msg = chrome.i18n.getMessage(node.dataset.i18n);
    if (msg) node.textContent = msg;
  }

  const box = document.getElementById("enabled");

  chrome.storage.sync.get({ enabled: true }, (s) => {
    box.checked = !!s.enabled;
  });

  box.addEventListener("change", () => {
    chrome.storage.sync.set({ enabled: box.checked });
  });
})();
