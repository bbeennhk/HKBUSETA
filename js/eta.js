// Bus API requests, ETA grouping, rendering and clock/status updates.
// Classic scripts share one global scope; see README.md for load order.

function buildApiUrl(stop) {
  if (stop.company === "CTB") {
    return `https://rt.data.gov.hk/v1/transport/batch/stop-eta/CTB/${encodeURIComponent(stop.id)}?lang=zh-hant`;
  }
  return `https://data.etabus.gov.hk/v1/transport/kmb/stop-eta/${encodeURIComponent(stop.id)}`;
}

function parseEta(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getMinutes(date) {
  return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 60000));
}

function formatClock(date) {
  return new Intl.DateTimeFormat("zh-Hant-HK", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function routeSort(a, b) {
  return String(a.route).localeCompare(String(b.route), "en", { numeric: true });
}

function updateSystemTime() {
  const now = new Date();
  els.systemTime.textContent = new Intl.DateTimeFormat("zh-Hant-HK", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(now);

  els.systemDate.textContent = new Intl.DateTimeFormat("zh-Hant-HK", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short"
  }).format(now);
}

function getDestination(item) {
  return String(item.dest_tc || item.dest || item.dest_en || item.dest_sc || "").trim();
}

function groupByRoute(items) {
  const groups = new Map();

  for (const item of items) {
    const route = String(item.route || "").toUpperCase();
    if (!route) continue;

    const etaDate = parseEta(item.eta);
    if (!etaDate || etaDate.getTime() < Date.now() - 60000) continue;

    const dest = getDestination(item);
    const dir = String(item.dir || "").toUpperCase();
    const key = `${route}|${dest || dir}`;

    if (!groups.has(key)) {
      groups.set(key, {
        route,
        dest,
        dir,
        rows: []
      });
    }

    groups.get(key).rows.push({
      eta: etaDate,
      seq: Number(item.eta_seq || item.seq || 0)
    });
  }

  return Array.from(groups.values())
    .map(group => {
      group.rows.sort((a, b) => a.eta - b.eta || a.seq - b.seq);

      const unique = [];
      const used = new Set();

      for (const row of group.rows) {
        const key = row.eta.getTime();
        if (used.has(key)) continue;
        used.add(key);
        unique.push(row);
        if (unique.length >= 3) break;
      }

      return { ...group, rows: unique };
    })
    .sort((a, b) => {
      const routeCompare = String(a.route).localeCompare(String(b.route), "en", { numeric: true });
      if (routeCompare !== 0) return routeCompare;
      return String(a.dest || a.dir).localeCompare(String(b.dest || b.dir), "zh-Hant-HK");
    });
}

function renderAllStops() {
  const stops = getStops();

  if (!stops.length) {
    els.stationsWrap.innerHTML = `
      <div class="hint">
        請按左上角 ⚙ 選擇巴士公司並輸入巴士站 ID。<br>
        支援 KMB/LWB 及城巴 CTB，可自行新增多個車站。
      </div>`;
    updateStatusDot("idle");
    return;
  }

  els.stationsWrap.innerHTML = stops.map(stop => {
    const groups = groupByRoute(stopData[stationKey(stop)] || []);
    return `
      <section class="station-section active">
        <div class="stop-title">
          <div class="stop-name">${safeText(stop.name)}</div>
          <div class="stop-meta">${safeText(companyLabel(stop.company))}｜更新：${safeText(lastUpdatedText || "--")}｜Stop ID：${safeText(stop.id)}</div>
        </div>
        <section class="list">
          ${stopErrors[stationKey(stop)] ? `<div class="error">${safeText(stopErrors[stationKey(stop)])}，稍後自動重試。</div>` : renderRoutes(groups)}
        </section>
      </section>`;
  }).join("");

  document.title = `${stops[0].name}｜巴士 ETA`;
}

function renderRoutes(groups) {
  if (!groups.length) {
    return `
      <div class="empty">
        暫時未有到站資料。<br>
        請檢查巴士站 ID 是否正確。
      </div>`;
  }

  return groups.map(group => {
    const first = group.rows[0];
    const mins = first ? getMinutes(first.eta) : null;
    const isNow = mins !== null && mins <= 1;

    const nextTimes = group.rows.slice(1).map(row => {
      const nextMins = getMinutes(row.eta);
      return `<span class="next-pill">${nextMins <= 1 ? "即到" : `${nextMins}分`}</span>`;
    }).join("");

    return `
      <article class="route-dot">
        <div class="route-no">${safeText(group.route)}</div>
        ${group.dest ? `<div class="route-dest" title="${safeText(group.dest)}">${safeText(group.dest)}</div>` : ""}
        <div class="first-eta ${isNow ? "now" : ""}">
          ${mins === null ? "--" : isNow ? "即到" : `${mins}<span class="unit">分</span>`}
        </div>
        <div class="next-times">
          ${nextTimes || `<span class="next-pill">${first ? formatClock(first.eta) : "未有"}</span>`}
        </div>
      </article>`;
  }).join("");
}

function updateStatusDot(status) {
  etaStatus = status;
  if (status === "loading") {
    els.statusDot.textContent = "↻";
    els.statusDot.title = "讀取中";
  } else if (status === "ok") {
    const secondsLeft = nextRefreshAt ? Math.max(0, Math.ceil((nextRefreshAt - Date.now()) / 1000)) : "";
    els.statusDot.textContent = secondsLeft || "✓";
    els.statusDot.title = secondsLeft ? `${secondsLeft} 秒後更新` : "已更新";
  } else if (status === "error") {
    els.statusDot.textContent = "!";
    els.statusDot.title = "讀取失敗";
  } else {
    els.statusDot.textContent = "○";
    els.statusDot.title = "尚未設定";
  }
}

async function fetchEta() {
  const version = ++etaRequestVersion;
  clearTimeout(timer);
  etaController?.abort();
  nextRefreshAt = 0;
  const stops = getStops();
  if (!stops.length) {
    stopData = {};
    stopErrors = {};
    lastUpdatedText = "";
    document.title = "香港巴士到站時間 ETA";
    renderAllStops();
    return;
  }
  const controller = new AbortController();
  etaController = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  updateStatusDot("loading");
  try {
    const results = await Promise.allSettled(stops.map(async stop => {
      const response = await fetch(buildApiUrl(stop), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const json = await response.json();
      if (!Array.isArray(json.data)) throw new Error("資料格式不正確");
      return json.data;
    }));
    if (version !== etaRequestVersion) return;
    stopData = {};
    stopErrors = {};
    results.forEach((result, index) => {
      const key = stationKey(stops[index]);
      if (result.status === "fulfilled") stopData[key] = result.value;
      else stopErrors[key] = "無法讀取到站資料，請檢查車站 ID 或網絡";
    });
    lastUpdatedText = new Intl.DateTimeFormat("zh-Hant-HK", {
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    }).format(new Date());
    renderAllStops();
    updateStatusDot(Object.keys(stopErrors).length ? "error" : "ok");
  } finally {
    clearTimeout(timeout);
    if (version === etaRequestVersion) {
      const delay = Number(activeSettings.refreshSeconds) * 1000;
      nextRefreshAt = Date.now() + delay;
      if (etaStatus === "ok") updateStatusDot("ok");
      timer = setTimeout(fetchEta, delay);
    }
  }
}
