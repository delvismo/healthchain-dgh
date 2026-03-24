'use strict';

const { Shim } = require('fabric-shim');

function getTxTimestamp(stub) {
    const ts = stub.getTxTimestamp();
    return new Date(ts.seconds.low * 1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
}

const Referral = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();
        const now = getTxTimestamp(stub);

        if (fcn === 'createReferral') {
            const [referralId, patientId, patientName, sessionId,
                   referralType, fromDoctor, fromDepartment,
                   toSpecialty, urgency, clinicalNotes] = params;
            const referral = {
                referralId, patientId, patientName,
                sessionId, referralType, fromDoctor,
                fromDepartment, toSpecialty, urgency,
                clinicalNotes, status: 'PENDING',
                createdAt: now,
                timeline: [{
                    step: 'REFERRAL_CREATED',
                    by: fromDoctor,
                    timestamp: now,
                    note: `Referred to ${toSpecialty} — ${urgency}`
                }]
            };
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'createSurgicalReferral') {
            const [referralId, patientId, patientName, sessionId,
                   fromDoctor, surgeryType, urgency, preOpNotes,
                   anaesthesiaType, estimatedDuration] = params;
            const referral = {
                referralId, patientId, patientName,
                sessionId, referralType: 'SURGICAL',
                fromDoctor, toSpecialty: 'Surgery',
                surgeryType, urgency, preOpNotes,
                anaesthesiaType, estimatedDuration,
                status: 'PENDING', createdAt: now,
                preOpAssessment: null,
                surgeryRecord: null,
                postOpNotes: null,
                timeline: [{
                    step: 'SURGICAL_REFERRAL_CREATED',
                    by: fromDoctor,
                    timestamp: now,
                    note: `Surgery: ${surgeryType} — ${urgency}`
                }]
            };
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'acceptReferral') {
            const [referralId, acceptedBy, department, appointmentDate] = params;
            const data = await stub.getState(referralId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Referral ${referralId} not found`));
            const referral = JSON.parse(data.toString());
            referral.status = 'ACCEPTED';
            referral.acceptedBy = acceptedBy;
            referral.acceptedDepartment = department;
            referral.appointmentDate = appointmentDate;
            referral.timeline.push({
                step: 'REFERRAL_ACCEPTED',
                by: acceptedBy,
                timestamp: now,
                note: `Accepted by ${department}. Appointment: ${appointmentDate}`
            });
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'recordPreOp') {
            const [referralId, bloodPressure, pulse, weight,
                   fastingStatus, allergies, notes, doctorId] = params;
            const data = await stub.getState(referralId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Referral ${referralId} not found`));
            const referral = JSON.parse(data.toString());
            referral.preOpAssessment = {
                bloodPressure, pulse, weight,
                fastingStatus, allergies, notes,
                recordedBy: doctorId, timestamp: now
            };
            referral.status = 'PRE_OP_DONE';
            referral.timeline.push({
                step: 'PRE_OP_COMPLETED',
                by: doctorId,
                timestamp: now,
                note: `Pre-op assessment completed`
            });
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'recordSurgery') {
            const [referralId, procedure, surgeonId,
                   anaesthetistId, duration, findings, complications] = params;
            const data = await stub.getState(referralId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Referral ${referralId} not found`));
            const referral = JSON.parse(data.toString());
            referral.surgeryRecord = {
                procedure, surgeonId, anaesthetistId,
                duration, findings, complications,
                performedAt: now
            };
            referral.status = 'SURGERY_DONE';
            referral.timeline.push({
                step: 'SURGERY_COMPLETED',
                by: surgeonId,
                timestamp: now,
                note: `Procedure: ${procedure}. Duration: ${duration}`
            });
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'recordPostOp') {
            const [referralId, condition, instructions,
                   followUpDate, doctorId] = params;
            const data = await stub.getState(referralId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Referral ${referralId} not found`));
            const referral = JSON.parse(data.toString());
            referral.postOpNotes = {
                condition, instructions,
                followUpDate, recordedBy: doctorId,
                timestamp: now
            };
            referral.status = 'COMPLETED';
            referral.timeline.push({
                step: 'POST_OP_COMPLETED',
                by: doctorId,
                timestamp: now,
                note: `Post-op: ${condition}`
            });
            await stub.putState(referralId, Buffer.from(JSON.stringify(referral)));
            return Shim.success(Buffer.from(JSON.stringify(referral)));
        }

        if (fcn === 'getReferral') {
            const [referralId] = params;
            const data = await stub.getState(referralId);
            if (!data || data.length === 0) return Shim.error(Buffer.from(`Referral ${referralId} not found`));
            return Shim.success(data);
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(Referral);
