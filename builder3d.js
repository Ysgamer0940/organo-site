// ORGANO - 3D Compound Builder (the screen part)
// All chemistry rules live in chem-engine.js. This file only
// draws the molecule with Three.js and reacts to taps and drags.

const { Molecule, ELEMENTS, ORDER_NAMES } = OrganoEngine;

const mol = new Molecule(7);

let mode = "add";
let element = "C";
let selectedId = null;       // atom chosen in Bond mode
let undoStack = [];
let relaxing = false;
let relaxFrames = 0;
let cleanPresses = 0;

const container = document.getElementById("builderView");
const statusBox = document.getElementById("status3d");

/* ---------- Three.js scene ---------- */

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 2, 9);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
container.appendChild(renderer.domElement);
const canvas = renderer.domElement;

scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(3, 4, 5);
scene.add(sun);

let controls = null; // created below, after our own pointer handlers

const sphereGeometry = new THREE.SphereGeometry(1, 18, 12);
const stickGeometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const stickMaterial = new THREE.MeshLambertMaterial({ color: 0xb8c4d0 });
const pickMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

const materials = {};
const selectedMaterials = {};
const labelMaterials = {};

function materialFor(el) {
    if (!materials[el]) {
        materials[el] = new THREE.MeshLambertMaterial({ color: ELEMENTS[el].colour });
    }
    return materials[el];
}

function selectedMaterialFor(el) {
    if (!selectedMaterials[el]) {
        selectedMaterials[el] = new THREE.MeshLambertMaterial({
            color: ELEMENTS[el].colour,
            emissive: 0xf5c542,
            emissiveIntensity: 0.7
        });
    }
    return selectedMaterials[el];
}

// a small text picture of the element symbol, drawn once per element
function makeTextSprite(text, colour, size) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");

    g.font = "bold 76px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 10;
    g.strokeStyle = "rgba(16,24,39,0.9)";
    g.strokeText(text, 64, 68);
    g.fillStyle = colour;
    g.fillText(text, 64, 68);

    const material = new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthTest: false
    });

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 10;
    sprite.raycast = () => {}; // labels must not block taps on atoms
    return sprite;
}

function labelSprite(el) {
    if (!labelMaterials[el]) {
        labelMaterials[el] = makeTextSprite(el, el === "H" ? "#101827" : "#ffffff", 0.7).material;
    }
    const sprite = new THREE.Sprite(labelMaterials[el]);
    sprite.scale.set(0.7, 0.7, 1);
    sprite.renderOrder = 10;
    sprite.raycast = () => {};
    return sprite;
}

/* ---------- axes and coordinate planes ---------- */

const helperGroup = new THREE.Group();
scene.add(helperGroup);

const axesGroup = new THREE.Group();
const planes = { XY: new THREE.Group(), YZ: new THREE.Group(), XZ: new THREE.Group() };

function buildHelpers() {
    const half = 4;

    [
        { name: "X", colour: 0xff5252, dir: [1, 0, 0] },
        { name: "Y", colour: 0x69f0ae, dir: [0, 1, 0] },
        { name: "Z", colour: 0x40c4ff, dir: [0, 0, 1] }
    ].forEach(axis => {
        const d = new THREE.Vector3(...axis.dir);

        const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([d.clone().multiplyScalar(-half), d.clone().multiplyScalar(half)]),
            new THREE.LineBasicMaterial({ color: axis.colour })
        );
        axesGroup.add(line);

        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.12, 0.4, 8),
            new THREE.MeshBasicMaterial({ color: axis.colour })
        );
        cone.position.copy(d.clone().multiplyScalar(half));
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        axesGroup.add(cone);

        const hex = "#" + axis.colour.toString(16).padStart(6, "0");
        const label = makeTextSprite(axis.name, hex, 0.8);
        label.position.copy(d.clone().multiplyScalar(half + 0.5));
        axesGroup.add(label);
    });

    function addPlane(key, colour, rotateGrid, rotateFill) {
        const grid = new THREE.GridHelper(half * 2, half * 2, colour, colour);
        grid.material.transparent = true;
        grid.material.opacity = 0.35;
        rotateGrid(grid);

        const fill = new THREE.Mesh(
            new THREE.PlaneGeometry(half * 2, half * 2),
            new THREE.MeshBasicMaterial({
                color: colour, transparent: true, opacity: 0.07,
                side: THREE.DoubleSide, depthWrite: false
            })
        );
        rotateFill(fill);

        planes[key].add(grid);
        planes[key].add(fill);
        helperGroup.add(planes[key]);
    }

    // GridHelper lies in the XZ plane by default
    addPlane("XY", 0x40c4ff, g => { g.rotation.x = Math.PI / 2; }, f => {});
    addPlane("YZ", 0xff5252, g => { g.rotation.z = Math.PI / 2; }, f => { f.rotation.y = Math.PI / 2; });
    addPlane("XZ", 0x69f0ae, g => {}, f => { f.rotation.x = -Math.PI / 2; });

    helperGroup.add(axesGroup);
    applyToggles();
}

