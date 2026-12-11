-- City 311 Islands: Demo seed complaints (idempotent)
-- Demo tracking PINs (public demo codes only, hashed via scrypt in pin_hash):
--   C-2026-0001 -> PIN: K7M4P9
--   C-2026-0002 -> PIN: H3N8Q2
--   C-2026-0003 -> PIN: W5R9T4

WITH inserted AS (
  INSERT INTO complaints (
    ref,
    pin_hash,
    complaint_type,
    agency,
    borough,
    location_text,
    description,
    occurred_at,
    status,
    created_at,
    closed_at,
    contact_name,
    contact,
    anonymous
  )
  VALUES
    (
      'C-2026-0001',
      'scrypt$4717c6be61d73f59c362e7897c11487b$9aa43e3733317ad0ba7c5888a5ad16f6ee9576563ce92ece85d7450b17bd8b8f',
      'Overgrown Tree/Branches',
      'DPR',
      'QUEENS',
      'Astoria Park South & Shore Blvd',
      'Low branches extending over the sidewalk near the park entrance.',
      '2026-12-08T14:20:00Z',
      'received',
      '2026-12-08T14:25:00Z',
      NULL,
      NULL,
      NULL,
      true
    ),
    (
      'C-2026-0002',
      'scrypt$94a664c00dc8614da8257e113d05e0c4$a2f8acdd3bff87e04dd61f116a851dc8137d771303976c9bd7094c0a274b8f5d',
      'HEAT/HOT WATER',
      'HPD',
      'BROOKLYN',
      'Flatbush Ave near Sterling St',
      'No building hot water since early morning.',
      '2026-12-07T06:40:00Z',
      'with_department',
      '2026-12-07T07:05:00Z',
      NULL,
      NULL,
      NULL,
      true
    ),
    (
      'C-2026-0003',
      'scrypt$9db3a5f07ed8a826c93bf12dcb337283$9287a462356adcbab466079d1ca1747570c61dc0bec6b5efeb53ca1dc4a01413',
      'Street Light Condition',
      'DOT',
      'MANHATTAN',
      'W 125th St & Amsterdam Ave',
      'Corner street lamp out on the northeast crosswalk.',
      '2026-12-04T22:15:00Z',
      'closed',
      '2026-12-04T22:30:00Z',
      '2026-12-06T16:10:00Z',
      NULL,
      NULL,
      true
    )
  ON CONFLICT (ref) DO NOTHING
  RETURNING id, ref, status, created_at, closed_at
)
INSERT INTO complaint_events (complaint_id, status, note, at)
SELECT id, 'received', 'Complaint logged with City 311 citizen desk.', created_at
FROM inserted
UNION ALL
SELECT id, 'with_department', 'Routed to department review queue.', created_at + interval '4 hours'
FROM inserted
WHERE status IN ('with_department', 'closed')
UNION ALL
SELECT id, 'closed', 'Department recorded closure for this request.', closed_at
FROM inserted
WHERE status = 'closed' AND closed_at IS NOT NULL;

SELECT setval(
  'complaint_ref_2026_seq',
  GREATEST(
    COALESCE((SELECT MAX(substring(ref FROM '^C-2026-([0-9]+)$')::bigint) FROM complaints WHERE ref ~ '^C-2026-[0-9]+$'), 0),
    3
  ),
  true
);
