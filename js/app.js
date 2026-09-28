// Application event bindings, timers and startup. Load this file last.
// Classic scripts share one global scope; see README.md for load order.

els.openSettingsBtn.addEventListener("click", openSettings);
els.closeSettingsBtn.addEventListener("click", closeSettings);
els.cancelSettingsBtn.addEventListener("click", closeSettings);

els.addStationBtn.addEventListener("click", () => {
  updateStationSettingsFromForm();
  stationSettings.push(createEmptyStation());
  renderStationSettings();
  setTimeout(() => {
    const inputs = els.stationList.querySelectorAll(".stop-id-input");
    inputs[inputs.length - 1]?.focus();
  }, 50);
});

els.exportSettingsBtn.addEventListener("click", exportSettings);

els.importSettingsBtn.addEventListener("click", () => {
  els.importSettingsFile.click();
});

els.importSettingsFile.addEventListener("change", event => {
  importSettingsFile(event.target.files?.[0]);
});

els.settingsBackdrop.addEventListener("click", event => {
  if (event.target === els.settingsBackdrop) closeSettings();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeSettings();
});

els.themeSelect.addEventListener("change", () => {
  document.documentElement.setAttribute("data-theme", els.themeSelect.value);
});

els.saveSettingsBtn.addEventListener("click", () => {
  document.documentElement.setAttribute("data-theme", els.themeSelect.value);
  saveSettings();
  closeSettings();
  fetchEta();
});

setInterval(() => {
  updateSystemTime();
  if (nextRefreshAt && etaStatus === "ok") updateStatusDot("ok");
  if (Object.keys(stopData).length && etaStatus !== "loading") renderAllStops();
}, 1000);

updateSystemTime();
loadSettings();
document.getElementById("weatherRetry").addEventListener("click", fetchWeather);
fetchWeather();
