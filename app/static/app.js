const ROOM_IMAGES = {
  Standard: "/static/images/standard.jpg",
  Deluxe: "/static/images/deluxe.jpg",
  "Executive Suite": "/static/images/executive.jpg",
  "Family Suite": "/static/images/family.jpg",
  Penthouse: "/static/images/penthouse.jpg",
};

const AMENITY_LABELS = {
  wifi: "Wi-Fi",
  ac: "AC",
  breakfast: "Breakfast",
  balcony: "Balcony",
  bathtub: "Bathtub",
  smart_tv: "Smart TV",
  coffee_maker: "Coffee maker",
  gym_access: "Gym access",
};

const PRESETS = {
  expo: {
    guests: 1,
    max_budget: 8500,
    strict_budget: true,
    preferred_room_type: "Deluxe",
    preferred_bed_type: "king",
    preferred_view: "city",
    required_amenities: ["wifi", "coffee_maker"],
    needs_workspace: true,
    prefers_quiet: true,
    top_k: 3,
  },
  golf: {
    guests: 2,
    max_budget: 14500,
    strict_budget: true,
    preferred_room_type: "Executive Suite",
    preferred_bed_type: "king",
    preferred_view: "golf",
    required_amenities: ["wifi", "breakfast", "balcony"],
    needs_workspace: false,
    prefers_quiet: true,
    top_k: 3,
  },
  family: {
    guests: 4,
    max_budget: 17500,
    strict_budget: true,
    preferred_room_type: "Family Suite",
    preferred_bed_type: "",
    preferred_view: "garden",
    required_amenities: ["wifi", "ac", "breakfast", "bathtub"],
    needs_workspace: false,
    prefers_quiet: false,
    top_k: 3,
  },
  transit: {
    guests: 1,
    max_budget: 4500,
    strict_budget: true,
    preferred_room_type: "Standard",
    preferred_bed_type: "",
    preferred_view: "",
    required_amenities: ["wifi", "ac"],
    needs_workspace: false,
    prefers_quiet: false,
    top_k: 3,
  },
};

const form = document.getElementById("preferences-form");
const budgetRange = document.getElementById("budget-range");
const budgetInput = document.getElementById("max_budget");
const moreFilters = document.getElementById("more-filters");
const toggleMoreBtn = document.getElementById("toggle-more");
const submitBtn = document.getElementById("submit-btn");
const resultsList = document.getElementById("results-list");
const summaryTitle = document.getElementById("summary-title");
const summaryMeta = document.getElementById("summary-meta");

const heroBand = document.getElementById("hero-band");
const navRecommend = document.getElementById("nav-recommend");
const navCatalog = document.getElementById("nav-catalog");
const viewRecommend = document.getElementById("view-recommend");
const viewCatalog = document.getElementById("view-catalog");

const catalogType = document.getElementById("catalog-type");
const catalogMaxPrice = document.getElementById("catalog-max-price");
const catalogMinGuests = document.getElementById("catalog-min-guests");
const catalogGrid = document.getElementById("catalog-grid");

const modal = document.getElementById("room-modal");
const modalBody = document.getElementById("modal-body");
const modalClose = document.getElementById("modal-close");

let latestRoomsMap = new Map();

function formatINR(amount) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text);
  return div.innerHTML;
}

function roomPhotoUrl(room) {
  return ROOM_IMAGES[room.room_type] || ROOM_IMAGES.Deluxe;
}

function formatAmenityList(amenities) {
  return amenities
    .map((a) => AMENITY_LABELS[a] || a.replace(/_/g, " "))
    .join(" · ");
}

function syncBudget(value) {
  const num = Math.max(1000, Number(value) || 3500);
  budgetRange.value = String(Math.min(25000, Math.max(3500, num)));
  budgetInput.value = String(num);
}

budgetRange.addEventListener("input", (e) => syncBudget(e.target.value));
budgetInput.addEventListener("input", (e) => syncBudget(e.target.value));

toggleMoreBtn.addEventListener("click", () => {
  const isHidden = moreFilters.classList.toggle("hidden");
  toggleMoreBtn.setAttribute("aria-expanded", String(!isHidden));
  toggleMoreBtn.textContent = isHidden ? "More filters" : "Fewer filters";
});

