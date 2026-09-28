// Shared escaping and station helpers.
// Classic scripts share one global scope; see README.md for load order.

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function normalizeStopId(value) {
  return String(value || "").trim().replace(/\s+/g, "").toUpperCase();
}

function normalizeCompany(value) {
  return String(value || "KMB").toUpperCase() === "CTB" ? "CTB" : "KMB";
}

function stationKey(stop) {
  return `${stop.company}:${stop.id}`;
}

function companyLabel(company) {
  return company === "CTB" ? "城巴 CTB" : "KMB/LWB";
}

function createEmptyStation() {
  return { company: "KMB", id: "", name: "" };
}
