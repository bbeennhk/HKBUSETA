// Shared DOM references and application state.
// Classic scripts share one global scope; see README.md for load order.

const els = {
  openSettingsBtn: document.getElementById("openSettingsBtn"),
  settingsBackdrop: document.getElementById("settingsBackdrop"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  cancelSettingsBtn: document.getElementById("cancelSettingsBtn"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  addStationBtn: document.getElementById("addStationBtn"),
  exportSettingsBtn: document.getElementById("exportSettingsBtn"),
  importSettingsBtn: document.getElementById("importSettingsBtn"),
  importSettingsFile: document.getElementById("importSettingsFile"),
  stationList: document.getElementById("stationList"),
  refreshSeconds: document.getElementById("refreshSeconds"),
  themeSelect: document.getElementById("themeSelect"),
  systemTime: document.getElementById("systemTime"),
  systemDate: document.getElementById("systemDate"),
  statusDot: document.getElementById("statusDot"),
  stationsWrap: document.getElementById("stationsWrap")
};

let timer = null;
let nextRefreshAt = 0;
let lastUpdatedText = "";
let stopData = {};
let stationSettings = [{ company: "KMB", id: "", name: "" }];
let activeSettings = { stations: stationSettings.map(station => ({ ...station })), refreshSeconds: "30", theme: "light" };
let etaStatus = "idle";
let etaRequestVersion = 0;
let etaController = null;
let stopErrors = {};
