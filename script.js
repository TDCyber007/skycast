const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

const $ = (id) => document.getElementById(id);
const form = $("search-form");
const input = $("city-input");
const suggestions = $("suggestions");

let state = { place: null, data: null, unit: "C" };

const WMO = {
  0: ["Clear sky", "☀️", "🌙"],
  1: ["Mainly clear", "🌤️", "🌙"],
  2: ["Partly cloudy", "⛅", "☁️"],
  3: ["Overcast", "☁️", "☁️"],
  45: ["Fog", "🌫️", "🌫️"],
  48: ["Rime fog", "🌫️", "🌫️"],
  51: ["Light drizzle", "🌦️", "🌧️"],
  53: ["Drizzle", "🌦️", "🌧️"],
  55: ["Heavy drizzle", "🌧️", "🌧️"],
  61: ["Light rain", "🌧️", "🌧️"],
  63: ["Rain", "🌧️", "🌧️"],
  65: ["Heavy rain", "🌧️", "🌧️"],
  71: ["Light snow", "🌨️", "🌨️"],
  73: ["Snow", "❄️", "❄️"],
  75: ["Heavy snow", "❄️", "❄️"],
  80: ["Rain showers", "🌦️", "🌧️"],
  81: ["Heavy showers", "🌧️", "🌧️"],
  82: ["Violent showers", "⛈️", "⛈️"],
  95: ["Thunderstorm", "⛈️", "⛈️"],
  96: ["Thunderstorm, hail", "⛈️", "⛈️"],
  99: ["Severe thunderstorm", "⛈️", "⛈️"],
};

function describe(code, isDay = 1) {
  const item = WMO[code] || ["Unknown", "❓", "❓"];
  return { text: item[0], icon: isDay ? item[1] : item[2] };
}

function show(el) { el.classList.remove("hidden"); }
function hide(el) { el.classList.add("hidden"); }

function showMessage(text) {
  const box = $("message");
  box.textContent = text;
  show(box);
}

function clearMessage() { hide($("message")); }

function toUnit(c) {
  return state.unit === "C" ? Math.round(c) : Math.round((c * 9) / 5 + 32);
}

function windUnit(kmh) {
  return state.unit === "C" ? `${Math.round(kmh)} km/h` : `${Math.round(kmh * 0.621)} mph`;
}

async function searchCities(name) {
  const url = `${GEO_URL}?name=${encodeURIComponent(name)}&count=5&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not search for that city.");
  const json = await res.json();
  return json.results || [];
}

async function fetchWeather(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: 7,
  });
  const res = await fetch(`${WEATHER_URL}?${params}`);
  if (!res.ok) throw new Error("Could not load weather data.");
  return res.json();
}

async function loadPlace(place) {
  clearMessage();
  hide(suggestions);
  show($("loader"));
  hide($("current"));
  hide($("forecast-section"));
  try {
    const data = await fetchWeather(place.latitude, place.longitude);
    state.place = place;
    state.data = data;
    localStorage.setItem("skycast-place", JSON.stringify(place));
    render();
  } catch (err) {
    showMessage(navigator.onLine ? err.message : "You appear to be offline.");
  } finally {
    hide($("loader"));
  }
}

function render() {
  const { place, data } = state;
  const c = data.current;
  const info = describe(c.weather_code, c.is_day);

  document.body.classList.toggle("day", !!c.is_day);
  document.body.classList.toggle("night", !c.is_day);

  $("place").textContent = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
  $("local-date").textContent = new Date(c.time).toLocaleString("en-US", {
    weekday: "long", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  $("icon").textContent = info.icon;
  $("temp").textContent = `${toUnit(c.temperature_2m)}°`;
  $("condition").textContent = info.text;
  $("feels").textContent = `${toUnit(c.apparent_temperature)}°`;
  $("humidity").textContent = `${c.relative_humidity_2m}%`;
  $("wind").textContent = windUnit(c.wind_speed_10m);
  $("rain").textContent = `${data.daily.precipitation_probability_max[0] ?? 0}%`;

  const forecast = $("forecast");
  forecast.innerHTML = "";
  data.daily.time.forEach((date, i) => {
    const d = describe(data.daily.weather_code[i]);
    const name = i === 0 ? "Today" : new Date(date + "T00:00").toLocaleDateString("en-US", { weekday: "short" });
    const card = document.createElement("div");
    card.className = "day";
    card.innerHTML = `
      <div class="name">${name}</div>
      <div class="d-icon" title="${d.text}">${d.icon}</div>
      <div class="hi">${toUnit(data.daily.temperature_2m_max[i])}°</div>
      <div class="lo">${toUnit(data.daily.temperature_2m_min[i])}°</div>
      <div class="pop">💧 ${data.daily.precipitation_probability_max[i] ?? 0}%</div>`;
    forecast.appendChild(card);
  });

  $("unit-btn").textContent = state.unit === "C" ? "Switch to °F" : "Switch to °C";
  show($("current"));
  show($("forecast-section"));
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = input.value.trim();
  if (!name) return;
  clearMessage();
  show($("loader"));
  try {
    const results = await searchCities(name);
    hide($("loader"));
    if (results.length === 0) return showMessage(`No city found for "${name}".`);
    if (results.length === 1) return loadPlace(results[0]);
    suggestions.innerHTML = "";
    results.forEach((r) => {
      const li = document.createElement("li");
      li.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
      li.addEventListener("click", () => loadPlace(r));
      suggestions.appendChild(li);
    });
    show(suggestions);
  } catch (err) {
    hide($("loader"));
    showMessage(navigator.onLine ? err.message : "You appear to be offline.");
  }
});

$("locate-btn").addEventListener("click", () => {
  if (!navigator.geolocation) return showMessage("Geolocation is not supported.");
  navigator.geolocation.getCurrentPosition(
    (pos) => loadPlace({
      name: "My Location",
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    }),
    () => showMessage("Location permission denied.")
  );
});

$("unit-btn").addEventListener("click", () => {
  state.unit = state.unit === "C" ? "F" : "C";
  localStorage.setItem("skycast-unit", state.unit);
  if (state.data) render();
});

(function init() {
  state.unit = localStorage.getItem("skycast-unit") || "C";
  const saved = localStorage.getItem("skycast-place");
  if (saved) loadPlace(JSON.parse(saved));
  else searchCities("Mumbai").then((r) => r[0] && loadPlace(r[0])).catch(() => {});
})();