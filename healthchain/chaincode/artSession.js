'use strict';

const { Shim } = require('fabric-shim');

function getTxTimestamp(stub) {
    const ts = stub.getTxTimestamp();
    return new Date(ts.seconds.low * 1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
}

const ARTSession = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();
        const now = getTxTimestamp(stub);

        if (fcn === 'createARTSession') {
            const [sessionId, patientId, patientName,
                   date, clinicalSessionId, staffId] = params;
            const session = {
                sessionId, patientId, patientName,
                date, clinicalSessionId,
                accessLevel: 'ART_RESTRICTED',
                status: 'ACTIVE',
                createdBy: staffId,
                createdAt: now,
                vitals: null,
                cd4Count: null,
                viralLoad: null,
                whoStage: null,
                arvRegimen: null,
                adherence: null,
                sideEffects: null,
                counsellingNotes: null,
                nextVisit: null,
                timeline: [{
                    step: 'ART_SESSION_CREATED',
                    by: staffId,
                    timestamp: now,
                    note: 'ART session opened'
                }]
            };
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordARTVitals') {
            const [sessionId, weight, bloodPressure,
                   pulse, temperature, staffId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.vitals = {
                weight, bloodPressure, pulse,
                temperature, recordedBy: staffId, timestamp: now
            };
            session.timeline.push({
                step: 'VITALS_RECORDED',
                by: staffId,
                timestamp: now,
                note: `Weight: ${weight}kg BP: ${bloodPressure}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordLabResults') {
            const [sessionId, cd4Count, viralLoad,
                   whoStage, labTechId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.cd4Count = cd4Count;
            session.viralLoad = viralLoad;
            session.whoStage = whoStage;
            session.timeline.push({
                step: 'LAB_RESULTS_RECORDED',
                by: labTechId,
                timestamp: now,
                note: `CD4: ${cd4Count} VL: ${viralLoad} WHO Stage: ${whoStage}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordARVRegimen') {
            const [sessionId, regimen, regimenLine,
                   startDate, doctorId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.arvRegimen = {
                regimen, regimenLine, startDate,
                prescribedBy: doctorId, timestamp: now
            };
            session.timeline.push({
                step: 'ARV_REGIMEN_RECORDED',
                by: doctorId,
                timestamp: now,
                note: `Regimen: ${regimen} Line: ${regimenLine}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordAdherence') {
            const [sessionId, adherenceLevel,
                   missedDoses, reason, staffId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.adherence = {
                adherenceLevel, missedDoses,
                reason, recordedBy: staffId, timestamp: now
            };
            session.timeline.push({
                step: 'ADHERENCE_RECORDED',
                by: staffId,
                timestamp: now,
                note: `Adherence: ${adherenceLevel} Missed doses: ${missedDoses}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'recordCounselling') {
            const [sessionId, counsellingType,
                   notes, nextVisit, staffId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            const session = JSON.parse(data.toString());
            session.counsellingNotes = {
                counsellingType, notes,
                recordedBy: staffId, timestamp: now
            };
            session.nextVisit = nextVisit;
            session.status = 'COMPLETED';
            session.timeline.push({
                step: 'COUNSELLING_COMPLETED',
                by: staffId,
                timestamp: now,
                note: `${counsellingType} counselling. Next visit: ${nextVisit}`
            });
            await stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
            return Shim.success(Buffer.from(JSON.stringify(session)));
        }

        if (fcn === 'getARTSession') {
            const [sessionId] = params;
            const data = await stub.getState(sessionId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`ART Session ${sessionId} not found`));
            return Shim.success(data);
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(ARTSession);
