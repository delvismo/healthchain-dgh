'use strict';

const { Shim } = require('fabric-shim');

const SupplyChain = {
    async Init(stub) {
        return Shim.success();
    },

    async Invoke(stub) {
        const { fcn, params } = stub.getFunctionAndParameters();

        if (fcn === 'addMedicine') {
            const [medicineId, name, manufacturer, quantity, expiryDate] = params;
            const medicine = {
                medicineId, name, manufacturer, quantity,
                expiryDate, status: 'MANUFACTURED',
                history: [{
                    status: 'MANUFACTURED',
                    location: manufacturer,
                    timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
                }]
            };
            await stub.putState(medicineId, Buffer.from(JSON.stringify(medicine)));
            return Shim.success(Buffer.from(JSON.stringify(medicine)));
        }

        if (fcn === 'transferMedicine') {
            const [medicineId, newLocation, newStatus] = params;
            const data = await stub.getState(medicineId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Medicine ${medicineId} not found`));
            }
            const medicine = JSON.parse(data.toString());
            medicine.status = newStatus;
            medicine.history.push({
                status: newStatus,
                location: newLocation,
                timestamp: new Date(Math.floor(Date.now()/1000)*1000).toISOString().replace(/\.\d{3}Z$/, ".000Z")
            });
            await stub.putState(medicineId, Buffer.from(JSON.stringify(medicine)));
            return Shim.success(Buffer.from(JSON.stringify(medicine)));
        }

        if (fcn === 'getMedicine') {
            const [medicineId] = params;
            const data = await stub.getState(medicineId);
            if (!data || data.length === 0) {
                return Shim.error(Buffer.from(`Medicine ${medicineId} not found`));
            }
            return Shim.success(data);
        }

        return Shim.error(Buffer.from(`Unknown function: ${fcn}`));
    }
};

Shim.start(SupplyChain);
