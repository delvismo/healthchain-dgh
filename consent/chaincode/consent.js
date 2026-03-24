'use strict';

const { Shim } = require('fabric-shim');

function getTxTimestamp(stub) {
    const ts = stub.getTxTimestamp();
    return new Date(ts.seconds.low * 1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
}

const Consent = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();
        const now = getTxTimestamp(stub);

        if (fcn === 'registerPatient') {
            const [patientId, name, dob, qrCode] = params;
            const patient = {
                patientId, name, dob, qrCode,
                registeredAt: now,
                permanentAccess: [],
                accessLog: [],
                consentSettings: {
                    requireQRForGeneral: false,
                    requireQRForART: true,
                    requireQRForMentalHealth: true,
                    allowEmergencyAccess: true
                }
            };
            await stub.putState(`CONSENT_${patientId}`,
                Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        if (fcn === 'grantPermanentAccess') {
            const [patientId, staffId, staffName,
                   department, grantedBy] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            const patient = JSON.parse(data.toString());
            const existing = patient.permanentAccess.find(a => a.staffId === staffId);
            if (!existing) {
                patient.permanentAccess.push({
                    staffId, staffName, department,
                    grantedAt: now, grantedBy
                });
            }
            patient.accessLog.push({
                type: 'PERMANENT_ACCESS_GRANTED',
                staffId, staffName, timestamp: now,
                note: `Permanent access granted to ${staffName}`
            });
            await stub.putState(`CONSENT_${patientId}`,
                Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        if (fcn === 'revokeAccess') {
            const [patientId, staffId] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            const patient = JSON.parse(data.toString());
            patient.permanentAccess = patient.permanentAccess
                .filter(a => a.staffId !== staffId);
            patient.accessLog.push({
                type: 'ACCESS_REVOKED',
                staffId, timestamp: now,
                note: `Access revoked for ${staffId}`
            });
            await stub.putState(`CONSENT_${patientId}`,
                Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        if (fcn === 'logAccess') {
            const [patientId, staffId, staffName,
                   accessType, module, patientQRVerified] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            const patient = JSON.parse(data.toString());
            const txId = stub.getTxID().substring(0, 16);
            patient.accessLog.push({
                logId: `LOG${txId}`,
                type: accessType,
                staffId, staffName, module,
                patientQRVerified: patientQRVerified === 'true',
                timestamp: now
            });
            await stub.putState(`CONSENT_${patientId}`,
                Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        if (fcn === 'verifyAccess') {
            const [patientId, staffId, module] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            const patient = JSON.parse(data.toString());
            const hasPermanent = patient.permanentAccess
                .some(a => a.staffId === staffId);
            const result = {
                hasAccess: hasPermanent,
                requiresQR: module === 'art' ?
                    patient.consentSettings.requireQRForART :
                    patient.consentSettings.requireQRForGeneral,
                permanentAccess: hasPermanent
            };
            return Shim.success(Buffer.from(JSON.stringify(result)));
        }

        if (fcn === 'getConsentRecord') {
            const [patientId] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            return Shim.success(data);
        }

        if (fcn === 'updateConsentSettings') {
            const [patientId, requireQRForGeneral,
                   requireQRForART, allowEmergency] = params;
            const data = await stub.getState(`CONSENT_${patientId}`);
            if (!data || data.length === 0) return Shim.success(Buffer.from(JSON.stringify({error: `Patient ${patientId} not found`})));
            const patient = JSON.parse(data.toString());
            patient.consentSettings = {
                requireQRForGeneral: requireQRForGeneral === 'true',
                requireQRForART: requireQRForART === 'true',
                allowEmergencyAccess: allowEmergency === 'true'
            };
            patient.accessLog.push({
                type: 'CONSENT_SETTINGS_UPDATED',
                timestamp: now,
                note: 'Patient updated consent settings'
            });
            await stub.putState(`CONSENT_${patientId}`,
                Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(Consent);
