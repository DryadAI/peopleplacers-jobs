// ============================================================
// People Placers — Anonymous Legal Job Board
// app.js
//
// TODO: Replace API_URL with the Google Apps Script web app
//       deployment URL after deploying backend/Code.gs.
//       Example: "https://script.google.com/macros/s/YOUR_ID/exec"
// ============================================================

const API_URL = "https://script.google.com/macros/s/AKfycbxW3QAdkVfM80rXW2fDVuKYc5H9UFg1IZ_K986CvZprh9T-If7kmHs5H1fr9OepZv8c4A/exec";

// ---- State ------------------------------------------------

let allJobs = [];
let activeFormCard = null; // tracks which card has an open inline form

// ---- DOM refs ---------------------------------------------

const skeletonGrid    = document.getElementById("skeleton-grid");
const cardsContainer  = document.getElementById("cards-container");
const errorState      = document.getElementById("error-state");
const noDataState     = document.getElementById("no-data-state");
const emptyState      = document.getElementById("empty-state");
const resultCount     = document.getElementById("result-count");
const searchInput     = document.getElementById("search-input");
const locationSelect  = document.getElementById("location-select");
const btnRetry        = document.getElementById("btn-retry");
const btnClearFilters = document.getElementById("btn-clear-filters");

// ---- Init -------------------------------------------------

document.addEventListener("DOMContentLoaded", function () {
  loadJobs();

  searchInput.addEventListener("input", filterJobs);
  locationSelect.addEventListener("change", filterJobs);

  btnRetry.addEventListener("click", function () {
    hideAllStates();
    showLoadingState();
    loadJobs();
  });

  btnClearFilters.addEventListener("click", function () {
    searchInput.value = "";
    locationSelect.value = "";
    filterJobs();
  });
});

// ---- Data Fetch -------------------------------------------

async function loadJobs() {
  showLoadingState();
  try {
    const res  = await fetch(API_URL + "?action=jobs");
    const data = await res.json();

    allJobs = data.jobs || [];

    hideAllStates();

    if (allJobs.length === 0) {
      noDataState.hidden = false;
      updateCount(0, 0);
      return;
    }

    populateLocationFilter(allJobs);
    renderJobs(allJobs);
    updateCount(allJobs.length, allJobs.length);

  } catch (err) {
    hideAllStates();
    showErrorState();
  }
}

// ---- Rendering --------------------------------------------

