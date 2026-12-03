- Concrete Supabase JS requests and equivalent PGlite queries.
- Completeness proofs, pagination rules, and bounded limits for ranking.
- Exact writer, invalidation, locking, and ownership details.
- Schema mappings and hydration/cache upgrades.
  
For implementation implement in this order:
- write and apply the migration - do not run code or repo verification
- run the materialization function - do not run code or repo verification
- generate types and merge changes.
- Concrete Supabase JS requests
- Schema mappings and hydration/cache upgrades
- Completeness proofs, pagination rules, and bounded limits for ranking.
- PGlite queries.
- Verify the Loop and Sound parity feature.
  
---
Hughes parallel agents were possible to speed up implementation. Skip any unrelated verification or qualifiers or test that we have in our workflow.
  
  
  