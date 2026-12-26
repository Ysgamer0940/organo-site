// ORGANO - 2D Compound Builder
// Simplified model: neutral atoms only (no formal charges, no lone-pair
// or charged species yet). Valency = number of bonds an atom normally forms.

const VALENCE = { C: 4, H: 1, O: 2, N: 3 };
const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";

const workspace = document.getElementById("workspace");
const emptyMessage = document.getElementById("emptyMessage");
const statusBox = document.getElementById("status");

let atoms = [];
let bonds = [];
let selectedAtom = null;
let nextId = 1;

let draggedAtom = null;

/* ---------- Dragging atoms from the library ---------- */

document.querySelectorAll(".atom").forEach(libraryAtom => {
    libraryAtom.addEventListener("pointerdown", event => {
        event.preventDefault();
        draggedAtom = libraryAtom.dataset.atom;
        showPreview(event.clientX, event.clientY);
    });
});

function showPreview(x, y) {
    let preview = document.getElementById("dragPreview");

    if (!preview) {
        preview = document.createElement("div");
        preview.id = "dragPreview";
        document.body.appendChild(preview);
    }

    preview.textContent = draggedAtom;
    preview.style.left = x + "px";
    preview.style.top = y + "px";
}

function removePreview() {
    const preview = document.getElementById("dragPreview");
    if (preview) preview.remove();
}

document.addEventListener("pointermove", event => {
    if (!draggedAtom) return;
    showPreview(event.clientX, event.clientY);
});

document.addEventListener("pointerup", event => {
    if (!draggedAtom) return;

    const rect = workspace.getBoundingClientRect();

    const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;

    if (inside) {
        addAtom(draggedAtom, event.clientX - rect.left, event.clientY - rect.top);
    }

    removePreview();
    draggedAtom = null;
});

document.addEventListener("pointercancel", () => {
    removePreview();
    draggedAtom = null;
});

/* ---------- Atoms ---------- */

function addAtom(element, x, y) {
    emptyMessage.style.display = "none";

    const atom = { id: nextId++, element, x, y };
    atoms.push(atom);

    const node = document.createElement("div");
    node.className = "workspace-atom";
    node.textContent = element;
    node.style.left = x + "px";
    node.style.top = y + "px";
    node.dataset.id = atom.id;
    workspace.appendChild(node);

    updateInfo();
}

function usedValence(atomId) {
    return bonds.reduce((sum, bond) =>
        (bond.a === atomId || bond.b === atomId) ? sum + bond.type : sum, 0);
}

function openValence(atom) {
    return VALENCE[atom.element] - usedValence(atom.id);
}

/* ---------- Formula and chemistry information ---------- */

function toSubscript(number) {
    return String(number).split("").map(d => SUBSCRIPTS[d]).join("");
}

function updateInfo() {
    const counts = {};
    atoms.forEach(atom => {
        counts[atom.element] = (counts[atom.element] || 0) + 1;
    });

    // Hill system for carbon compounds: C, then H, then the rest alphabetically
    const order = ["C", "H", "N", "O"];
    let formula = "";

    order.forEach(element => {
        if (counts[element]) {
            formula += element;
            if (counts[element] > 1) formula += toSubscript(counts[element]);
        }
    });

    document.getElementById("formula").textContent =
        "Formula: " + (formula || "—");

    const valenceInfo = document.getElementById("valenceInfo");

    if (atoms.length === 0) {
        valenceInfo.textContent = "";
        return;
    }

    const open = atoms.reduce((sum, atom) => sum + openValence(atom), 0);

    valenceInfo.textContent = open === 0
        ? "All valencies are satisfied."
        : "Unfilled bonds remaining: " + open +
          " (add atoms or higher bond orders to complete the molecule)";
}

/* ---------- Selecting atoms and making bonds ---------- */

