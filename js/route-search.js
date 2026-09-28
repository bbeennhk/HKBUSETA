// KMB/CTB route lookup, direction and stop selection.
// Classic scripts share one global scope; see README.md for load order.

const lookup = Object.fromEntries(["Company", "Route", "Search", "Direction", "Stop", "Add", "Status"].map(key =>
  [key.toLowerCase(), document.getElementById(`lookup${key}`)]));
const lookupCache = new Map();
let lookupVersion = 0;
let lookupRoutes = [];
let lookupStops = [];
const kmbBase = "https://data.etabus.gov.hk/v1/transport/kmb";
const ctbBase = "https://rt.data.gov.hk/v2/transport/citybus";

async function lookupData(url) {
  if (!lookupCache.has(url)) {
    const request = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        if (json.data == null) throw new Error("資料格式不正確");
        return json.data;
      } finally { clearTimeout(timeout); }
    })();
    lookupCache.set(url, request);
    request.catch(() => lookupCache.delete(url));
  }
  return lookupCache.get(url);
}

function resetLookupStops() {
  lookupStops = [];
  lookup.stop.innerHTML = '<option value="">請先選擇方向</option>';
  lookup.stop.disabled = true;
  lookup.add.disabled = true;
}

function resetLookup() {
  lookupVersion += 1;
  lookupRoutes = [];
  lookup.direction.innerHTML = '<option value="">請先搜尋路線</option>';
  lookup.direction.disabled = true;
  resetLookupStops();
  lookup.status.textContent = "輸入路線號碼，再按搜尋路線。";
}

async function searchLookupRoute() {
  resetLookup();
  const version = lookupVersion;
  const company = lookup.company.value;
  const route = lookup.route.value.trim().toUpperCase();
  lookup.route.value = route;
  if (!/^[A-Z0-9]+$/.test(route)) {
    lookup.status.textContent = "請輸入有效路線號碼，例如 42C 或 962X。";
    return;
  }
  lookup.status.textContent = "正在搜尋路線…";
  try {
    let routes;
    if (company === "KMB") {
      const data = await lookupData(`${kmbBase}/route/`);
      routes = data.filter(item => item.route.toUpperCase() === route)
        .map(item => ({ ...item, company, direction: item.bound === "I" ? "inbound" : "outbound" }));
    } else {
      const data = await lookupData(`${ctbBase}/route/CTB/${encodeURIComponent(route)}`);
      const item = Array.isArray(data) ? data[0] : data;
      routes = item?.route ? [
        { ...item, company, direction: "outbound" },
        { ...item, company, direction: "inbound", orig_tc: item.dest_tc, dest_tc: item.orig_tc }
      ] : [];
    }
    if (version !== lookupVersion) return;
    lookupRoutes = routes;
    if (!routes.length) throw new Error("找不到此路線，請檢查巴士公司及號碼");
    lookup.direction.innerHTML = '<option value="">請選擇去／回程</option>' + routes.map((item, index) =>
      `<option value="${index}">${safeText(`${item.direction === "outbound" ? "去程" : "回程"}：${item.orig_tc || "起點"} → ${item.dest_tc || "終點"}${company === "KMB" ? `（班次 ${item.service_type}）` : ""}`)}</option>`).join("");
    lookup.direction.disabled = false;
    lookup.status.textContent = "請按起點和終點選擇方向；循環線可能只有去程車站。";
  } catch (error) {
    if (version === lookupVersion) lookup.status.textContent = `搜尋失敗：${error.message}。可按搜尋重試。`;
  }
}

async function loadLookupStops() {
  const version = ++lookupVersion;
  resetLookupStops();
  const route = lookupRoutes[lookup.direction.value];
  if (!route) return;
  lookup.status.textContent = "正在讀取車站名稱…";
  try {
    const path = route.company === "KMB"
      ? `${kmbBase}/route-stop/${encodeURIComponent(route.route)}/${route.direction}/${encodeURIComponent(route.service_type)}`
      : `${ctbBase}/route-stop/CTB/${encodeURIComponent(route.route)}/${route.direction}`;
    const rows = [...await lookupData(path)].sort((a, b) => Number(a.seq) - Number(b.seq));
    if (version !== lookupVersion) return;
    if (!rows.length) throw new Error("此方向沒有車站資料，請選擇另一方向");
    let stops;
    if (route.company === "KMB") {
      const names = new Map((await lookupData(`${kmbBase}/stop`)).map(item => [item.stop, item.name_tc]));
      stops = rows.map(item => ({ id: item.stop, name: names.get(item.stop), company: route.company, seq: item.seq }));
    } else {
      stops = new Array(rows.length);
      let cursor = 0;
      await Promise.all(Array.from({ length: Math.min(5, rows.length) }, async () => {
        while (cursor < rows.length && version === lookupVersion) {
          const index = cursor++;
          const item = rows[index];
          const data = await lookupData(`${ctbBase}/stop/${encodeURIComponent(item.stop)}`);
          stops[index] = { id: item.stop, name: data.name_tc, company: route.company, seq: item.seq };
        }
      }));
    }
    if (version !== lookupVersion) return;
    if (stops.some(stop => !stop.name)) throw new Error("未能取得完整站名，請重新選擇方向重試");
    lookupStops = stops;
    lookup.stop.innerHTML = '<option value="">請選擇車站</option>' + stops.map((stop, index) =>
      `<option value="${index}">${safeText(`${stop.seq}. ${stop.name}（${stop.id}）`)}</option>`).join("");
    lookup.stop.disabled = false;
    lookup.status.textContent = `共 ${stops.length} 個車站，請選擇要加入的車站。`;
  } catch (error) {
    if (version === lookupVersion) lookup.status.textContent = `讀取失敗：${error.message}。請重新選擇方向重試。`;
  }
}

lookup.company.addEventListener("change", resetLookup);
lookup.route.addEventListener("input", resetLookup);
lookup.route.addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); searchLookupRoute(); }
});
lookup.search.addEventListener("click", searchLookupRoute);
lookup.direction.addEventListener("change", loadLookupStops);
lookup.stop.addEventListener("change", () => { lookup.add.disabled = !lookupStops[lookup.stop.value]; });
lookup.add.addEventListener("click", () => {
  const stop = lookupStops[lookup.stop.value];
  if (!stop) return;
  updateStationSettingsFromForm();
  if (stationSettings.some(item => item.company === stop.company && item.id === stop.id)) {
    lookup.status.textContent = "此車站已在設定中，無需重複加入。";
    return;
  }
  const station = { company: stop.company, id: stop.id, name: stop.name };
  const emptyIndex = stationSettings.findIndex(item => !item.id && !item.name);
  if (emptyIndex >= 0) stationSettings[emptyIndex] = station;
  else stationSettings.push(station);
  renderStationSettings();
  lookup.status.textContent = `已加入「${stop.name}」，可繼續加入其他車站，完成後按「儲存並更新」。`;
});
