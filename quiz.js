const questions = [
    {
        question: "What is the functional group of alcohols?",
        options: ["-CHO", "-OH", "-COOH", "-NH2"],
        answer: 1,
        explanation: "Alcohols contain a hydroxyl (-OH) group attached to a saturated carbon."
    },
    {
        question: "What is the molecular formula of ethene?",
        options: ["C2H6", "C2H4", "C2H2", "CH4"],
        answer: 1,
        explanation: "Ethene contains two carbon atoms and one carbon-carbon double bond. Its formula is C2H4."
    },
    {
        question: "Which functional group is present in ethanal?",
        options: ["Alcohol", "Ketone", "Aldehyde", "Amine"],
        answer: 2,
        explanation: "Ethanal contains the terminal aldehyde group (-CHO)."
    },
    {
        question: "What type of bond joins carbon atoms in ethyne?",
        options: ["Single", "Double", "Triple", "Ionic"],
        answer: 2,
        explanation: "Ethyne contains a carbon-carbon triple bond."
    },
    {
        question: "Which compound contains a carboxyl group?",
        options: ["Ethanol", "Ethanoic acid", "Ethene", "Ethane"],
        answer: 1,
        explanation: "Ethanoic acid contains the -COOH carboxyl group."
    }
];

let currentQuestion = 0;
let score = 0;
let answered = false;
let currentOptions = []; // shuffled options for the current question

// Fisher-Yates shuffle: a fair way to randomise the order of a list
function shuffle(list) {
    const copy = list.slice();

    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }

    return copy;
}

function loadQuestion() {
    answered = false;

    const q = questions[currentQuestion];

    document.getElementById("question").textContent = q.question;
    document.getElementById("feedback").textContent = "";
    document.getElementById("nextButton").hidden = true;

    // remember which option is correct, then shuffle
    currentOptions = shuffle(
        q.options.map((text, index) => ({ text, correct: index === q.answer }))
    );

    const options = document.getElementById("options");
    options.innerHTML = "";

    currentOptions.forEach((option, index) => {
        const button = document.createElement("button");
        button.textContent = option.text;
        button.onclick = () => checkAnswer(index);
        options.appendChild(button);
    });
}

function checkAnswer(selected) {
    if (answered) return;

    answered = true;

    const q = questions[currentQuestion];

    if (currentOptions[selected].correct) {
        score++;
        document.getElementById("feedback").textContent =
            "Correct! " + q.explanation;
    } else {
        const right = currentOptions.find(option => option.correct).text;

        document.getElementById("feedback").textContent =
            "Not quite. Correct answer: " + right + ". " + q.explanation;
    }

    document.getElementById("score").textContent = "Score: " + score;
    document.getElementById("nextButton").hidden = false;

    if (currentQuestion === questions.length - 1) {
        document.getElementById("nextButton").textContent = "See Results";
    }
}

function nextQuestion() {
    if (currentQuestion < questions.length - 1) {
        currentQuestion++;
        loadQuestion();
    } else {
        showResults();
    }
}

function showResults() {
    const progress = JSON.parse(
        localStorage.getItem("organoProgress") ||
        '{"xp":0,"quizzes":0,"correct":0}'
    );

    // older saves may not have these fields yet
    progress.attempted = progress.attempted || progress.quizzes * 5;
    progress.best = progress.best || 0;

    // XP only for beating your previous best score, so repeating
    // the same quiz cannot be used to farm XP
    const gained = Math.max(0, score - progress.best) * 10;

    progress.xp += gained;
    progress.best = Math.max(progress.best, score);
    progress.quizzes += 1;
    progress.correct += score;
    progress.attempted += questions.length;

    localStorage.setItem("organoProgress", JSON.stringify(progress));

    const xpMessage = gained > 0
        ? "You earned " + gained + " XP!"
        : "No new XP this time. Beat your best score (" + progress.best +
          "/" + questions.length + ") to earn more.";

    document.getElementById("quizBox").innerHTML = `
        <h2>Quiz Completed!</h2>
        <h3>Your Score: ${score}/${questions.length}</h3>
        <p>${xpMessage}</p>
        <button onclick="restartQuiz()">Try Again</button>
    `;
}

function restartQuiz() {
    currentQuestion = 0;
    score = 0;

    document.getElementById("score").textContent = "Score: 0";

    document.getElementById("quizBox").innerHTML = `
        <h3 id="question"></h3>
        <div id="options"></div>
        <p id="feedback"></p>
        <button id="nextButton" onclick="nextQuestion()" hidden>
            Next Question →
        </button>
    `;

    loadQuestion();
}

loadQuestion();
