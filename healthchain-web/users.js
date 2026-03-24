const users = [
    {
        id: 1,
        username: "superadmin",
        password: "super2024",
        role: "superadmin",
        rank: "Super Admin",
        name: "System Administrator",
        department: "Management",
        access: ["patients", "supply", "insurance", "lab", "reports", "usermanagement", "dashboard"]
    },
    {
        id: 2,
        username: "drmarimbu",
        password: "doctor123",
        role: "doctor",
        rank: "Consultant",
        name: "Dr. Delvis Marimbu",
        department: "General Medicine",
        access: ["patients", "supply", "insurance", "lab", "reports", "dashboard"]
    },
    {
        id: 3,
        username: "drjona",
        password: "doctor123",
        role: "doctor",
        rank: "Registrar",
        name: "Dr. Jona Shikongo",
        department: "Surgery",
        access: ["patients", "supply", "insurance", "lab"]
    },
    {
        id: 4,
        username: "drintern",
        password: "intern123",
        role: "doctor",
        rank: "Intern",
        name: "Dr. Anna Hamutenya",
        department: "General Medicine",
        access: ["patients", "lab"]
    },
    {
        id: 5,
        username: "srnurse01",
        password: "nurse123",
        role: "nurse",
        rank: "Senior Sister",
        name: "Sr. Maria Nghipandulwa",
        department: "Ward 3",
        access: ["patients", "supply", "reports", "dashboard"]
    },
    {
        id: 6,
        username: "nurse01",
        password: "nurse123",
        role: "nurse",
        rank: "Staff Nurse",
        name: "Nurse Banda",
        department: "Ward 5",
        access: ["patients", "supply"]
    },
    {
        id: 7,
        username: "studentnurse",
        password: "student123",
        role: "nurse",
        rank: "Student Nurse",
        name: "Student Nangula",
        department: "Ward 3",
        access: ["patients"]
    },
    {
        id: 8,
        username: "chiefpharma",
        password: "pharma123",
        role: "pharmacist",
        rank: "Chief Pharmacist",
        name: "Chief Pharmacist Nangolo",
        department: "Pharmacy",
        access: ["patients", "supply", "insurance", "dashboard"]
    },
    {
        id: 9,
        username: "pharmacy01",
        password: "pharma123",
        role: "pharmacist",
        rank: "Pharmacist",
        name: "Pharmacist Shipanga",
        department: "Pharmacy",
        access: ["patients", "supply"]
    },
    {
        id: 10,
        username: "pharmtech",
        password: "pharma123",
        role: "pharmacist",
        rank: "Pharmacy Technician",
        name: "Tech Haufiku",
        department: "Pharmacy",
        access: ["supply"]
    },
    {
        id: 11,
        username: "depthead",
        password: "dept2024",
        role: "admin",
        rank: "Department Head",
        name: "Head Nepembe",
        department: "Administration",
        access: ["patients", "insurance", "reports", "usermanagement", "dashboard"]
    },
    {
        id: 12,
        username: "admin01",
        password: "admin123",
        role: "admin",
        rank: "Senior Admin",
        name: "Admin /Haoses",
        department: "Administration",
        access: ["patients", "insurance", "reports"]
    },
    {
        id: 13,
        username: "labsenior",
        password: "lab123",
        role: "lab",
        rank: "Senior Lab Technician",
        name: "Senior Tech Uusiku",
        department: "Laboratory",
        access: ["patients", "lab", "reports", "dashboard"]
    },
    {
        id: 14,
        username: "lab01",
        password: "lab123",
        role: "lab",
        rank: "Lab Technician",
        name: "Tech Amutenya",
        department: "Laboratory",
        access: ["patients", "lab"]
    },
    {
        id: 15,
        username: "demo",
        password: "demo2026",
        role: "demo",
        rank: "Demo User",
        name: "Demo Guest",
        department: "All Departments",
        access: ["patients", "supply", "insurance", "lab", "reports", "dashboard"]
    }
];

module.exports = users;
