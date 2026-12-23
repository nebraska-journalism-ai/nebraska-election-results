# Nebraska election results finder

Look up how Nebraska voted, by race, candidate, county or election: county-by-county votes from the Secretary of
State's canvass books for President, Governor, U.S. Senate and U.S. House in every general election since 1916,
and for every federal, statewide and legislative race, primaries included, from 2000 to 2026.

**Live app:** https://nebraska-journalism-ai.github.io/nebraska-election-results/
**Data:** [nebraska-elections-data-archive](https://github.com/nebraska-journalism-ai/nebraska-elections-data-archive)

## How it works

The archive is the source of truth. This repo holds a static page and small JSON files built from the archive's
CSVs; nothing runs on a server.

- `build_data.py ARCHIVE_DIR` reads `race_results.csv`, `candidates.csv` and `elections.csv` and writes
  `data/races.json` (every race with candidate totals), `data/people.json` (spellings grouped into people),
  `data/elections.json` and one `data/counties/<election>.json` per election, loaded only when needed. The
  1916-1998 primaries are archived as PDFs but not converted, so they are left out.
- `.github/workflows/refresh-data.yml` checks out the archive at its newest release tag (or a tag or branch you
  name; `main` when there is no release yet), rebuilds `data/` and commits it. `data/ARCHIVE_VERSION` records which archive version the app shows.
- Search runs in the browser over races, candidates, counties and elections; there is no search service.

Pages: `#e-<date>-<type>` an election, `#r-<race_id>` a race (its id from `race_results.csv`), `#p-<person_id>`
a candidate, `#c-<county>` a county.

## Run it locally

```
python3 build_data.py ../nebraska-elections-data-archive
python3 -m http.server
```

The look is the Workshop's own (`style.css` from the app template, plus `finder.css`): Public Sans, black on white,
one muted blue, with a dark mode. The Workshop's name leads; the College of Journalism and Mass Communications
is named as a partner in the footer.
