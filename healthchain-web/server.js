const express = require('express');
const fs = require('fs');
const { execSync } = require('child_process');
const session = require('express-session');
const users = require('./users');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'healthchain-dgh-secret',
    resave: false,
    saveUninitialized: false
}));

const BASE = '/home/ubuntu/blockchain-project/fabric-samples/test-network';
const PEER_ENV = `export PATH=$PATH:/home/ubuntu/blockchain-project/fabric-samples/bin && export FABRIC_CFG_PATH=/home/ubuntu/blockchain-project/fabric-samples/config/ && export CORE_PEER_TLS_ENABLED=true && export CORE_PEER_LOCALMSPID=Org1MSP && export CORE_PEER_ADDRESS=localhost:7051 && export CORE_PEER_TLS_ROOTCERT_FILE=${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt && export CORE_PEER_MSPCONFIGPATH=${BASE}/organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp`;

function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.redirect('/login.html');
    }
    next();
}

function requireAccess(module) {
    // Demo account check added here
    return (req, res, next) => {
        if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
        if (req.session.user.role === 'demo' && req.method === 'POST') {
            return res.status(403).json({ error: 'Demo account is read-only. You can view but not make changes.' });
        }
        if (!req.session.user.access.includes(module)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        next();
    };
}
function requireAccessOLD(module) {
    return (req, res, next) => {
        if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
        if (!req.session.user.access.includes(module)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        next();
    };
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'landing.html'));
});

app.use('/login.html', express.static(path.join(__dirname, 'public', 'login.html')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/dashboard', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);
    if (!user) {
        return res.json({ success: false, message: 'Invalid username or password' });
    }
    req.session.user = user;
    logActivity("auth", "🔐", "Staff logged in", user.name, user.rank + " — " + user.department);
    res.json({ success: true, user: { name: user.name, role: user.role, access: user.access } });
});

app.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/me', (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
    res.json(req.session.user);
});