function applyToggles() {
    axesGroup.visible = document.getElementById("axesToggle").checked;
    planes.XY.visible = document.getElementById("planeXY").checked;
    planes.YZ.visible = document.getElementById("planeYZ").checked;
    planes.XZ.visible = document.getElementById("planeXZ").checked;
    requestRender();
}

/* ---------- drawing the molecule ---------- */

let moleculeGroup = new THREE.Group();
scene.add(moleculeGroup);

let renderQueued = false;

function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
        renderQueued = false;
        renderer.render(scene, camera);
    });
}

function vec(position) {
    return new THREE.Vector3(position[0], position[1], position[2]);
}

function addStick(group, p1, p2, radius) {
    const direction = new THREE.Vector3().subVectors(p2, p1);
    const length = direction.length();

    const stick = new THREE.Mesh(stickGeometry, stickMaterial);
    stick.scale.set(radius, length, radius);
    stick.position.copy(p1).add(p2).multiplyScalar(0.5);
    stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    group.add(stick);
}

function buildScene() {
    scene.remove(moleculeGroup);
    moleculeGroup = new THREE.Group();

    const showLabels = document.getElementById("labelToggle").checked;

    mol.atoms.forEach(atom => {
        const info = ELEMENTS[atom.el];
        const ball = new THREE.Mesh(
            sphereGeometry,
            atom.id === selectedId ? selectedMaterialFor(atom.el) : materialFor(atom.el)
        );
        ball.scale.setScalar(info.size);
        ball.position.copy(vec(atom.pos));
        ball.userData.atomId = atom.id;
        moleculeGroup.add(ball);

        if (showLabels) {
            const label = labelSprite(atom.el);
            label.position.copy(vec(atom.pos));
            moleculeGroup.add(label);
        }
    });

    mol.bonds.forEach(bond => {
        const a = mol.getAtom(bond.a);
        const b = mol.getAtom(bond.b);
        const p1 = vec(a.pos);
        const p2 = vec(b.pos);
        const axis = new THREE.Vector3().subVectors(p2, p1).normalize();

        // spread double/triple bonds sideways, in the plane of a neighbouring atom
        let ref = null;
        const nbA = mol.neighbours(a.id).find(n => n.atom.id !== b.id);
        const nbB = mol.neighbours(b.id).find(n => n.atom.id !== a.id);
        if (nbA) ref = vec(nbA.atom.pos).sub(p1);
        else if (nbB) ref = vec(nbB.atom.pos).sub(p2);

        let side = null;
        if (ref) {
            side = ref.clone().sub(axis.clone().multiplyScalar(ref.dot(axis)));
        }
        if (!side || side.lengthSq() < 1e-4) {
            const helper = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
            side = new THREE.Vector3().crossVectors(axis, helper);
        }
        side.normalize();

        const radius = bond.order === 1 ? 0.08 : 0.055;

        for (let k = 0; k < bond.order; k++) {
            const shift = side.clone().multiplyScalar((k - (bond.order - 1) / 2) * 0.2);
            addStick(moleculeGroup, p1.clone().add(shift), p2.clone().add(shift), radius);
        }

        // an invisible, thicker stick makes bonds easier to tap with a finger
        const pick = new THREE.Mesh(stickGeometry, pickMaterial);
        pick.scale.set(0.2, p1.distanceTo(p2), 0.2);
        pick.position.copy(p1).add(p2).multiplyScalar(0.5);
        pick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
        pick.userData.bond = [a.id, b.id];
        moleculeGroup.add(pick);
    });

    scene.add(moleculeGroup);
    requestRender();
}

