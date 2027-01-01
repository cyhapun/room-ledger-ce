# Implementation plan

Use Git objects as inputs so unstaged edits cannot hide staged content. Keep
the Python scanner dependency-free so Git hooks and CI run the same code.
Exercise restricted paths, synthetic credentials and history on a disposable
local repository.
