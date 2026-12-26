# ADR 0001: Store interview drill data as one document per user

Date: 2026-12-26
Status: accepted

## Context

The interview drill kept folders, questions, takes and the resume in browser storage only. Changing browser or clearing site data lost every take. The drill store is synchronous and already holds the whole state as one JSON value.

## Decision

Keep the browser store as it is and copy its JSON value to Supabase as one row per user (table drill_state: user_id, data, updated_at), through GET and PUT /api/practice/drill/state.

- On load, the server copy wins, unless the browser has changes the server has not received; then the browser copy is uploaded and kept. When the server has nothing, the browser copy is uploaded once.
- Every change is saved in the browser at once, marked as not sent, and sent to the server about a second later (last write wins).
- If the server cannot be reached, the drill keeps working from browser storage.

## Alternatives rejected

- Normalised tables for folders, questions and takes: more routes, more migration work and an async rewrite of the store, for queries nobody needs yet.
- Supabase calls straight from the browser: every other feature goes through the backend, which checks the user and the payload size.

## Consequences

- One user editing in two tabs at once can lose the older tab's changes.
- The document is capped at 2 MB, enough for hundreds of takes; past that the server refuses and the browser copy still works.
- Moving to tables later means one migration that splits the JSON.
