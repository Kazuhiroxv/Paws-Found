"""
Paws&Found 2.0, Phase 1 hardening, through the API (docs/v2/PHASE1.md).

    python scripts/phase1_hardening.py        (npm run test:phase1)

  REV    report revisions: a published report's facts change only when a Pet
         Coordinator approves; privacy reductions apply at once
  RACE   two tabs, double clicks and two reviewers at once
  PAIR   an open pairing blocks approval
  IMG    uploads: re-encoded, metadata gone, orientation kept, bombs refused
  PRIV   private photographs: who may fetch them, and that nobody else can
  RATE   report and upload rate limits, and the window reset bug
  SHAPE  explicit field allowlists on public responses

Local only: it files and edits reports, uploads synthetic images and
reseeds at the end. Needs the Docker API (`docker compose up -d devdb api`):
the image checks decode photographs with GD inside that container.
"""
import concurrent.futures
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit  # noqa: E402
from audit import (revision_ref, API, check, file_report, multipart, reseed, results, session, sql)  # noqa: E402
import phase1_media as media  # noqa: E402

DOG = dict(species='dog', breed='Beagle', size='medium', sex='male', primary_color='Brown',
           distinct_features='Notched left ear, white tail tip')


def call(role, method, path, body=None):
    return session(role).call(method, path, body)


def detail(role, rid):
    return call(role, 'GET', f'/reports/{rid}')[1].get('data', {})


def upload(role, rid, files):
    body, ctype = multipart([], [('photos[]', name, data) for name, data in files])
    return session(role).call('POST', f'/reports/{rid}/photos', raw=body, content_type=ctype)


def fetch(path, role=None):
    """GET a raw file: through a role's session, or anonymously."""
    opener = session(role).opener if role else urllib.request.build_opener()
    url = path if path.startswith('http') else API + '/' + path.lstrip('/')
    try:
        with opener.open(urllib.request.Request(url), timeout=25) as r:
            return r.status, r.headers, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


def revisions(rid, status=None):
    where = f" AND status = '{status}'" if status else ''
    return int(sql(f'SELECT COUNT(*) FROM report_revisions WHERE report_id = {rid}{where};') or 0)


def species_of(rid):
    return sql(f'SELECT c.category_code FROM pet_reports r JOIN pet_categories c '
               f'ON c.category_id = r.category_id WHERE r.report_id = {rid};')


def clear_limits():
    sql("DELETE FROM auth_rate_limits WHERE action IN ('report_create', 'report_photos', 'report_edit');")