/* ---------- information panel ---------- */

function setStatus(text, isError) {
    statusBox.textContent = text;
    statusBox.className = isError ? "error" : "";
}

function updateInfo() {
    const box = document.getElementById("info3d");

    if (mol.atoms.length === 0) {
        box.innerHTML = "<h2>Empty workspace</h2><p>Add atoms to begin building.</p>";
        return;
    }

    const r = mol.report();
    let html = `<h2>${r.formula}</h2>
        <p>${r.atomCount} atoms · ${r.bondCount} bonds` +
        (r.fragments > 1 ? ` · ${r.fragments} separate pieces` : "") + `</p>`;

    if (r.openTotal === 0) {
        html += `<p class="good">✔ Every atom has its full number of bonds.</p>`;
    } else {
        html += `<p class="warn">Incomplete: ${r.openTotal} unfilled bond(s). Use ＋ Add Hydrogens or add more bonds.</p>` +
            `<p class="note">${r.unfilled.slice(0, 6).join(" · ")}${r.unfilled.length > 6 ? " · …" : ""}</p>`;
    }

    if (r.centres.length) {
        html += `<h3>Geometry at each centre</h3><p>${r.centres.join("<br>")}</p>`;
    }

    box.innerHTML = html;
}

/* ---------- history ---------- */

function pushUndo() {
    undoStack.push(mol.snapshot());
    if (undoStack.length > 50) undoStack.shift();
}

function popUndoWithoutRestoring() {
    undoStack.pop();
}

function undo() {
    if (undoStack.length === 0) {
        setStatus("Nothing to undo.");
        return;
    }

    mol.restore(undoStack.pop());
    clearSymmetry();
    selectedId = null;
    relaxing = false;
    buildScene();
    updateInfo();
    setStatus("Undone.");
}

/* ---------- geometry cleaning (animated) ---------- */

function startRelax(jitter) {
    clearSymmetry();
    relaxFrames = 0;
    const first = { jitter };

    if (relaxing) { relaxStart = first; return; }

    relaxing = true;
    relaxStart = first;
    requestAnimationFrame(relaxLoop);
}

let relaxStart = null;

function relaxLoop() {
    if (!relaxing) return;

    const jitter = relaxStart ? relaxStart.jitter : 0;
    relaxStart = null;

    const moved = mol.relax(30, jitter);
    buildScene();
    renderer.render(scene, camera);
    relaxFrames++;

    if (moved > 2e-4 && relaxFrames < 80) {
        requestAnimationFrame(relaxLoop);
    } else {
        relaxing = false;
        updateInfo();
    }
}

function changed(message) {
    clearSymmetry();
    cleanPresses = 0;
    selectedId = null;
    buildScene();
    updateInfo();
    setStatus(message);

    if (document.getElementById("autoClean").checked && mol.atoms.length > 1) {
        startRelax(0.02);
    }
}

/* ---------- picking and dragging ---------- */

const raycaster = new THREE.Raycaster();

function pointerRay(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
}

function pick(event) {
    pointerRay(event);
    const hits = raycaster.intersectObjects(moleculeGroup.children, false);

    if (mode === "break") {
        const hit = hits.find(h => h.object.userData.bond);
        return hit ? { bond: hit.object.userData.bond } : null;
    }

    const hit = hits.find(h => h.object.userData.atomId !== undefined);
    return hit ? { atomId: hit.object.userData.atomId } : null;
}

function cameraPlane(throughPoint) {
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, throughPoint);
}

function cameraRight() {
    camera.updateMatrixWorld();
    return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).toArray();
}