function setFormValues(values) {
  document.getElementById("guests").value = String(values.guests);
  syncBudget(values.max_budget);
  document.getElementById("strict_budget").checked = values.strict_budget;
  document.getElementById("preferred_room_type").value = values.preferred_room_type || "";
  document.getElementById("preferred_bed_type").value = values.preferred_bed_type || "";
  document.getElementById("preferred_view").value = values.preferred_view || "";
  document.getElementById("needs_workspace").checked = Boolean(values.needs_workspace);
  document.getElementById("prefers_quiet").checked = Boolean(values.prefers_quiet);
  document.getElementById("top_k").value = String(values.top_k || 3);

  const selected = new Set(values.required_amenities || []);
  document.querySelectorAll("#amenity-grid input").forEach((el) => {
    el.checked = selected.has(el.value);
  });
}

function readPayload() {
  const amenities = Array.from(document.querySelectorAll("#amenity-grid input:checked")).map((el) => el.value);
  return {
    guests: Number(document.getElementById("guests").value),
    max_budget: Number(budgetInput.value),
    strict_budget: document.getElementById("strict_budget").checked,
    preferred_room_type: document.getElementById("preferred_room_type").value || null,
    preferred_bed_type: document.getElementById("preferred_bed_type").value || null,
    preferred_view: document.getElementById("preferred_view").value || null,
    required_amenities: amenities,
    needs_workspace: document.getElementById("needs_workspace").checked,
    prefers_quiet: document.getElementById("prefers_quiet").checked,
    top_k: Number(document.getElementById("top_k").value),
  };
}

function summarizeFit(reasons) {
  if (!reasons || reasons.length === 0) return "Matches your core guest capacity and stay filters.";
  return reasons.slice(0, 3).join(" · ");
}

