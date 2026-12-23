"""Build the app's data files from the Nebraska Elections Data Archive.

    python3 build_data.py ARCHIVE_DIR

ARCHIVE_DIR is a checkout of nebraska-elections-data-archive (the refresh workflow checks out the newest release tag, or main).
Writes data/races.json, data/elections.json, data/people.json and data/counties/<election>.json.
"""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent / "data"


def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main(archive):
    archive = Path(archive)
    # A few printed names belong to two people, so a name is matched together with the year (see candidates.ERRATA.md).
    people_rows = read(archive / "data" / "candidates.csv")
    by_name = defaultdict(list)
    for p in people_rows:
        by_name[p["candidate"]].append(p)

    def person(name, year):
        for p in by_name.get(name, []):
            if p["first_year"] <= year <= p["last_year"]:
                return p
        return {}
    elections = read(archive / "data" / "elections.csv")
    rows = read(archive / "data" / "race_results.csv")

    races, counties = {}, defaultdict(dict)
    for r in rows:
        rid = r["race_id"]
        ekey = f'{r["election_date"]}-{r["election_type"]}'
        race = races.get(rid)
        if race is None:
            race = races[rid] = {
                "id": rid, "e": ekey, "office": r["office"], "level": r["office_level"],
                "district": r["district"], "dinf": r["district_inferred"] == "True", "term": r["term"],
                "ballot": r["primary_ballot"], "group": r["voter_group"], "recount": r["is_recount"] == "True",
                "printed": r["office_as_printed"], "cands": [], "_ix": {}}
        name = r["candidate"]
        if name not in race["_ix"]:
            race["_ix"][name] = len(race["cands"])
            p = person(name, r["election_date"][:4])
            race["cands"].append({"name": name, "party": r["party"], "pid": p.get("person_id", ""),
                                  "wi": r["is_write_in"] == "True", "win": r["winner"], "votes": None})
        ci = race["_ix"][name]
        v = int(r["votes"])
        if r["jurisdiction_type"] == "race_total":
            race["cands"][ci]["votes"] = v
        else:
            c = counties[ekey].setdefault(rid, {})
            row = c.setdefault(r["jurisdiction"], {"v": [], "p": r["partial_county_precincts"]})
            row["v"] += [None] * (ci + 1 - len(row["v"]))
            row["v"][ci] = v
    out_races = []
    for race in races.values():
        n = len(race["cands"])
        for row in counties[race["e"]].get(race["id"], {}).values():
            row["v"] += [None] * (n - len(row["v"]))
        del race["_ix"]
        race["cands"].sort(key=lambda c: (c["wi"], -(c["votes"] or 0)))
        out_races.append(race)
    # county rows follow the sorted candidate order
    order = {r["id"]: [c["name"] for c in r["cands"]] for r in out_races}
    original = {}
    for r in rows:
        original.setdefault(r["race_id"], [])
        if r["candidate"] not in original[r["race_id"]]:
            original[r["race_id"]].append(r["candidate"])
    for ekey, byrace in counties.items():
        for rid, byc in byrace.items():
            perm = [original[rid].index(n) for n in order[rid]]
            for row in byc.values():
                row["v"] = [row["v"][i] for i in perm]
    out_races.sort(key=lambda r: (r["e"], r["level"] != "federal", r["office"], r["district"], r["ballot"], r["group"]))

    (OUT / "counties").mkdir(parents=True, exist_ok=True)
    for ekey, byrace in counties.items():
        (OUT / "counties" / f"{ekey}.json").write_text(json.dumps(byrace, separators=(",", ":")))
    (OUT / "races.json").write_text(json.dumps(out_races, separators=(",", ":")))
    # The 1916-1998 primaries are archived but not converted, so they have no date and no races.
    els = [{"key": f'{e["election_date"]}-{e["election_type"]}', "date": e["election_date"], "type": e["election_type"],
            "year": e["year"], "book": e["book"], "book_title": e["book_title"], "pages": int(e["pages"]), "text_pages": int(e["text_pages"]),
            "races": int(e["race_results_races"]), "source_url": e["source_url"]} for e in elections if e["election_date"]]
    (OUT / "elections.json").write_text(json.dumps(els, separators=(",", ":")))
    ppl = defaultdict(lambda: {"name": "", "spellings": [], "review": False})
    for p in people_rows:
        d = ppl[p["person_id"]]
        d["name"] = p["display_name"]
        d["spellings"].append(p["candidate"])
        d["review"] |= p["needs_review"] == "yes"
    (OUT / "people.json").write_text(json.dumps(ppl, separators=(",", ":")))
    print(len(out_races), "races,", len(counties), "elections with results,", len(ppl), "people")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "../nebraska-elections-data-archive")