let press = null;
let dragging = null;
let activePointers = 0;

// registered BEFORE OrbitControls so we can switch rotation off when
// the user starts dragging an atom in Move mode
canvas.addEventListener("pointerdown", event => {
    activePointers++;

    if (activePointers > 1) {   // two fingers = pinch/zoom, never a tap
        press = null;
        if (dragging) endDrag();
        return;
    }

    press = { x: event.clientX, y: event.clientY, time: performance.now(), moved: false };

    if (mode === "move" && !relaxing) {
        const hit = pick(event);

        if (hit && hit.atomId !== undefined) {
            pushUndo();
            clearSymmetry();
            const atom = mol.getAtom(hit.atomId);
            dragging = { id: hit.atomId, plane: cameraPlane(vec(atom.pos)) };
            if (controls) controls.enabled = false;
        }
    }
}, true);

canvas.addEventListener("pointermove", event => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) {
        press.moved = true;
    }

    if (dragging) {
        pointerRay(event);
        const point = new THREE.Vector3();

        if (raycaster.ray.intersectPlane(dragging.plane, point)) {
            mol.getAtom(dragging.id).pos = [point.x, point.y, point.z];
            buildScene();
        }
    }
});

function endDrag() {
    dragging = null;
    if (controls) controls.enabled = true;
    updateInfo();
    setStatus("Atom moved. Press ✨ Clean Geometry to restore ideal angles.");
}

function releasePointer(event, cancelled) {
    activePointers = Math.max(0, activePointers - 1);

    if (dragging) {
        endDrag();
        press = null;
        return;
    }

    const wasTap = press && !press.moved && !cancelled &&
        performance.now() - press.time < 600 && activePointers === 0;

    const tapEvent = press ? event : null;
    press = null;

    if (wasTap && tapEvent) handleTap(tapEvent);
}

window.addEventListener("pointerup", event => releasePointer(event, false));
window.addEventListener("pointercancel", event => releasePointer(event, true));

controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = false;      // keeps rendering on-demand
controls.minDistance = 2;
controls.maxDistance = 25;
controls.addEventListener("change", requestRender);

/* ---------- what a tap does in each mode ---------- */

function bondOrder() {
    return Number(document.getElementById("bondOrder").value);
}

function handleTap(event) {
    if (relaxing) return;

    const hit = pick(event);

    if (mode === "view") {
        if (hit && hit.atomId !== undefined) describeAtom(hit.atomId);
        return;
    }

    if (mode === "add") {
        pushUndo();

        if (hit && hit.atomId !== undefined) {
            const result = mol.addBondedAtom(hit.atomId, element, bondOrder(), cameraRight());

            if (!result.ok) {
                popUndoWithoutRestoring();
                setStatus(result.message, true);
                return;
            }
            changed(result.message);
            return;
        }

        // empty space: place a free atom on the plane through the view centre
        pointerRay(event);
        const point = new THREE.Vector3();

        if (!raycaster.ray.intersectPlane(cameraPlane(controls.target), point)) {
            popUndoWithoutRestoring();
            return;
        }

        const atom = mol.addAtom(element, [point.x, point.y, point.z]);
        changed("Placed " + mol.label(atom.id) + ". Tap it with ➕ Add to grow a chain, or use 🔗 Bond to join atoms.");
        return;
    }

    if (mode === "bond") {
        if (!hit || hit.atomId === undefined) {
            selectedId = null;
            buildScene();
            setStatus("Selection cleared.");
            return;
        }

        if (selectedId === null) {
            selectedId = hit.atomId;
            buildScene();
            setStatus(mol.label(selectedId) + " selected. Tap a second atom to bond it (" +
                ORDER_NAMES[bondOrder()] + " bond).");
            return;
        }

        if (selectedId === hit.atomId) {
            selectedId = null;
            buildScene();
            setStatus("Selection cancelled.");
            return;
        }

        pushUndo();
        const result = mol.setBond(selectedId, hit.atomId, bondOrder());

        if (!result.ok) {
            popUndoWithoutRestoring();
            selectedId = null;
            buildScene();
            setStatus(result.message, true);
            return;
        }

        changed(result.message);
        return;
    }

    if (mode === "break") {
        if (!hit) {
            setStatus("Tap directly on a bond (the stick between two atoms).");
            return;
        }

        pushUndo();
        const [a, b] = hit.bond;
        const names = mol.label(a) + " and " + mol.label(b);
        mol.removeBond(a, b);
        changed("Broke the bond between " + names + ". Each atom now has an unfilled bond.");
        return;
    }

    if (mode === "delete") {
        if (!hit || hit.atomId === undefined) return;

        pushUndo();
        const name = mol.label(hit.atomId);
        mol.removeAtom(hit.atomId);
        changed("Deleted " + name + " and its bonds.");
    }
}

