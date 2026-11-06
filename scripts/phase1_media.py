"""
Synthetic test photographs for the Phase 1 suites. Nothing here is a real
photograph: every image is drawn by GD (in the Docker API container) as flat
colour blocks, and every piece of metadata is written by this file.

  tagged_jpeg()      400 x 200 JPEG; red block in the STORED top-left corner;
                     EXIF with camera make, Orientation = 6 (show it turned 90
                     degrees clockwise) and a GPS position; and an XMP packet
  png_bomb()         a 1 KB PNG whose header claims 30,000 x 30,000 pixels
  jpeg_bomb()        a small JPEG whose frame header claims 30,000 x 30,000
  php_as_jpeg()      PHP source in a file named .jpg
  polyglot_jpeg()    a real JPEG with PHP source appended after the image
  decode(bytes)      (width, height, pixel colour at points) via GD

If any of this is used against something other than the local Docker API,
the photographs are still harmless: blocks of colour and a made-up position
(14.5995 N, 120.9842 E is Manila's city hall square, a public landmark).
"""
import json
import os
import struct
import subprocess
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _php(code, stdin=None):
    out = subprocess.run(['docker', 'compose', 'exec', '-T', 'api', 'php', '-r', code], cwd=ROOT,
                         input=stdin, capture_output=True, timeout=60)
    if out.returncode:
        raise RuntimeError(out.stderr.decode('utf-8', 'replace')[-300:])
    return out.stdout


def _base_jpeg():
    return _php(
        '$im = imagecreatetruecolor(400, 200);'
        'imagefilledrectangle($im, 0, 0, 399, 199, imagecolorallocate($im, 30, 60, 200));'
        'imagefilledrectangle($im, 0, 0, 59, 59, imagecolorallocate($im, 220, 20, 20));'
        'imagejpeg($im, null, 90);')


def _ifd(entries, data_start, endian='>'):
    """One TIFF IFD: entries are (tag, type, count, payload bytes). Payloads
    longer than 4 bytes go after the IFD; returns (ifd bytes, data bytes)."""
    size = 2 + 12 * len(entries) + 4
    out, data = struct.pack(endian + 'H', len(entries)), b''
    for tag, typ, count, payload in entries:
        if len(payload) <= 4:
            out += struct.pack(endian + 'HHI', tag, typ, count) + payload.ljust(4, b'\0')
        else:
            out += struct.pack(endian + 'HHII', tag, typ, count, data_start + size + len(data))
            data += payload + (b'\0' if len(payload) % 2 else b'')
    return out + struct.pack(endian + 'I', 0), data


def _rational(*values):
    return b''.join(struct.pack('>II', n, d) for n, d in values)


def tagged_jpeg():
    jpeg = _base_jpeg()
    # IFD0 at offset 8: Make, Orientation, GPS pointer. GPS IFD after IFD0's data.
    make = b'P05-SYNTHETIC\0'
    ifd0_entries = [(0x010F, 2, len(make), make), (0x0112, 3, 1, struct.pack('>H', 6)),
                    (0x8825, 4, 1, b'\0\0\0\0')]
    ifd0, data0 = _ifd(ifd0_entries, 8)
    gps_offset = 8 + len(ifd0) + len(data0)
    ifd0_entries[2] = (0x8825, 4, 1, struct.pack('>I', gps_offset))
    ifd0, data0 = _ifd(ifd0_entries, 8)
    gps, gps_data = _ifd([
        (0x0001, 2, 2, b'N\0'), (0x0002, 5, 3, _rational((14, 1), (35, 1), (5820, 100))),
        (0x0003, 2, 2, b'E\0'), (0x0004, 5, 3, _rational((120, 1), (59, 1), (312, 100))),
    ], gps_offset)
    tiff = b'MM\0\x2a' + struct.pack('>I', 8) + ifd0 + data0 + gps + gps_data
    exif = b'Exif\0\0' + tiff
    xmp = (b'http://ns.adobe.com/xap/1.0/\0' +
           b'<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
           b'<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description '
           b'xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="14,35.97N" '
           b'exif:GPSLongitude="120,59.05E"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>')
    segment = lambda payload: b'\xff\xe1' + struct.pack('>H', len(payload) + 2) + payload  # noqa: E731
    assert jpeg[:2] == b'\xff\xd8'
    return jpeg[:2] + segment(exif) + segment(xmp) + jpeg[2:]


def metadata_markers(data):
    """Which tell-tale metadata strings a file contains."""
    return [name for name, needle in (('Exif', b'Exif\0\0'), ('GPS latitude ref', b'N\0\0\0'),
                                      ('XMP', b'xpacket'), ('XMP namespace', b'ns.adobe.com'),
                                      ('camera make', b'P05-SYNTHETIC')) if needle in data]


def _png_chunk(kind, payload):
    return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload))


def png_bomb():
    ihdr = struct.pack('>IIBBBBB', 30000, 30000, 8, 2, 0, 0, 0)
    idat = zlib.compress(b'\0' * 64)
    return b'\x89PNG\r\n\x1a\n' + _png_chunk(b'IHDR', ihdr) + _png_chunk(b'IDAT', idat) + _png_chunk(b'IEND', b'')


def jpeg_bomb():
    data = bytearray(_base_jpeg())
    i = data.find(b'\xff\xc0')
    assert i > 0, 'no baseline frame header'
    data[i + 5:i + 9] = struct.pack('>HH', 30000, 30000)   # height, width
    return bytes(data)


def php_as_jpeg():
    return b"<?php echo 'EXECUTED'; ?>\n"


def polyglot_jpeg():
    return _base_jpeg() + b"<?php echo 'EXECUTED'; ?>"


def decode(data, points=((20, 20),)):
    """(width, height, [(r, g, b) at each point]) of an image, decoded by GD."""
    pts = json.dumps(list(points))
    out = _php(
        '$im = @imagecreatefromstring(stream_get_contents(STDIN));'
        'if (!$im) { echo json_encode(null); exit; }'
        '$w = imagesx($im); $h = imagesy($im); $c = [];'
        'foreach (json_decode(\'' + pts + '\') as [$x, $y]) {'
        ' $x = $x < 0 ? $w + $x : $x; $rgb = imagecolorat($im, $x, $y);'
        ' $c[] = [($rgb >> 16) & 255, ($rgb >> 8) & 255, $rgb & 255]; }'
        'echo json_encode([$w, $h, $c]);', stdin=data)
    return json.loads(out)


def is_red(rgb):
    return rgb[0] > 150 and rgb[1] < 90 and rgb[2] < 90


def is_blue(rgb):
    return rgb[2] > 150 and rgb[0] < 90