function renderJobs(jobs) {
  cardsContainer.innerHTML = "";
  activeFormCard = null;

  if (jobs.length === 0) {
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;

  jobs.forEach(function (job) {
    cardsContainer.appendChild(buildCard(job));
  });
}

/**
 * Builds and returns a job card element.
 * job.id is captured in the event-listener closure for POST payloads only.
 * It is never rendered as visible text or placed in the DOM.
 */
function buildCard(job) {
  var card = document.createElement("article");
  card.className = "job-card";

  // Badge derived from title keywords — no practice area field in API
  var badge = derivePracticeArea(job.title);

  // Top row: badge + location
  var topRow = document.createElement("div");
  topRow.className = "card-top";

  var badgeEl = document.createElement("span");
  badgeEl.className = "practice-badge";
  badgeEl.textContent = badge;

  var locationEl = document.createElement("span");
  locationEl.className = "card-location";
  locationEl.textContent = job.location || "";

  topRow.appendChild(badgeEl);
  topRow.appendChild(locationEl);

  // Title
  var titleEl = document.createElement("h2");
  titleEl.className = "card-title";
  titleEl.textContent = job.title;

  // Meta: firm alias + posted date
  var metaEl = document.createElement("div");
  metaEl.className = "card-meta";

  var firmEl = document.createElement("span");
  firmEl.className = "card-firm";
  firmEl.textContent = job.firm || "";

  var postedEl = document.createElement("span");
  postedEl.className = "card-posted";
  if (job.posted) {
    postedEl.textContent = "Posted: " + formatDate(job.posted);
  }

  metaEl.appendChild(firmEl);
  if (job.posted) metaEl.appendChild(postedEl);

  card.appendChild(topRow);
  card.appendChild(titleEl);
  card.appendChild(metaEl);

  // Description (optional — only present if scrubbing passed)
  if (job.description) {
    var descWrap = document.createElement("div");
    descWrap.className = "card-description";

    var descText = document.createElement("p");
    descText.textContent = job.description;

    var btnExpand = document.createElement("button");
    btnExpand.className = "btn-expand";
    btnExpand.textContent = "Show more";
    btnExpand.addEventListener("click", function () {
      var expanded = descText.classList.toggle("expanded");
      btnExpand.textContent = expanded ? "Show less" : "Show more";
    });

    descWrap.appendChild(descText);
    descWrap.appendChild(btnExpand);
    card.appendChild(descWrap);
  }

  // Request Details button
  var btnRequest = document.createElement("button");
  btnRequest.className = "btn-request";
  btnRequest.textContent = "Request Details \u2192";
  btnRequest.addEventListener("click", function () {
    toggleRequestForm(card, job);
  });

  card.appendChild(btnRequest);

  return card;
}

// ---- Request Details Form ---------------------------------

/**
 * Expands an inline form on the given card.
 * Only one form can be open at a time — clicking another card
 * closes the previously open form.
 */
function toggleRequestForm(card, job) {
  // Close any previously open form
  if (activeFormCard && activeFormCard !== card) {
    closeForm(activeFormCard);
  }

  var existing = card.querySelector(".request-form-wrap");
  if (existing) {
    // Toggle: already open → close
    existing.remove();
    activeFormCard = null;
    return;
  }

  // Build inline form
  var formWrap = document.createElement("div");
  formWrap.className = "request-form-wrap";

  var nameLabel = document.createElement("label");
  nameLabel.textContent = "Your name";
  var nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.autocomplete = "name";
  nameInput.maxLength = 200;
  nameLabel.appendChild(nameInput);

  var emailLabel = document.createElement("label");
  emailLabel.textContent = "Your email";
  var emailInput = document.createElement("input");
  emailInput.type = "email";
  emailInput.autocomplete = "email";
  emailInput.maxLength = 200;
  emailLabel.appendChild(emailInput);

  var btnSubmit = document.createElement("button");
  btnSubmit.className = "btn-submit";
  btnSubmit.type = "button";
  btnSubmit.textContent = "Submit Request";

  btnSubmit.addEventListener("click", function () {
    submitRequest(job, nameInput, emailInput, btnSubmit, formWrap);
  });

  formWrap.appendChild(nameLabel);
  formWrap.appendChild(emailLabel);
  formWrap.appendChild(btnSubmit);

  card.appendChild(formWrap);
  activeFormCard = card;
  nameInput.focus();
}

function closeForm(card) {
  var form = card.querySelector(".request-form-wrap");
  if (form) form.remove();
}

async function submitRequest(job, nameInput, emailInput, btnSubmit, formWrap) {
  var name  = sanitizeInput(nameInput.value);
  var email = sanitizeInput(emailInput.value);

  if (!name || !email) {
    showFormMessage(formWrap, "Please enter your name and email.", false);
    return;
  }

  btnSubmit.disabled = true;
  btnSubmit.textContent = "Sending…";

  // job.id is sent in the payload only — it is never rendered in the DOM
  var payload = {
    jobTitle:  job.title,
    firmAlias: job.firm,
    location:  job.location,
    jobId:     String(job.id),
    recruiter: name + " \u2014 " + email
  };

  try {
    var res = await fetch(API_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload)
    });
    var data = await res.json();

    if (data && data.success) {
      formWrap.innerHTML = "";
      var successMsg = document.createElement("p");
      successMsg.className = "form-success";
      successMsg.textContent = "\u2713 Request sent. Staff will follow up shortly.";
      formWrap.appendChild(successMsg);
      activeFormCard = null;
    } else {
      showFormMessage(formWrap, "Unable to submit. Please email staff@peopleplacers.us directly.", false);
      btnSubmit.disabled = false;
      btnSubmit.textContent = "Submit Request";
    }
  } catch (err) {
    showFormMessage(formWrap, "Unable to submit. Please email staff@peopleplacers.us directly.", false);
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Submit Request";
  }
}

