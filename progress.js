
function getProgress() {
    const saved = localStorage.getItem("organoProgress");

    return saved ? JSON.parse(saved) : {
        xp: 0,
        quizzes: 0,
        correct: 0
    };
}

function displayProgress() {
    const data = getProgress();

    const level = Math.floor(data.xp / 100) + 1;
    const levelXP = data.xp % 100;

    const titles = ["Beginner Chemist", "Chemistry Explorer", "Bond Builder", "Reaction Strategist", "Organic Master"];
    const title = titles[Math.min(level - 1, titles.length - 1)];

    document.getElementById("level").textContent =
        "Level " + level + " — " + title;

    document.getElementById("xp").textContent =
        data.xp + " XP";

    document.getElementById("nextLevel").textContent =
        (100 - levelXP) + " XP needed for next level";

    document.getElementById("xpBar").style.width =
        levelXP + "%";

    document.getElementById("quizzes").textContent =
        "Quizzes completed: " + data.quizzes;

    document.getElementById("correct").textContent =
        "Correct answers: " + data.correct;

    // 'attempted' is the real number of questions answered.
    // Older saves did not have it, so fall back to 5 per quiz.
    const attempted = data.attempted || data.quizzes * 5;

    const accuracy = attempted === 0
        ? 0
        : Math.round((data.correct / attempted) * 100);

    document.getElementById("accuracy").textContent =
        "Accuracy: " + accuracy + "%";

    const badges = [];

    if (data.quizzes >= 1) badges.push("🎯 First Quiz");
    if (data.correct >= 5) badges.push("🧠 Chemistry Learner");
    if (data.xp >= 100) badges.push("⭐ Level 2");

    document.getElementById("badges").textContent =
        badges.length ? badges.join("  ") : "Complete a quiz to earn your first badge.";
}

function resetProgress() {
    if (confirm("Are you sure you want to reset your progress?")) {
        localStorage.removeItem("organoProgress");
        displayProgress();
    }
}

displayProgress();
