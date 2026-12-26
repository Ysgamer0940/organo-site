
const compounds = [
    {
        name: "Methane",
        formula: "CH4",
        structure: "CH4",
        group: "Alkane",
        description: "The simplest alkane, containing one carbon atom."
    },
    {
        name: "Ethane",
        formula: "C2H6",
        structure: "CH3-CH3",
        group: "Alkane",
        description: "A saturated hydrocarbon containing two carbon atoms."
    },
    {
        name: "Ethene",
        formula: "C2H4",
        structure: "CH2=CH2",
        group: "Alkene",
        description: "An unsaturated hydrocarbon containing a carbon-carbon double bond."
    },
    {
        name: "Ethyne",
        formula: "C2H2",
        structure: "HC≡CH",
        group: "Alkyne",
        description: "An unsaturated hydrocarbon containing a carbon-carbon triple bond."
    },
    {
        name: "Ethanol",
        formula: "C2H6O",
        structure: "CH3-CH2-OH",
        group: "Alcohol",
        description: "An organic compound containing a hydroxyl (-OH) group."
    }
];

function displayCompounds(items) {
    const list = document.getElementById("compoundList");

    if (!list) return;

    list.innerHTML = "";

    items.forEach(compound => {
        const button = document.createElement("button");
        button.textContent = compound.name;

        button.onclick = () => showDetails(compound);

        list.appendChild(button);
    });
}

function showDetails(compound) {
    const details = document.getElementById("details");

    details.innerHTML = `
        <h2>${compound.name}</h2>
        <p><strong>Molecular Formula:</strong> ${compound.formula}</p>
        <p><strong>Condensed Structural Formula:</strong>
        ${compound.structure}</p>
        <p><strong>Classification:</strong> ${compound.group}</p>
        <p>${compound.description}</p>
    `;
}

function searchCompounds() {
    const query = document.getElementById("search").value.toLowerCase();

    const filtered = compounds.filter(compound =>
        compound.name.toLowerCase().includes(query) ||
        compound.formula.toLowerCase().includes(query) ||
        compound.group.toLowerCase().includes(query)
    );

    displayCompounds(filtered);
}

// Initialize only on the Compound Explorer page.
displayCompounds(compounds);

const functionalGroups = [
    {
        name: "Alcohol",
        formula: "R-OH",
        structure: "CH3-OH",
        example: "Methanol",
        explanation: "Alcohols contain a hydroxyl (-OH) group attached to a saturated carbon atom.",
        feature: "Hydroxyl group"
    },
    {
        name: "Aldehyde",
        formula: "R-CHO",
        structure: "CH3-CHO",
        example: "Ethanal",
        explanation: "Aldehydes contain a terminal carbonyl group bonded to at least one hydrogen.",
        feature: "Terminal carbonyl group"
    },
    {
        name: "Ketone",
        formula: "R-CO-R'",
        structure: "CH3-CO-CH3",
        example: "Propanone",
        explanation: "Ketones contain a carbonyl group bonded to two carbon groups.",
        feature: "Internal carbonyl group"
    },
    {
        name: "Carboxylic Acid",
        formula: "R-COOH",
        structure: "CH3-COOH",
        example: "Ethanoic acid",
        explanation: "Carboxylic acids contain a carboxyl group made of a carbonyl and hydroxyl group.",
        feature: "Carboxyl group"
    },
    {
        name: "Amine",
        formula: "R-NH2",
        structure: "CH3-NH2",
        example: "Methanamine",
        explanation: "Primary amines contain a nitrogen atom bonded to one carbon group and two hydrogen atoms.",
        feature: "Amino group"
    },
    {
        name: "Haloalkane",
        formula: "R-X",
        structure: "CH3-Cl",
        example: "Chloromethane",
        explanation: "Haloalkanes contain a halogen atom bonded to a saturated carbon atom.",
        feature: "Carbon-halogen bond"
    }
];

function displayFunctionalGroups() {
    const list = document.getElementById("groupList");

    if (!list) return;

    list.innerHTML = "";

    functionalGroups.forEach(group => {
        const button = document.createElement("button");

        button.textContent = group.name;

        button.onclick = () => showGroupDetails(group);

        list.appendChild(button);
    });
}

function showGroupDetails(group) {
    const details = document.getElementById("groupDetails");

    details.innerHTML = `
        <h2>${group.name}</h2>

        <h3>General Representation</h3>
        <p>${group.formula}</p>

        <h3>Example Structure</h3>
        <p>${group.structure}</p>

        <h3>Example Compound</h3>
        <p>${group.example}</p>

        <h3>Identifying Feature</h3>
        <p>${group.feature}</p>

        <h3>Explanation</h3>
        <p>${group.explanation}</p>
    `;
}

displayFunctionalGroups();
