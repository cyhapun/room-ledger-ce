# Plan

Resolve contract context from PostgreSQL after the Gemini proposal. Keep it
out of provider requests. Use existing invoice drafting and transaction
services. Store monthly readings in the existing meter table and reuse the
same reading on its invoice. Commit the write and conversation confirmation
together. Validate with synthetic records on the Staging deployment.
