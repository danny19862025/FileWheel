"""Copy the newest <release> from the metainfo file into the package's AppStream catalogue.

Usage: add_release.py METAINFO.xml CATALOGUE.xml.gz
`appstreamcli compose` cannot render the icon inside the build sandbox, so the previous
catalogue is kept and only its release list is extended.
"""
import calendar
import gzip
import re
import sys
import time
from pathlib import Path

RELEASE = re.compile(r'<release version="([\d.]+)" date="([\d-]+)">\s*(<description>.*?</description>)', re.S)


def add_release(metainfo, catalogue):
    version, date, description = RELEASE.search(metainfo).groups()
    if f'version="{version}"' in catalogue:
        return catalogue
    if catalogue.count("<releases>") != 1:
        raise ValueError("The catalogue must contain exactly one <releases> list")
    stamp = calendar.timegm(time.strptime(date, "%Y-%m-%d"))
    entry = f'<releases>\n      <release type="stable" version="{version}" timestamp="{stamp}">\n        {description}\n      </release>'
    return catalogue.replace("<releases>", entry)


if __name__ == "__main__":
    metainfo_path, catalogue_path = map(Path, sys.argv[1:])
    xml = gzip.decompress(catalogue_path.read_bytes()).decode()
    updated = add_release(metainfo_path.read_text(encoding="utf-8"), xml)
    catalogue_path.write_bytes(gzip.compress(updated.encode(), mtime=0))
