// Defined by the Fleet Desk arena packer only. Ordinary servers and tests
// always use the standard engine, independent of runtime environment variables.
declare const FLEET_PVP_BUILD: boolean;
export const arenaBuild = typeof FLEET_PVP_BUILD !== 'undefined' && FLEET_PVP_BUILD;
