'use strict';

const { Shim } = require('fabric-shim');

const Insurance = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();

        if (fcn === 'submitClaim') {
            const [claimId, patientId, patientName, provider, treatment, amount] = params;
            const claim = {
                claimId,
                patientId,
                patientName,
                provider,
                treatment,
                amount,
                status: 'SUBMITTED',
                submittedAt: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                history: [{
                    status: 'SUBMITTED',
                    timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                    note: 'Claim submitted for review'
                }]
            };
            await stub.putState(claimId, Buffer.from(JSON.stringify(claim)));
            return Shim.success(Buffer.from(JSON.stringify(claim)));
        }

        if (fcn === 'approveClaim') {
            const [claimId, approvedBy] = params;
            const data = await stub.getState(claimId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Claim ${claimId} not found`));
            }
            const claim = JSON.parse(data.toString());
            if (claim.status !== 'SUBMITTED') {
                return Shim.error(Buffer.from(`Claim already ${claim.status}`));
            }
            claim.status = 'APPROVED';
            claim.approvedBy = approvedBy;
            claim.approvedAt = new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
            claim.history.push({
                status: 'APPROVED',
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Approved by ${approvedBy}`
            });
            await stub.putState(claimId, Buffer.from(JSON.stringify(claim)));
            return Shim.success(Buffer.from(JSON.stringify(claim)));
        }

        if (fcn === 'rejectClaim') {
            const [claimId, reason] = params;
            const data = await stub.getState(claimId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Claim ${claimId} not found`));
            }
            const claim = JSON.parse(data.toString());
            claim.status = 'REJECTED';
            claim.rejectionReason = reason;
            claim.rejectedAt = new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z");
            claim.history.push({
                status: 'REJECTED',
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z"),
                note: `Rejected: ${reason}`
            });
            await stub.putState(claimId, Buffer.from(JSON.stringify(claim)));
            return Shim.success(Buffer.from(JSON.stringify(claim)));
        }

        if (fcn === 'getClaim') {
            const [claimId] = params;
            const data = await stub.getState(claimId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Claim ${claimId} not found`));
            }
            return Shim.success(data);
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(Insurance);
