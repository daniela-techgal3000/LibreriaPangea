# Librería Pangea demo catalog

Run from the repository root in PowerShell.

```powershell
node backend/prisma/seed.js
node --test backend/prisma/seed.test.js
```

Both commands run offline. Only the explicit apply mode imports the existing
Prisma client from `backend/src/db.js`. With the backend environment already
configured and the Prisma client generated, use the following command to write.

```powershell
node --env-file=backend/.env backend/prisma/seed.js --apply
```

If the backend environment is already exported in the shell, omit
`--env-file=backend/.env`. No migrations or network catalog requests are made.

## Provenance

The 100 selections in `catalog.json` come from the
[Open Library Search API](https://openlibrary.org/dev/docs/api/search).
Searches used `language:spa subject:SUBJECT` with fiction, science, computers,
philosophy, history, psychology, children and self-help. Append each local
`edition` path to `https://openlibrary.org` to inspect the source edition.
The path is for local reference only. Titles, publishers, publication years
and ISBNs come from edition fields. Years refer to the selected editions.
Uncertain years and unavailable fields are omitted. Only source-listed
ISBN-13s with valid checksums are retained. The catalog uses work-level
author names with selected contributor lists shortened to principal authors.
Some spelling and Unicode forms were normalized. Open Library is community
maintained and may contain errors or incomplete credits.

The Spanish categories are curated. Prices in whole Bolivianos and opening
inventory quantities are simulated for demonstration only. They do not
represent actual store prices, sales or stock.

## Write behavior

One serializable transaction inserts new books, author and category links,
and initial inventory. It creates no movements or user records. Any transaction
failure rolls back the batch. After a concurrency conflict, rerun the command.
The seed reads existing titles, ISBNs and names into memory. Matching ignores
case and normalizes whitespace and Unicode. A matching title or ISBN skips
the entire book, including inactive books. This can skip distinct editions
with identical titles. A changed title without a matching ISBN may go undetected.
The seed reuses unique active author matches and unique category matches.
It skips books involving ambiguous names or inactive authors. Identically
named people cannot always be distinguished. Existing rows and stock are
never updated. Offline tests simulate Prisma calls and do not test PostgreSQL.