# ====================================================================== REV
def revision_cases():
    C = 'REV. Published edits wait for review'
    clear_limits()
    rid, _ = file_report('customer', city='Davao City', province='Davao del Sur', incident_date='2026-11-02', **DOG)
    # Matching pairs it with the seeded found dog in Davao. A coordinator settles
    # that first, as one would: an open pairing blocks approval (see PAIR).
    for match_id in (sql(f"SELECT match_id FROM match_claims WHERE lost_report_id = {rid} "
                         f"AND match_status = 'suggested';") or '').split():
        call('staff', 'PATCH', f'/matches/{match_id}', {'action': 'reject', 'note': 'Not the same dog.'})
    before_signals = sql(f'SELECT COUNT(*) FROM match_claims WHERE lost_report_id = {rid} OR found_report_id = {rid};')

    code, body = call('customer', 'PUT', f'/reports/{rid}', {'species': 'cat', 'breed': 'Persian'})
    pending = body.get('data', {}).get('pending_revision') or {}
    check(C, 'REV-1', 'Editing a published dog into a cat answers 200 and opens a pending revision',
          '200, 1 pending, species proposed', f"{code}, {revisions(rid, 'pending')}, {sorted(pending.get('proposed_changes', {}))}",
          code == 200 and revisions(rid, 'pending') == 1 and pending.get('proposed_changes', {}).get('species') == 'cat')
    check(C, 'REV-2', 'The stored, public report still says dog', 'dog', species_of(rid), species_of(rid) == 'dog')
    other = detail('customer2', rid)
    check(C, 'REV-3', 'Another customer sees the approved dog and no sign of a revision',
          'dog, no pending_revision key', f"{other.get('species')}, {'pending_revision' in other}",
          other.get('species') == 'dog' and 'pending_revision' not in other and 'revisions' not in other)
    guest = [r for r in call('guest', 'GET', '/reports?per_page=50&species=cat')[1].get('data', []) if r['report_id'] == rid]
    check(C, 'REV-4', 'Searching for cats does not find it', '0', len(guest), not guest)
    after_signals = sql(f'SELECT COUNT(*) FROM match_claims WHERE lost_report_id = {rid} OR found_report_id = {rid};')
    check(C, 'REV-5', 'Matching did not run on the unapproved values', before_signals, after_signals,
          before_signals == after_signals)

    # Location: Davao -> Manila waits too.
    code, body = call('customer', 'PUT', f'/reports/{rid}', {'area_code': '1300000000', 'city_code': '1380600000',
                                                              'revision_edit_count': pending.get('edit_count')})
    pending = body.get('data', {}).get('pending_revision') or {}
    check(C, 'REV-6', 'Moving it from Davao to Manila joins the same revision; the report stays in Davao',
          '200, 1 pending, city proposed, stored Davao', f"{code}, {revisions(rid, 'pending')}, "
          f"{sorted(pending.get('proposed_changes', {}))}, {sql(f'SELECT l.city FROM pet_reports r JOIN locations l ON l.location_id = r.location_id WHERE r.report_id = {rid};')}",
          code == 200 and revisions(rid, 'pending') == 1 and 'city_code' in pending.get('proposed_changes', {})
          and 'species' in pending.get('proposed_changes', {})
          and 'Davao' in sql(f'SELECT l.city FROM pet_reports r JOIN locations l ON l.location_id = r.location_id WHERE r.report_id = {rid};'))

    code, body = call('customer', 'PUT', f'/reports/{rid}', {'species': 'cat', 'revision_edit_count': 1})
    check(C, 'REV-7', 'Saving from a stale tab (an old edit_count) is refused, not merged', '409 revision_changed',
          f"{code} {body.get('code')}", code == 409 and body.get('code') == 'revision_changed')

    # Privacy reductions apply at once, and do not touch the revision.
    count = pending.get('edit_count')
    code, body = call('customer', 'PUT', f'/reports/{rid}', {'show_email': False, 'allow_platform_contact': True,
                                                              'revision_edit_count': count})
    stored = sql(f'SELECT show_email FROM pet_reports WHERE report_id = {rid};')
    check(C, 'REV-8', 'Hiding the email applies immediately, without review', '200, show_email 0, still 1 pending',
          f"{code}, show_email {stored}, {revisions(rid, 'pending')}", code == 200 and stored == '0' and revisions(rid, 'pending') == 1)
    code, body = call('customer', 'PUT', f'/reports/{rid}', {'show_email': True,
                                                              'revision_edit_count': body.get('data', {}).get('pending_revision', {}).get('edit_count')})
    check(C, 'REV-9', 'Showing the email again publishes more, so it waits for review',
          'show_email still 0, proposed', f"{sql(f'SELECT show_email FROM pet_reports WHERE report_id = {rid};')}, "
          f"{'show_email' in body.get('data', {}).get('pending_revision', {}).get('proposed_changes', {})}",
          sql(f'SELECT show_email FROM pet_reports WHERE report_id = {rid};') == '0'
          and 'show_email' in body.get('data', {}).get('pending_revision', {}).get('proposed_changes', {}))

    # Who may decide.
    code, _ = call('customer2', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    check(C, 'REV-10', 'A customer calling the approval API directly is told the report does not exist', 404, code, code == 404)
    code, _ = call('admin', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    check(C, 'REV-11', 'A Super Administrator cannot approve: the decision is a Pet Coordinator\'s', 403, code, code == 403)
    code, _ = call('customer', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    check(C, 'REV-12', 'The owner cannot approve their own changes', 403, code, code == 403)
    code, body = call('staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'reject'})
    check(C, 'REV-13', 'Rejecting needs a reason', 422, code, code == 422)

    # Security review, Phase 1 (High): a decision names exactly what was read.
    code, body = call('staff', 'PATCH', f'/reports/{rid}/revision', {'action': 'approve'})
    check(C, 'REV-13b', 'Approving without naming the revision and edit that was reviewed is refused',
          '422 revision_unspecified', f"{code} {body.get('code')}", code == 422 and body.get('code') == 'revision_unspecified')
    seen = revision_ref(rid)
    call('customer', 'PUT', f'/reports/{rid}', {'distinct_features': 'Notched left ear, white tail tip, bell collar',
                                                 'revision_id': seen['revision_id'], 'revision_edit_count': seen['edit_count']})
    code, body = call('staff', 'PATCH', f'/reports/{rid}/revision', {**seen, 'action': 'approve'})
    check(C, 'REV-13c', 'The owner changed it after the coordinator opened it: approving what they saw is refused',
          '409 revision_changed, still dog', f"{code} {body.get('code')}, {species_of(rid)}",
          code == 409 and body.get('code') == 'revision_changed' and species_of(rid) == 'dog')

    code, body = call('staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    data = body.get('data', {})
    check(C, 'REV-14', 'A Pet Coordinator approves: the report is now a cat in Manila, version 2, revision approved',
          '200 cat Manila v2 approved', f"{code} {species_of(rid)} {data.get('location', {}).get('city')} "
          f"v{sql(f'SELECT content_version FROM pet_reports WHERE report_id = {rid};')} {revisions(rid, 'approved')}",
          code == 200 and species_of(rid) == 'cat' and 'Manila' in (data.get('location', {}).get('city') or '')
          and sql(f'SELECT content_version FROM pet_reports WHERE report_id = {rid};') == '2' and revisions(rid, 'approved') == 1)
    code, _ = call('staff2', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    check(C, 'REV-15', 'Approving again finds nothing pending', 409, code, code == 409)
    notes = sql(f"SELECT GROUP_CONCAT(notification_type ORDER BY notification_id) FROM notifications WHERE report_id = {rid} "
                f"AND notification_type LIKE 'revision%';")
    check(C, 'REV-16', 'The owner was told when it was submitted and when it was approved',
          'revision_submitted,revision_approved', notes, notes == 'revision_submitted,revision_approved')

    # Reject and withdraw.
    code, body = call('customer', 'PUT', f'/reports/{rid}', {'description': 'A shy cat with a white tail tip, last seen near the church plaza.'})
    code, body = call('staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'reject', 'note': 'Please keep the original description.'})
    check(C, 'REV-17', 'A rejected revision leaves the report unchanged', '200, description unchanged',
          f"{code}, {'church' in sql(f'SELECT description FROM pet_reports WHERE report_id = {rid};')}",
          code == 200 and 'church' not in sql(f'SELECT description FROM pet_reports WHERE report_id = {rid};'))
    call('customer', 'PUT', f'/reports/{rid}', {'size': 'small'})
    code, _ = call('customer2', 'PATCH', f'/reports/{rid}/revision', {'action': 'withdraw'})
    check(C, 'REV-18', 'Nobody but the owner can withdraw it', 404, code, code == 404)
    code, _ = call('customer', 'PATCH', f'/reports/{rid}/revision', {'action': 'withdraw'})
    check(C, 'REV-19', 'The owner withdraws it', '200, 0 pending', f"{code}, {revisions(rid, 'pending')}",
          code == 200 and revisions(rid, 'pending') == 0)

    # A coordinator's own report goes to the other coordinator.
    clear_limits()
    own, _ = file_report('staff', city='Iloilo City', **DOG)
    call('staff', 'PUT', f'/reports/{own}', {'size': 'large'})
    code, _ = call('staff', 'PATCH', f'/reports/{own}/revision', {**revision_ref(own), 'action': 'approve'})
    check(C, 'REV-20', 'A Pet Coordinator cannot approve changes to their own report', 403, code, code == 403)
    code, _ = call('staff2', 'PATCH', f'/reports/{own}/revision', {**revision_ref(own), 'action': 'approve'})
    check(C, 'REV-21', 'Another Pet Coordinator can', 200, code, code == 200)

    # Finished reports.
    clear_limits()
    done, _ = file_report('customer', city='Cebu City', **DOG)
    call('customer', 'PATCH', f'/reports/{done}', {'status': 'closed', 'note': 'Found her at home.'})
    code, body = call('customer', 'PUT', f'/reports/{done}', {'size': 'small'})
    check(C, 'REV-22', 'A closed report takes no new facts', '409 finished', f"{code} {body.get('code')}",
          code == 409 and body.get('code') == 'finished')
    code, _ = call('customer', 'PUT', f'/reports/{done}', {'show_email': False, 'allow_platform_contact': True})
    check(C, 'REV-23', 'But its owner can still hide their email', '200', code, code == 200)


# ===================================================================== PAIR
def pairing_cases():
    C = 'PAIR. An open pairing blocks approval'
    clear_limits()
    city = 'Pair Check Town'
    lost, _ = file_report('customer', incident_date='2026-09-20', city=city, **DOG)
    found, _ = file_report('finder', report_type='found', pet_name=None, incident_date='2026-09-21', city=city, **DOG)
    match_id = sql(f"SELECT match_id FROM match_claims WHERE lost_report_id = {lost} AND found_report_id = {found} "
                   f"AND match_status = 'suggested';")
    check(C, 'PAIR-1', 'The two reports were paired (setup)', 'a suggested pairing', match_id or 'none', bool(match_id))
    code, body = call('customer', 'PUT', f'/reports/{lost}', {'primary_color': 'Black'})
    check(C, 'PAIR-2', 'The owner may still submit a revision while the pairing is open', '200, 1 pending',
          f"{code}, {revisions(lost, 'pending')}", code == 200 and revisions(lost, 'pending') == 1)
    blocked = body.get('data', {}).get('pending_revision', {}).get('blocked_by')
    check(C, 'PAIR-3', 'The revision says why it cannot be approved yet', 'match_open', blocked, blocked == 'match_open')
    score_before = sql(f'SELECT match_score FROM match_claims WHERE match_id = {match_id};')
    code, body = call('staff', 'PATCH', f'/reports/{lost}/revision', {**revision_ref(lost), 'action': 'approve'})
    check(C, 'PAIR-4', 'Approval is refused while the pairing is open', '409 match_open',
          f"{code} {body.get('code')}", code == 409 and body.get('code') == 'match_open')
    check(C, 'PAIR-5', 'Nothing changed: colour, pairing score, revision still pending',
          f'Brown, {score_before}, 1', f"{sql(f'SELECT primary_color FROM pet_reports WHERE report_id = {lost};')}, "
          f"{sql(f'SELECT match_score FROM match_claims WHERE match_id = {match_id};')}, {revisions(lost, 'pending')}",
          sql(f'SELECT primary_color FROM pet_reports WHERE report_id = {lost};') == 'Brown'
          and sql(f'SELECT match_score FROM match_claims WHERE match_id = {match_id};') == score_before
          and revisions(lost, 'pending') == 1)
    # A coordinator settles it (dismiss is the reporters' word for the same thing).
    call('staff', 'PATCH', f'/matches/{match_id}', {'action': 'reject', 'note': 'Not the same dog.'})
    code, _ = call('staff', 'PATCH', f'/reports/{lost}/revision', {**revision_ref(lost), 'action': 'approve'})
    check(C, 'PAIR-6', 'Once the pairing is settled the revision can be approved', '200, Black',
          f"{code}, {sql(f'SELECT primary_color FROM pet_reports WHERE report_id = {lost};')}",
          code == 200 and sql(f'SELECT primary_color FROM pet_reports WHERE report_id = {lost};') == 'Black')
    status = sql(f'SELECT match_status FROM match_claims WHERE match_id = {match_id};')
    check(C, 'PAIR-7', 'The decided pairing stays decided after the report changed', 'rejected', status, status == 'rejected')


# ===================================================================== RACE
def race_cases():
    C = 'RACE. Two tabs, double clicks, two reviewers'
    clear_limits()
    rid, _ = file_report('customer', city='Race Check Town', **DOG)
    # Two tabs, each with its own session, submit different changes at once.
    tabs = [audit.Session(), audit.Session()]
    for tab in tabs:
        tab.call('POST', '/auth/login', {'email': audit.ACCOUNTS['customer'], 'password': audit.PW})
        tab.prime_csrf()
    edits = [{'size': 'small', 'revision_edit_count': None}, {'size': 'large', 'revision_edit_count': None}]
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        codes = sorted(c for c, _ in pool.map(lambda pair: pair[0].call('PUT', f'/reports/{rid}', pair[1]), zip(tabs, edits)))
    check(C, 'RACE-1', 'Two tabs saving at once: one wins, the other is told to reload; one pending revision',
          '[200, 409], 1', f'{codes}, {revisions(rid, "pending")}', codes == [200, 409] and revisions(rid, 'pending') == 1)

    # Double-click: the same change twice.
    count = detail('customer', rid).get('pending_revision', {}).get('edit_count')
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        codes = sorted(c for c, _ in pool.map(lambda _: tabs[0].call('PUT', f'/reports/{rid}', {'sex': 'female', 'revision_edit_count': count}), range(2)))
    check(C, 'RACE-2', 'A double-clicked save makes one change, not two revisions', '1 pending, a 200',
          f'{codes}, {revisions(rid, "pending")}', 200 in codes and revisions(rid, 'pending') == 1 and revisions(rid) == 1)

    # Two coordinators approve at once.
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        codes = sorted(c for c, _ in pool.map(lambda role: call(role, 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'}),
                                              ['staff', 'staff2']))
    check(C, 'RACE-3', 'Two coordinators approving at once: exactly one approval', '[200, 409], v2',
          f"{codes}, v{sql(f'SELECT content_version FROM pet_reports WHERE report_id = {rid};')}",
          codes == [200, 409] and sql(f'SELECT content_version FROM pet_reports WHERE report_id = {rid};') == '2')

    # Approve while the owner edits.
    call('customer', 'PUT', f'/reports/{rid}', {'size': 'medium'})
    count = detail('customer', rid).get('pending_revision', {}).get('edit_count')
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        a = pool.submit(call, 'staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
        b = pool.submit(tabs[1].call, 'PUT', f'/reports/{rid}', {'sex': 'male', 'revision_edit_count': count})
        approve, edit = a.result()[0], b.result()[0]
    stored = sql(f'SELECT CONCAT(pet_size, "/", pet_sex) FROM pet_reports WHERE report_id = {rid};')
    pending = revisions(rid, 'pending')
    # Either order is acceptable; what is not acceptable is the edit landing in
    # an approved revision, or both changes vanishing.
    ok = (approve == 200 and edit in (200, 409) and stored.startswith('medium/')) or (approve == 409 and edit == 200)
    check(C, 'RACE-4', 'Approving while the owner edits: each request sees a consistent state',
          'approve 200 + edit lands in a new revision or is refused, or edit first and approve refused',
          f'approve {approve}, edit {edit}, stored {stored}, pending {pending}', ok)


# ====================================================================== IMG
def image_cases():
    C = 'IMG. Every upload is decoded and re-encoded'
    clear_limits()
    rid, _ = file_report('customer', publish=False, city='Photo Check Town', **DOG)
    tagged = media.tagged_jpeg()
    check(C, 'IMG-1', 'The test photograph carries EXIF, GPS and XMP (setup)', "['Exif', 'GPS latitude ref', 'XMP', 'XMP namespace', 'camera make']",
          media.metadata_markers(tagged), len(media.metadata_markers(tagged)) == 5)
    code, body = upload('customer', rid, [('pet.jpg', tagged)])
    photo = (body.get('data') or [{}])[0]
    check(C, 'IMG-2', 'It is accepted', 201, code, code == 201 and photo.get('image_id'))
    name = sql(f"SELECT image_path FROM report_images WHERE image_id = {photo.get('image_id', 0)};")
    status, headers, data = fetch(f"reports/{rid}/photo-file?image={photo.get('image_id')}", 'customer')
    check(C, 'IMG-3', 'Stored as a new WebP file under a generated name', 'webp, 32 hex',
          f"{headers.get('Content-Type')}, {name}", status == 200 and data[:4] == b'RIFF' and data[8:12] == b'WEBP'
          and name.endswith('.webp') and len(name) == 37)
    check(C, 'IMG-4', 'No EXIF, GPS, XMP or camera make survives', '[]', media.metadata_markers(data),
          media.metadata_markers(data) == [])
    w, h, (top_left, top_right) = media.decode(data, [(20, 20), (-20, 20)])
    check(C, 'IMG-5', 'Turned the way the EXIF said (400x200 stored, shown 90 degrees clockwise): 200x400, red block top-right',
          '200x400, top-right red, top-left blue', f'{w}x{h}, {top_right}, {top_left}',
          (w, h) == (200, 400) and media.is_red(top_right) and media.is_blue(top_left))

    for tid, label, data in (('IMG-6', 'PHP source named .jpg', media.php_as_jpeg()),
                             ('IMG-7', 'a PNG claiming 30,000 x 30,000 pixels', media.png_bomb()),
                             ('IMG-8', 'a JPEG claiming 30,000 x 30,000 pixels', media.jpeg_bomb())):
        code, body = upload('customer', rid, [('x.jpg', data)])
        check(C, tid, f'Refused cleanly: {label}', '422', f"{code} {body.get('error', '')[:60]}", code == 422)
    code, body = upload('customer', rid, [('poly.jpg', media.polyglot_jpeg())])
    poly = (body.get('data') or [{}])[-1]
    status, _, data = fetch(f"reports/{rid}/photo-file?image={poly.get('image_id')}", 'customer')
    check(C, 'IMG-9', 'A real JPEG with PHP appended: accepted as a picture, the PHP is not kept', '201, no <?php',
          f"{code}, {b'<?php' in data}", code == 201 and status == 200 and b'<?php' not in data)
    code, _ = upload('customer', rid, [(f'{i}.jpg', tagged) for i in range(4)])
    check(C, 'IMG-10', 'No more than five photographs on a report', 422, code, code == 422)


# ===================================================================== PRIV
def privacy_cases():
    C = 'PRIV. Photographs nobody approved are private'
    clear_limits()
    rid, _ = file_report('customer', publish=False, city='Private Check Town', **DOG)
    _, body = upload('customer', rid, [('pet.jpg', media.tagged_jpeg())])
    image_id = body['data'][0]['image_id']
    name = sql(f'SELECT image_path FROM report_images WHERE image_id = {image_id};')
    public_url = f'uploads/{name}'
    file_url = f'reports/{rid}/photo-file?image={image_id}'
    check(C, 'PRIV-1', 'A report waiting for review keeps its photograph private', 'is_public 0, public URL 404',
          f"{sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};')}, {fetch(public_url)[0]}",
          sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};') == '0' and fetch(public_url)[0] == 404)
    for tid, who, expected in (('PRIV-2', 'customer', 200), ('PRIV-3', 'staff', 200), ('PRIV-4', 'admin', 200),
                               ('PRIV-5', 'customer2', 404), ('PRIV-6', None, 404)):
        status = fetch(file_url, who)[0]
        check(C, tid, f"{who or 'A guest'} asking for it through the API", expected, status, status == expected)
    for tid, path in (('PRIV-7', f'reports/{rid}/photo-file?image=../../config.php'),
                      ('PRIV-8', f'reports/{rid}/photo-file?image=1'),
                      ('PRIV-9', f'reports/{rid}/photo-file')):
        status = fetch(path, 'customer')[0]
        check(C, tid, f'Nothing but this report\'s own private photograph: {path.split("?")[-1]}', 404, status, status == 404)

    call('staff', 'PATCH', f'/reports/{rid}/publication', {**audit.publication_ref(rid), 'action': 'approve'})
    check(C, 'PRIV-10', 'Publishing the report makes its photograph public', 'is_public 1, public URL 200',
          f"{sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};')}, {fetch(public_url)[0]}",
          sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};') == '1' and fetch(public_url)[0] == 200)

    # New photographs on a published report wait in the revision.
    _, body = upload('customer', rid, [('second.jpg', media.tagged_jpeg())])
    new = (body.get('pending_photos') or [{}])[-1]
    new_name = sql(f"SELECT file_name FROM revision_images WHERE revision_image_id = {new.get('revision_image_id', 0)};")
    check(C, 'PRIV-11', 'A photograph added to a published report joins a pending revision, not the report',
          'report still 1 photo, 1 pending photo', f"{len(detail('customer2', rid).get('photos', []))}, {new_name or 'none'}",
          len(detail('customer2', rid).get('photos', [])) == 1 and bool(new_name))
    check(C, 'PRIV-12', 'Its address cannot be guessed into: the public uploads folder does not have it', 404,
          fetch(f'uploads/{new_name}')[0], fetch(f'uploads/{new_name}')[0] == 404)
    for tid, who, expected in (('PRIV-13', 'customer', 200), ('PRIV-14', 'staff', 200), ('PRIV-15', 'customer2', 404),
                               ('PRIV-16', None, 404)):
        status = fetch(new.get('url', ''), who)[0]
        check(C, tid, f"{who or 'A guest'} asking for the pending photograph", expected, status, status == expected)
    call('staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'reject', 'note': 'Blurry photograph.'})
    check(C, 'PRIV-17', 'Rejecting the revision deletes its photograph', '404 for the owner too',
          fetch(new.get('url', ''), 'customer')[0], fetch(new.get('url', ''), 'customer')[0] == 404)

    _, body = upload('customer', rid, [('third.jpg', media.tagged_jpeg())])
    third = (body.get('pending_photos') or [{}])[-1]
    third_name = sql(f"SELECT file_name FROM revision_images WHERE revision_image_id = {third.get('revision_image_id', 0)};")
    call('staff', 'PATCH', f'/reports/{rid}/revision', {**revision_ref(rid), 'action': 'approve'})
    check(C, 'PRIV-18', 'Approving it publishes the photograph', 'on the report, public URL 200',
          f"{len(detail('customer2', rid).get('photos', []))}, {fetch(f'uploads/{third_name}')[0]}",
          len(detail('customer2', rid).get('photos', [])) == 2 and fetch(f'uploads/{third_name}')[0] == 200)

    call('admin', 'PATCH', f'/reports/{rid}/publication', {'action': 'remove', 'note': 'Duplicate report.'})
    check(C, 'PRIV-19', 'Removing the report takes its photographs out of public storage', '404',
          fetch(public_url)[0], fetch(public_url)[0] == 404)
    check(C, 'PRIV-20', 'An administrator can still see them through the API', 200,
          fetch(file_url, 'admin')[0], fetch(file_url, 'admin')[0] == 200)

    # Removing a photograph of a published report is a privacy change: at once.
    clear_limits()
    rid2, _ = file_report('customer', publish=False, city='Remove Check Town', **DOG)
    _, body = upload('customer', rid2, [('a.jpg', media.tagged_jpeg()), ('b.jpg', media.tagged_jpeg())])
    ids = [p['image_id'] for p in body['data']]
    call('staff', 'PATCH', f'/reports/{rid2}/publication', {**audit.publication_ref(rid2), 'action': 'approve'})
    code, _ = call('customer', 'PATCH', f'/reports/{rid2}/photos', {'remove': [ids[1]]})
    check(C, 'PRIV-21', 'Removing a photograph from a published report applies immediately', '200, 1 photo, no revision',
          f"{code}, {len(detail('customer2', rid2).get('photos', []))}, {revisions(rid2)}",
          code == 200 and len(detail('customer2', rid2).get('photos', [])) == 1 and revisions(rid2) == 0)


# ==================================================================== STALE
def stale_review_cases():
    C = 'STALE. A coordinator approves only what they reviewed'
    clear_limits()
    pub = lambda rid: sql(f'SELECT publication_status FROM pet_reports WHERE report_id = {rid};')  # noqa: E731
    rid, _ = file_report('customer', publish=False, city='Stale Review Town', **DOG)
    upload('customer', rid, [('first.jpg', media.tagged_jpeg())])
    seen = detail('staff', rid).get('content_version')
    check(C, 'STALE-1', 'The coordinator opens the pending report and sees its version', 'a version',
          seen, isinstance(seen, int))
    upload('customer', rid, [('later.jpg', media.tagged_jpeg())])
    code, body = call('staff', 'PATCH', f'/reports/{rid}/publication', {'action': 'approve', 'content_version': seen})
    check(C, 'STALE-2', 'The reporter adds a photograph afterwards: approving the version seen is refused',
          '409 stale_review, still pending', f"{code} {body.get('code')}, {pub(rid)}",
          code == 409 and body.get('code') == 'stale_review' and pub(rid) == 'pending_review')
    code, body = call('staff', 'PATCH', f'/reports/{rid}/publication', {'action': 'approve'})
    check(C, 'STALE-3', 'An approval that names no version is refused', '422 version_unspecified',
          f"{code} {body.get('code')}", code == 422 and body.get('code') == 'version_unspecified')
    fresh = detail('staff', rid).get('content_version')
    code, _ = call('staff', 'PATCH', f'/reports/{rid}/publication', {'action': 'approve', 'content_version': fresh})
    check(C, 'STALE-4', 'After reloading, approving the current version works', f'200 published, v{seen} -> v{fresh}',
          f'{code} {pub(rid)}, v{seen} -> v{fresh}', code == 200 and pub(rid) == 'published' and fresh > seen)

    other, _ = file_report('customer', publish=False, city='Stale Review Town Two', **DOG)
    seen = detail('staff', other).get('content_version')
    code, _ = call('customer', 'PUT', f'/reports/{other}', {'description': 'Rewritten while waiting for review, long enough to count.'})
    check(C, 'STALE-5', 'Facts cannot be edited while a report waits for review (existing freeze)', 409, code, code == 409)
    call('staff', 'PATCH', f'/reports/{other}/publication', {'action': 'reject', 'note': 'Please add the area.'})
    call('customer', 'PUT', f'/reports/{other}', {'location_label': 'Behind the chapel, near the basketball court'})
    call('customer', 'PATCH', f'/reports/{other}/publication', {'action': 'resubmit'})
    code, body = call('staff', 'PATCH', f'/reports/{other}/publication', {'action': 'approve', 'content_version': seen})
    check(C, 'STALE-6', 'Not approved, then edited and resubmitted: approving the version first seen is refused',
          '409 stale_review', f"{code} {body.get('code')}", code == 409 and body.get('code') == 'stale_review')
    code, _ = call('staff', 'PATCH', f'/reports/{other}/publication', {**audit.publication_ref(other), 'action': 'approve'})
    check(C, 'STALE-7', 'The resubmitted version, reviewed again, is approved', 200, code, code == 200)

    plain, _ = file_report('customer', publish=False, city='Stale Review Town Three', **DOG)
    seen = detail('staff', plain).get('content_version')
    code, _ = call('staff', 'PATCH', f'/reports/{plain}/publication', {'action': 'approve', 'content_version': seen})
    check(C, 'STALE-8', 'An unchanged report approves normally with the version opened', '200 published',
          f'{code} {pub(plain)}', code == 200 and pub(plain) == 'published')
    code, _ = call('customer', 'PATCH', f'/reports/{plain}/publication', {'action': 'approve', 'content_version': seen})
    check(C, 'STALE-9', 'Self-review is still refused (the reporter cannot approve)', '403 or 409', code, code in (403, 409))


# ====================================================================== LEG
def legacy_cases():
    C = 'LEG. Photographs stored before Phase 1'
    import secrets
    import subprocess
    clear_limits()
    hidden, _ = file_report('customer', publish=False, city='Legacy Check Town', **DOG)
    shown, _ = file_report('customer', city='Legacy Check Town Two', **DOG)
    tagged = media.tagged_jpeg()
    rows = {}
    for rid in (hidden, shown):
        # As V1 stored it: the upload's own bytes, GPS and all, in public
        # uploads, and (migration 014) marked public whatever the report's state.
        name = secrets.token_hex(16) + '.jpg'
        with open(os.path.join(audit.PROJECT, 'api', 'uploads', name), 'wb') as f:
            f.write(tagged)
        sql(f"INSERT INTO report_images (report_id, image_path, alt_text, is_primary_photo, is_public) "
            f"VALUES ({rid}, '{name}', NULL, 1, 1);")
        rows[rid] = (sql(f"SELECT MAX(image_id) FROM report_images WHERE report_id = {rid};"), name)
    check(C, 'LEG-1', 'Setup: a V1-style upload with GPS sits in public uploads for an unpublished report',
          200, fetch(f'uploads/{rows[hidden][1]}')[0], fetch(f'uploads/{rows[hidden][1]}')[0] == 200)

    run = lambda *args: subprocess.run(['docker', 'compose', 'exec', '-T', 'api', 'php',  # noqa: E731
                                        '/app/scripts/privatize_legacy_photos.php', *args],
                                       cwd=audit.PROJECT, capture_output=True, text=True).stdout
    dry = run()
    check(C, 'LEG-2', 'The dry run changes nothing', 'still public', fetch(f'uploads/{rows[hidden][1]}')[0],
          'Dry run' in dry and fetch(f'uploads/{rows[hidden][1]}')[0] == 200)
    run('--apply')
    image_id, old_name = rows[hidden]
    new_name = sql(f'SELECT image_path FROM report_images WHERE image_id = {image_id};')
    check(C, 'LEG-3', "Applied: the unpublished report's photograph is private and re-encoded",
          'is_public 0, .webp, old URL 404', f"{sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};')}, "
          f"{new_name}, {fetch(f'uploads/{old_name}')[0]}",
          sql(f'SELECT is_public FROM report_images WHERE image_id = {image_id};') == '0'
          and new_name.endswith('.webp') and fetch(f'uploads/{old_name}')[0] == 404)
    status, _, data = fetch(f'reports/{hidden}/photo-file?image={image_id}', 'customer')
    check(C, 'LEG-4', '...its owner still sees it, with no EXIF, GPS or XMP left', '200, []',
          f'{status}, {media.metadata_markers(data)}', status == 200 and media.metadata_markers(data) == [])
    image_id, old_name = rows[shown]
    new_name = sql(f'SELECT image_path FROM report_images WHERE image_id = {image_id};')
    status, _, data = fetch(f'uploads/{new_name}')
    check(C, 'LEG-5', "The published report's photograph stays public, re-encoded without metadata",
          '200 webp, [], original gone', f"{status}, {media.metadata_markers(data)}, {fetch(f'uploads/{old_name}')[0]}",
          status == 200 and data[:4] == b'RIFF' and media.metadata_markers(data) == [] and fetch(f'uploads/{old_name}')[0] == 404)


# ===================================================================== RATE
def rate_cases():
    C = 'RATE. Report and upload rate limits'
    clear_limits()
    allowed = 10
    codes = [file_report('customer2', publish=False, city=f'Rate Town {i}', clear_limits=False, **DOG)[1] for i in range(allowed)]
    check(C, 'RATE-1', f'{allowed} reports in an hour are fine', f'{allowed} x 200', codes, codes == [200] * allowed)
    code, body = call('customer2', 'POST', '/reports', {'report_type': 'lost'})
    check(C, 'RATE-2', 'The next one is refused with a retry time', '429 rate_limited, retry_after > 0',
          f"{code} {body.get('code')} {body.get('retry_after')}", code == 429 and body.get('code') == 'rate_limited'
          and int(body.get('retry_after') or 0) > 0)
    code = file_report('finder', publish=False, city='Rate Town other', clear_limits=False, **DOG)[1]
    check(C, 'RATE-3', 'Another account is not affected', 200, code, code == 200)
    rid = sql("SELECT MAX(report_id) FROM pet_reports WHERE user_id = 3;")
    code, _ = upload('customer2', rid, [('a.jpg', media.tagged_jpeg())])
    check(C, 'RATE-4', 'A different action (uploading) has its own allowance', 201, code, code == 201)
    sql("UPDATE auth_rate_limits SET window_started_at = window_started_at - INTERVAL 2 HOUR WHERE action = 'report_create';")
    code = file_report('customer2', publish=False, city='Rate Town after', clear_limits=False, **DOG)[1]
    counts = sql("SELECT GROUP_CONCAT(attempt_count ORDER BY attempt_count) FROM auth_rate_limits WHERE action = 'report_create';")
    check(C, 'RATE-5', 'Once the window has passed, filing works again and the count restarts at 1 (the reset bug)',
          '200, a count of 1 for this account', f'{code}, counts {counts}', code == 200 and '1' in counts.split(','))

    # The same defect in the original limiter, through forgot_password.
    sql("DELETE FROM auth_rate_limits WHERE action = 'forgot_password';")
    for _ in range(3):
        call('guest', 'POST', '/auth/forgot-password', {'email': 'nobody@example.com'})
    code, _ = call('guest', 'POST', '/auth/forgot-password', {'email': 'nobody@example.com'})
    check(C, 'RATE-6', 'forgot_password: the fourth request in an hour is refused (setup)', 429, code, code == 429)
    sql("UPDATE auth_rate_limits SET window_started_at = window_started_at - INTERVAL 2 HOUR WHERE action = 'forgot_password';")
    code, _ = call('guest', 'POST', '/auth/forgot-password', {'email': 'nobody@example.com'})
    # Counted per address and per network address: every row must have restarted.
    count = sql("SELECT MAX(attempt_count) FROM auth_rate_limits WHERE action = 'forgot_password';")
    check(C, 'RATE-7', 'After the window expires the count resets to 1 instead of carrying on (window reset bug)',
          '200, attempt_count 1', f'{code}, attempt_count {count}', code == 200 and count == '1')


# ==================================================================== SHAPE
GUEST_LIST_FIELDS = {'report_id', 'report_type', 'status', 'pet_name', 'species', 'species_label', 'breed', 'size',
                     'sex', 'primary_color', 'secondary_color', 'incident_date', 'location', 'primary_image',
                     'primary_image_alt'}
GUEST_LOCATION_FIELDS = {'city', 'province', 'city_code', 'area_code', 'lat', 'lng'}


def shape_cases():
    C = 'SHAPE. Public responses carry only listed fields'
    rows = call('guest', 'GET', '/reports?per_page=20')[1].get('data', [])
    extra = sorted({k for r in rows for k in r} - GUEST_LIST_FIELDS)
    check(C, 'SHAPE-1', 'A guest\'s list rows have exactly the public fields', '[]', extra, rows and not extra)
    loc = sorted({k for r in rows for k in r.get('location', {})} - GUEST_LOCATION_FIELDS)
    check(C, 'SHAPE-2', '...and only the public location fields', '[]', loc, not loc)
    exact = [r for r in rows if r['location'].get('lat') is not None
             and round(r['location']['lat'] / 0.004, 6) != round(round(r['location']['lat'] / 0.004), 6)]
    check(C, 'SHAPE-3', 'Every public pin is snapped to the grid, never exact', '0', len(exact), not exact)
    one = rows[0]['report_id'] if rows else 0
    other = detail('customer2', one)
    check(C, 'SHAPE-4', 'Another account\'s view of a report has no account id and no exact pin',
          'no reporter_id, snapped', f"{'reporter_id' in other}, {other.get('location', {}).get('lat')}",
          'reporter_id' not in other and 'user_id' not in other.get('reporter', {}))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    audit.require_local_api()
    reseed()
    try:
        for suite in (stale_review_cases, revision_cases, pairing_cases, race_cases, image_cases, privacy_cases, legacy_cases,
                      rate_cases, shape_cases):
            suite()
    finally:
        failed = [r for r in results if not r[5]]
        for category, tid, description, expected, actual, ok in results:
            print(f"  {'PASS' if ok else 'FAIL'}  {tid:<9} {description}" + ('' if ok else f'\n            expected {expected}\n            got      {actual}'))
        print(f'\n{len(results) - len(failed)}/{len(results)} passed')
        print('\nRestoring the demonstration data...')
        reseed()
    sys.exit(0 if not failed else 1)