// Patient Routes
app.get('/patient/:id', requireAccess('patients'), (req, res) => {
    try {
        const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n healthchain -c '{"function":"readPatient","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("patient", "🔍", "Patient record viewed", req.session.user.name, "ID: " + req.params.id);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/patient', requireAccess('patients'), (req, res) => {
    try {
        const { patientId, name, dob, bloodType, diagnosis } = req.body;
        const cmd = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n healthchain --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt -c '{"function":"createPatient","Args":["${patientId}","${name}","${dob}","${bloodType}","${diagnosis}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity("patient", "👤", "Patient added", req.session.user.name, "ID: " + req.body.patientId);
        res.json({ message: "Patient added successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Supply Chain Routes
app.post('/medicine', requireAccess('supply'), (req, res) => {
    try {
        const { medicineId, name, manufacturer, quantity, expiryDate } = req.body;
        const cmd = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n supplychain --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt -c '{"function":"addMedicine","Args":["${medicineId}","${name}","${manufacturer}","${quantity}","${expiryDate}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Medicine added successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/medicine/:id', requireAccess('supply'), (req, res) => {
    try {
        const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n supplychain -c '{"function":"getMedicine","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("supply", "🔍", "Medicine tracked", req.session.user.name, "ID: " + req.params.id);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/medicine/transfer', requireAccess('supply'), (req, res) => {
    try {
        const { medicineId, location, status } = req.body;
        const cmd = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n supplychain --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt -c '{"function":"transferMedicine","Args":["${medicineId}","${location}","${status}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Medicine transferred successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Insurance Routes
app.post('/claim', requireAccess('insurance'), (req, res) => {
    try {
        const { claimId, patientId, patientName, provider, treatment, amount } = req.body;
        const cmd = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n insurance --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt -c '{"function":"submitClaim","Args":["${claimId}","${patientId}","${patientName}","${provider}","${treatment}","${amount}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Claim submitted successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/claim/:id', requireAccess('insurance'), (req, res) => {
    try {
        const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n insurance -c '{"function":"getClaim","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("insurance", "🔍", "Claim viewed", req.session.user.name, "ID: " + req.params.id);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/claim/approve', requireAccess('insurance'), (req, res) => {
    try {
        const { claimId, approvedBy } = req.body;
        const cmd = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n insurance --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt -c '{"function":"approveClaim","Args":["${claimId}","${approvedBy}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Claim approved successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(3000, () => console.log('HealthChain DGH running on http://localhost:3000'));

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login.html');
});

// Activity log storage
const ACTIVITY_LOG_FILE = path.join(__dirname, "activityLog.json");
function loadActivities() {
    try { return JSON.parse(fs.readFileSync(ACTIVITY_LOG_FILE, "utf8")); } catch(e) { return []; }
}
function saveActivities(acts) {
    fs.writeFileSync(ACTIVITY_LOG_FILE, JSON.stringify(acts, null, 2));
}
let activities = loadActivities();

function logActivity(type, icon, action, user, details) {
    const acts = loadActivities();
    acts.push({ type, icon, action, user, details, timestamp: new Date().toISOString() });
    if (acts.length > 1000) acts.shift();
    saveActivities(acts);
    activities = acts;
}








// Admin Routes
app.get('/admin/stats', requireLogin, (req, res) => {
    const users = require('./users');
    const roles = [...new Set(users.map(u => u.role))];
    res.json({
        totalUsers: users.length,
        totalActivities: activities.length,
        activeRoles: roles.length
    });
});

app.get('/admin/activities', requireLogin, (req, res) => {
    res.json(activities);
});

app.get('/admin/users', requireLogin, (req, res) => {
    const users = require('./users');
    res.json(users.map(u => ({...u, password: '***'})));
});

app.post('/admin/users', requireLogin, (req, res) => {
    const users = require('./users');
    const { name, username, role, rank, department, password, access } = req.body;
    if (users.find(u => u.username === username)) {
        return res.json({ success: false, message: 'Username already exists' });
    }
    const newUser = {
        id: users.length + 1,
        username, password, role, rank,
        name, department, access
    };
    users.push(newUser);
    logActivity('auth', '👥', 'New staff added', req.session.user.name, `${name} (${rank})`);
    res.json({ success: true });
});

app.delete('/admin/users/:id', requireLogin, (req, res) => {
    const users = require('./users');
    const index = users.findIndex(u => u.id === parseInt(req.params.id));
    if (index === -1) return res.json({ success: false });
    const removed = users.splice(index, 1)[0];
    logActivity('auth', '🚫', 'Staff removed', req.session.user.name, removed.name);
    res.json({ success: true });
});

app.get('/admin', requireLogin, (req, res) => {
    if (!req.session.user.access.includes('usermanagement') && req.session.user.role !== 'superadmin') {
        return res.redirect('/');
    }
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Log initial system start
logActivity('auth', '🚀', 'System started', 'System', 'HealthChain DGH online');

// Clinical Session Routes
const CLINICAL_INVOKE = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n clinical --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt`;

const CLINICAL_QUERY = `${PEER_ENV} && peer chaincode query -C mychannel -n clinical`;

// Session creation moved below with session indexing

app.post('/session/triage', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, temperature, bloodPressure, pulse, weight, chiefComplaint, urgency } = req.body;
        const nurseId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"recordTriage","Args":["${sessionId}","${temperature}","${bloodPressure}","${pulse}","${weight}","${chiefComplaint}","${urgency}","${nurseId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '🩺', 'Triage recorded', req.session.user.name, `Session: ${sessionId}`);
        res.json({ message: 'Triage recorded successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/consultation', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, examinationNotes, diagnosis, treatmentPlan, followUpDate } = req.body;
        const doctorId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"recordConsultation","Args":["${sessionId}","${examinationNotes}","${diagnosis}","${treatmentPlan}","${followUpDate}","${doctorId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '👨‍⚕️', 'Consultation recorded', req.session.user.name, `Diagnosis: ${diagnosis}`);
        res.json({ message: 'Consultation recorded successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/prescription', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, medicine, dosage, duration, instructions } = req.body;
        const doctorId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"addPrescription","Args":["${sessionId}","${medicine}","${dosage}","${duration}","${instructions}","${doctorId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '💊', 'Prescription added', req.session.user.name, `${medicine} ${dosage}`);
        res.json({ message: 'Prescription added successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/lab', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, testName, urgency } = req.body;
        const doctorId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"addLabOrder","Args":["${sessionId}","${testName}","${urgency}","${doctorId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '🔬', 'Lab order added', req.session.user.name, `Test: ${testName}`);
        res.json({ message: 'Lab order added successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/labresults', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, labOrderId, results, normalRange } = req.body;
        const labTechId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"recordLabResults","Args":["${sessionId}","${labOrderId}","${results}","${normalRange}","${labTechId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '🔬', 'Lab results recorded', req.session.user.name, `Session: ${sessionId}`);
        res.json({ message: 'Lab results recorded successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/dispense', requireAccess('supply'), (req, res) => {
    try {
        const { sessionId, prescriptionId, medicineIssued, batchNumber, quantityIssued } = req.body;
        const pharmacistId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"recordDispensing","Args":["${sessionId}","${prescriptionId}","${medicineIssued}","${batchNumber}","${quantityIssued}","${pharmacistId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('supply', '💊', 'Medicine dispensed', req.session.user.name, `${medicineIssued} x${quantityIssued}`);
        res.json({ message: 'Dispensing recorded successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/session/discharge', requireAccess('patients'), (req, res) => {
    try {
        const { sessionId, conditionAtDischarge, dischargeInstructions, followUpDate, referral } = req.body;
        const doctorId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"recordDischarge","Args":["${sessionId}","${conditionAtDischarge}","${dischargeInstructions}","${followUpDate}","${referral}","${doctorId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '📤', 'Patient discharged', req.session.user.name, `Session: ${sessionId}`);
        res.json({ message: 'Discharge recorded successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/session/:id', requireAccess('patients'), (req, res) => {
    try {
        const cmd = `${CLINICAL_QUERY} -c '{"function":"getSession","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Patient History Route - using session index
const SESSION_INDEX_FILE = path.join(__dirname, "sessionIndex.json");
function loadSessionIndex() {
    try { return JSON.parse(fs.readFileSync(SESSION_INDEX_FILE, "utf8")); } catch(e) { return {}; }
}
function saveSessionIndex(index) {
    fs.writeFileSync(SESSION_INDEX_FILE, JSON.stringify(index, null, 2));
}

// Override session creation to index sessions by patient
app.post("/session", requireAccess("patients"), (req, res) => {
    try {
        const { sessionId, patientId, patientName, date } = req.body;
        const nurseId = req.session.user.username;
        const cmd = `${CLINICAL_INVOKE} -c '{"function":"createSession","Args":["${sessionId}","${patientId}","${patientName}","${date}","${nurseId}"]}'`;
        execSync(cmd, { shell: "/bin/bash", timeout: 5000 });
        const idx = loadSessionIndex();
        if (!idx[patientId]) idx[patientId] = [];
        if (!idx[patientId].includes(sessionId)) {
            idx[patientId].push(sessionId);
        saveSessionIndex(idx);
        }
        logActivity("patient", "🏥", "Session created", req.session.user.name, `Patient: ${patientName}`);
        res.json({ message: "Session created successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/patient/:id/history", requireAccess("patients"), (req, res) => {
    try {
        const patientId = req.params.id;
        const sessionIds = loadSessionIndex()[patientId] || [];
        const results = [];
        for (const sid of sessionIds) {
            try {
                const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n clinical -c '{"function":"getSession","Args":["${sid}"]}'`;
                const result = execSync(cmd, { shell: "/bin/bash", timeout: 5000 }).toString();
                results.push(JSON.parse(result));
            } catch(e) {}
        }
        results.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// Referral Routes
const REFERRAL_INVOKE = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n referral --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt`;
const REFERRAL_QUERY = `${PEER_ENV} && peer chaincode query -C mychannel -n referral`;

app.post('/referral', requireAccess('patients'), (req, res) => {
    try {
        const { referralId, patientId, patientName, sessionId, referralType, toSpecialty, urgency, clinicalNotes } = req.body;
        const fromDoctor = req.session.user.username;
        const fromDepartment = req.session.user.department;
        const cmd = `${REFERRAL_INVOKE} -c '{"function":"createReferral","Args":["${referralId}","${patientId}","${patientName}","${sessionId}","${referralType}","${fromDoctor}","${fromDepartment}","${toSpecialty}","${urgency}","${clinicalNotes}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '🔄', 'Referral created', req.session.user.name, `${patientName} → ${toSpecialty}`);
        res.json({ message: 'Referral created successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/referral/surgical', requireAccess('patients'), (req, res) => {
    try {
        const { referralId, patientId, patientName, sessionId, surgeryType, urgency, preOpNotes, anaesthesiaType, estimatedDuration } = req.body;
        const fromDoctor = req.session.user.username;
        const cmd = `${REFERRAL_INVOKE} -c '{"function":"createSurgicalReferral","Args":["${referralId}","${patientId}","${patientName}","${sessionId}","${fromDoctor}","${surgeryType}","${urgency}","${preOpNotes}","${anaesthesiaType}","${estimatedDuration}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '🏥', 'Surgical referral created', req.session.user.name, `${patientName} — ${surgeryType}`);
        res.json({ message: 'Surgical referral created successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/referral/accept', requireAccess('patients'), (req, res) => {
    try {
        const { referralId, appointmentDate } = req.body;
        const acceptedBy = req.session.user.username;
        const department = req.session.user.department;
        const cmd = `${REFERRAL_INVOKE} -c '{"function":"acceptReferral","Args":["${referralId}","${acceptedBy}","${department}","${appointmentDate}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('patient', '✅', 'Referral accepted', req.session.user.name, `ID: ${referralId}`);
        res.json({ message: 'Referral accepted successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/referral/:id', requireAccess('patients'), (req, res) => {
    try {
        const cmd = `${REFERRAL_QUERY} -c '{"function":"getReferral","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("patient", "🔍", "Referral viewed", req.session.user.name, "ID: " + req.params.id);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ART Routes
const ART_INVOKE = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n art --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt`;
const ART_QUERY = `${PEER_ENV} && peer chaincode query -C mychannel -n art`;

function requireARTAccess(req, res, next) {
    if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
    const artRoles = ['art', 'doctor', 'pharmacist', 'superadmin'];
    const artRanks = ['ART Nurse', 'ART Doctor', 'ART Counsellor',
                      'Consultant', 'Chief Pharmacist', 'Pharmacist',
                      'Pharmacy Technician', 'Super Admin'];
    if (!artRoles.includes(req.session.user.role) &&
        !artRanks.includes(req.session.user.rank)) {
        return res.status(403).json({ error: 'ART Access Restricted' });
    }
    next();
}

app.post('/art/session', requireARTAccess, (req, res) => {
    try {
        const { sessionId, patientId, patientName, date, clinicalSessionId } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"createARTSession","Args":["${sessionId}","${patientId}","${patientName}","${date}","${clinicalSessionId}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('auth', '🔒', 'ART session created', req.session.user.name, `Patient: ${patientName}`);
        res.json({ message: 'ART session created successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/art/vitals', requireARTAccess, (req, res) => {
    try {
        const { sessionId, weight, bloodPressure, pulse, temperature } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"recordARTVitals","Args":["${sessionId}","${weight}","${bloodPressure}","${pulse}","${temperature}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'ART vitals recorded!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/art/labs', requireARTAccess, (req, res) => {
    try {
        const { sessionId, cd4Count, viralLoad, whoStage } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"recordLabResults","Args":["${sessionId}","${cd4Count}","${viralLoad}","${whoStage}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'ART lab results recorded!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/art/regimen', requireARTAccess, (req, res) => {
    try {
        const { sessionId, regimen, regimenLine, startDate } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"recordARVRegimen","Args":["${sessionId}","${regimen}","${regimenLine}","${startDate}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'ARV regimen recorded!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/art/adherence', requireARTAccess, (req, res) => {
    try {
        const { sessionId, adherenceLevel, missedDoses, reason } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"recordAdherence","Args":["${sessionId}","${adherenceLevel}","${missedDoses}","${reason}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Adherence recorded!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/art/counselling', requireARTAccess, (req, res) => {
    try {
        const { sessionId, counsellingType, notes, nextVisit } = req.body;
        const staffId = req.session.user.username;
        const cmd = `${ART_INVOKE} -c '{"function":"recordCounselling","Args":["${sessionId}","${counsellingType}","${notes}","${nextVisit}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        res.json({ message: 'Counselling recorded!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/art/session/:id', requireARTAccess, (req, res) => {
    try {
        const cmd = `${ART_QUERY} -c '{"function":"getARTSession","Args":["${req.params.id}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("auth", "🔒", "ART session viewed", req.session.user.name, "ID: " + req.params.id);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Consent Routes
const CONSENT_INVOKE = `${PEER_ENV} && peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com --tls --cafile ${BASE}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem -C mychannel -n consent --peerAddresses localhost:7051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt --peerAddresses localhost:9051 --tlsRootCertFiles ${BASE}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt`;
const CONSENT_QUERY = `${PEER_ENV} && peer chaincode query -C mychannel -n consent`;

app.post('/consent/register', requireAccess('patients'), (req, res) => {
    try {
        const { patientId, name, dob } = req.body;
        const qrCode = `DGH-${patientId}-${Date.now()}`;
        const cmd = `${CONSENT_INVOKE} -c '{"function":"registerPatient","Args":["${patientId}","${name}","${dob}","${qrCode}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('auth', '🔐', 'Patient consent registered', req.session.user.name, `Patient: ${name}`);
        res.json({ message: 'Patient registered for consent system!', qrCode });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/consent/grant', requireAccess('patients'), (req, res) => {
    try {
        const { patientId, staffId, staffName, department } = req.body;
        const grantedBy = req.session.user.username;
        const cmd = `${CONSENT_INVOKE} -c '{"function":"grantPermanentAccess","Args":["${patientId}","${staffId}","${staffName}","${department}","${grantedBy}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('auth', '✅', 'Access granted', req.session.user.name, `${staffName} → Patient ${patientId}`);
        res.json({ message: 'Access granted successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/consent/revoke', requireAccess('patients'), (req, res) => {
    try {
        const { patientId, staffId } = req.body;
        const cmd = `${CONSENT_INVOKE} -c '{"function":"revokeAccess","Args":["${patientId}","${staffId}"]}'`;
        execSync(cmd, { shell: '/bin/bash', timeout: 5000 });
        logActivity('auth', '🚫', 'Access revoked', req.session.user.name, `Staff ${staffId} → Patient ${patientId}`);
        res.json({ message: 'Access revoked successfully!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/consent/:patientId', requireAccess('patients'), (req, res) => {
    try {
        const cmd = `${CONSENT_QUERY} -c '{"function":"getConsentRecord","Args":["${req.params.patientId}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity("auth", "🔐", "Consent record viewed", req.session.user.name, "Patient: " + req.params.patientId);
        res.json(JSON.parse(result));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Blockchain Explorer Routes
app.get('/explorer', requireLogin, (req, res) => {
    if (!req.session.user.access.includes('dashboard') && 
        req.session.user.role !== 'superadmin') {
        return res.redirect('/');
    }
    res.sendFile(path.join(__dirname, 'public', 'explorer.html'));
});

app.get('/explorer/blocks', requireLogin, (req, res) => {
    try {
        const cmd = `${PEER_ENV} && peer channel getinfo -c mychannel`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        res.json({ raw: result, activities: activities });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/explorer/activities', requireLogin, (req, res) => {
    try {
        const user = req.session.user;
        let filtered = activities;
        if (user.role !== 'superadmin' && 
            !user.access.includes('usermanagement')) {
            filtered = activities.filter(a => 
                a.user === user.name || 
                a.department === user.department
            );
        }
        res.json(filtered.reverse());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/explorer/search/:query', requireLogin, (req, res) => {
    try {
        const query = req.params.query.toLowerCase();
        const user = req.session.user;
        let filtered = activities.filter(a =>
            a.user.toLowerCase().includes(query) ||
            a.action.toLowerCase().includes(query) ||
            a.details.toLowerCase().includes(query) ||
            a.type.toLowerCase().includes(query)
        );
        if (user.role !== 'superadmin' &&
            !user.access.includes('usermanagement')) {
            filtered = filtered.filter(a =>
                a.user === user.name ||
                a.department === user.department
            );
        }
        res.json(filtered);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Patient Portal Routes
app.get('/patient-portal', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'patient-portal.html'));
});

app.post('/portal/login', (req, res) => {
    const { patientId, qrCode } = req.body;
    try {
        const cmd = `${CONSENT_QUERY} -c '{"function":"getConsentRecord","Args":["${patientId}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        const consent = JSON.parse(result);
        if (consent.qrCode !== qrCode) {
            return res.json({ success: false, message: 'Invalid Patient ID or QR Code' });
        }
        req.session.patient = {
            patientId: consent.patientId,
            name: consent.name,
            qrCode: consent.qrCode
        };
        logActivity('auth', '👤', 'Patient portal login', consent.name, `Patient ID: ${patientId}`);
        res.json({ success: true, patient: { name: consent.name, patientId: consent.patientId } });
    } catch(err) {
        res.json({ success: false, message: 'Patient not found. Please register at reception.' });
    }
});

app.post('/portal/logout', (req, res) => {
    req.session.patient = null;
    res.json({ success: true });
});

function requirePatientLogin(req, res, next) {
    if (!req.session.patient) {
        return res.status(401).json({ error: 'Not logged in' });
    }
    next();
}

app.get('/portal/me', requirePatientLogin, (req, res) => {
    res.json(req.session.patient);
});

app.get('/portal/records', requirePatientLogin, (req, res) => {
    try {
        const patientId = req.session.patient.patientId;
        const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n healthchain -c '{"function":"readPatient","Args":["${patientId}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        logActivity('patient', '👤', 'Patient viewed own records', req.session.patient.name, `ID: ${patientId}`);
        res.json(JSON.parse(result));
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/portal/sessions', requirePatientLogin, (req, res) => {
    try {
        const patientId = req.session.patient.patientId;
        const sessionIds = loadSessionIndex()[patientId] || [];
        const results = [];
        for (const sid of sessionIds) {
            try {
                const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n clinical -c '{"function":"getSession","Args":["${sid}"]}'`;
                const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
                results.push(JSON.parse(result));
            } catch(e) {}
        }
        results.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        res.json(results);
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/portal/consent', requirePatientLogin, (req, res) => {
    try {
        const patientId = req.session.patient.patientId;
        const cmd = `${CONSENT_QUERY} -c '{"function":"getConsentRecord","Args":["${patientId}"]}'`;
        const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
        res.json(JSON.parse(result));
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/portal/claims', requirePatientLogin, (req, res) => {
    try {
        const patientId = req.session.patient.patientId;
        const claimIds = ['CLM001','CLM002','CLM003','CLM004','CLM005'];
        const results = [];
        for (const cid of claimIds) {
            try {
                const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n insurance -c '{"function":"getClaim","Args":["${cid}"]}'`;
                const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
                const claim = JSON.parse(result);
                if (claim.patientId === patientId) results.push(claim);
            } catch(e) {}
        }
        res.json(results);
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/portal/referrals', requirePatientLogin, (req, res) => {
    try {
        const patientId = req.session.patient.patientId;
        const refIds = ['REF001','REF002','REF003','SREF001','SREF002'];
        const results = [];
        for (const rid of refIds) {
            try {
                const cmd = `${PEER_ENV} && peer chaincode query -C mychannel -n referral -c '{"function":"getReferral","Args":["${rid}"]}'`;
                const result = execSync(cmd, { shell: '/bin/bash', timeout: 5000 }).toString();
                const ref = JSON.parse(result);
                if (ref.patientId === patientId) results.push(ref);
            } catch(e) {}
        }
        res.json(results);
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});