function describeAtom(id) {
    const atom = mol.getAtom(id);
    const info = ELEMENTS[atom.el];
    const used = mol.usedValence(id);
    const neighbours = mol.neighbours(id).map(n => mol.label(n.atom.id) +
        " (" + ORDER_NAMES[n.order] + ")").join(", ") || "none";

    let text = mol.label(id) + " · " + info.name + " · " + used + " of " + info.valence +
        " bonds used · bonded to: " + neighbours;

    if (mol.openValence(id) === 0 && mol.neighbours(id).length >= 2) {
        const g = mol.geometryOf(atom);
        if (g) text += " · " + g.shape + " (" + g.hybrid + ")";
    }

    setStatus(text);
}

/* ---------- toolbar ---------- */

const MODE_HELP = {
    view:   "Look: drag to rotate, pinch or scroll to zoom. Tap an atom to see its details.",
    add:    "Add Atom: tap empty space to place the chosen element. Tap an existing atom to attach a new atom to it with the chosen bond type.",
    bond:   "Bond: tap one atom, then another, to join them. Bond two already-bonded atoms again to change the bond order.",
    break:  "Break Bond: tap a bond (the stick between two atoms) to break it.",
    move:   "Move: drag an atom to a new position.",
    delete: "Delete: tap an atom to remove it and its bonds."
};

function setMode(newMode) {
    mode = newMode;
    selectedId = null;

    document.querySelectorAll("#modeBar .tool").forEach(b =>
        b.classList.toggle("active", b.dataset.mode === newMode));

    document.getElementById("modeHelp").textContent = MODE_HELP[newMode];
    buildScene();
}

function buildElementBar() {
    const bar = document.getElementById("elementBar");

    Object.keys(ELEMENTS).forEach(symbol => {
        const button = document.createElement("button");
        button.className = "tool";
        button.dataset.element = symbol;
        button.textContent = symbol;
        button.title = ELEMENTS[symbol].name + " (valency " + ELEMENTS[symbol].valence + ")";
        button.addEventListener("click", () => setElement(symbol));
        bar.appendChild(button);
    });

    setElement("C");
}

function setElement(symbol) {
    element = symbol;
    document.querySelectorAll("#elementBar .tool").forEach(b =>
        b.classList.toggle("active", b.dataset.element === symbol));
}

document.querySelectorAll("#modeBar .tool").forEach(button =>
    button.addEventListener("click", () => setMode(button.dataset.mode)));

document.getElementById("addHButton").addEventListener("click", () => {
    pushUndo();
    const count = mol.addHydrogens();

    if (count === 0) {
        popUndoWithoutRestoring();
        setStatus("There are no unfilled bonds to fill with hydrogen.");
        return;
    }

    changed("Added " + count + " hydrogen atom(s) to fill every open bond.");
    if (mol.atoms.length > 1 && !document.getElementById("autoClean").checked) startRelax(0.02);
});

document.getElementById("cleanButton").addEventListener("click", () => {
    if (mol.atoms.length < 2) return;

    pushUndo();
    cleanPresses++;
    startRelax(0.03 * cleanPresses);
    setStatus("Cleaning geometry… " + (cleanPresses > 1 ? "(pressed " + cleanPresses + " times: stronger shake)" : ""));
});

document.getElementById("centreButton").addEventListener("click", () => {
    clearSymmetry();
    mol.centre();
    buildScene();
    setStatus("Molecule centred on the origin (0, 0, 0).");
});

