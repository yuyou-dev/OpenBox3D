export const INTEROP_CAPABILITIES={schema:'box3d-interop-capabilities',schemaVersion:1,provider:{id:'openbox3d'},
 units:{length:'mm',thickness:'mm',basisWeight:'g/m2',layoutFont:'pt',legacyTextFont:'mm'},
 imports:[{schema:'box3d-interop-bundle',schemaVersion:1},{schema:'box3d-layout',schemaVersion:1}],
 projects:{schema:'box3d-project',versions:[1,2]},
 read:['GET /api/materials/catalogs','GET /api/projects'],
 write:['POST /api/materials/catalogs/import','project writes require revision'],
 distribution:'offline versioned copies',productionValidation:'unverified'};
