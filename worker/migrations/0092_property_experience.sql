-- Convert legacy counts into equivalent experience and remove completed-work aggregates.
UPDATE property_accounts SET state=json_remove(json_set(state,
 '$.experience',CASE WHEN json_type(state,'$.experience')='integer' THEN MAX(0,json_extract(state,'$.experience')) ELSE 5*MAX(0,CAST(COALESCE(json_extract(state,'$.transactions'),0) AS INTEGER))+2*MAX(0,CAST(COALESCE(json_extract(state,'$.jobsCompleted'),0) AS INTEGER)) END,
 '$.independent',json(CASE WHEN COALESCE(json_extract(state,'$.independent'),0) OR COALESCE(json_extract(state,'$.transactions'),0)>0 OR COALESCE(json_array_length(state,'$.owned'),0)>0 THEN 'true' ELSE 'false' END)),
 '$.transactions','$.jobsCompleted','$.jobEarnings','$.lastJob'),revision=revision+1
WHERE json_valid(state)=1 AND (json_type(state,'$.transactions') IS NOT NULL OR json_type(state,'$.jobsCompleted') IS NOT NULL OR json_type(state,'$.jobEarnings') IS NOT NULL OR json_type(state,'$.lastJob') IS NOT NULL);
UPDATE playboard_saves SET payload=json_remove(json_set(payload,
 '$.propertyGame.experience',CASE WHEN json_type(payload,'$.propertyGame.experience')='integer' THEN MAX(0,json_extract(payload,'$.propertyGame.experience')) ELSE 5*MAX(0,CAST(COALESCE(json_extract(payload,'$.propertyGame.transactions'),0) AS INTEGER))+2*MAX(0,CAST(COALESCE(json_extract(payload,'$.propertyGame.jobsCompleted'),0) AS INTEGER)) END,
 '$.propertyGame.independent',json(CASE WHEN COALESCE(json_extract(payload,'$.propertyGame.independent'),0) OR COALESCE(json_extract(payload,'$.propertyGame.transactions'),0)>0 OR COALESCE(json_array_length(payload,'$.propertyGame.owned'),0)>0 THEN 'true' ELSE 'false' END)),
 '$.propertyGame.transactions','$.propertyGame.jobsCompleted','$.propertyGame.jobEarnings','$.propertyGame.lastJob'),revision=revision+1
WHERE json_valid(payload)=1 AND json_type(payload,'$.propertyGame')='object' AND (json_type(payload,'$.propertyGame.transactions') IS NOT NULL OR json_type(payload,'$.propertyGame.jobsCompleted') IS NOT NULL OR json_type(payload,'$.propertyGame.jobEarnings') IS NOT NULL OR json_type(payload,'$.propertyGame.lastJob') IS NOT NULL);
