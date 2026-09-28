// Hong Kong Observatory seven-day forecast and refresh/retry handling.
// Classic scripts share one global scope; see README.md for load order.

let weatherTimer = null;
let weatherLoading = false;
// HKO icon codes: https://www.hko.gov.hk/textonly/v2/explain/wxicon_c.htm
const weatherEmojis = {
  50: "☀️", 51: "🌤️", 52: "⛅", 53: "🌦️", 54: "🌦️",
  60: "☁️", 61: "☁️", 62: "🌧️", 63: "🌧️", 64: "🌧️", 65: "⛈️",
  70: "🌑", 71: "🌒", 72: "🌓", 73: "🌕", 74: "🌗", 75: "🌘", 76: "☁️", 77: "🌙",
  80: "🌬️", 81: "🏜️", 82: "💧", 83: "🌫️", 84: "🌫️", 85: "🌫️",
  90: "🥵", 91: "🌡️", 92: "🍃", 93: "🥶"
};
async function fetchWeather() {
  if (weatherLoading) return;
  weatherLoading = true;
  clearTimeout(weatherTimer);
  const daysEl = document.getElementById("weatherDays");
  const todayEl = document.getElementById("weatherToday");
  const statusEl = document.getElementById("weatherStatus");
  const retryEl = document.getElementById("weatherRetry");
  retryEl.hidden = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let refreshDelay = 30 * 60 * 1000;
  try {
    const [data, current] = await Promise.all(["fnd", "rhrread"].map(async type => {
      const response = await fetch(`https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=${type}&lang=tc`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }));
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replaceAll("-", "");
    const days = (Array.isArray(data.weatherForecast) ? data.weatherForecast : [])
      .filter(day => /^\d{8}$/.test(day.forecastDate) && day.forecastDate > today)
      .sort((a, b) => a.forecastDate.localeCompare(b.forecastDate)).slice(0, 6);
    if (!days.length) throw new Error("沒有預報資料");
    const currentTemp = current.temperature?.data?.find(item => item.place === "香港天文台")?.value;
    if (!Number.isFinite(currentTemp) || !current.icon?.length) throw new Error("沒有即時天氣資料");
    const currentDate = `${Number(today.slice(4, 6))}/${Number(today.slice(6, 8))}`;
    todayEl.innerHTML = `<div class="weather-day">
      <div class="weather-week">今天</div><div class="weather-date">${currentDate}</div>
      <span class="weather-emoji" role="img" aria-label="今天即時天氣">${weatherEmojis[Number(current.icon[0])] || "🌡️"}</span>
      <div class="weather-temp" aria-label="香港天文台現時氣溫 ${currentTemp} 度">${currentTemp}°C</div>
    </div>`;
    todayEl.title = `香港天文台即時氣溫 · 更新：${current.updateTime || "--"}`;
    todayEl.hidden = false;
    daysEl.innerHTML = days.map(day => {
      const date = `${Number(day.forecastDate.slice(4, 6))}/${Number(day.forecastDate.slice(6, 8))}`;
      const icon = Number(day.ForecastIcon);
      const temp = value => typeof value === "number" && Number.isFinite(value) ? value : "--";
      return `<article class="weather-day" role="listitem" title="${safeText(day.forecastWeather)}">
        <div class="weather-week">${safeText(String(day.week || "").replace("星期", "週"))}</div><div class="weather-date">${date}</div>
        <span class="weather-emoji" role="img" aria-label="${safeText(day.forecastWeather || "天氣預報")}">${weatherEmojis[icon] || "🌡️"}</span>
        <div class="weather-temp">${temp(day.forecastMintemp?.value)}–${temp(day.forecastMaxtemp?.value)}°C</div>
      </article>`;
    }).join("");
    daysEl.hidden = false;
    const updated = new Date(data.updateTime);
    const updatedText = Number.isNaN(updated.getTime()) ? "" : new Intl.DateTimeFormat("zh-Hant-HK", { timeZone: "Asia/Hong_Kong", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(updated);
    statusEl.textContent = days.length < 6 ? `暫有 ${days.length} 天預報` : "";
    daysEl.title = updatedText ? `預報更新：${updatedText}` : "";
  } catch (error) {
    statusEl.textContent = daysEl.innerHTML ? "天氣更新失敗，現顯示上次預報；稍後自動重試。" : "暫時無法讀取天氣，稍後自動重試。";
    retryEl.hidden = false;
    refreshDelay = 60 * 1000;
  } finally {
    clearTimeout(timeout);
    weatherLoading = false;
    weatherTimer = setTimeout(fetchWeather, refreshDelay);
  }
}