document.getElementById("undoButton").addEventListener("click", undo);

document.getElementById("resetViewButton").addEventListener("click", () => {
    camera.position.set(0, 2, 9);
    controls.target.set(0, 0, 0);
    controls.update();
    requestRender();
});

document.getElementById("clearButton").addEventListener("click", () => {
    if (mol.atoms.length === 0) return;

    pushUndo();
    mol.atoms = [];
    mol.bonds = [];
    changed("Workspace cleared. (Undo brings it back.)");
});

["axesToggle", "planeXY", "planeYZ", "planeXZ"].forEach(id =>
    document.getElementById(id).addEventListener("change", applyToggles));

document.getElementById("labelToggle").addEventListener("change", buildScene);

/* ---------- Symmetry Lab ---------- */

const symGroup = new THREE.Group();
scene.add(symGroup);

let symItems = [];   // each: { title, text, object }
let symIndex = -1;   // -1 means "show all"

const POINT_GROUP_NOTES = {
    "C1": "no symmetry at all",
    "Cs": "only one mirror plane",
    "Ci": "only a centre of inversion",
    "C2v": "a C₂ axis and two mirror planes (water, dichloromethane)",
    "C3v": "a C₃ axis and three mirror planes (ammonia, chloromethane)",
    "C2h": "a C₂ axis, a mirror plane ⟂ to it and a centre of inversion",
    "D2h": "three perpendicular C₂ axes and three mirror planes (ethene)",
    "D3h": "a C₃ axis, three C₂ axes and a horizontal mirror plane (cyclopropane)",
    "D3d": "staggered ethane: a C₃ axis, three C₂ axes, three mirror planes and a centre",
    "D6h": "the full hexagon: benzene",
    "Td": "tetrahedral: four C₃ axes and six mirror planes (methane, CCl₄)",
    "D∞h": "linear and symmetric about its centre (ethyne, CO₂)",
    "C∞v": "linear without a centre of symmetry (HCl, HCN)"
};

function clearSymmetry() {
    symGroup.traverse(o => {
        if (o.geometry) o.geometry.dispose();
    });
    while (symGroup.children.length) symGroup.remove(symGroup.children[0]);

    symItems = [];
    symIndex = -1;

    document.getElementById("symPanel").innerHTML = "";
    document.getElementById("symCurrent").textContent = "";
    document.getElementById("symControls").hidden = true;
    requestRender();
}

const AXIS_COLOURS = { 2: 0xffa726, 3: 0xe040fb, 4: 0xffee58, 5: 0x8d6e63, 6: 0xff7043 };

function colourHex(value) {
    return "#" + value.toString(16).padStart(6, "0");
}

