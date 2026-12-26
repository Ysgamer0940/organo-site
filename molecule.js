// ORGANO - Molecular Visualizer (2D)
// Each molecule lists its atoms (with an id and an x,y position)
// and its bonds (atom id, atom id, bond order 1/2/3).
// The drawing code below works out the lines for us, so we never
// have to type coordinates for double or triple bonds by hand.

const ATOM_COLOURS = {
    C: "#ffffff",
    H: "#aab8c8",
    O: "#ff7b7b",
    N: "#7baeff"
};

const molecules = {
    methane: {
        name: "Methane",
        formula: "CH₄",
        description: "One carbon atom bonded to four hydrogen atoms by single bonds.",
        note: "2D simplification: the drawing shows 90° angles, but real methane is tetrahedral with H–C–H angles of 109.5°. The 3D viewer will show this correctly.",
        atoms: {
            C1: ["C", 200, 130],
            H1: ["H", 200, 45],
            H2: ["H", 200, 215],
            H3: ["H", 115, 130],
            H4: ["H", 285, 130]
        },
        bonds: [
            ["C1", "H1", 1],
            ["C1", "H2", 1],
            ["C1", "H3", 1],
            ["C1", "H4", 1]
        ]
    },

    ethene: {
        name: "Ethene",
        formula: "C₂H₄",
        description: "Two sp² carbon atoms joined by a double bond (one σ + one π). Each carbon also bonds to two hydrogens.",
        note: "Real ethene is planar with H–C–H and H–C=C angles close to 120°.",
        atoms: {
            C1: ["C", 150, 130],
            C2: ["C", 250, 130],
            H1: ["H", 105, 75],
            H2: ["H", 105, 185],
            H3: ["H", 295, 75],
            H4: ["H", 295, 185]
        },
        bonds: [
            ["C1", "C2", 2],
            ["C1", "H1", 1],
            ["C1", "H2", 1],
            ["C2", "H3", 1],
            ["C2", "H4", 1]
        ]
    },

    ethyne: {
        name: "Ethyne",
        formula: "C₂H₂",
        description: "Two sp carbon atoms joined by a triple bond (one σ + two π). The molecule is linear.",
        note: "Real ethyne is perfectly linear: all four atoms lie on one line (H–C≡C bond angle 180°).",
        atoms: {
            H1: ["H", 70, 130],
            C1: ["C", 150, 130],
            C2: ["C", 250, 130],
            H2: ["H", 330, 130]
        },
        bonds: [
            ["H1", "C1", 1],
            ["C1", "C2", 3],
            ["C2", "H2", 1]
        ]
    },

    ethanol: {
        name: "Ethanol",
        formula: "C₂H₆O",
        description: "CH₃–CH₂–OH: two carbons, one hydroxyl (–OH) group and five C–H bonds.",
        note: "The C–O–H angle is bent (about 108.5°), not straight. Carbons are sp³ with roughly tetrahedral angles; this flat drawing is a simplification.",
        atoms: {
            C1: ["C", 110, 130],
            C2: ["C", 200, 130],
            O1: ["O", 290, 130],
            H1: ["H", 110, 60],
            H2: ["H", 110, 200],
            H3: ["H", 40, 130],
            H4: ["H", 200, 60],
            H5: ["H", 200, 200],
            H6: ["H", 340, 90]
        },
        bonds: [
            ["C1", "C2", 1],
            ["C2", "O1", 1],
            ["C1", "H1", 1],
            ["C1", "H2", 1],
            ["C1", "H3", 1],
            ["C2", "H4", 1],
            ["C2", "H5", 1],
            ["O1", "H6", 1]
        ]
    }
};

const LABEL_GAP = 14;   // bonds stop this many pixels before the atom centre
const BOND_SPACING = 7; // distance between lines of a double/triple bond

function drawMolecule() {
    const key = document.getElementById("moleculeSelect").value;
    const molecule = molecules[key];

    document.getElementById("moleculeInfo").innerHTML = `
        <h2>${molecule.name} (${molecule.formula})</h2>
        <p>${molecule.description}</p>
        <p class="note">${molecule.note}</p>
    `;

    let bondLines = "";

    molecule.bonds.forEach(([idA, idB, order]) => {
        const a = molecule.atoms[idA];
        const b = molecule.atoms[idB];

        const dx = b[1] - a[1];
        const dy = b[2] - a[2];
        const length = Math.sqrt(dx * dx + dy * dy);

        // unit vector along the bond, and perpendicular to it
        const ux = dx / length;
        const uy = dy / length;
        const px = -uy;
        const py = ux;

        // shorten both ends so lines do not run through the letters
        const x1 = a[1] + ux * LABEL_GAP;
        const y1 = a[2] + uy * LABEL_GAP;
        const x2 = b[1] - ux * LABEL_GAP;
        const y2 = b[2] - uy * LABEL_GAP;

        for (let i = 0; i < order; i++) {
            const offset = (i - (order - 1) / 2) * BOND_SPACING;

            bondLines += `
                <line x1="${x1 + px * offset}" y1="${y1 + py * offset}"
                      x2="${x2 + px * offset}" y2="${y2 + py * offset}"
                      stroke="#45e0b1" stroke-width="3"
                      stroke-linecap="round"/>
            `;
        }
    });

    const atomLabels = Object.values(molecule.atoms).map(([symbol, x, y]) => `
        <text x="${x}" y="${y}"
              fill="${ATOM_COLOURS[symbol] || "white"}"
              font-size="21" font-weight="bold"
              text-anchor="middle"
              dominant-baseline="central">${symbol}</text>
    `).join("");

    document.getElementById("drawing").innerHTML = `
        <svg viewBox="0 0 400 260"
             width="100%"
             role="img"
             aria-label="${molecule.name} structural diagram">
            ${bondLines}
            ${atomLabels}
        </svg>
    `;
}

drawMolecule();
