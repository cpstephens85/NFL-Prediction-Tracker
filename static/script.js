// Team Abbreviations and Colors

const teams = {
    "Arizona Cardinals": ["ARI", "#97233F", "#FFFFFF"],
    "Atlanta Falcons": ["ATL", "#A71930", "#FFFFFF"],
    "Baltimore Ravens": ["BAL", "#241773", "#FFFFFF"],
    "Buffalo Bills": ["BUF", "#00338D", "#FFFFFF"],
    "Carolina Panthers": ["CAR", "#0085CA", "#FFFFFF"],
    "Chicago Bears": ["CHI", "#0B162A", "#FFFFFF"],
    "Cincinnati Bengals": ["CIN", "#FB4F14", "#101820"],
    "Cleveland Browns": ["CLE", "#311D00", "#FFFFFF"],
    "Dallas Cowboys": ["DAL", "#003594", "#FFFFFF"],
    "Denver Broncos": ["DEN", "#FB4F14", "#101820"],
    "Detroit Lions": ["DET", "#0076B6", "#FFFFFF"],
    "Green Bay Packers": ["GB", "#203731", "#FFB612"],
    "Houston Texans": ["HOU", "#03202F", "#FFFFFF"],
    "Indianapolis Colts": ["IND", "#002C5F", "#FFFFFF"],
    "Jacksonville Jaguars": ["JAX", "#006778", "#FFFFFF"],
    "Kansas City Chiefs": ["KC", "#E31837", "#FFFFFF"],
    "Las Vegas Raiders": ["LV", "#000000", "#FFFFFF"],
    "Los Angeles Chargers": ["LAC", "#0080C6", "#FFFFFF"],
    "Los Angeles Rams": ["LAR", "#003594", "#FFD100"],
    "Miami Dolphins": ["MIA", "#008E97", "#FFFFFF"],
    "Minnesota Vikings": ["MIN", "#4F2683", "#FFC62F"],
    "New England Patriots": ["NE", "#002244", "#FFFFFF"],
    "New Orleans Saints": ["NO", "#D3BC8D", "#101820"],
    "New York Giants": ["NYG", "#0B2265", "#FFFFFF"],
    "New York Jets": ["NYJ", "#125740", "#FFFFFF"],
    "Philadelphia Eagles": ["PHI", "#004C54", "#FFFFFF"],
    "Pittsburgh Steelers": ["PIT", "#101820", "#FFB612"],
    "San Francisco 49ers": ["SF", "#AA0000", "#FFFFFF"],
    "Seattle Seahawks": ["SEA", "#002244", "#69BE28"],
    "Tampa Bay Buccaneers": ["TB", "#D50A0A", "#FFFFFF"],
    "Tennessee Titans": ["TEN", "#0C2340", "#FFFFFF"],
    "Washington Commanders": ["WAS", "#5A1414", "#FFB612"]
};


// Application State

let registering = false;
let currentSection = "predictions";
let selectedPredictions = {};
let unsavedChanges = false;

const seasonSelect = document.getElementById("season-select");
const weekSelect = document.getElementById("week-select");


// API Communication

