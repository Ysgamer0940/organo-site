// ORGANO - Symmetry finder (no graphics here)
//
// Finds the symmetry elements of the molecule's CURRENT 3D shape:
//   σ  mirror planes        i  centre of inversion
//   Cn rotation axes        Sn improper (rotation + reflection) axes
// and names the point group (Schoenflies symbol).
//
// How it works: every candidate element is tested by applying it to all
// atoms and checking that each atom lands on an atom of the same kind
// (same element AND same role in the structure) within a tolerance.
//
// LIMITS: it analyses ONE frozen shape. A flexible molecule can twist, so a
// molecule that is achiral overall may pass through chiral-looking shapes.
// The tolerance (0.2 Å) allows for the small errors of the builder's
// approximate geometry.

(function (root) {

const MASS = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Cl: 35.45, Br: 79.904 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = a => Math.sqrt(dot(a, a));
const unit = a => mul(a, 1 / len(a));

// rotate vector v about unit axis by angle (Rodrigues' formula)
function rotate(v, axis, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)));
}

function reflect(v, normal) {
    return sub(v, mul(normal, 2 * dot(v, normal)));
}

// keep a list of directions, treating v and -v as the same line
function addUnique(list, v, minLength) {
    if (len(v) < (minLength || 1e-3)) return;
    const u = unit(v);
    if (list.some(w => Math.abs(dot(w, u)) > 0.996)) return;
    list.push(u);
}

function analyse(mol, tolerance) {
    const tol = tolerance || 0.2;
    const atoms = mol.atoms;
    const n = atoms.length;

    const result = {
        atomCount: n,
        centre: [0, 0, 0],
        linear: false,
        inversion: false,
        planes: [],      // [{ normal }]
        axes: [],        // [{ dir, order }]   proper rotation axes (highest order of each)
        improper: [],    // [{ dir, order }]   S4, S6, S8 axes
        pointGroup: "",
        achiralShape: false
    };

    if (n < 2) {
        result.pointGroup = "K (single atom)";
        result.achiralShape = true;
        return result;
    }

    const classes = mol.equivalenceClasses();
    const labels = atoms.map(a => classes.get(a.id));

    // centre of mass: all symmetry elements pass through it
    let total = 0;
    let centre = [0, 0, 0];
    atoms.forEach(a => {
        const m = MASS[a.el] || 12;
        centre = add(centre, mul(a.pos, m));
        total += m;
    });
    centre = mul(centre, 1 / total);
    result.centre = centre;

    const r = atoms.map(a => sub(a.pos, centre));

    function isSymmetric(operation) {
        const used = new Array(n).fill(false);

        for (let i = 0; i < n; i++) {
            const target = operation(r[i]);
            let found = -1;

            for (let j = 0; j < n; j++) {
                if (!used[j] && labels[j] === labels[i] && len(sub(target, r[j])) < tol) {
                    found = j;
                    break;
                }
            }

            if (found < 0) return false;
            used[found] = true;
        }
        return true;
    }

    /* ----- linear molecules ----- */
    const reference = r.find(v => len(v) > 0.2) || r[0];
    const collinear = r.every(v => len(cross(v, unit(reference))) < tol);

    if (collinear) {
        result.linear = true;
        result.inversion = isSymmetric(v => mul(v, -1));
        result.axes.push({ dir: unit(reference), order: Infinity });
        result.pointGroup = result.inversion ? "D∞h" : "C∞v";
        result.achiralShape = true;
        return result;
    }

    /* ----- centre of inversion ----- */
    result.inversion = isSymmetric(v => mul(v, -1));

    /* ----- candidate directions built from the atoms ----- */
    const fromAtoms = [];
    const sums = [];
    const diffs = [];
    const crosses = [];

    r.forEach(v => addUnique(fromAtoms, v, 0.1));

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            addUnique(crosses, cross(r[i], r[j]), 0.05);

            if (labels[i] === labels[j]) {
                addUnique(sums, add(r[i], r[j]), 0.05);
                addUnique(diffs, sub(r[i], r[j]), 0.05);
            }
        }
    }

    /* ----- mirror planes ----- */
    const normals = [];
    [fromAtoms, diffs, crosses].forEach(list => list.forEach(v => addUnique(normals, v)));

    normals.forEach(normal => {
        if (isSymmetric(v => reflect(v, normal)) &&
            !result.planes.some(p => Math.abs(dot(p.normal, normal)) > 0.978)) {
            result.planes.push({ normal });
        }
    });

    /* ----- rotation and improper axes ----- */
    const candidates = [];
    [fromAtoms, sums, diffs, crosses].forEach(list => list.forEach(v => addUnique(candidates, v)));
    result.planes.forEach(p => addUnique(candidates, p.normal));

    for (let i = 0; i < result.planes.length; i++) {
        for (let j = i + 1; j < result.planes.length; j++) {
            addUnique(candidates, cross(result.planes[i].normal, result.planes[j].normal), 0.05);
        }
    }

    // a found element is only listed once: candidates within about 12° of
    // an already-found element of the same kind are treated as the same one
    const alreadyListed = (list, dir, order) =>
        list.some(e => e.order === order && Math.abs(dot(e.dir, dir)) > 0.978);

    candidates.forEach(axis => {
        for (const order of [8, 7, 6, 5, 4, 3, 2]) {
            const angle = 2 * Math.PI / order;
            if (isSymmetric(v => rotate(v, axis, angle))) {
                if (!alreadyListed(result.axes, axis, order)) result.axes.push({ dir: axis, order });
                break;
            }
        }

        for (const order of [8, 6, 4]) {
            const angle = 2 * Math.PI / order;
            if (isSymmetric(v => reflect(rotate(v, axis, angle), axis))) {
                if (!alreadyListed(result.improper, axis, order)) result.improper.push({ dir: axis, order });
                break;
            }
        }
    });

    /* ----- is the shape chiral? (no improper element at all) ----- */
    result.achiralShape = result.planes.length > 0 || result.inversion || result.improper.length > 0;

    result.pointGroup = namePointGroup(result);
    return result;
}

