// ORGANO - 3D molecule data
// Coordinates are in angstroms (1 Å = 10^-10 m), centred on the molecule.
// Bond lengths and angles are standard textbook/experimental values,
// rounded. They describe an idealised gas-phase molecule.
// atoms: [element, x, y, z]      bonds: [atom index, atom index, order]

const MOLECULES_3D = {
    methane: {
        name: "Methane",
        formula: "CH₄",
        geometry: "Tetrahedral",
        hybridisation: "C is sp³",
        angles: "H–C–H = 109.5°",
        lengths: "C–H = 1.09 Å",
        note: "Four equal C–H bonds point to the corners of a tetrahedron. This is why the flat 2D drawing with 90° angles is only a simplification.",
        atoms: [
            ["C", 0, 0, 0],
            ["H", 0.629, 0.629, 0.629],
            ["H", -0.629, -0.629, 0.629],
            ["H", -0.629, 0.629, -0.629],
            ["H", 0.629, -0.629, -0.629]
        ],
        bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]
    },

    ethene: {
        name: "Ethene",
        formula: "C₂H₄",
        geometry: "Trigonal planar at each carbon; whole molecule is flat",
        hybridisation: "Both C are sp² (one σ + one π bond between them)",
        angles: "H–C–H ≈ 117°, H–C=C ≈ 121°",
        lengths: "C=C = 1.34 Å, C–H = 1.09 Å",
        note: "The π bond needs the two CH₂ groups to lie in one plane, so ethene cannot twist about the C=C bond.",
        atoms: [
            ["C", -0.670, 0, 0],
            ["C", 0.670, 0, 0],
            ["H", -1.234, 0.929, 0],
            ["H", -1.234, -0.929, 0],
            ["H", 1.234, 0.929, 0],
            ["H", 1.234, -0.929, 0]
        ],
        bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]]
    },

    ethyne: {
        name: "Ethyne",
        formula: "C₂H₂",
        geometry: "Linear",
        hybridisation: "Both C are sp (one σ + two π bonds between them)",
        angles: "H–C≡C = 180°",
        lengths: "C≡C = 1.20 Å, C–H = 1.06 Å",
        note: "All four atoms lie on one straight line. The two π bonds form a cylinder of electron density around the C≡C axis.",
        atoms: [
            ["C", -0.600, 0, 0],
            ["C", 0.600, 0, 0],
            ["H", -1.662, 0, 0],
            ["H", 1.662, 0, 0]
        ],
        bonds: [[0, 1, 3], [0, 2, 1], [1, 3, 1]]
    },

    ethanol: {
        name: "Ethanol",
        formula: "C₂H₆O",
        geometry: "Tetrahedral at each carbon; bent at oxygen",
        hybridisation: "Both C are sp³; O is sp³ (two lone pairs)",
        angles: "O–C–C ≈ 107.5°, C–O–H ≈ 108.5°, H–C–H ≈ 109°",
        lengths: "C–C = 1.52 Å, C–O = 1.43 Å, O–H = 0.96 Å, C–H = 1.09 Å",
        note: "Shown in the staggered (anti) conformation. Rotation about the C–C single bond is easy, so real ethanol also exists in other conformations.",
        atoms: [
            ["C", -1.005, -0.191, 0],
            ["C", 0.515, -0.191, 0],
            ["O", 0.945, 1.173, 0],
            ["H", 1.905, 1.189, 0],
            ["H", -1.378, -1.215, 0],
            ["H", -1.378, 0.321, -0.887],
            ["H", -1.378, 0.321, 0.887],
            ["H", 0.888, -0.703, -0.887],
            ["H", 0.888, -0.703, 0.887]
        ],
        bonds: [
            [0, 1, 1], [1, 2, 1], [2, 3, 1],
            [0, 4, 1], [0, 5, 1], [0, 6, 1],
            [1, 7, 1], [1, 8, 1]
        ]
    }
};