function analyseSymmetry() {
    if (relaxing) {
        setStatus("The geometry is still settling. Try again in a moment.");
        return;
    }

    if (mol.atoms.length < 2) {
        setStatus("Build a molecule first (at least two atoms).", true);
        return;
    }

    clearSymmetry();

    const res = OrganoSymmetry.analyse(mol);
    const stereo = mol.stereoInfo();

    const centre = new THREE.Vector3(...res.centre);
    let reach = 4;
    mol.atoms.forEach(a => { reach = Math.max(reach, vec(a.pos).distanceTo(centre) + 1.5); });

    const items = [];

    if (res.inversion) {
        const group = new THREE.Group();
        const dot = new THREE.Mesh(sphereGeometry, new THREE.MeshBasicMaterial({ color: 0xf5c542 }));
        dot.scale.setScalar(0.16);
        dot.position.copy(centre);
        group.add(dot);

        const tag = makeTextSprite("i", "#f5c542", 0.8);
        tag.position.copy(centre).add(new THREE.Vector3(0, 0.5, 0));
        group.add(tag);

        items.push({
            title: "Centre of symmetry (i)",
            text: "Every atom has an identical partner directly opposite it, the same distance from this point.",
            object: group
        });
    }

    res.planes.forEach((plane, k) => {
        const group = new THREE.Group();
        const normal = new THREE.Vector3(...plane.normal);

        const fill = new THREE.Mesh(
            new THREE.PlaneGeometry(reach * 2, reach * 2),
            new THREE.MeshBasicMaterial({
                color: 0x45e0b1, transparent: true, opacity: 0.22,
                side: THREE.DoubleSide, depthWrite: false
            })
        );
        const edge = new THREE.LineSegments(
            new THREE.EdgesGeometry(fill.geometry),
            new THREE.LineBasicMaterial({ color: 0x45e0b1 })
        );

        [fill, edge].forEach(part => {
            part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
            part.position.copy(centre);
            group.add(part);
        });

        items.push({
            title: "Mirror plane σ (" + (k + 1) + " of " + res.planes.length + ")",
            text: "Reflect the molecule in this plane and you get the same molecule back: one side is the mirror image of the other.",
            object: group
        });
    });

    function addAxis(axis, kind) {
        const group = new THREE.Group();
        const dir = new THREE.Vector3(...axis.dir);
        const infinite = axis.order === Infinity;
        const colour = kind === "S" ? 0x26c6da : (AXIS_COLOURS[axis.order] || 0xffa726);
        const name = kind + (infinite ? "∞" : axis.order);

        const rod = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.035, reach * 2, 8, 1),
            new THREE.MeshBasicMaterial({ color: colour })
        );
        rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        rod.position.copy(centre);
        group.add(rod);

        const tag = makeTextSprite(name, colourHex(colour), 0.9);
        tag.position.copy(centre).add(dir.clone().multiplyScalar(reach + 0.4));
        group.add(tag);

        let text;
        if (kind === "S") {
            text = "Rotate by 360°/" + axis.order + " = " + (360 / axis.order) +
                "° about this axis, then reflect in the plane at right angles to it: the molecule looks unchanged.";
        } else if (infinite) {
            text = "The molecule is linear, so it looks the same after rotating by ANY angle about its own axis.";
        } else {
            text = "Rotate by 360°/" + axis.order + " = " + (360 / axis.order) +
                "° about this axis and the molecule looks unchanged. A full turn repeats this " + axis.order + " times.";
        }

        items.push({
            title: (kind === "S" ? "Improper axis " : "Rotation axis ") + name,
            text,
            object: group
        });
    }

    res.axes.forEach(axis => addAxis(axis, "C"));
    res.improper.forEach(axis => addAxis(axis, "S"));

    items.forEach(item => {
        symGroup.add(item.object);
        symItems.push(item);
    });

    // markers that always stay visible: ★ stereocentres, E/Z on double bonds
    stereo.centres.forEach(id => {
        const star = makeTextSprite("★", "#f5c542", 0.9);
        star.position.copy(vec(mol.getAtom(id).pos)).add(new THREE.Vector3(0, 0.6, 0));
        symGroup.add(star);
    });

    stereo.doubleBonds.forEach(([a, b]) => {
        const tag = makeTextSprite("E/Z", "#f5c542", 0.9);
        tag.position.copy(vec(mol.getAtom(a).pos)).add(vec(mol.getAtom(b).pos)).multiplyScalar(0.5)
            .add(new THREE.Vector3(0, 0.6, 0));
        symGroup.add(tag);
    });

    showSymmetryItem(-1);
    document.getElementById("symControls").hidden = symItems.length === 0;
    document.getElementById("symPanel").innerHTML = symmetrySummary(res, stereo);

    setStatus("Symmetry found: point group " + res.pointGroup + ".");
}

function showSymmetryItem(index) {
    symIndex = index;

    symItems.forEach((item, i) => {
        item.object.visible = index === -1 || i === index;
    });

    const label = document.getElementById("symCurrent");

    if (symItems.length === 0) {
        label.textContent = "No symmetry elements found: this shape has no mirror plane, axis or centre.";
    } else if (index === -1) {
        label.textContent = "Showing all " + symItems.length + " symmetry elements. Use ◀ ▶ to look at them one at a time.";
    } else {
        const item = symItems[index];
        label.textContent = (index + 1) + " / " + symItems.length + " · " + item.title + ": " + item.text;
    }

    requestRender();
}