function namePointGroup(res) {
    const axesOfOrder = k => res.axes.filter(a => a.order === k);
    const parallel = (a, b) => Math.abs(dot(a, b)) > 0.98;
    const perpendicular = (a, b) => Math.abs(dot(a, b)) < 0.1;

    /* high symmetry: several C3 axes */
    if (axesOfOrder(3).length >= 4) {
        if (res.axes.some(a => a.order === 5)) return res.inversion ? "Ih" : "I";
        if (res.axes.some(a => a.order === 4)) return res.inversion ? "Oh" : "O";
        if (res.inversion) return "Th";
        return res.planes.length > 0 ? "Td" : "T";
    }

    if (res.axes.length === 0) {
        if (res.planes.length > 0) return "Cs";
        if (res.inversion) return "Ci";
        return "C1";
    }

    // principal axis: highest order (a 2-fold axis lying on an S4 axis is preferred)
    const top = Math.max(...res.axes.map(a => a.order));
    let principal = res.axes.find(a => a.order === top);

    if (top === 2) {
        const s4 = res.improper.find(a => a.order === 4);
        if (s4) principal = { dir: s4.dir, order: 2 };
    }

    const n = principal.order;
    const axis = principal.dir;

    const sideAxes = res.axes.filter(a => a.order % 2 === 0 && perpendicular(a.dir, axis));
    const sigmaH = res.planes.some(p => parallel(p.normal, axis));
    const sigmaV = res.planes.filter(p => perpendicular(p.normal, axis)).length;

    if (sideAxes.length >= n) {
        if (sigmaH) return "D" + n + "h";
        if (sigmaV >= n) return "D" + n + "d";
        return "D" + n;
    }

    if (sigmaH) return "C" + n + "h";
    if (sigmaV >= n) return "C" + n + "v";

    const improperAlong = res.improper.find(a => parallel(a.dir, axis) && a.order === 2 * n);
    if (improperAlong) return "S" + (2 * n);

    return "C" + n;
}

const api = { analyse };

if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.OrganoSymmetry = api;

})(typeof window !== "undefined" ? window : this);
