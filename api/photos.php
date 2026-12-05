<?php
/**
 * Photographs: the upload pipeline and where the files live (V2 Phase 1).
 *
 * EVERY uploaded image is decoded and re-encoded here before it is stored.
 * The bytes a browser sent are never kept: a fresh WebP is written from the
 * decoded pixels, so EXIF (GPS position, camera, time), XMP, comments and
 * anything appended after the image data are gone, and the picture is turned
 * the right way up first, because the EXIF orientation flag that would have
 * turned it goes with the rest.
 *
 * Before decoding, the header's dimensions are checked against pixel limits.
 * A 40 KB file can declare 30,000 x 30,000 pixels; decoding it would need
 * about 3.6 GB, so it is refused on the numbers alone and never decoded.
 *
 * Two places a file can live:
 *   public    api/uploads/            served directly, for published reports
 *   private   PRIVATE_UPLOAD_DIR      outside the web root; only
 *                                      report_photo_file() hands it out, after
 *                                      checking who is asking
 * A report's own photographs are private until it is first published, and go
 * back to private if an administrator removes it. Photographs added in a
 * revision stay private until the revision is approved.
 */

declare(strict_types=1);

/** Longest side and total pixels a decoded upload may have. */
const PHOTO_MAX_SIDE = 8000;
const PHOTO_MAX_PIXELS = 24_000_000;   // 24 MP: about 96 MB decoded, inside a 128 MB PHP
/** What is stored: longest side, WebP quality, and the most bytes it may take. */
const PHOTO_OUTPUT_SIDE = 1600;
const PHOTO_OUTPUT_QUALITY = 82;
const PHOTO_OUTPUT_MAX_BYTES = 2 * 1024 * 1024;

/** The only names this server gives a stored photograph. */
const PHOTO_STORED_NAME = '/^[a-f0-9]{32}\.(jpg|png|webp)$/';

/**
 * Decode, check, orient, resize and re-encode one uploaded file.
 *
 * @return array{bytes: string, width: int, height: int}|array{error: string}
 */
function photo_sanitize(string $path): array
{
    // Header only: no pixels are decoded yet.
    $info = @getimagesize($path);
    if ($info === false || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
        return ['error' => 'Photographs must be JPEG, PNG or WebP images.'];
    }
    [$width, $height] = [(int) $info[0], (int) $info[1]];
    if ($width < 1 || $height < 1) {
        return ['error' => 'That photograph could not be read.'];
    }
    if ($width > PHOTO_MAX_SIDE || $height > PHOTO_MAX_SIDE || $width * $height > PHOTO_MAX_PIXELS) {
        return ['error' => 'That photograph has too many pixels. Use one no larger than '
            . PHOTO_MAX_SIDE . ' pixels on a side and ' . intdiv(PHOTO_MAX_PIXELS, 1_000_000) . ' megapixels in all.'];
    }
    // GD holds 4 bytes a pixel, plus the resized copy, plus — when the EXIF
    // says to turn it a quarter — a second full-size copy while it turns.
    // Refuse rather than let PHP die half way with an out-of-memory error.
    $quarterTurn = $info[2] === IMAGETYPE_JPEG && photo_exif_orientation($path) >= 5;
    if (!photo_memory_allows($width * $height * ($quarterTurn ? 9 : 5) + 16 * 1024 * 1024)) {
        return ['error' => 'That photograph is too large to process. Try a smaller one.'];
    }

    $image = match ($info[2]) {
        IMAGETYPE_JPEG => @imagecreatefromjpeg($path),
        IMAGETYPE_PNG => @imagecreatefrompng($path),
        IMAGETYPE_WEBP => @imagecreatefromwebp($path),
    };
    if (!$image instanceof GdImage) {
        return ['error' => 'That photograph could not be read as an image.'];
    }
    // The header and the pixels must agree; a file that says one size and
    // decodes to another is not trusted.
    if (imagesx($image) !== $width || imagesy($image) !== $height) {
        imagedestroy($image);
        return ['error' => 'That photograph could not be read as an image.'];
    }

    if ($info[2] === IMAGETYPE_JPEG) {
        $image = photo_orient($image, photo_exif_orientation($path));
    }

    $width = imagesx($image);
    $height = imagesy($image);
    $scale = min(1, PHOTO_OUTPUT_SIDE / max($width, $height));
    if ($scale < 1) {
        $resized = imagescale($image, max(1, (int) round($width * $scale)), max(1, (int) round($height * $scale)), IMG_BICUBIC);
        imagedestroy($image);
        if (!$resized instanceof GdImage) {
            return ['error' => 'That photograph could not be processed.'];
        }
        $image = $resized;
    }
    imagealphablending($image, false);
    imagesavealpha($image, true);

    $bytes = '';
    foreach ([PHOTO_OUTPUT_QUALITY, 70, 55] as $quality) {
        ob_start();
        $ok = imagewebp($image, null, $quality);
        $bytes = (string) ob_get_clean();
        if ($ok && $bytes !== '' && strlen($bytes) <= PHOTO_OUTPUT_MAX_BYTES) {
            break;
        }
        $bytes = '';
    }
    $result = ['bytes' => $bytes, 'width' => imagesx($image), 'height' => imagesy($image)];
    imagedestroy($image);

    if ($bytes === '') {
        return ['error' => 'That photograph could not be processed.'];
    }

    return $result;
}

/** Whether `$bytes` more would still fit under PHP's memory_limit. */
/**
 * Where the pet is in a photo, as the browser's detector sent it: "x,y,w,h",
 * fractions of the photo. Returned in the same form, four decimals, or null for
 * anything else. Only a cropping hint for the visual comparison, so a bad value
 * is dropped rather than refused.
 */
