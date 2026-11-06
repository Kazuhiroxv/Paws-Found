"""
Phase 0.5 storage estimate for a 1,000 MB HelioHost account. An estimate only:
every input below is either a Phase 0 measurement or a stated assumption.

    python scripts/spikes/heliohost/storage_estimate.py
"""
MB = 1024 * 1024
KB = 1024

# Measured: V1's 59 demo images in src/assets, re-encoded by GD as the V2 plan
# proposes (longest side 1600 px, WebP q80; thumbnail 400 px, WebP q75).
# Evidence: paws-v2-phase0-evidence/heliohost/storage/demo-image-sizes.json
FULL_WEBP = {'median': 97_332, 'p90': 233_994}
THUMB_WEBP = {'median': 18_562, 'p90': 32_082}
# Measured in Phase 0: 5,000 768-dim float32 VARBINARY embeddings = 20.5 MB with index.
EMBEDDING_BYTES = 20.5 * MB / 5000
# Estimated from the seeded local database (avg_row_length of pet_reports ~1 KB,
# locations ~0.5 KB, report_images ~0.5 KB per photo, status_logs ~0.35 KB each,
# notifications ~1.5 KB, match_signals ~0.6 KB) doubled for indexes and page slack.
DB_BYTES_PER_REPORT = 10 * KB
# Assumptions, not measurements.
PHOTOS_PER_REPORT = 2          # V1 allows 5; the seed has 33 photos on 32 reports
FIXED = {
    'built site and API (dist/ + api/, measured 31 MB + 0.4 MB)': 32 * MB,
    'barangay polygons, hires (Phase 0: 46-48 MB data + 1.5 MB index)': 50 * MB,
    'V1 reference and seed tables (estimate)': 5 * MB,
}


def per_report(case):
    photos = PHOTOS_PER_REPORT * (FULL_WEBP[case] + THUMB_WEBP[case] + EMBEDDING_BYTES)
    return photos + DB_BYTES_PER_REPORT


def main():
    fixed = sum(FIXED.values())
    print('Fixed footprint:')
    for k, v in FIXED.items():
        print(f'  {v / MB:6.0f} MB  {k}')
    print(f'  {fixed / MB:6.0f} MB  total\n')
    print(f'Per report ({PHOTOS_PER_REPORT} photos, each full + thumbnail + one 768-dim embedding, plus rows):')
    for case in ('median', 'p90'):
        print(f'  {case:6}: {per_report(case) / KB:6.0f} KB')
    print()
    print(f'{"reports":>8} {"median photos":>15} {"p90 photos":>12}   (MB, including the fixed footprint)')
    for n in (100, 1000, 5000):
        print(f'{n:>8} {(fixed + n * per_report("median")) / MB:>15.0f} {(fixed + n * per_report("p90")) / MB:>12.0f}')
    for case in ('median', 'p90'):
        print(f'Reports that fit in 1,000 MB ({case}): {int((1000 * MB - fixed) / per_report(case)):,}')


if __name__ == '__main__':
    main()
