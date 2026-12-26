// ORGANO - Chemistry engine (no graphics here, only chemistry + geometry)
//
// SIMPLIFIED MODEL (be aware of the limits):
//  - neutral atoms only: no formal charges, radicals or ions yet
//  - valency rules: H=1, C=4, N=3, O=2, F/Cl/Br=1
//  - geometry comes from VSEPR (electron-domain counting) with typical
//    bond lengths. It is NOT a quantum-chemical calculation.
//  - resonance, conjugation and stereochemistry (R/S) are not modelled yet
//
// Positions are in angstroms (1 Å = 10^-10 m).

(function (root) {

const ELEMENTS = {
    H:  { name: "Hydrogen", valence: 1, ve: 1, radius: 0.31, colour: 0xf2f2f2, size: 0.22 },
    C:  { name: "Carbon",   valence: 4, ve: 4, radius: 0.76, colour: 0x555b66, size: 0.34 },
    N:  { name: "Nitrogen", valence: 3, ve: 5, radius: 0.71, colour: 0x3f6fe0, size: 0.32 },
    O:  { name: "Oxygen",   valence: 2, ve: 6, radius: 0.66, colour: 0xe53935, size: 0.32 },
    F:  { name: "Fluorine", valence: 1, ve: 7, radius: 0.57, colour: 0x9be15d, size: 0.28 },
    Cl: { name: "Chlorine", valence: 1, ve: 7, radius: 1.02, colour: 0x2fbf4a, size: 0.40 },
    Br: { name: "Bromine",  valence: 1, ve: 7, radius: 1.20, colour: 0xa8431f, size: 0.44 }
};

const ORDER_NAMES = ["", "single", "double", "triple"];
const ORDER_RATIO = [0, 1, 0.88, 0.79];
const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";

// typical measured bond lengths (Å); anything not listed uses covalent radii
const LENGTHS = {
    "C-C|1": 1.53, "C-C|2": 1.34, "C-C|3": 1.20,
    "C-H|1": 1.09, "H-O|1": 0.96, "H-N|1": 1.01, "H-H|1": 0.74,
    "C-O|1": 1.43, "C-O|2": 1.21,
    "C-N|1": 1.47, "C-N|2": 1.28, "C-N|3": 1.16,
    "N-O|1": 1.40, "N-O|2": 1.21, "N-N|1": 1.45, "N-N|2": 1.25,
    "O-O|1": 1.48,
    "C-F|1": 1.35, "C-Cl|1": 1.77, "Br-C|1": 1.94
};

function bondLength(e1, e2, order) {
    const key = [e1, e2].sort().join("-") + "|" + order;
    if (LENGTHS[key]) return LENGTHS[key];
    return (ELEMENTS[e1].radius + ELEMENTS[e2].radius) * ORDER_RATIO[order];
}

/* ---------- tiny 3D vector helpers (arrays [x,y,z]) ---------- */
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vlen = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

class Molecule {

    constructor(seed) {
        this.atoms = [];
        this.bonds = [];
        this.nextId = 1;
        this.seed = seed || 12345;
    }

    // small repeatable random generator (mulberry32)
    random() {
        let t = this.seed += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }

    randomUnit() {
        return vnorm([this.random() - 0.5, this.random() - 0.5, this.random() - 0.5]);
    }

    /* ---------- basic access ---------- */

    getAtom(id) { return this.atoms.find(a => a.id === id); }

    getBond(a, b) {
        return this.bonds.find(x =>
            (x.a === a && x.b === b) || (x.a === b && x.b === a));
    }

    neighbours(id) {
        const list = [];
        this.bonds.forEach(b => {
            if (b.a === id) list.push({ atom: this.getAtom(b.b), order: b.order });
            else if (b.b === id) list.push({ atom: this.getAtom(b.a), order: b.order });
        });
        return list;
    }

    usedValence(id) {
        return this.neighbours(id).reduce((s, n) => s + n.order, 0);
    }

    openValence(id) {
        const atom = this.getAtom(id);
        return ELEMENTS[atom.el].valence - this.usedValence(id);
    }

    lonePairs(atom) {
        const e = ELEMENTS[atom.el];
        return (e.ve - e.valence) / 2;
    }

    // atom label such as C1, C2, O1 (numbered per element, in creation order)
    label(id) {
        const atom = this.getAtom(id);
        const same = this.atoms.filter(a => a.el === atom.el);
        return atom.el + (same.indexOf(atom) + 1);
    }

    /* ---------- building ---------- */

    addAtom(el, pos) {
        const atom = { id: this.nextId++, el, pos: pos.slice() };
        this.atoms.push(atom);
        return atom;
    }

    // Can atoms a and b be joined by a bond of this order?
    canBond(idA, idB, order) {
        if (idA === idB) {
            return { ok: false, message: "An atom cannot bond to itself." };
        }

        const existing = this.getBond(idA, idB);
        const current = existing ? existing.order : 0;

        for (const id of [idA, idB]) {
            const atom = this.getAtom(id);
            const valence = ELEMENTS[atom.el].valence;
            const usedElsewhere = this.usedValence(id) - current;

            if (usedElsewhere + order > valence) {
                return {
                    ok: false,
                    message: "Not allowed: " + this.label(id) + " (" + ELEMENTS[atom.el].name +
                        ", valency " + valence + ") already uses " + usedElsewhere +
                        " of its bonds elsewhere, so it cannot form a " +
                        ORDER_NAMES[order] + " bond (needs " + order + ")."
                };
            }
        }

        return { ok: true };
    }

    // create a bond, or change the order of an existing bond
    setBond(idA, idB, order) {
        const check = this.canBond(idA, idB, order);
        if (!check.ok) return check;

        const existing = this.getBond(idA, idB);

        if (existing) {
            if (existing.order === order) {
                return { ok: false, message: "They already have a " + ORDER_NAMES[order] + " bond." };
            }
            existing.order = order;
            return { ok: true, message: "Bond changed to " + ORDER_NAMES[order] + "." };
        }

        this.bonds.push({ a: idA, b: idB, order });
        return {
            ok: true,
            message: "Created a " + ORDER_NAMES[order] + " bond between " +
                this.label(idA) + " and " + this.label(idB) + "."
        };
    }

    removeBond(idA, idB) {
        const before = this.bonds.length;
        this.bonds = this.bonds.filter(b =>
            !((b.a === idA && b.b === idB) || (b.a === idB && b.b === idA)));
        return before !== this.bonds.length;
    }

    removeAtom(id) {
        this.atoms = this.atoms.filter(a => a.id !== id);
        this.bonds = this.bonds.filter(b => b.a !== id && b.b !== id);
    }

    // a direction pointing away from the atom's existing neighbours
    freeDirection(id, fallback) {
        const atom = this.getAtom(id);
        let sum = [0, 0, 0];

        this.neighbours(id).forEach(n => {
            sum = vsub(sum, vnorm(vsub(n.atom.pos, atom.pos)));
        });

        if (vlen(sum) < 0.3) sum = fallback ? fallback.slice() : this.randomUnit();

        return vnorm(vadd(vnorm(sum), vmul(this.randomUnit(), 0.35)));
    }

    // add a NEW atom of element el, bonded to atom id
    addBondedAtom(id, el, order, fallback) {
        const atom = this.getAtom(id);
        const open = this.openValence(id);
        const newValence = ELEMENTS[el].valence;

        if (order > open) {
            return {
                ok: false,
                message: "Not allowed: " + this.label(id) + " " +
                    (open === 0 ? "has no unfilled bonds left" : "has only " + open + " unfilled bond(s)") +
                    ", but a " + ORDER_NAMES[order] + " bond needs " + order + ". Break or lower another bond first."
            };
        }

        if (order > newValence) {
            return {
                ok: false,
                message: "Not allowed: " + el + " (valency " + newValence +
                    ") cannot form a " + ORDER_NAMES[order] + " bond."
            };
        }

        const dir = this.freeDirection(id, fallback);
        const pos = vadd(atom.pos, vmul(dir, bondLength(atom.el, el, order)));
        const added = this.addAtom(el, pos);
        this.bonds.push({ a: id, b: added.id, order });

        return { ok: true, atom: added, message: "Added " + el + " bonded to " + this.label(id) + "." };
    }

    // fill every unfilled valence with hydrogen
    addHydrogens() {
        let count = 0;

        this.atoms.slice().forEach(atom => {
            if (atom.el === "H") return;

            const open = this.openValence(atom.id);

            for (let i = 0; i < open; i++) {
                const result = this.addBondedAtom(atom.id, "H", 1);
                if (result.ok) count++;
            }
        });

        return count;
    }

    centre() {
        if (this.atoms.length === 0) return;

        const c = this.atoms.reduce((s, a) => vadd(s, a.pos), [0, 0, 0])
            .map(v => v / this.atoms.length);

        this.atoms.forEach(a => { a.pos = vsub(a.pos, c); });
    }

    /* ---------- chemistry information ---------- */

    // electron domains = bonded neighbours + unfilled valences (treated as
    // future C-H bonds) + lone pairs. This is the VSEPR "steric number".
    domains(atom) {
        return this.neighbours(atom.id).length +
            this.openValence(atom.id) +
            this.lonePairs(atom);
    }

    idealAngle(atom) {
        const d = this.domains(atom);

        if (d <= 2) return 180;
        if (d === 3) return 120;
        if (atom.el === "N") return 107;
        if (atom.el === "O") return 104.5;
        return 109.5;
    }

    geometryOf(atom) {
        const n = this.neighbours(atom.id).length;
        const lp = this.lonePairs(atom);
        const d = n + lp;

        if (d === 2) return { shape: "Linear", hybrid: "sp", angle: 180 };
        if (d === 3 && lp === 0) return { shape: "Trigonal planar", hybrid: "sp²", angle: 120 };
        if (d === 3) return { shape: "Bent", hybrid: "sp²", angle: 120 };
        if (d === 4 && lp === 0) return { shape: "Tetrahedral", hybrid: "sp³", angle: 109.5 };
        if (d === 4 && lp === 1) return { shape: "Trigonal pyramidal", hybrid: "sp³", angle: 107 };
        if (d === 4) return { shape: "Bent", hybrid: "sp³", angle: 104.5 };
        return null;
    }

    formula() {
        const counts = {};
        this.atoms.forEach(a => { counts[a.el] = (counts[a.el] || 0) + 1; });

        let order = Object.keys(counts).sort();

        // Hill system: with carbon present, write C then H, then the rest A-Z
        if (counts.C) {
            order = ["C"].concat(counts.H ? ["H"] : [],
                order.filter(e => e !== "C" && e !== "H"));
        }

        return order.map(e => {
            const n = counts[e];
            return e + (n > 1 ? String(n).split("").map(d => SUBSCRIPTS[d]).join("") : "");
        }).join("");
    }

    fragments() {
        const seen = new Set();
        let count = 0;

        this.atoms.forEach(a => {
            if (seen.has(a.id)) return;
            count++;
            const stack = [a.id];

            while (stack.length) {
                const id = stack.pop();
                if (seen.has(id)) continue;
                seen.add(id);
                this.neighbours(id).forEach(n => stack.push(n.atom.id));
            }
        });

        return count;
    }

    report() {
        const unfilled = [];
        const centres = [];
        let openTotal = 0;

        this.atoms.forEach(atom => {
            const open = this.openValence(atom.id);
            openTotal += open;

            if (open > 0) {
                unfilled.push(this.label(atom.id) + " has " + open + " unfilled bond(s)");
                return;
            }

            if (this.neighbours(atom.id).length >= 2) {
                const g = this.geometryOf(atom);
                if (g) {
                    centres.push(this.label(atom.id) + ": " + g.shape + " (" + g.hybrid +
                        "), ideal angle ≈ " + g.angle + "°");
                }
            }
        });

        return {
            formula: this.formula(),
            atomCount: this.atoms.length,
            bondCount: this.bonds.length,
            openTotal,
            unfilled,
            centres,
            fragments: this.fragments()
        };
    }

    /* ---------- constitutional equivalence and stereochemistry ---------- */

    // Groups atoms that are "the same kind" in the structure (same element,
    // same neighbours, same bond orders, and so on outwards). Returns a Map
    // of atom id -> class name. Two atoms in the same class can be swapped
    // by a symmetry operation of the molecular graph.
    equivalenceClasses() {
        let labels = new Map(this.atoms.map(a => [a.id, a.el]));
        let count = new Set(labels.values()).size;

        for (let round = 0; round < this.atoms.length; round++) {
            const raw = new Map();

            this.atoms.forEach(a => {
                const signature = this.neighbours(a.id)
                    .map(n => n.order + ":" + labels.get(n.atom.id))
                    .sort()
                    .join(",");
                raw.set(a.id, labels.get(a.id) + "|" + signature);
            });

            const names = [...new Set(raw.values())].sort();
            const rename = new Map(names.map((text, i) => [text, "k" + i]));
            const next = new Map([...raw].map(([id, text]) => [id, rename.get(text)]));

            labels = next;

            if (names.length === count) break;
            count = names.length;
        }

        return labels;
    }

    // Looks for chiral centres (sp3 carbon with four different groups) and
    // for double bonds that can show cis/trans (E/Z) isomerism.
    // Simplified: it compares the groups by their structure, so it does not
    // handle pseudo-asymmetric centres or axial chirality.
    stereoInfo() {
        const classes = this.equivalenceClasses();
        const centres = [];
        const doubleBonds = [];

        this.atoms.forEach(atom => {
            if (atom.el !== "C") return;

            const nb = this.neighbours(atom.id);
            if (nb.length !== 4 || !nb.every(n => n.order === 1)) return;

            const kinds = new Set(nb.map(n => classes.get(n.atom.id)));
            if (kinds.size === 4) centres.push(atom.id);
        });

        const inRing = (a, b) => {
            // is there another path from a to b that avoids the direct bond?
            const seen = new Set([a]);
            const queue = [[a, 0]];

            while (queue.length) {
                const [u, depth] = queue.shift();
                if (depth > 7) continue;

                for (const n of this.neighbours(u)) {
                    const v = n.atom.id;
                    if ((u === a && v === b) || (u === b && v === a)) continue;
                    if (v === b) return true;
                    if (!seen.has(v)) { seen.add(v); queue.push([v, depth + 1]); }
                }
            }
            return false;
        };

        this.bonds.filter(b => b.order === 2).forEach(b => {
            const endOk = (id, partner) => {
                const atom = this.getAtom(id);
                const others = this.neighbours(id).filter(n => n.atom.id !== partner);

                if (atom.el === "C") {
                    return others.length === 2 &&
                        classes.get(others[0].atom.id) !== classes.get(others[1].atom.id);
                }
                if (atom.el === "N") return others.length === 1;
                return false;
            };

            if (endOk(b.a, b.b) && endOk(b.b, b.a) && !inRing(b.a, b.b)) {
                doubleBonds.push([b.a, b.b]);
            }
        });

        return { centres, doubleBonds };
    }

    /* ---------- saving / undo ---------- */

    snapshot() {
        return JSON.stringify({ atoms: this.atoms, bonds: this.bonds, nextId: this.nextId });
    }

    restore(text) {
        const data = JSON.parse(text);
        this.atoms = data.atoms;
        this.bonds = data.bonds;
        this.nextId = data.nextId;
    }

    /* ---------- geometry relaxation ---------- */
    // Pushes and pulls atoms until bond lengths, bond angles, planarity of
    // C=C type bonds and minimum distances between far atoms are satisfied.
    // Returns the largest movement of the last step (small = finished).

    relax(iterations, jitter) {
        const n = this.atoms.length;
        if (n < 2) return 0;

        const index = new Map(this.atoms.map((a, i) => [a.id, i]));
        const pos = this.atoms.map(a => a.pos.slice());

        const adj = this.atoms.map(() => []);
        this.bonds.forEach(b => {
            const i = index.get(b.a);
            const j = index.get(b.b);
            adj[i].push({ j, order: b.order });
            adj[j].push({ j: i, order: b.order });
        });

        // If a connected piece was drawn much larger or smaller than real
        // bond lengths, rescale it around its centre first. Starting near the
        // right size stops the structure from getting tangled or stuck.
        const piece = new Array(n).fill(-1);
        let pieces = 0;

        for (let s0 = 0; s0 < n; s0++) {
            if (piece[s0] !== -1) continue;
            const members = [];
            const stack = [s0];
            piece[s0] = pieces;

            while (stack.length) {
                const u = stack.pop();
                members.push(u);
                adj[u].forEach(({ j }) => {
                    if (piece[j] === -1) { piece[j] = pieces; stack.push(j); }
                });
            }

            pieces++;

            let actual = 0;
            let ideal = 0;
            let count = 0;

            this.bonds.forEach(b => {
                const i = index.get(b.a);
                const j = index.get(b.b);
                if (piece[i] !== piece[s0]) return;
                actual += vlen(vsub(pos[i], pos[j]));
                ideal += bondLength(this.atoms[i].el, this.atoms[j].el, b.order);
                count++;
            });

            if (count === 0 || actual < 1e-6) continue;

            const factor = ideal / actual;

            if (factor < 0.9 || factor > 1.12) {
                const centre = members.reduce((sum, i) => vadd(sum, pos[i]), [0, 0, 0])
                    .map(v => v / members.length);

                members.forEach(i => {
                    pos[i] = vadd(centre, vmul(vsub(pos[i], centre), factor));
                });
            }
        }

        if (jitter) {
            for (let i = 0; i < n; i++) pos[i] = vadd(pos[i], vmul(this.randomUnit(), jitter));
        }

        // topological distance (number of bonds between atoms), 99 = far/unconnected
        const topo = [];
        for (let s = 0; s < n; s++) {
            const dist = new Array(n).fill(99);
            dist[s] = 0;
            const queue = [s];

            while (queue.length) {
                const u = queue.shift();
                adj[u].forEach(({ j }) => {
                    if (dist[j] === 99) { dist[j] = dist[u] + 1; queue.push(j); }
                });
            }
            topo.push(dist);
        }

        const el = i => this.atoms[i].el;
        // Benzene-type rings (six sp2 atoms with alternating double/single
        // bonds) are drawn as Kekulé structures, but in reality all six bonds
        // are equal because of resonance. Give those bonds the aromatic length.
        const aromatic = new Set();
        const keyOf = (i, j) => Math.min(i, j) + "-" + Math.max(i, j);
        const orderOf = (i, j) => adj[i].find(x => x.j === j).order;

        const findRings = (start, path) => {
            const last = path[path.length - 1];

            if (path.length === 6) {
                if (adj[last].some(x => x.j === start)) {
                    const ring = path.concat(start);
                    const orders = [];
                    for (let k = 0; k < 6; k++) orders.push(orderOf(ring[k], ring[k + 1]));
                    const alternates = (orders[0] === 1 || orders[0] === 2) &&
                        orders.every((o, k) => o === (k % 2 === 0 ? orders[0] : 3 - orders[0]));
                    const allSp2 = path.every(i => (el(i) === "C" || el(i) === "N") && adj[i].length <= 3);

                    if (alternates && allSp2) {
                        for (let k = 0; k < 6; k++) aromatic.add(keyOf(ring[k], ring[k + 1]));
                    }
                }
                return;
            }

            adj[last].forEach(({ j }) => {
                if (j > start && !path.includes(j)) findRings(start, path.concat(j));
            });
        };

        for (let s0 = 0; s0 < n; s0++) {
            if (el(s0) === "C" || el(s0) === "N") findRings(s0, [s0]);
        }

        const len = (i, j) => {
            const b = adj[i].find(x => x.j === j);
            if (aromatic.has(keyOf(i, j))) return (el(i) === "C" && el(j) === "C") ? 1.39 : 1.34;
            return bondLength(el(i), el(j), b.order);
        };

        // constraints: [i, j, target distance, stiffness 0-1, kind]  kind 0 = exact, 1 = minimum
        const cons = [];
        const linear = []; // centres that must be exactly straight (180°)

        this.bonds.forEach(b => {
            const i = index.get(b.a);
            const j = index.get(b.b);
            cons.push([i, j, len(i, j), 1, 0]);
        });

        // bond angles, written as distances between the two outer atoms
        for (let c = 0; c < n; c++) {
            if (adj[c].length < 2) continue;

            const theta = this.idealAngle(this.atoms[c]) * Math.PI / 180;

            for (let p = 0; p < adj[c].length; p++) {
                for (let q = p + 1; q < adj[c].length; q++) {
                    const i = adj[c][p].j;
                    const k = adj[c][q].j;
                    if (topo[i][k] === 1) continue; // ring closure: skip

                    const r1 = len(c, i);
                    const r2 = len(c, k);
                    const d = Math.sqrt(r1 * r1 + r2 * r2 - 2 * r1 * r2 * Math.cos(theta));
                    cons.push([i, k, d, 0.8, 0]);

                    if (theta > 3.1) linear.push([c, i, k, r1, r2]);
                }
            }
        }

        // keep the groups on a double bond (C=C, C=N, C=O...) in one plane.
        // For each double bond we decide ONE consistent arrangement (which
        // groups are on the same side) from the current shape, so cis and
        // trans isomers are preserved instead of being scrambled.
        this.bonds.filter(b => b.order === 2).forEach(b => {
            const A = index.get(b.a);
            const B = index.get(b.b);
            const L = len(A, B);
            const thA = this.idealAngle(this.atoms[A]) * Math.PI / 180;
            const thB = this.idealAngle(this.atoms[B]) * Math.PI / 180;

            const xs = adj[A].filter(e => e.j !== B).map(e => e.j);
            const ys = adj[B].filter(e => e.j !== A).map(e => e.j);
            if (xs.length === 0 || ys.length === 0) return;

            // side (+1 / -1) of each group relative to the double bond axis
            const sideA = xs.map((x, k) => (k === 0 ? 1 : -1));
            const options = ys.length === 1 ? [[1], [-1]] : [[1, -1], [-1, 1]];

            const target = (x, y, sx, sy) => {
                const r1 = len(A, x);
                const r2 = len(B, y);
                const px = [r1 * Math.cos(thA), sx * r1 * Math.sin(thA)];
                const py = [L - r2 * Math.cos(thB), sy * r2 * Math.sin(thB)];
                return Math.hypot(px[0] - py[0], px[1] - py[1]);
            };

            // two groups joined by a ring through this double bond must be
            // on the same side (a small ring cannot hold a trans double bond)
            const inRing = (x, y) => {
                const seen = new Set([x]);
                const queue = [[x, 0]];

                while (queue.length) {
                    const [u, depth] = queue.shift();
                    if (u === y) return true;
                    if (depth >= 7) continue;

                    adj[u].forEach(({ j }) => {
                        const crossesBond = (u === A && j === B) || (u === B && j === A);
                        if (!crossesBond && !seen.has(j)) { seen.add(j); queue.push([j, depth + 1]); }
                    });
                }
                return false;
            };

            let best = null;
            let bestCost = Infinity;

            options.forEach(sideB => {
                let cost = 0;
                xs.forEach((x, a) => ys.forEach((y, c) => {
                    cost += Math.abs(vlen(vsub(pos[x], pos[y])) - target(x, y, sideA[a], sideB[c]));
                    if (sideA[a] !== sideB[c] && inRing(x, y)) cost += 100;
                }));
                if (cost < bestCost) { bestCost = cost; best = sideB; }
            });

            xs.forEach((x, a) => ys.forEach((y, c) => {
                if (x !== y) cons.push([x, y, target(x, y, sideA[a], best[c]), 0.8, 0]);
            }));
        });

        // Staggered conformations about single bonds between two sp3 atoms.
        // We look at how the groups on the two atoms are currently twisted,
        // then turn the whole set to the nearest staggered arrangement.
        const dihedral = (a, b, c, d) => {
            const b1 = vsub(pos[b], pos[a]);
            const b2 = vsub(pos[c], pos[b]);
            const b3 = vsub(pos[d], pos[c]);
            const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const dt = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
            const n1 = cr(b1, b2);
            const n2 = cr(b2, b3);
            const m1 = cr(n1, b2);
            return Math.atan2(dt(m1, n2) / (vlen(b2) || 1), dt(n1, n2));
        };

        const shortestRing = (a, b) => {
            // length of the shortest path from a to b that avoids the direct bond
            const dist = new Array(n).fill(-1);
            dist[a] = 0;
            const queue = [a];

            while (queue.length) {
                const u = queue.shift();
                for (const { j } of adj[u]) {
                    if (u === a && j === b) continue;
                    if (dist[j] === -1) { dist[j] = dist[u] + 1; queue.push(j); }
                }
            }
            return dist[b];
        };

        this.bonds.filter(b => b.order === 1).forEach(b => {
            const A = index.get(b.a);
            const B = index.get(b.b);

            if (this.domains(this.atoms[A]) < 4 || this.domains(this.atoms[B]) < 4) return;

            const ring = shortestRing(A, B);
            if (ring !== -1 && ring <= 4) return;   // small rings cannot be staggered

            const xs = adj[A].filter(e => e.j !== B).map(e => e.j);
            const ys = adj[B].filter(e => e.j !== A).map(e => e.j);
            if (xs.length === 0 || ys.length === 0) return;

            let sumCos = 0;
            let sumSin = 0;
            const angles = [];

            xs.forEach(x => ys.forEach(y => {
                const phi = dihedral(x, A, B, y);
                angles.push([x, y, phi]);
                sumCos += Math.cos(3 * phi);
                sumSin += Math.sin(3 * phi);
            }));

            // staggered means 3·phi = 180°; turn everything by the same amount
            let shift = (Math.PI - Math.atan2(sumSin, sumCos)) / 3;
            while (shift > Math.PI / 3) shift -= 2 * Math.PI / 3;
            while (shift < -Math.PI / 3) shift += 2 * Math.PI / 3;

            const L = len(A, B);
            const thA = this.idealAngle(this.atoms[A]) * Math.PI / 180;
            const thB = this.idealAngle(this.atoms[B]) * Math.PI / 180;

            angles.forEach(([x, y, phi]) => {
                const r1 = len(A, x);
                const r2 = len(B, y);
                const target = phi + shift;
                const x1 = r1 * Math.sin(thA);
                const d2 = Math.pow(r1 * Math.cos(thA) + r2 * Math.cos(thB) - L, 2) +
                    x1 * x1 - 2 * x1 * r2 * Math.sin(thB) * Math.cos(target) +
                    Math.pow(r2 * Math.sin(thB), 2);

                if (x !== y) cons.push([x, y, Math.sqrt(d2), 0.3, 0]);
            });
        });

        // atoms three or more bonds apart must not overlap
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                if (topo[i][j] >= 3) {
                    const min = (el(i) === "H" && el(j) === "H") ? 2.4 : 2.6;
                    cons.push([i, j, min, 0.4, 1]);
                }
            }
        }

        const flatCentres = [];
        for (let c = 0; c < n; c++) {
            if (adj[c].length === 3 && this.domains(this.atoms[c]) === 3) {
                flatCentres.push([c, adj[c][0].j, adj[c][1].j, adj[c][2].j]);
            }
        }

        let maxMove = 0;

        for (let step = 0; step < iterations; step++) {
            maxMove = 0;

            // each constraint is applied immediately, so later constraints
            // see the corrected positions (converges faster than averaging)
            cons.forEach(([i, j, target, k, kind]) => {
                let delta = vsub(pos[j], pos[i]);
                let d = vlen(delta);

                if (d < 1e-6) { delta = vmul(this.randomUnit(), 1e-3); d = 1e-3; }
                if (kind === 1 && d >= target) return;

                const move = vmul(delta, (d - target) / d * 0.5 * k);

                pos[i] = vadd(pos[i], move);
                pos[j] = vsub(pos[j], move);
                maxMove = Math.max(maxMove, vlen(move));
            });

            // pull each sp2 centre into the plane of its three neighbours
            flatCentres.forEach(([c, a, b, d]) => {
                const u = vsub(pos[b], pos[a]);
                const v = vsub(pos[d], pos[a]);
                let normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
                const l = vlen(normal);
                if (l < 1e-6) return;
                normal = vmul(normal, 1 / l);

                const w = vsub(pos[c], pos[a]);
                const h = normal[0] * w[0] + normal[1] * w[1] + normal[2] * w[2];

                pos[c] = vsub(pos[c], vmul(normal, h * 0.3));
                [a, b, d].forEach(q => { pos[q] = vadd(pos[q], vmul(normal, h * 0.1)); });
                maxMove = Math.max(maxMove, Math.abs(h) * 0.3);
            });

            // straighten linear centres (the distance rule alone is too weak at 180°)
            linear.forEach(([c, i, k, r1, r2]) => {
                let u = vsub(pos[k], pos[i]);
                const l = vlen(u);
                if (l < 1e-6) return;
                u = vmul(u, 1 / l);

                const goalI = vsub(pos[c], vmul(u, r1));
                const goalK = vadd(pos[c], vmul(u, r2));
                const goalC = vmul(vadd(vadd(pos[i], vmul(u, r1)), vsub(pos[k], vmul(u, r2))), 0.5);

                [[i, goalI], [k, goalK], [c, goalC]].forEach(([a, goal]) => {
                    const move = vmul(vsub(goal, pos[a]), 0.4);
                    pos[a] = vadd(pos[a], move);
                    maxMove = Math.max(maxMove, vlen(move));
                });
            });
        }

        this.atoms.forEach((a, i) => { a.pos = pos[i]; });

        return maxMove;
    }
}

const api = { ELEMENTS, ORDER_NAMES, bondLength, Molecule };

if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.OrganoEngine = api;

})(typeof window !== "undefined" ? window : this);