function stepSymmetry(direction) {
    if (symItems.length === 0) return;

    let next = symIndex + direction;
    if (next >= symItems.length) next = 0;
    if (next < 0) next = symItems.length - 1;

    showSymmetryItem(next);
}

function symmetrySummary(res, stereo) {
    const group = res.pointGroup;
    const note = POINT_GROUP_NOTES[group];

    const axisCounts = {};
    res.axes.forEach(a => {
        const name = "C" + (a.order === Infinity ? "∞" : a.order);
        axisCounts[name] = (axisCounts[name] || 0) + 1;
    });
    const axisText = Object.keys(axisCounts).map(k => k + " × " + axisCounts[k]).join(", ") || "none";
    const improperText = res.improper.map(a => "S" + a.order).join(", ") || "none";

    let html = `<h3>Point group</h3><p><span class="big">${group}</span>` +
        (note ? `<br>${note}` : "") + `</p>`;

    html += `<h3>Symmetry elements found</h3><p>` +
        `Mirror planes: ${res.linear ? "infinitely many" : res.planes.length}<br>` +
        `Rotation axes: ${axisText}<br>` +
        `Centre of symmetry: ${res.inversion ? "yes" : "no"}<br>` +
        `Improper axes: ${improperText}</p>`;

    // chirality of this frozen shape
    html += `<h3>Is this shape chiral?</h3>`;

    if (res.achiralShape) {
        const reasons = [];
        if (res.planes.length || res.linear) reasons.push("a mirror plane");
        if (res.inversion) reasons.push("a centre of symmetry");
        if (res.improper.length) reasons.push("an improper (S) axis");
        html += `<p>Achiral: it has ${reasons.join(" and ")}, so it is identical to its mirror image.</p>`;
    } else {
        html += `<p>Chiral: no mirror plane, centre of symmetry or S axis, so it cannot be superimposed on its mirror image.</p>`;
    }

    // chemistry-based stereo information
    const n = stereo.centres.length;
    html += `<h3>Stereoisomerism (from the structure)</h3>`;

    if (n === 0 && stereo.doubleBonds.length === 0) {
        html += `<p>No stereocentre (★) and no cis/trans double bond: no stereoisomers from these features.</p>`;
    } else {
        if (n > 0) {
            const names = stereo.centres.map(id => mol.label(id)).join(", ");
            html += `<p>★ ${n} stereocentre${n > 1 ? "s" : ""} (${names}): up to 2<sup>${n}</sup> = ${Math.pow(2, n)} stereoisomers` +
                (n > 1 ? ", fewer if there is a meso form." : " (one pair of enantiomers).") + `</p>`;
        }
        if (stereo.doubleBonds.length > 0) {
            html += `<p>E/Z: ${stereo.doubleBonds.length} double bond${stereo.doubleBonds.length > 1 ? "s" : ""} can show cis/trans (geometrical) isomerism.</p>`;
        }
        if (n >= 2 && res.achiralShape) {
            html += `<p>This shape has stereocentres AND internal symmetry: a meso-type arrangement (achiral despite the stereocentres).</p>`;
        }
    }

    html += `<p class="note">Limits: this checks one frozen shape. A flexible molecule can twist, so a chiral-looking shape may belong to an achiral molecule (and the reverse). Use the stereocentre count for exam answers. The builder does not control R/S configuration yet, and real benzene is shown as D6h because of resonance.</p>`;

    return html;
}

document.getElementById("symButton").addEventListener("click", analyseSymmetry);
document.getElementById("symHideButton").addEventListener("click", clearSymmetry);
document.getElementById("symPrev").addEventListener("click", () => stepSymmetry(-1));
document.getElementById("symNext").addEventListener("click", () => stepSymmetry(1));
document.getElementById("symAll").addEventListener("click", () => showSymmetryItem(-1));

/* ---------- start-up ---------- */

function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
}

window.addEventListener("resize", resize);

buildHelpers();
buildElementBar();
setMode("add");
resize();
updateInfo();
controls.update();