function renderRankedCard(room, idx) {
  latestRoomsMap.set(room.room_id, room);
  const photo = roomPhotoUrl(room);
  const topTag = idx === 0 ? `<span class="photo-tag">Best fit for your stay</span>` : "";

  return `
    <article class="stay-card ${idx === 0 ? "top-choice" : ""}">
      <div class="stay-photo">
        <img src="${photo}" alt="${escapeHtml(room.name)}" loading="lazy" />
        ${topTag}
      </div>
      <div class="stay-body">
        <div>
          <div class="stay-top">
            <div>
              <div class="stay-kicker">${escapeHtml(room.sector)} · ${escapeHtml(room.room_type)}</div>
              <h3 class="stay-name">${escapeHtml(room.name)}</h3>
              <p class="stay-landmark">${escapeHtml(room.landmark)}</p>
            </div>
            <div class="stay-price-box">
              <span class="stay-price">${formatINR(room.price_per_night)}</span>
              <span class="stay-per">per night</span>
            </div>
          </div>

          <div class="stay-meta" style="margin-top: 10px;">
            <span>Up to <strong>${room.max_guests}</strong> ${room.max_guests === 1 ? "guest" : "guests"}</span>
            <span><strong>${escapeHtml(room.bed_type)}</strong> bed</span>
            <span><strong>${escapeHtml(room.view)}</strong> view</span>
            <span>Floor <strong>${room.floor}</strong></span>
            <span>Quietness <strong>${room.quiet_score}/10</strong></span>
            <span>Rating <strong>${room.rating.toFixed(1)}</strong></span>
          </div>
        </div>

        <div class="fit-line">${escapeHtml(summarizeFit(room.match_reasons))}</div>

        <div class="stay-bottom">
          <div class="stay-amenities">${escapeHtml(formatAmenityList(room.amenities))}</div>
          <div class="stay-actions">
            <span class="fit-score">${Math.round(room.match_score)}% match</span>
            <button type="button" class="btn-detail" data-room-id="${escapeHtml(room.room_id)}">Room details</button>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderDirectoryCard(room) {
  latestRoomsMap.set(room.room_id, room);
  return `
    <article class="dir-card">
      <img src="${roomPhotoUrl(room)}" alt="${escapeHtml(room.name)}" loading="lazy" />
      <div class="dir-body">
        <div>
          <div class="stay-kicker">${escapeHtml(room.sector)} · ${escapeHtml(room.room_type)}</div>
          <h3 class="stay-name">${escapeHtml(room.name)}</h3>
          <p class="stay-landmark">${escapeHtml(room.landmark)}</p>
        </div>
        <div class="stay-meta">
          <span><strong>${room.max_guests}</strong> ${room.max_guests === 1 ? "guest" : "guests"}</span>
          <span><strong>${escapeHtml(room.bed_type)}</strong> bed</span>
          <span><strong>${escapeHtml(room.view)}</strong> view</span>
          <span>Rating <strong>${room.rating.toFixed(1)}</strong></span>
        </div>
        <div class="stay-amenities">${escapeHtml(formatAmenityList(room.amenities))}</div>
        <div class="dir-foot">
          <div>
            <span class="stay-price">${formatINR(room.price_per_night)}</span>
            <span class="stay-per">per night</span>
          </div>
          <button type="button" class="btn-detail" data-room-id="${escapeHtml(room.room_id)}">View room</button>
        </div>
      </div>
    </article>
  `;
}

function openRoomModal(roomId) {
  const room = latestRoomsMap.get(roomId);
  if (!room) return;

  const reasonsBlock = Array.isArray(room.match_reasons) && room.match_reasons.length > 0
    ? `
      <div style="margin-top: 14px;">
        <span class="ctrl-label">Why this room fits your preferences (${room.match_score.toFixed(1)} / 100)</span>
        <ul style="margin: 6px 0 0; padding-left: 18px; font-size: 0.88rem; color: var(--ink);">
          ${room.match_reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
        </ul>
      </div>
    `
    : "";

  modalBody.innerHTML = `
    <img class="modal-hero" src="${roomPhotoUrl(room)}" alt="${escapeHtml(room.name)}" />
    <div class="modal-content">
      <div class="stay-kicker">${escapeHtml(room.sector)} · ${escapeHtml(room.room_type)} · ${escapeHtml(room.room_id)}</div>
      <h3 id="modal-title">${escapeHtml(room.name)}</h3>
      <p class="stay-landmark">${escapeHtml(room.landmark)}</p>

      <div class="stay-meta" style="margin: 14px 0;">
        <span>Rate: <strong>${formatINR(room.price_per_night)} / night</strong></span>
        <span>Capacity: <strong>${room.max_guests} guests</strong></span>
        <span>Bed: <strong>${escapeHtml(room.bed_type)}</strong></span>
        <span>Floor: <strong>${room.floor}</strong></span>
        <span>Quiet score: <strong>${room.quiet_score}/10</strong></span>
        <span>Workspace: <strong>${room.workspace_ready ? "Dedicated desk" : "Standard table"}</strong></span>
      </div>

      <div class="stay-amenities">${escapeHtml(formatAmenityList(room.amenities))}</div>
      ${reasonsBlock}

      <div class="hold-box">
        <span class="ctrl-label">Hold inquiry for Greater Noida stay</span>
        <form id="hold-form" class="hold-row">
          <input type="text" placeholder="Your name" required />
          <input type="date" required />
          <button type="submit" class="btn-solid">Request hold</button>
        </form>
        <div id="hold-status" class="hold-confirmed hidden"></div>
      </div>
    </div>
  `;

  modal.classList.remove("hidden");

  document.getElementById("hold-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const status = document.getElementById("hold-status");
    status.textContent = `Hold request noted for ${room.name} (${room.room_id}) at ${formatINR(room.price_per_night)}/night. Front desk confirmation is simulated in this local demo.`;
    status.classList.remove("hidden");
  });
}

modalClose.addEventListener("click", () => modal.classList.add("hidden"));
modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") modal.classList.add("hidden");
});

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-room-id]");
  if (btn) openRoomModal(btn.dataset.roomId);
});

async function runRecommendation() {
  const payload = readPayload();
  submitBtn.disabled = true;
  submitBtn.textContent = "Finding rooms...";

  try {
    const res = await fetch("/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Request failed" }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }

    const data = await res.json();
    summaryTitle.textContent =
      data.total_matches > 0
        ? `${data.recommendations.length} recommended ${data.recommendations.length === 1 ? "room" : "rooms"} (${data.total_matches} eligible)`
        : "No rooms fit every strict filter";

    const notes = [
      `${payload.guests} ${payload.guests === 1 ? "guest" : "guests"}`,
      `${formatINR(payload.max_budget)}/night ${payload.strict_budget ? "limit" : "target"}`,
    ];
    if (payload.preferred_room_type) notes.push(payload.preferred_room_type);
    if (payload.preferred_view) notes.push(`${payload.preferred_view} view`);
    summaryMeta.textContent = notes.join(" · ");

    if (data.recommendations.length === 0) {
      resultsList.innerHTML = `
        <div class="empty-box">
          <h3>Nothing matched that exact budget and occupancy</h3>
          <p>Allow soft budget scoring or widen your nightly limit to compare nearby rooms in Greater Noida.</p>
          <button type="button" class="btn-outline" id="relax-budget-btn">Include rooms slightly over budget</button>
        </div>
      `;
      document.getElementById("relax-budget-btn").addEventListener("click", () => {
        document.getElementById("strict_budget").checked = false;
        runRecommendation();
      });
      return;
    }

    resultsList.innerHTML = data.recommendations.map(renderRankedCard).join("");
  } catch (err) {
    resultsList.innerHTML = `
      <div class="empty-box">
        <h3>Unable to fetch rooms</h3>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Find rooms";
  }
}

