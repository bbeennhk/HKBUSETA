// Station form, saved settings, JSON import/export and settings dialog.
// Classic scripts share one global scope; see README.md for load order.

function updateStationSettingsFromForm() {
  const rows = Array.from(els.stationList.querySelectorAll(".station-box"));
  stationSettings = rows.map(row => {
    return {
      company: normalizeCompany(row.querySelector(".company-input")?.value || "KMB"),
      id: normalizeStopId(row.querySelector(".stop-id-input")?.value || ""),
      name: String(row.querySelector(".stop-name-input")?.value || "").trim()
    };
  });

  if (!stationSettings.length) stationSettings = [createEmptyStation()];
}

function renderStationSettings() {
  if (!stationSettings.length) stationSettings = [createEmptyStation()];

  els.stationList.innerHTML = stationSettings.map((station, index) => `
    <div class="station-box" data-index="${index}">
      <div class="station-head">
        <div class="station-label">車站 ${index + 1}</div>
        ${stationSettings.length > 1 ? `<button class="remove-station-btn" type="button" data-remove-index="${index}">刪除</button>` : ""}
      </div>
      <div class="form-grid">
        <div>
          <label for="company-${index}">巴士公司</label>
          <select id="company-${index}" class="company-input">
            <option value="KMB" ${normalizeCompany(station.company) === "KMB" ? "selected" : ""}>KMB / LWB</option>
            <option value="CTB" ${normalizeCompany(station.company) === "CTB" ? "selected" : ""}>城巴 CTB</option>
          </select>
        </div>
        <div>
          <label for="stop-${index}">巴士站 ID</label>
          <input id="stop-${index}" class="stop-id-input" type="text" inputmode="latin" autocomplete="off" value="${safeText(station.id)}" placeholder="KMB：C78F66DF6FA871B6｜城巴：001001" />
        </div>
        <div>
          <label for="name-${index}">顯示名稱</label>
          <input id="name-${index}" class="stop-name-input" type="text" autocomplete="off" value="${safeText(station.name)}" placeholder="例如：青衣邨宜業樓 / 中環碼頭" />
        </div>
      </div>
    </div>
  `).join("");

  els.stationList.querySelectorAll("input, select").forEach(input => {
    input.addEventListener("input", updateStationSettingsFromForm);
    input.addEventListener("change", updateStationSettingsFromForm);
  });

  els.stationList.querySelectorAll(".remove-station-btn").forEach(button => {
    button.addEventListener("click", () => {
      updateStationSettingsFromForm();
      const index = Number(button.dataset.removeIndex);
      stationSettings.splice(index, 1);
      if (!stationSettings.length) stationSettings = [createEmptyStation()];
      renderStationSettings();
    });
  });
}

function getStops() {
  return activeSettings.stations
    .map((station, index) => ({
      number: index + 1,
      company: normalizeCompany(station.company),
      id: normalizeStopId(station.id),
      name: station.name.trim() || `車站 ${index + 1}`
    }))
    .filter(station => station.id);
}

function getSettingsData() {
  updateStationSettingsFromForm();
  return {
    app: "HK_BUS_ETA",
    version: 3,
    exportedAt: new Date().toISOString(),
    stations: stationSettings
      .map(station => ({
        company: normalizeCompany(station.company),
        id: normalizeStopId(station.id),
        name: String(station.name || "").trim()
      }))
      .filter((station, index, list) => station.id || station.name || list.length === 1),
    refreshSeconds: els.refreshSeconds.value,
    theme: els.themeSelect.value
  };
}

function applySettingsData(data) {
  if (!data || !Array.isArray(data.stations) || data.stations.some(station => !station || typeof station !== "object" || Array.isArray(station))) {
    throw new Error("設定檔格式不正確");
  }

  const importedStations = data.stations
    .map(station => ({
      company: normalizeCompany(station.company),
      id: normalizeStopId(station.id),
      name: String(station.name || "").trim()
    }))
    .filter(station => station.id || station.name);

  stationSettings = importedStations.length ? importedStations : [createEmptyStation()];

  if (["15", "30", "60"].includes(String(data.refreshSeconds))) {
    els.refreshSeconds.value = String(data.refreshSeconds);
  }

  if (["light", "dark"].includes(String(data.theme))) {
    els.themeSelect.value = String(data.theme);
    document.documentElement.setAttribute("data-theme", els.themeSelect.value);
  }

  renderStationSettings();
  saveSettings();
}

