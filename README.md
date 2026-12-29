# Last-Line Deduper

Fastest Node 22 dedup: collapse duplicate lines keeping each line's last
occurrence, byte-exact, order of last occurrences preserved.

Approach: one backward byte scan that accumulates each line's hash while
walking to its start; direct tables for 1-2 byte lines; a custom
open-addressing table with exact byte comparison on hash hits for longer
lines; kept ranges copied out once at the end.

Run: `node main.ts` — reads the single file in `/input`, writes
`/output/<id>.out`.
