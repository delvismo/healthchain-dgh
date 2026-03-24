'use strict';

const { Shim } = require('fabric-shim');

const PatientRecord = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();

        if (fcn === 'createPatient') {
            const [patientId, name, dob, bloodType, diagnosis] = params;
            const patient = {
                patientId, name, dob, bloodType, diagnosis,
                createdAt: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            await stub.putState(patientId, Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        if (fcn === 'readPatient') {
            const [patientId] = params;
            const data = await stub.getState(patientId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Patient ${patientId} not found`));
            }
            return Shim.success(data);
        }

        if (fcn === 'updateDiagnosis') {
            const [patientId, newDiagnosis] = params;
            const data = await stub.getState(patientId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Patient ${patientId} not found`));
            }
            const patient = JSON.parse(data.toString());
            patient.diagnosis = newDiagnosis;
            await stub.putState(patientId, Buffer.from(JSON.stringify(patient)));
            return Shim.success(Buffer.from(JSON.stringify(patient)));
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(PatientRecord);
