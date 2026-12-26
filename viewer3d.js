// ORGANO - 3D Molecular Viewer (ball-and-stick)
// Uses Three.js r128 + OrbitControls (both in the lib folder).
// Performance choices for low-end devices:
//  - low-polygon spheres and cylinders
//  - pixel ratio capped at 1.5
//  - the scene is drawn only when something changes
//    (no constant 60 frames/second), except while auto-rotate is on

const ELEMENT_STYLE = {
    C: { colour: 0x555b66, radius: 0.34 },
    H: { colour: 0xf2f2f2, radius: 0.22 },
    O: { colour: 0xe53935, radius: 0.32 },
    N: { colour: 0x3f6fe0, radius: 0.32 }
};

const container = document.getElementById("viewer3d");

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
container.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(3, 4, 5);
scene.add(sun);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;      // keeps rendering on-demand
controls.enablePan = false;
controls.minDistance = 2;
controls.maxDistance = 14;
controls.addEventListener("change", requestRender);

// shared geometry = less memory
const sphereGeometry = new THREE.SphereGeometry(1, 20, 14);
const stickGeometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const stickMaterial = new THREE.MeshLambertMaterial({ color: 0xb8c4d0 });
const materials = {};

function materialFor(element) {
    if (!materials[element]) {
        materials[element] = new THREE.MeshLambertMaterial({
            color: (ELEMENT_STYLE[element] || ELEMENT_STYLE.C).colour
        });
    }
    return materials[element];
}

let moleculeGroup = null;
let autoRotate = false;
let renderQueued = false;

function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
        renderQueued = false;
        renderer.render(scene, camera);
    });
}

/* ---------- Building the molecule ---------- */

function addStick(group, p1, p2, radius) {
    const direction = new THREE.Vector3().subVectors(p2, p1);
    const length = direction.length();

    const stick = new THREE.Mesh(stickGeometry, stickMaterial);
    stick.scale.set(radius, length, radius);
    stick.position.copy(p1).add(p2).multiplyScalar(0.5);
    // a cylinder points along +Y; rotate it to point along the bond
    stick.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
    );
    group.add(stick);
}

function buildMolecule(data) {
    if (moleculeGroup) scene.remove(moleculeGroup);

    moleculeGroup = new THREE.Group();

    const positions = data.atoms.map(a => new THREE.Vector3(a[1], a[2], a[3]));

    data.atoms.forEach((a, i) => {
        const style = ELEMENT_STYLE[a[0]] || ELEMENT_STYLE.C;
        const ball = new THREE.Mesh(sphereGeometry, materialFor(a[0]));
        ball.scale.setScalar(style.radius);
        ball.position.copy(positions[i]);
        moleculeGroup.add(ball);
    });

    data.bonds.forEach(([i, j, order]) => {
        const p1 = positions[i];
        const p2 = positions[j];

        // direction perpendicular to the bond, used to spread double/triple bonds
        const axis = new THREE.Vector3().subVectors(p2, p1).normalize();
        let helper = Math.abs(axis.y) < 0.9
            ? new THREE.Vector3(0, 1, 0)
            : new THREE.Vector3(1, 0, 0);
        const side = new THREE.Vector3().crossVectors(axis, helper).normalize();

        const stickRadius = order === 1 ? 0.08 : 0.055;
        const spacing = 0.2;

        for (let k = 0; k < order; k++) {
            const shift = side.clone().multiplyScalar((k - (order - 1) / 2) * spacing);
            addStick(
                moleculeGroup,
                p1.clone().add(shift),
                p2.clone().add(shift),
                stickRadius
            );
        }
    });

    scene.add(moleculeGroup);
    resetView();
}

function showInfo(data) {
    document.getElementById("info3d").innerHTML = `
        <h2>${data.name} (${data.formula})</h2>
        <p><strong>Geometry:</strong> ${data.geometry}</p>
        <p><strong>Hybridisation:</strong> ${data.hybridisation}</p>
        <p><strong>Bond angles:</strong> ${data.angles}</p>
        <p><strong>Bond lengths:</strong> ${data.lengths}</p>
        <p class="note">${data.note}</p>
    `;
}

/* ---------- User actions ---------- */

function loadMolecule3D() {
    const key = document.getElementById("molecule3dSelect").value;
    const data = MOLECULES_3D[key];

    buildMolecule(data);
    showInfo(data);
}

function resetView() {
    if (moleculeGroup) moleculeGroup.rotation.set(0, 0, 0);
    camera.position.set(0, 1.2, 6.5);
    controls.target.set(0, 0, 0);
    controls.update();
    requestRender();
}

function toggleAutoRotate() {
    autoRotate = !autoRotate;
    document.getElementById("rotateButton").textContent =
        autoRotate ? "⏸ Stop Rotation" : "▶ Auto-Rotate";

    if (autoRotate) spin();
}

function spin() {
    if (!autoRotate) return;
    moleculeGroup.rotation.y += 0.01;
    renderer.render(scene, camera);
    requestAnimationFrame(spin);
}

/* ---------- Resizing ---------- */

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

resize();
loadMolecule3D();