function photo_pet_box(mixed $raw): ?string
{
    if (!is_string($raw) || strlen($raw) > 80) {
        return null;
    }
    $parts = explode(',', $raw);
    if (count($parts) !== 4 || array_filter($parts, fn ($p) => !is_numeric(trim($p))) !== []) {
        return null;
    }
    [$x, $y, $w, $h] = array_map(fn ($p) => (float) $p, $parts);
    if ($x < 0 || $y < 0 || $w <= 0 || $h <= 0 || $x + $w > 1.001 || $y + $h > 1.001) {
        return null;
    }
    return implode(',', array_map(fn ($v) => number_format(min(1.0, $v), 4, '.', ''), [$x, $y, $w, $h]));
}

function photo_memory_allows(int $bytes): bool
{
    $limit = trim((string) ini_get('memory_limit'));
    if ($limit === '' || $limit === '-1') {
        return true;
    }
    $value = (int) $limit;
    $value *= match (strtolower(substr($limit, -1))) {
        'g' => 1024 ** 3,
        'm' => 1024 ** 2,
        'k' => 1024,
        default => 1,
    };

    return memory_get_usage() + $bytes < $value;
}

/** The EXIF orientation flag, 1 (as stored) when there is none or it is unreadable. */
function photo_exif_orientation(string $path): int
{
    if (!function_exists('exif_read_data')) {
        return 1;
    }
    $exif = @exif_read_data($path, 'IFD0');
    $value = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;

    return $value >= 1 && $value <= 8 ? $value : 1;
}

/**
 * Turn the pixels the way the orientation flag says a viewer should show them.
 * GD's imagerotate() turns counter-clockwise.
 */
function photo_orient(GdImage $image, int $orientation): GdImage
{
    $turn = function (GdImage $source, int $degrees): GdImage {
        $turned = imagerotate($source, $degrees, 0);
        if ($turned instanceof GdImage) {
            imagedestroy($source);
            return $turned;
        }
        return $source;
    };

    switch ($orientation) {
        case 2: imageflip($image, IMG_FLIP_HORIZONTAL); break;
        case 3: $image = $turn($image, 180); break;
        case 4: imageflip($image, IMG_FLIP_VERTICAL); break;
        case 5: $image = $turn($image, 270); imageflip($image, IMG_FLIP_HORIZONTAL); break;
        case 6: $image = $turn($image, 270); break;   // 90 degrees clockwise
        case 7: $image = $turn($image, 90); imageflip($image, IMG_FLIP_HORIZONTAL); break;
        case 8: $image = $turn($image, 90); break;    // 90 degrees counter-clockwise
    }

    return $image;
}

/** Where public and private photographs are written. */
function photo_directory(bool $public): string
{
    return $public ? __DIR__ . '/uploads' : PRIVATE_UPLOAD_DIR;
}

/**
 * Write sanitized bytes under a generated name. Returns the name, or null
 * when the directory cannot be written.
 */
function photo_store(string $bytes, bool $public): ?string
{
    $directory = photo_directory($public);
    if (!is_dir($directory) && !@mkdir($directory, $public ? 0775 : 0770, true) && !is_dir($directory)) {
        error_log('[pawsandfound] could not create the ' . ($public ? 'public' : 'private') . ' photo directory');
        return null;
    }
    $name = bin2hex(random_bytes(16)) . '.webp';
    if (@file_put_contents($directory . '/' . $name, $bytes, LOCK_EX) !== strlen($bytes)) {
        @unlink($directory . '/' . $name);
        return null;
    }
    @chmod($directory . '/' . $name, $public ? 0644 : 0640);

    return $name;
}

/** The full path of a stored photograph, or null if the name is not one this server generates. */
function photo_path(string $name, bool $public): ?string
{
    if (preg_match(PHOTO_STORED_NAME, $name) !== 1) {
        return null;
    }

    return photo_directory($public) . '/' . $name;
}

/**
 * Move a stored photograph between private and public storage. True when it
 * is where it should be afterwards. A name the server did not generate (a
 * seeded photograph shipped with the frontend) is left alone and counts as
 * done: it was never in either folder.
 */
function photo_move(string $name, bool $toPublic): bool
{
    $from = photo_path($name, !$toPublic);
    $to = photo_path($name, $toPublic);
    if ($from === null || $to === null) {
        return true;
    }
    if (is_file($to) && !is_file($from)) {
        return true;
    }
    // In neither place: a database restored without its files, or a removal
    // racing this move. Nothing to move, and nothing to expose. Refusing here
    // would make a takedown fail on a missing file (security review, Phase 1).
    if (!is_file($from)) {
        error_log('[pawsandfound] a photograph to move was missing from storage');
        return true;
    }
    $directory = photo_directory($toPublic);
    if (!is_dir($directory) && !@mkdir($directory, $toPublic ? 0775 : 0770, true) && !is_dir($directory)) {
        return false;
    }
    if (@rename($from, $to)) {
        @chmod($to, $toPublic ? 0644 : 0640);
        return true;
    }
    // Different filesystems: copy, then remove.
    if (@copy($from, $to)) {
        @chmod($to, $toPublic ? 0644 : 0640);
        @unlink($from);
        return true;
    }

    return false;
}

/** Remove a stored photograph from wherever it is. */
function photo_delete(string $name): void
{
    foreach ([true, false] as $public) {
        $path = photo_path($name, $public);
        if ($path !== null && is_file($path) && !@unlink($path)) {
            error_log('[pawsandfound] could not remove a ' . ($public ? 'public' : 'private') . ' photograph');
        }
    }
}