function saveSettings() {
  const data = getSettingsData();
  try {
    localStorage.setItem("hkBusEtaSettings", JSON.stringify(data));
  } catch {
    alert("瀏覽器無法儲存設定。本次仍可使用，建議匯出設定備份。");
  }
  activeSettings = data;
}

function exportSettings() {
  const data = getSettingsData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const link = document.createElement("a");

  link.href = url;
  link.download = `HK_BUS_ETA_settings_${date}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function importSettingsFile(file) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || "{}"));
      applySettingsData(data);
      closeSettings();
      fetchEta();
      alert("已成功匯入設定。");
    } catch (error) {
      alert(`匯入失敗：${error.message}`);
    } finally {
      els.importSettingsFile.value = "";
    }
  };
  reader.onerror = () => {
    alert("無法讀取設定檔。");
    els.importSettingsFile.value = "";
  };
  reader.readAsText(file, "utf-8");
}

function getUrlStations(params) {
  const stations = [];
  const firstStop = params.get("stop") || params.get("stop1") || "";
  if (firstStop) {
    stations.push({
      company: normalizeCompany(params.get("co") || params.get("co1") || "KMB"),
      id: normalizeStopId(firstStop),
      name: params.get("name") || params.get("name1") || ""
    });
  }

  for (let i = 2; i <= 20; i += 1) {
    const stopId = params.get(`stop${i}`) || "";
    if (!stopId) continue;
    stations.push({
      company: normalizeCompany(params.get(`co${i}`) || "KMB"),
      id: normalizeStopId(stopId),
      name: params.get(`name${i}`) || ""
    });
  }

  const repeatedStops = params.getAll("stop");
  if (repeatedStops.length > 1) {
    return repeatedStops.map((stopId, index) => ({
      company: normalizeCompany(params.getAll("co")[index] || params.get("co") || "KMB"),
      id: normalizeStopId(stopId),
      name: params.getAll("name")[index] || `車站 ${index + 1}`
    })).filter(station => station.id);
  }

  return stations.filter(station => station.id);
}

function loadSettings() {
  const params = new URLSearchParams(location.search);
  const urlStations = getUrlStations(params);

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem("hkBusEtaSettings") || "{}") || {};
  } catch {}

  if (urlStations.length) {
    stationSettings = urlStations;
  } else if (Array.isArray(saved.stations) && saved.stations.length) {
    stationSettings = saved.stations.filter(station => station && typeof station === "object").map(station => ({
      company: normalizeCompany(station.company),
      id: normalizeStopId(station.id),
      name: String(station.name || "").trim()
    }));
  } else if (saved.stopId1 || saved.stopId2) {
    stationSettings = [
      { company: normalizeCompany(saved.company1), id: normalizeStopId(saved.stopId1), name: saved.stopName1 || "" },
      { company: normalizeCompany(saved.company2), id: normalizeStopId(saved.stopId2), name: saved.stopName2 || "" }
    ].filter(station => station.id || station.name);
  } else {
    stationSettings = [createEmptyStation()];
  }

  if (!stationSettings.length) stationSettings = [createEmptyStation()];
  renderStationSettings();

  const refresh = String(params.get("refresh") || saved.refreshSeconds || "30");
  if (["15", "30", "60"].includes(refresh)) els.refreshSeconds.value = refresh;

  const theme = saved.theme === "dark" ? "dark" : "light";
  els.themeSelect.value = theme;
  document.documentElement.setAttribute("data-theme", theme);
  activeSettings = getSettingsData();

  if (urlStations.length || stationSettings.some(station => station.id)) fetchEta();
  else updateStatusDot("idle");
}

function openSettings() {
  els.settingsBackdrop.classList.add("active");
  els.settingsBackdrop.setAttribute("aria-hidden", "false");
  setTimeout(() => els.stationList.querySelector(".stop-id-input")?.focus(), 80);
}

function closeSettings() {
  stationSettings = activeSettings.stations.map(station => ({ ...station }));
  els.refreshSeconds.value = activeSettings.refreshSeconds;
  els.themeSelect.value = activeSettings.theme;
  document.documentElement.setAttribute("data-theme", activeSettings.theme);
  renderStationSettings();
  els.settingsBackdrop.classList.remove("active");
  els.settingsBackdrop.setAttribute("aria-hidden", "true");
}