async function apiRequest(url, method = "GET", data = null) {

    const options = { method: method };

    if (data !== null) {
        options.headers = {
            "Content-Type": "application/json"
        };

        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    const result = await response.json();

    if (!response.ok ||
        result.success === false ||
        result.valid === false) {

        throw new Error(
            result.error ||
            result.error_msg ||
            result.message ||
            "Request failed."
        );
    }

    return result;
}


// Messages

function showMessage(id, message, error = false) {

    const element = document.getElementById(id);

    element.textContent = message;
    element.className = error ? "error" : "success";
}


// Authentication

document.getElementById("auth-toggle").addEventListener("click", () => {

    registering = !registering;

    document.getElementById("auth-title").textContent =
        registering ? "Create Account" : "Log In";

    document.getElementById("auth-submit").textContent =
        registering ? "Create Account" : "Log In";

    document.getElementById("auth-prompt").textContent =
        registering
            ? "Already have an account?"
            : "Don't have an account?";

    document.getElementById("auth-toggle").textContent =
        registering ? "Log In" : "Create Account";

    showMessage("auth-message", "");
});


document.getElementById("auth-form").addEventListener("submit", async (event) => {

    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    try {

        if (registering) {

            await apiRequest("/api/register", "POST", {
                username: username,
                password: password
            });

            document.getElementById("auth-toggle").click();

            showMessage(
                "auth-message",
                "Account created successfully. Please log in."
            );

        } else {

            const response = await apiRequest("/api/login", "POST", {
                username: username,
                password: password
            });

            await showApplication(response.username);
        }

        document.getElementById("password").value = "";

    } catch (error) {

        showMessage("auth-message", error.message, true);
    }
});


async function showApplication(username) {

    document.getElementById("auth-section").hidden = true;
    document.getElementById("app-section").hidden = false;

    document.getElementById("display-username").textContent = username;

    await showSection("predictions");
}


document.getElementById("logout-button").addEventListener("click", async () => {

    if (!confirmDiscard()) {
        return;
    }

    try {

        await apiRequest("/api/logout", "POST");

        selectedPredictions = {};
        unsavedChanges = false;

        document.getElementById("app-section").hidden = true;
        document.getElementById("auth-section").hidden = false;

        document.getElementById("auth-form").reset();

        showMessage("auth-message", "Logged out successfully.");

    } catch (error) {

        showMessage("app-message", error.message, true);
    }
});


// Season and Week Selection

function initializeFilters() {

    const currentYear = new Date().getFullYear();

    for (let year = currentYear; year >= 2021; year--) {

        const option = document.createElement("option");

        option.value = year;
        option.textContent = year;

        seasonSelect.appendChild(option);
    }

    for (let week = 1; week <= 18; week++) {

        const option = document.createElement("option");

        option.value = week;
        option.textContent = "Week " + week;

        weekSelect.appendChild(option);
    }

    seasonSelect.value = currentYear;
    weekSelect.value = 13;
}


let previousSeason;
let previousWeek;


seasonSelect.addEventListener("change", async () => {

    if (!confirmDiscard()) {
        seasonSelect.value = previousSeason;
        return;
    }

    previousSeason = seasonSelect.value;
    await loadCurrentSection();
});


weekSelect.addEventListener("change", async () => {

    if (!confirmDiscard()) {
        weekSelect.value = previousWeek;
        return;
    }

    previousWeek = weekSelect.value;
    await loadCurrentSection();
});


function getQuery() {

    return `season=${seasonSelect.value}&week=${weekSelect.value}`;
}


// Navigation

function confirmDiscard() {

    if (unsavedChanges) {

        return confirm(
            "You have unsaved predictions. Leave without saving?"
        );
    }

    return true;
}


async function showSection(section) {

    if (!confirmDiscard()) {
        return;
    }

    currentSection = section;
    unsavedChanges = false;

    for (const name of ["predictions", "results", "progress"]) {

        document.getElementById(name + "-section").hidden =
            name !== section;

        document.getElementById(name + "-nav").classList.toggle(
            "active", name === section
        );
    }

    document.getElementById("week-filter").hidden =
        section === "progress";

    await loadCurrentSection();
}


document.getElementById("predictions-nav").addEventListener(
    "click", () => showSection("predictions")
);

document.getElementById("results-nav").addEventListener(
    "click", () => showSection("results")
);

document.getElementById("progress-nav").addEventListener(
    "click", () => showSection("progress")
);


async function loadCurrentSection() {

    unsavedChanges = false;

    showMessage("app-message", "Loading...");

    try {

        if (currentSection === "predictions") {
            await loadPredictions();
        } else if (currentSection === "results") {
            await loadResults();
        } else {
            await loadProgress();
        }

        showMessage("app-message", "");

    } catch (error) {

        showMessage("app-message", error.message, true);
    }
}


// Team Display

function teamAbbreviation(name) {

    return teams[name] ? teams[name][0] : name;
}


function teamHTML(name, location, score = null) {

    const team = teams[name] || ["NFL", "#173451", "#FFFFFF"];

    return `
        <div class="team">

            <div class="team-badge"
                 style="background-color: ${team[1]};
                        color: ${team[2]}">

                ${team[0]}

            </div>

            <div class="team-name">${name}</div>
            <div class="team-location">${location}</div>

            ${score !== null
                ? `<div class="team-score">${score}</div>`
                : ""}

        </div>
    `;
}


// Make Predictions

async function loadPredictions() {

    const container = document.getElementById("games-container");

    container.innerHTML = "";

    selectedPredictions = {};

    const query = getQuery();

    const [schedule, saved] = await Promise.all([
        apiRequest("/api/schedule?" + query),
        apiRequest("/api/predictions?" + query)
    ]);

    for (const prediction of saved.predictions) {

        selectedPredictions[prediction.game_id] =
            prediction.prediction;
    }

    if (schedule.games.length === 0) {

        container.innerHTML =
            '<p class="empty-message">No games available.</p>';

        return;
    }

    for (const game of schedule.games) {

        const card = document.createElement("div");

        card.className = "game-card";

        card.innerHTML = `
            <div class="game-date">${game.formatted_date}</div>

            <div class="matchup">

                ${teamHTML(game.away_team, "Away")}

                <span class="vs">VS</span>

                ${teamHTML(game.home_team, "Home")}

            </div>

            <div class="pick-options"></div>
        `;

        const options = card.querySelector(".pick-options");

        for (const name of [game.away_team, game.home_team]) {

            const button = document.createElement("button");

            button.className = "pick-button";

            button.textContent = "Pick " + teamAbbreviation(name);

            if (selectedPredictions[game.game_id] === name) {
                button.classList.add("selected");
            }

            button.addEventListener("click", () => {

                selectedPredictions[game.game_id] = name;

                unsavedChanges = true;

                for (const option of options.children) {
                    option.classList.remove("selected");
                }

                button.classList.add("selected");
            });

            options.appendChild(button);
        }

        container.appendChild(card);
    }
}


// Save Predictions

document.getElementById("save-predictions").addEventListener("click", async () => {

    const predictions = Object.entries(selectedPredictions).map(
        ([game_id, prediction]) => ({
            game_id: game_id,
            prediction: prediction
        })
    );

    if (predictions.length === 0) {

        showMessage(
            "app-message",
            "Please select at least one team.",
            true
        );

        return;
    }

    try {

        const response = await apiRequest("/api/predictions", "POST", {

            season: Number(seasonSelect.value),
            week: Number(weekSelect.value),
            predictions: predictions
        });

        unsavedChanges = false;

        showMessage("app-message", response.message);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    } catch (error) {

        showMessage("app-message", error.message, true);
    }
});


// Predictions and Results

async function loadResults() {

    const container = document.getElementById("results-container");

    container.innerHTML = "";

    const query = getQuery();

    const [schedule, results, evaluation] = await Promise.all([
        apiRequest("/api/schedule?" + query),
        apiRequest("/api/results?" + query),
        apiRequest("/api/evaluate?" + query)
    ]);

    document.getElementById("weekly-correct").textContent =
        evaluation.correct_count;

    document.getElementById("weekly-incorrect").textContent =
        evaluation.incorrect_count;

    document.getElementById("weekly-accuracy").textContent =
        evaluation.percentage + "%";

    if (schedule.games.length === 0) {

        container.innerHTML =
            '<p class="empty-message">No games available.</p>';

        return;
    }

    for (const game of schedule.games) {

        const result = results.games.find(
            item => item.game_id === game.game_id
        );

        const prediction = evaluation.evaluations.find(
            item => item.game_id === game.game_id
        );

        const status = prediction
            ? prediction.status
            : "No Prediction";

        let statusClass = "pending";

        if (status === "Correct") {
            statusClass = "correct";
        } else if (status === "Incorrect") {
            statusClass = "incorrect";
        }

        const card = document.createElement("div");

        card.className = "game-card";

        card.innerHTML = `
            <div class="game-date">${game.formatted_date}</div>

            <div class="matchup">

                ${teamHTML(
                    game.away_team,
                    "Away",
                    result ? result.away_score : null
                )}

                <span class="vs">VS</span>

                ${teamHTML(
                    game.home_team,
                    "Home",
                    result ? result.home_score : null
                )}

            </div>

            <div class="result-details">

                <p>
                    <strong>Your Pick:</strong>
                    ${prediction ? prediction.prediction : "None"}
                </p>

                <p>
                    <strong>Winner:</strong>
                    ${result ? result.winner : "Pending"}
                </p>

                <span class="result-status ${statusClass}">
                    ${status}
                </span>

            </div>
        `;

        container.appendChild(card);
    }
}


// Season Progress

async function loadProgress() {

    const response = await apiRequest(
        "/api/progress?season=" + seasonSelect.value
    );

    document.getElementById("season-correct").textContent =
        response.count;

    document.getElementById("season-total").textContent =
        response.total;

    document.getElementById("season-accuracy").textContent =
        response.percentage + "%";

    document.getElementById("accuracy-progress").value =
        response.percentage;

    document.getElementById("progress-summary").textContent =
        `${response.count} out of ${response.total} predictions correct.`;
}


// Unsaved Changes Warning

window.addEventListener("beforeunload", (event) => {

    if (unsavedChanges) {

        event.preventDefault();
        event.returnValue = "";
    }
});


// Initialize Application

async function initialize() {

    initializeFilters();

    previousSeason = seasonSelect.value;
    previousWeek = weekSelect.value;

    try {

        const response = await apiRequest("/api/session");

        if (response.logged_in) {

            await showApplication(response.username);
        }

    } catch (error) {

        showMessage("auth-message", error.message, true);
    }
}

initialize();