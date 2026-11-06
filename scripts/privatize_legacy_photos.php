<?php
/**
 * One-off, for photographs stored before V2 Phase 1 (migration 014).
 *
 *   php scripts/privatize_legacy_photos.php            dry run: counts only
 *   php scripts/privatize_legacy_photos.php --apply    re-encode and move
 *
 * V1 stored uploads as the browser sent them, metadata included (a phone
 * photo's GPS position among it), and migration 014 marked every existing
 * photograph public, whatever its report's state. This puts both right:
 *
 *   1. every stored upload is decoded and re-encoded (api/photos.php), which
 *      removes EXIF, GPS and XMP and turns it upright, under a new name;
 *   2. it is written to public storage only if its report is published, and
 *      to private storage otherwise (waiting for review, not approved, removed).
 *
 * Photographs that ship with the frontend (the seeded demonstration set) are
 * not in either folder and are left alone. A file that cannot be decoded is
 * moved to private storage untouched and reported, never published.
 *
 * Run inside the API container, against the database it is configured for:
 *   docker compose exec api php /app/scripts/privatize_legacy_photos.php
 * For production this is a Pre-Release Gate step: back up first, run the dry
 * run, then --apply. It prints counts, never file names or report content.
 */
declare(strict_types=1);

require __DIR__ . '/../api/helpers.php';
require __DIR__ . '/../api/photos.php';

$apply = in_array('--apply', $argv, true);
$rows = db()->query(
    'SELECT i.image_id, i.image_path, i.is_public, r.publication_status
       FROM report_images i JOIN pet_reports r ON r.report_id = i.report_id
      ORDER BY i.image_id'
)->fetchAll();

$counts = ['seeded (not in storage)' => 0, 're-encoded, public' => 0, 're-encoded, private' => 0,
           'undecodable, kept private' => 0, 'missing file' => 0];
$update = db()->prepare('UPDATE report_images SET image_path = :path, is_public = :public WHERE image_id = :id');

foreach ($rows as $row) {
    $name = (string) $row['image_path'];
    if (preg_match(PHOTO_STORED_NAME, $name) !== 1) {
        $counts['seeded (not in storage)']++;
        continue;
    }
    $source = null;
    foreach ([true, false] as $public) {
        $path = photo_path($name, $public);
        if ($path !== null && is_file($path)) {
            $source = $path;
        }
    }
    if ($source === null) {
        $counts['missing file']++;
        continue;
    }
    $public = $row['publication_status'] === 'published';
    $clean = photo_sanitize($source);

    if (isset($clean['error'])) {
        // Never publish what cannot be checked: keep the original, privately.
        $counts['undecodable, kept private']++;
        if ($apply) {
            photo_move($name, false);
            $update->execute([':path' => $name, ':public' => 0, ':id' => $row['image_id']]);
        }
        continue;
    }
    $counts[$public ? 're-encoded, public' : 're-encoded, private']++;
    if (!$apply) {
        continue;
    }
    $new = photo_store($clean['bytes'], $public);
    if ($new === null) {
        fwrite(STDERR, "could not write a re-encoded photograph; stopping\n");
        exit(1);
    }
    $update->execute([':path' => $new, ':public' => $public ? 1 : 0, ':id' => $row['image_id']]);
    @unlink($source);
}

echo ($apply ? 'Applied' : 'Dry run (nothing changed; add --apply)') . ":\n";
foreach ($counts as $label => $n) {
    printf("  %-28s %d\n", $label, $n);
}
