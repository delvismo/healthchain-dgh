'use strict';

const { Shim } = require('fabric-shim');

const ClinicalSession = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();

        if (fcn === 'createSession') {
            const [sessionId, patientId, patientName, date, nurseId] = params;
            const session = {
                sessionId,
                patientId,
                patientName,
                date,
                status: 'TRIAGE',
                createdBy: nurseId,
                createdAt: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                triage: null,
                consultation: null,
                prescriptions: [],
                labOrders: [],
                dispensing: [],
                discharge: null,
                timeline: [{
                    step: 'SESSION_CREATED',
                    by: nurseId,
                    timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                    note: 'Patient session opened'
                }]
            };
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordTriage') {
            const [sessionId, temperature, bloodPressure, pulse, weight, chiefComplaint, urgency, nurseId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.triage = {
                temperature, bloodPressure, pulse, weight,
                chiefComplaint, urgency, recordedBy: nurseId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            session.status = 'AWAITING_DOCTOR';
            session.timeline.push({
                step: 'TRIAGE_COMPLETED',
                by: nurseId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Vitals recorded. Chief complaint: ${chiefComplaint}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordConsultation') {
            const [sessionId, examinationNotes, diagnosis, treatmentPlan, followUpDate, doctorId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.consultation = {
                examinationNotes, diagnosis, treatmentPlan,
                followUpDate, recordedBy: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            session.status = 'CONSULTATION_DONE';
            session.timeline.push({
                step: 'CONSULTATION_COMPLETED',
                by: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Diagnosis: ${diagnosis}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'addPrescription') {
            const [sessionId, medicine, dosage, duration, instructions, doctorId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            const prescription = {
                prescriptionId: `RX${Date.now()}`,
                medicine, dosage, duration, instructions,
                prescribedBy: doctorId,
                status: 'PENDING',
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            session.prescriptions.push(prescription);
            session.timeline.push({
                step: 'PRESCRIPTION_ADDED',
                by: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Prescribed: ${medicine} ${dosage}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'addLabOrder') {
            const [sessionId, testName, urgency, doctorId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            const labOrder = {
                labOrderId: `LAB${Date.now()}`,
                testName, urgency,
                orderedBy: doctorId,
                status: 'PENDING',
                results: null,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            session.labOrders.push(labOrder);
            session.timeline.push({
                step: 'LAB_ORDER_ADDED',
                by: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Lab test ordered: ${testName}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordLabResults') {
            const [sessionId, labOrderId, results, normalRange, labTechId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            const labOrder = session.labOrders.find(l => l.labOrderId === labOrderId);
            if (!labOrder) return Shim.error(Buffer.from(`Lab order ${labOrderId} not found`));
            labOrder.results = results;
            labOrder.normalRange = normalRange;
            labOrder.status = 'COMPLETED';
            labOrder.recordedBy = labTechId;
            labOrder.completedAt = new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
            session.timeline.push({
                step: 'LAB_RESULTS_RECORDED',
                by: labTechId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Results for ${labOrder.testName}: ${results}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordDispensing') {
            const [sessionId, prescriptionId, medicineIssued, batchNumber, quantityIssued, pharmacistId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            const prescription = session.prescriptions.find(p => p.prescriptionId === prescriptionId);
            if (prescription) prescription.status = 'DISPENSED';
            session.dispensing.push({
                prescriptionId, medicineIssued,
                batchNumber, quantityIssued,
                issuedBy: pharmacistId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            });
            session.timeline.push({
                step: 'MEDICINE_DISPENSED',
                by: pharmacistId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `${medicineIssued} x${quantityIssued} issued. Batch: ${batchNumber}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordDischarge') {
            const [sessionId, conditionAtDischarge, dischargeInstructions, followUpDate, referral, doctorId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.discharge = {
                conditionAtDischarge, dischargeInstructions,
                followUpDate, referral,
                recordedBy: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            };
            session.status = 'DISCHARGED';
            session.timeline.push({
                step: 'PATIENT_DISCHARGED',
                by: doctorId,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Discharged. Condition: ${conditionAtDischarge}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'getSession') {
            const [sessionId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Session ${sessionId} not found`));
            return Shim.success(data);
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(ClinicalSession);