function showFormMessage(formWrap, message, success) {
  var existing = formWrap.querySelector(".form-success, .form-error");
  if (existing) existing.remove();

  var msg = document.createElement("p");
  msg.className = success ? "form-success" : "form-error";
  msg.textContent = message;
  formWrap.appendChild(msg);
}

// ---- Filtering --------------------------------------------

function filterJobs() {
  var query    = searchInput.value.toLowerCase().trim();
  var location = locationSelect.value;

  var filtered = allJobs.filter(function (job) {
    var matchesQuery = !query ||
      (job.title    || "").toLowerCase().includes(query) ||
      (job.location || "").toLowerCase().includes(query) ||
      (job.description || "").toLowerCase().includes(query);

    var matchesLocation = !location || job.location === location;

    return matchesQuery && matchesLocation;
  });

  emptyState.hidden = true;
  renderJobs(filtered);
  updateCount(filtered.length, allJobs.length);
}

// ---- Location Dropdown ------------------------------------

function populateLocationFilter(jobs) {
  var seen = {};
  jobs.forEach(function (job) {
    if (job.location && !seen[job.location]) {
      seen[job.location] = true;
      var opt = document.createElement("option");
      opt.value       = job.location;
      opt.textContent = job.location;
      locationSelect.appendChild(opt);
    }
  });
}

// ---- UI State Helpers -------------------------------------

function showLoadingState() {
  skeletonGrid.hidden = false;
  cardsContainer.innerHTML = "";
  emptyState.hidden   = true;
  errorState.hidden   = true;
  noDataState.hidden  = true;
}

function hideAllStates() {
  skeletonGrid.hidden = true;
  emptyState.hidden   = true;
  errorState.hidden   = true;
  noDataState.hidden  = true;
}

function showErrorState() {
  errorState.hidden = false;
}

function updateCount(shown, total) {
  if (total === 0) {
    resultCount.textContent = "";
    return;
  }
  resultCount.textContent = shown === total
    ? "Showing " + total + " " + plural(total, "role", "roles")
    : "Showing " + shown + " of " + total + " " + plural(total, "role", "roles");
}

// ---- Utilities --------------------------------------------

/**
 * Strips HTML tags and trims to 200 characters.
 * Used before including user input in POST payloads.
 */
function sanitizeInput(val) {
  return String(val || "")
    .replace(/<[^>]*>/g, "")
    .trim()
    .substring(0, 200);
}

/**
 * Derives a practice area label from a job title using keyword matching.
 * Falls back to "Legal" if no keyword matches.
 */
function derivePracticeArea(title) {
  var t = (title || "").toLowerCase();
  if (/litigation|trial|dispute|arbitrat/.test(t))                      return "Litigation";
  if (/corporate|m&a|merger|acquisition|transact/.test(t))              return "Corporate";
  if (/intellectual property|patent|trademark|copyright|\bip\b/.test(t)) return "IP";
  if (/real estate|property/.test(t))                                    return "Real Estate";
  if (/labor|employment|hr |human resource/.test(t))                     return "Labor & Employment";
  if (/tax|fiscal/.test(t))                                              return "Tax";
  if (/bankrupt|restructur|insolvenc/.test(t))                           return "Restructuring";
  if (/securities|capital market|regulatory|compliance/.test(t))        return "Regulatory";
  if (/finance|banking|credit|lending/.test(t))                         return "Finance";
  if (/environment|climate/.test(t))                                     return "Environmental";
  if (/antitrust|competition/.test(t))                                   return "Antitrust";
  if (/privacy|data protection|cybersecurity/.test(t))                  return "Privacy & Data";
  if (/health|healthcare|pharma|life science/.test(t))                  return "Healthcare";
  return "Legal";
}

function formatDate(str) {
  if (!str) return "";
  var d = new Date(str);
  if (isNaN(d.getTime())) return str; // return raw string if not parseable
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function plural(n, singular, pluralForm) {
  return n === 1 ? singular : pluralForm;
}
