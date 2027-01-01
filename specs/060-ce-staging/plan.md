# Implementation plan

Use a serialized queue on the default branch. The queue reads PR and CI
metadata and advances the staging branch without checking out PR code.
Configure deployment for the staging branch and keep preview environments
free of credentials. Verify the deployed revision and public demo entry.