async function loadCatalog() {
  const params = new URLSearchParams();
  if (catalogType.value) params.set("room_type", catalogType.value);
  if (catalogMaxPrice.value) params.set("max_price", catalogMaxPrice.value);
  if (catalogMinGuests.value) params.set("min_guests", catalogMinGuests.value);

  const query = params.toString();
  const res = await fetch(`/rooms${query ? `?${query}` : ""}`);
  if (!res.ok) return;
  const rooms = await res.json();

  if (rooms.length === 0) {
    catalogGrid.innerHTML = `
      <div class="empty-box" style="grid-column: 1 / -1;">
        <h3>No rooms match those filters</h3>
        <p>Clear a filter above to see all Greater Noida stays.</p>
      </div>
    `;
    return;
  }

  catalogGrid.innerHTML = rooms.map(renderDirectoryCard).join("");
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  runRecommendation();
});

document.getElementById("reset-btn").addEventListener("click", () => {
  document.querySelectorAll(".trip-chip").forEach((c) => c.classList.remove("selected"));
  setFormValues({
    guests: 2,
    max_budget: 14000,
    strict_budget: true,
    preferred_room_type: "",
    preferred_bed_type: "",
    preferred_view: "",
    required_amenities: ["wifi", "ac", "breakfast"],
    needs_workspace: false,
    prefers_quiet: true,
    top_k: 3,
  });
  runRecommendation();
});

document.querySelectorAll(".trip-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".trip-chip").forEach((c) => c.classList.remove("selected"));
    btn.classList.add("selected");
    const preset = PRESETS[btn.dataset.preset];
    if (preset) {
      setFormValues(preset);
      runRecommendation();
    }
  });
});

navRecommend.addEventListener("click", () => {
  navRecommend.classList.add("active");
  navCatalog.classList.remove("active");
  heroBand.classList.remove("hidden");
  viewRecommend.classList.remove("hidden");
  viewCatalog.classList.add("hidden");
  window.scrollTo({ top: 0, behavior: "instant" });
});

navCatalog.addEventListener("click", () => {
  navCatalog.classList.add("active");
  navRecommend.classList.remove("active");
  heroBand.classList.add("hidden");
  viewCatalog.classList.remove("hidden");
  viewRecommend.classList.add("hidden");
  window.scrollTo({ top: 0, behavior: "instant" });
  loadCatalog();
});

[catalogType, catalogMaxPrice, catalogMinGuests].forEach((el) => {
  el.addEventListener("input", loadCatalog);
  el.addEventListener("change", loadCatalog);
});

runRecommendation();