workspace.addEventListener("click", event => {
    const node = event.target.closest(".workspace-atom");
    if (!node) return;

    const atom = atoms.find(item => item.id === Number(node.dataset.id));
    if (!atom) return;

    if (!selectedAtom) {
        selectedAtom = atom;
        node.classList.add("selected");
        statusBox.textContent =
            "Atom " + atom.element + " selected. Select another atom to bond, or press Delete Selected.";

    } else if (selectedAtom.id === atom.id) {
        node.classList.remove("selected");
        selectedAtom = null;
        statusBox.textContent = "Selection cancelled.";

    } else {
        createBond(selectedAtom, atom);
        clearSelection();
    }
});

function clearSelection() {
    workspace.querySelectorAll(".workspace-atom")
        .forEach(item => item.classList.remove("selected"));
    selectedAtom = null;
}

function createBond(atom1, atom2) {
    const type = Number(document.getElementById("bondType").value);
    const names = ["", "single", "double", "triple"];

    const alreadyConnected = bonds.some(bond =>
        (bond.a === atom1.id && bond.b === atom2.id) ||
        (bond.a === atom2.id && bond.b === atom1.id)
    );

    if (alreadyConnected) {
        statusBox.textContent =
            "These atoms are already connected. Delete an atom to rebuild the bond.";
        return;
    }

    // Valency check: each atom must have enough unused bonding capacity
    for (const atom of [atom1, atom2]) {
        const free = openValence(atom);

        if (type > free) {
            statusBox.textContent =
                "Invalid: a " + names[type] + " bond needs " + type +
                " free valence(s), but " + atom.element + " (valency " +
                VALENCE[atom.element] + ") has only " + free + " left.";
            return;
        }
    }

    bonds.push({ a: atom1.id, b: atom2.id, type });
    drawBonds();
    updateInfo();

    statusBox.textContent =
        "Created a " + names[type] + " bond between " +
        atom1.element + " and " + atom2.element + ".";
}

/* ---------- Drawing bonds ---------- */

function drawBonds() {
    workspace.querySelectorAll(".bond-line").forEach(line => line.remove());

    bonds.forEach(bond => {
        const a = atoms.find(atom => atom.id === bond.a);
        const b = atoms.find(atom => atom.id === bond.b);
        if (!a || !b) return;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx) * 180 / Math.PI;

        // unit vector perpendicular to the bond, so parallel lines
        // stay parallel at every angle
        const px = -dy / distance;
        const py = dx / distance;

        for (let i = 0; i < bond.type; i++) {
            const offset = (i - (bond.type - 1) / 2) * 7;

            const line = document.createElement("div");
            line.className = "bond-line";
            line.style.width = distance + "px";
            line.style.left = (a.x + px * offset) + "px";
            line.style.top = (a.y + py * offset - 1.5) + "px"; // 1.5 = half the line height
            line.style.transform = `rotate(${angle}deg)`;

            workspace.appendChild(line);
        }
    });
}

/* ---------- Delete and reset ---------- */

function deleteSelected() {
    if (!selectedAtom) {
        statusBox.textContent = "Select an atom first, then press Delete Selected.";
        return;
    }

    const id = selectedAtom.id;

    atoms = atoms.filter(atom => atom.id !== id);
    bonds = bonds.filter(bond => bond.a !== id && bond.b !== id);

    const node = workspace.querySelector(`.workspace-atom[data-id="${id}"]`);
    if (node) node.remove();

    selectedAtom = null;
    drawBonds();
    updateInfo();

    if (atoms.length === 0) emptyMessage.style.display = "block";

    statusBox.textContent = "Atom deleted along with its bonds.";
}

function resetBuilder() {
    atoms = [];
    bonds = [];
    selectedAtom = null;

    workspace.querySelectorAll(".workspace-atom, .bond-line")
        .forEach(item => item.remove());

    emptyMessage.style.display = "block";
    updateInfo();

    statusBox.textContent = "Workspace reset. Start again!";
}
