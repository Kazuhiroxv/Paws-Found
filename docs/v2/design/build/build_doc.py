"""Builds the Paws&Found 2.0 System Design Document (ITS120P Lab Exercise 2) as .docx.

Run:  python docs/v2/design/build/build_doc.py
Needs: python-docx; png/ and screens/ rendered (render.mjs, screens.mjs); the schema export
(columns.tsv, fks.tsv, indexes.tsv, checks.tsv) in SCHEMA_DIR.
"""
import csv
import os
import sys
from collections import defaultdict

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import content as C  # noqa: E402

SCHEMA_DIR = os.environ.get('SCHEMA_DIR', 'C:/Users/kylem/AppData/Local/Temp/claude/9919beaa12ed540b/dcdef09e-f4cf-4fa0-beb9-446c8bc817c3/scratchpad/le2')
OUT = os.path.join(os.path.dirname(HERE), 'PawsAndFound_ITS120P_System_Design_v2.docx')
RED, DEEP, GOLD, INK = 'B5121B', '7E0D13', 'F2B705', '222222'

doc = Document()
st = doc.styles
st['Normal'].font.name = 'Calibri'
st['Normal'].font.size = Pt(10.5)
st['Normal'].paragraph_format.space_after = Pt(5)
for name, size, color in [('Heading 1', 17, DEEP), ('Heading 2', 13, RED), ('Heading 3', 11.5, '7A5C00')]:
    s = st[name]
    s.font.name = 'Calibri'
    s.font.size = Pt(size)
    s.font.bold = True
    s.font.color.rgb = RGBColor.from_string(color)
    s.element.rPr.rFonts.set(qn('w:asciiTheme'), 'minorHAnsi') if s.element.rPr is not None and s.element.rPr.rFonts is not None else None
st['Heading 1'].paragraph_format.space_before = Pt(18)
st['Heading 2'].paragraph_format.space_before = Pt(12)

sec = doc.sections[0]
sec.left_margin = sec.right_margin = Inches(0.9)
sec.top_margin = sec.bottom_margin = Inches(0.8)


# ---------------------------------------------------------------- helpers
def field(run, code):
    for kind, text in (('begin', None), (None, code), ('end', None)):
        if kind:
            el = OxmlElement('w:fldChar'); el.set(qn('w:fldCharType'), kind); run._r.append(el)
        else:
            el = OxmlElement('w:instrText'); el.set(qn('xml:space'), 'preserve'); el.text = text; run._r.append(el)


def header_footer(section):
    section.header.is_linked_to_previous = False
    section.footer.is_linked_to_previous = False
    hp = section.header.paragraphs[0]
    hp.text = 'Paws&Found 2.0 · ITS120P System Design Document'
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hp.runs[0].font.size = Pt(9); hp.runs[0].font.color.rgb = RGBColor(0x5F, 0x5F, 0x5F)
    fp = section.footer.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    for part in ('Page ', 'PAGE', ' of ', 'NUMPAGES'):
        r = fp.add_run()
        r.font.size = Pt(9)
        if part in ('PAGE', 'NUMPAGES'):
            field(r, part)
        else:
            r.text = part


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement('w:shd'); sh.set(qn('w:val'), 'clear'); sh.set(qn('w:color'), 'auto'); sh.set(qn('w:fill'), hexcolor)
    tcPr.append(sh)


def borders(table):
    tbl = table._tbl
    pr = tbl.tblPr
    b = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        e = OxmlElement(f'w:{edge}'); e.set(qn('w:val'), 'single'); e.set(qn('w:sz'), '4'); e.set(qn('w:color'), 'C9BDBD')
        b.append(e)
    pr.append(b)


def repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    h = OxmlElement('w:tblHeader'); h.set(qn('w:val'), 'true'); trPr.append(h)


def table(headers, rows, widths=None, size=9, first_bold=False):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    borders(t)
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ''
        r = c.paragraphs[0].add_run(h); r.bold = True; r.font.size = Pt(size); r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(c, RED)
    repeat_header(t.rows[0])
    for k, row in enumerate(rows):
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(str(v)); r.font.size = Pt(size)
            if first_bold and i == 0:
                r.bold = True
            if k % 2 == 1:
                shade(cells[i], 'FBF4F4')
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Inches(w)
    doc.add_paragraph()
    return t


def kv(rows, width=(1.7, 5.0)):
    """A two-column field/description table (use case format)."""
    t = doc.add_table(rows=0, cols=2)
    borders(t)
    for k, v in rows:
        cells = t.add_row().cells
        cells[0].text = ''; cells[1].text = ''
        r = cells[0].paragraphs[0].add_run(k); r.bold = True; r.font.size = Pt(9.5)
        shade(cells[0], 'FBE9EA')
        if isinstance(v, list):
            for i, item in enumerate(v):
                p = cells[1].paragraphs[0] if i == 0 else cells[1].add_paragraph()
                p.paragraph_format.space_after = Pt(1)
                r = p.add_run(item); r.font.size = Pt(9.5)
        else:
            r = cells[1].paragraphs[0].add_run(v); r.font.size = Pt(9.5)
        cells[0].width = Inches(width[0]); cells[1].width = Inches(width[1])
    doc.add_paragraph()


def h1(text):
    doc.add_heading(text, 1)


def h2(text):
    doc.add_heading(text, 2)


def h3(text):
    doc.add_heading(text, 3)


def p(text, italic=False, size=None):
    para = doc.add_paragraph()
    r = para.add_run(text); r.italic = italic
    if size:
        r.font.size = Pt(size)
    return para


def bullets(items):
    for it in items:
        para = doc.add_paragraph(style='List Bullet')
        if isinstance(it, tuple):
            r = para.add_run(it[0] + ': '); r.bold = True
            para.add_run(it[1])
        else:
            para.add_run(it)


def figure(path, caption, width=6.7):
    doc.add_picture(path, width=Inches(width))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap = doc.add_paragraph(); cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = cap.add_run(caption); r.italic = True; r.font.size = Pt(9); r.font.color.rgb = RGBColor(0x5F, 0x5F, 0x5F)


PNG = lambda n: os.path.join(HERE, 'png', n + '.png')
SHOT = lambda n: os.path.join(HERE, 'screens', n + '.png')


def landscape():
    s = doc.add_section()
    s.orientation = WD_ORIENT.LANDSCAPE
    s.page_width, s.page_height = sec.page_height, sec.page_width
    s.left_margin = s.right_margin = Inches(0.6)
    header_footer(s)


def portrait():
    s = doc.add_section()
    s.orientation = WD_ORIENT.PORTRAIT
    s.page_width, s.page_height = sec.page_width, sec.page_height
    s.left_margin = s.right_margin = Inches(0.9)
    header_footer(s)


# ---------------------------------------------------------------- schema
def tsv(name):
    with open(os.path.join(SCHEMA_DIR, name), encoding='utf-8') as f:
        return [row for row in csv.reader(f, delimiter='\t')]


columns = defaultdict(list)
for t, col, typ, nullable, key, default, extra, _c in tsv('columns.tsv'):
    columns[t].append(dict(col=col, typ=typ, null=nullable == 'YES', key=key, default=default, extra=extra))
fks = {(r[0], r[1]): (r[2], r[3], r[4]) for r in tsv('fks.tsv')}
uniques = defaultdict(set)
for t, idx, cols, non_unique in tsv('indexes.tsv'):
    if non_unique == '0' and idx != 'PRIMARY':
        for c in cols.split(','):
            uniques[t].add(c if ',' not in cols else f'{c} (with {cols})')
checks = defaultdict(list)
for row in tsv('checks.tsv'):
    if len(row) >= 2:
        checks[row[0]].append(row[1].replace('\\\\', '').replace('_utf8mb4', ''))

TABLE_PURPOSE = {
    'users': 'Accounts for every role, with administrator level and status.',
    'pet_reports': 'Lost and found reports: the central case record.',
    'report_images': 'Photos of a report (file path, primary flag, public/private, hashes).',
    'report_revisions': 'Proposed changes to a published report awaiting a coordinator.',
    'revision_images': 'New photos attached to a pending revision (private).',
    'report_drafts': 'Unfinished reports saved by their author.',
    'locations': 'The place of a report: city, area and optional coarse coordinates.',
    'match_claims': 'Possible matches between a lost and a found report, and their decision.',
    'match_signals': 'The seven scored signals that explain a possible match.',
    'notifications': 'In-app notifications for each user.',
    'status_logs': 'Case status history (never overwritten).',
    'publication_logs': 'Publication decisions history (never overwritten).',
    'moderation_cases': 'Flags raised against reports and their resolution.',
    'pet_categories': 'Species offered on the report form.',
    'pet_breeds': 'Breeds per species.',
    'pet_colours': 'The colour vocabulary used by reports and matching.',
    'ph_areas': 'PSGC provinces, NCR and the special area.',
    'ph_cities': 'PSGC cities and municipalities.',
    'ph_city_boundaries': 'Simplified city boundary polygons for the pin-to-city check.',
    'auth_tokens': 'One-time tokens (stored as hashes) for verification, reset and email change.',
    'login_attempts': 'Failed sign-in counts and account locks.',
    'auth_rate_limits': 'Rate-limit counters per action and hashed subject.',
    'privacy_consents': 'Which Privacy Notice version each account accepted, and when.',
    'user_sessions': 'Sign-in sessions with start, last seen and end reason.',
    'user_activity_logs': 'Pages and actions per user and session (Super Admin only).',
    'audit_logs': 'Security and administrative events.',
    'ai_requests': 'One row per AI call: feature, mode, provider, model, outcome, latency (no content).',
    'ai_cache': 'Cached AI answers by request hash.',
    'image_embeddings': 'Image vectors per photo and model for visual similarity.',
    'push_subscriptions': 'Browsers that turned on alerts: the push service address only (no keys, no content).',
    'saved_searches': 'Searches a member asked to be told about: Explore filters checked against each newly published report.',
    'sms_messages': 'Text messages sent, failed or simulated for an account: last four digits of the number and the words only.',
    'schema_migrations': 'Which numbered migrations have been applied.',
}

DESC = {
    'users.first_name': 'Given name.', 'users.last_name': 'Family name.', 'users.full_name': 'First and last name, generated by the database.',
    'users.email': 'Sign-in address; unique.', 'users.email_verified_at': 'When the address was confirmed; null until verified.',
    'users.pending_email': 'New address waiting for confirmation.', 'users.password_hash': 'password_hash() of the password; the password itself is never stored.',
    'users.contact_number': 'Phone number; never shown on a report.', 'users.role': 'user (customer), staff (Pet Coordinator) or admin.',
    'users.admin_level': 'moderator, manager or super_admin; set only for administrators (CHECK).', 'users.account_status': 'active, suspended or locked.',
    'users.session_version': 'Raised to end all other sessions (password reset, role change, lock).', 'users.preferred_location': 'Optional home area to show nearby reports first.',
    'users.notify_matches': 'Wants notifications about possible matches.', 'users.notify_status': 'Wants notifications about report status.', 'users.notify_staff': 'Staff: wants queue notifications.',
    'pet_reports.report_type': 'lost or found.', 'pet_reports.status': 'Case status: active, possible_match, returned, closed.',
    'pet_reports.publication_status': 'pending_review, published, rejected or removed.', 'pet_reports.content_version': 'Raised on every approved change; used to refuse stale decisions.',
    'pet_reports.pet_name': 'Name; required on lost reports only.', 'pet_reports.pet_size': 'small, medium, large or xl.', 'pet_reports.pet_sex': 'male, female or unknown.',
    'pet_reports.primary_color': 'Main colour (from pet_colours).', 'pet_reports.secondary_color': 'Second colour, optional.', 'pet_reports.distinct_features': 'Look-for features in the reporter\'s words.',
    'pet_reports.description': 'The story; at least 30 characters.', 'pet_reports.has_collar': 'yes, no or unknown.', 'pet_reports.pet_condition': 'Condition when found (found reports).',
    'pet_reports.incident_date': 'Date lost or found; not in the future.', 'pet_reports.incident_time': 'Approximate time, optional.',
    'pet_reports.allow_platform_contact': 'Reporter accepts contact through a Pet Coordinator.', 'pet_reports.show_phone': 'Kept for compatibility; a phone is never published.', 'pet_reports.show_email': 'Reporter chooses to show the email to signed-in members.',
    'report_images.image_path': 'File name in the public or private folder.', 'report_images.is_primary_photo': 'The main photo shown on cards.', 'report_images.is_public': 'Whether the file is in public storage.',
    'report_images.content_sha256': 'Hash of the file, to detect exact reuse.', 'report_images.pet_box': 'Where the in-browser detector saw the animal (x,y,width,height as fractions); the visual comparison crops to it.', 'revision_images.pet_box': 'As report_images.pet_box, for a photo waiting in a revision.', 'report_images.phash': 'Perceptual (difference) hash, to detect near-identical photos.',
    'match_claims.match_score': 'Rule-based score 0–100 (CHECK); suggested at 65 or more.', 'match_claims.match_status': 'suggested, verification_requested, under_review, confirmed, rejected, dismissed.',
    'match_claims.proof_notes': 'Proof given by the reporters.', 'match_claims.staff_notes': 'Coordinator notes on the decision.',
    'match_signals.signal_key': 'species, location, breed, color, size, date or characteristics.', 'match_signals.is_matched': 'Whether this signal agreed.', 'match_signals.weight': 'Points the signal is worth (weights total 100).', 'match_signals.detail': 'Plain-language reason shown to people.',
    'locations.label': 'Landmark or street as written (never a full address).', 'locations.precision': 'approximate or exact; public output is always coarsened.',
    'report_revisions.proposed_changes': 'The changed fields as JSON.', 'report_revisions.base_version': 'content_version the revision was written against.', 'report_revisions.status': 'pending, approved, rejected or withdrawn.',
    'ai_requests.mode': 'live or test.', 'ai_requests.outcome': 'ok, cached, fallback, invalid_output, refused, error, timeout, over_budget.', 'ai_requests.accepted': 'What the person used: all, some or none.',
    'ai_requests.input_units': 'Tokens (or images) the provider reported as input.', 'ai_requests.output_units': 'Tokens the provider reported as output.',
    'image_embeddings.vector': 'float32 vector packed as binary.', 'image_embeddings.source_sha256': 'Hash of the photo the vector was made from.',
    'ph_city_boundaries.boundary': 'Simplified polygon (about 100 m precision).',
    'users.sms_alerts': 'Wants text messages for the main alerts (opt-in).',
    'saved_searches.filters': 'Explore filters as JSON (lost/found, species, size, colour, city), validated by the API.', 'saved_searches.label': 'The search in words, as shown to the member.',
    'sms_messages.to_last4': 'Last four digits of the number the text went to (never the full number).', 'sms_messages.body': 'The words of the text (notification title and a pointer to the site).',
    'sms_messages.status': 'simulated (nothing left the server), sent or failed.',
    'push_subscriptions.endpoint': 'The browser\'s push service address (a known push service only).',
}


def describe(t, c):
    col = c['col']
    if f'{t}.{col}' in DESC:
        return DESC[f'{t}.{col}']
    if c['key'] == 'PRI' and (col.endswith('_id') or col.endswith('_code') or col == 'version' or col == 'request_hash'):
        return f'Unique identifier of the row (primary key).'
    if (t, col) in fks:
        rt, rc, _ = fks[(t, col)]
        return f'Reference to {rt}.{rc}.'
    patterns = [
        ('created_at', 'When the row was created.'), ('updated_at', 'When the row was last changed.'), ('ip_address', 'Network address of the request (IPv4 or IPv6).'),
        ('alt_text', 'Text description of the photo for screen readers.'), ('note', 'Short explanation written by the person who acted.'), ('_at', 'Date and time of the event.'),
        ('_hash', 'Hash of the value (the value itself is not stored).'), ('is_', 'Yes/no flag.'), ('_name', 'Display name.'), ('detail', 'Short explanation.'),
    ]
    for pat, text in patterns:
        if col == pat or (pat.startswith('_') and col.endswith(pat)) or (pat.endswith('_') and col.startswith(pat)) or (pat == col):
            return text
    return col.replace('_', ' ').capitalize() + '.'


def constraint(t, c):
    parts = []
    if c['key'] == 'PRI':
        parts.append('PK')
    if (t, c['col']) in fks:
        rt, rc, rule = fks[(t, c['col'])]
        parts.append(f'FK → {rt}.{rc} (on delete {rule.lower()})')
    if c['col'] in uniques[t]:
        parts.append('UNIQUE')
    parts.append('NULL' if c['null'] else 'NOT NULL')
    if 'auto_increment' in c['extra']:
        parts.append('auto increment')
    if 'GENERATED' in c['extra'] and 'DEFAULT_GENERATED' not in c['extra']:
        parts.append('generated')
    return ', '.join(parts)


def default(c):
    d = c['default']
    if d in ('(none)', ''):
        return '—'
    return 'now' if d == 'CURRENT_TIMESTAMP' else d


# ================================================================ cover
header_footer(sec)
for _ in range(3):
    doc.add_paragraph()
cp = doc.add_paragraph(); r = cp.add_run('SYSTEM DESIGN DOCUMENT'); r.bold = True; r.font.size = Pt(13); r.font.color.rgb = RGBColor.from_string(RED)
cp = doc.add_paragraph(); r = cp.add_run('Paws&Found: Web-Based Community System for Lost and Found Pets'); r.bold = True; r.font.size = Pt(24); r.font.color.rgb = RGBColor.from_string(INK)
cp = doc.add_paragraph(); r = cp.add_run('Paws&Found 2.0, with AI-assisted reporting and matching'); r.font.size = Pt(13); r.font.color.rgb = RGBColor(0x5F, 0x5F, 0x5F)
doc.add_paragraph()
cp = doc.add_paragraph(); r = cp.add_run('ITS120P · Application Development and Emerging Technologies\nLab Exercise 2: Phase 3, System Design and Application Design (Parts 1 to 3)'); r.font.size = Pt(11.5)
doc.add_paragraph()
cp = doc.add_paragraph(); r = cp.add_run('Project team'); r.bold = True; r.font.color.rgb = RGBColor.from_string(DEEP)
for name, role in C.TEAM:
    doc.add_paragraph(f'{name} · {role}').paragraph_format.space_after = Pt(1)
doc.add_paragraph()
doc.add_paragraph("Submitted to: __Ma'am Maylyn Bautista__")
doc.add_paragraph('Date submitted: __December 1, 2026__')
doc.paragraphs[-1].runs[0].add_break(WD_BREAK.PAGE)

# ================================================================ contents
h1('Contents')
toc = ['About this document', '1. System Architecture', '2. Use Case Design', '3. Use Case Specification', '4. Data Flow Design', '5. Process Design',
       '6. Interaction Design', '7. Database Design (ERD)', '8. Database Schema', '9. Data Dictionary', '10. Database Normalization', '11. UI/UX Design',
       '12. Wireframes', '13. High-Fidelity Prototype', '14. System Behavior and Control Design', '15. Security and Access Control Design',
       '16. API and External System Integration', '17. Emerging Technology Design', '18. Technology Stack and Development Environment',
       '19. Testing and Validation Design', '20. Member Contributions']
for item in toc:
    doc.add_paragraph(item).paragraph_format.space_after = Pt(1)
p('Parts on Blackboard: Part 1 covers sections 1–6, Part 2 sections 7–12, Part 3 sections 13–19. The same consolidated document is submitted to all three, as the brief asks for one System Design Document.', italic=True, size=9.5)

h1('About this document')
p('Paws&Found already exists. Version 1 was built and deployed for ITS122P, and version 2.0 is implemented on the v2/ui-refinement branch. This design therefore documents the system as it is built, and marks clearly what is still planned, so nothing planned is presented as implemented (brief, section 8).')
bullets([('Status labels', 'Implemented; Implemented (live AI), meaning the hosted model answers and the non-AI path takes over if it fails; Pending.'),
         ('Source of facts', 'The repository, the local development database (MySQL 8.4, 33 tables), api/README.md and docs/role-permissions.md, read on 4 December 2026. This is version 2 of the document: it adds what was built after 26 November.'),
         ('Requirement IDs', 'The approved proposal (LE1, section 9) lists the core features without numbers. This document numbers them FR-01 to FR-17 in the proposal\'s order, so every design can point back to a requirement.')])
table(['ID', 'Functional requirement (LE1 section 9)'], C.FR, [0.8, 5.6])

# ================================================================ 1
h1('1. System Architecture')
p('Paws&Found is a three-tier web application: a React single-page app in the browser (installable as a PWA), a PHP REST API, and a MySQL database with file storage for photos. External services are reached only through the API, except map tiles and speech recognition, which the browser handles itself.')
figure(PNG('d-architecture'), 'Figure 1. System architecture')
table(['Component', 'Function'], C.ARCH_COMPONENTS, [1.7, 5.0], first_bold=True)

# ================================================================ 2
h1('2. Use Case Design')
p('Four actors use the system directly; the AI service is a secondary actor that only assists. Every use case below corresponds to a functional requirement.')
figure(PNG('d-usecase'), 'Figure 2. Use case diagram')
table(['ID', 'Use case', 'Actor', 'Description'], C.USE_CASES, [0.6, 1.6, 1.4, 3.1])

# ================================================================ 3
h1('3. Use Case Specification')
p('The major use cases in the format the brief requires.')
for u in C.UC_SPECS:
    h3(f"{u['id']} {u['name']}")
    kv([('Use Case ID', u['id']), ('Use Case Name', u['name']), ('Primary Actor', u['actor']), ('Objective', u['obj']), ('Preconditions', u['pre']),
        ('Main Flow', [f'{i + 1}. {s}' for i, s in enumerate(u['main'])]), ('Alternative Flow', u['alt']), ('Postconditions', u['post']), ('Related Requirement', u['fr'])])

# ================================================================ 4
h1('4. Data Flow Design')
h2('4.1 Context diagram (Level 0)')
p('The whole system as one process, with the external entities that send it data and receive data from it. AI flows reach the hosted models in live mode; in test mode, or when a provider fails, they stay inside the system.')
figure(PNG('d-context'), 'Figure 3. Context diagram (DFD Level 0)')
landscape()
h2('4.2 Level 1 DFD')
figure(PNG('d-dfd1'), 'Figure 4. Level 1 data flow diagram', width=9.3)
portrait()
table(['Process', 'What it does', 'Data stores'], C.DFD_PROCESSES, [2.0, 3.6, 1.0])
p('Data stores: D1 Users & sessions (users, user_sessions, auth_tokens, login_attempts, privacy_consents); D2 Pet reports & photos (pet_reports, report_images, report_revisions, revision_images, report_drafts, locations); D3 Matches & signals (match_claims, match_signals); D4 Notifications and alerts (notifications, push_subscriptions, saved_searches, sms_messages); D5 Logs (status_logs, publication_logs, audit_logs, user_activity_logs, ai_requests).', size=9.5)

# ================================================================ 5
h1('5. Process Design')
p('Four activity diagrams for the major functions. Decisions are diamonds; colour shows who acts: customer, system, AI suggestion or human decision.')
figure(PNG('d-act1'), 'Figure 5. Activity diagram: filing a lost or found report', width=5.8)
figure(PNG('d-act2'), 'Figure 6. Activity diagram: Pet Coordinator review and publication', width=6.2)
figure(PNG('d-act3'), 'Figure 7. Activity diagram: possible match to reunion', width=6.2)
figure(PNG('d-act4'), 'Figure 8. Activity diagram: sign-in with lockout', width=6.2)

# ================================================================ 6
h1('6. Interaction Design')
p('Three sequence diagrams show how the interface, the API, the database and outside services work together. Solid red arrows are calls; dashed arrows are responses.')
figure(PNG('d-seq1'), 'Figure 9. Sequence diagram: submitting a report')
figure(PNG('d-seq2'), 'Figure 10. Sequence diagram: approving a report and finding possible matches')
figure(PNG('d-seq3'), 'Figure 11. Sequence diagram: AI photo suggestion')

# ================================================================ 7
landscape()
h1('7. Database Design (Entity Relationship Diagram)')
p('The database has 33 tables. Figure 12 shows the case data; Figure 13 the accounts, security and AI tables. Cardinality is marked 1 and N on each relationship. Every table uses InnoDB (foreign keys, transactions) and utf8mb4.')
figure(PNG('d-erd'), 'Figure 12. ERD: core case data', width=9.3)
figure(PNG('d-erd2'), 'Figure 13. ERD: accounts, security and AI', width=9.3)
h3('Key relationships')
rel_rows = [
    ('users – pet_reports', '1 : N', 'A user files many reports; each report has one reporter.'),
    ('pet_reports – report_images', '1 : N', 'A report has up to five photos.'),
    ('pet_reports – match_claims', '1 : N (twice)', 'A report can be the lost side or the found side of many possible matches; a CHECK prevents a report matching itself.'),
    ('match_claims – match_signals', '1 : N', 'Each possible match has seven scored signals.'),
    ('pet_reports – status_logs / publication_logs', '1 : N', 'Every status and publication change is kept as history.'),
    ('pet_reports – report_revisions – revision_images', '1 : N : N', 'A published report can have revisions, each with its own pending photos.'),
    ('locations – pet_reports', '1 : N', 'A report has one place; places reference PSGC cities.'),
    ('ph_areas – ph_cities – ph_city_boundaries', '1 : N : 0..1', 'PSGC hierarchy; each city has at most one boundary.'),
    ('pet_categories – pet_breeds / pet_reports', '1 : N', 'Species list for breeds and reports.'),
    ('report_images – image_embeddings', '1 : N', 'One vector per photo per embedding model.'),
    ('users – sessions, tokens, consents, logs', '1 : N', 'Account security records; login_attempts is 1 : 0..1 by email.'),
]
table(['Entities', 'Cardinality', 'Meaning'], rel_rows, [3.2, 1.3, 4.8])
portrait()

# ================================================================ 8
h1('8. Database Schema')
p('Every table with its fields, data types, keys and constraints, read from the database itself. Validation rules enforced in the API (not in SQL) are listed after the tables.')
for t in sorted(columns):
    h3(f'{t}')
    p(TABLE_PURPOSE.get(t, ''), size=9.5)
    rows = [(c['col'], c['typ'], constraint(t, c), default(c)) for c in columns[t]]
    table(['Field', 'Data type', 'Constraints', 'Default'], rows, [1.7, 1.9, 2.3, 0.9], size=8)
    if checks.get(t):
        p('CHECK: ' + '; '.join(checks[t]), size=8.5)
h3('Validation rules applied by the API')
table(['Field / table', 'Rule'], [
    ('users.email', 'Valid email format; unique; lower-cased.'), ('users.password_hash', 'Password at least 8 characters before hashing; three failures lock the account.'),
    ('pet_reports.pet_name', 'Required on a lost report (2+ letters or digits); never required on a found report.'), ('pet_reports.description', 'At least 30 characters.'),
    ('pet_reports.primary_color / secondary_color', 'Must be on the pet_colours list (code or name).'), ('pet_reports.incident_date / time', 'Date not in the future (Philippine date); time HH:MM.'),
    ('locations', 'area_code and city_code must be PSGC values and the city must be in the area; lat/lng inside the Philippines; public output snapped to ~400 m.'),
    ('report_images', 'JPEG, PNG or WebP; ≤ 5 MB; ≤ 5 per report; decoded and re-encoded to WebP; metadata removed.'),
    ('moderation_cases.reason', 'One of the seven listed reasons.'), ('Any list endpoint', 'page ≥ 1; per_page ≤ 100.'),
], [2.2, 4.5])

# ================================================================ 9
h1('9. Data Dictionary')
p('The purpose and specification of every field. Dates and times are stored in UTC and shown in Philippine time.')
for t in sorted(columns):
    h3(t)
    rows = [(c['col'], c['typ'], describe(t, c)) for c in columns[t]]
    table(['Field name', 'Data type', 'Description'], rows, [1.7, 1.7, 3.3], size=8)

# ================================================================ 10
h1('10. Database Normalization')
p('The design is in Third Normal Form. The evidence below uses the actual tables.')
h3('First Normal Form (1NF): atomic values, no repeating groups')
bullets(['Every table has a primary key and every column holds one value.',
         'Photos are rows in report_images, not columns photo1…photo5 in pet_reports; the seven match signals are rows in match_signals, not seven columns in match_claims.',
         'A report\'s history is rows in status_logs and publication_logs, not a growing text field.',
         'Two colours are stored as primary_color and secondary_color because a report has at most two by design; each holds one value.'])
h3('Second Normal Form (2NF): no partial dependency on part of a key')
bullets(['Almost every table uses a single-column surrogate key (an AUTO_INCREMENT id), so a partial dependency cannot occur.',
         'image_embeddings has a composite key (image_id, model); dimensions, source_sha256 and vector depend on both (the vector of this photo for this model), not on one part.'])
h3('Third Normal Form (3NF): no transitive dependency')
bullets(['Place names are not repeated in reports: pet_reports holds location_id; locations holds city_code; ph_cities holds the city name and area_code; ph_areas holds the area name.',
         'Species and breed names live in pet_categories and pet_breeds; reports hold their ids.',
         'A reporter\'s name, email and contact live only in users; reports hold user_id.',
         'Decisions reference the deciding user (reviewed_by_user_id, resolved_by_admin_id) instead of copying names.'])
h3('Deliberate, documented exceptions')
table(['Item', 'Why it is acceptable'], [
    ('users.full_name', 'A STORED GENERATED column computed by MySQL from first and last name; it can never disagree with them.'),
    ('locations.city / province', 'Kept for reports filed before the PSGC lists (city_code null); the API writes them from the PSGC tables, never from user input.'),
    ('audit_logs.actor_email', 'A snapshot so the security record still says who acted if the account is later changed or removed (the FK is set null on delete).'),
    ('report_revisions.proposed_changes (JSON)', 'Holds only the changed fields of one pending revision; nothing is queried inside it, and approval writes the values into normal columns.'),
    ('pet_colours not linked by FK', 'Colours are checked by the API against pet_colours; kept as text for old reports with free-text colours.'),
], [2.2, 4.5])

# ================================================================ 11
h1('11. UI/UX Design')
p('Paws&Found is used by people under stress, often on a phone, in English or Filipino. The interface is photo-led, warm and calm, and every screen has one main job.')
table(['Aspect', 'Design'], [
    ('Colour', 'Teal brand (#157A78, deep #0E5D5B) for trust and actions; amber accent (#F4A340) for lost reports and highlights; warm off-white surfaces; lost and found always shown with words and icons, not colour alone.'),
    ('Typography', 'One sans-serif family; extra-bold headings in deep teal; body text at least 16 px; numbers tabular in tables.'),
    ('Layout', 'Public pages: wide editorial sections with photography. Workspaces: a side menu (a menu button on phones) and a single main column with cards for real groups only.'),
    ('Controls', 'Large tap targets (44 px on touch screens), pill-shaped choice buttons, sticky action bar on the report form, confirmation dialogs for anything destructive.'),
    ('Feedback', 'Validation messages beside each field; a summary above the actions; success confirmations; plain-language case states (e.g. "Possible match being checked"); empty states that say what to do next.'),
    ('Motion', 'Short, purposeful motion (steps slide in, routes draw, cards settle) that is switched off entirely for people who ask for reduced motion.'),
    ('Accessibility', 'Semantic headings and labels, visible focus, sufficient contrast, screen-reader text for states; automated axe-core checks over about 60 pages report no violations.'),
    ('Language and responsiveness', 'English and Filipino on every screen; layouts checked at 1920, 1366, 768 and 390 px; installable as a PWA with an honest offline notice.'),
], [1.6, 5.1], first_bold=True)
h2('Navigation and interaction flow')
figure(PNG('d-nav'), 'Figure 14. Navigation and access structure')
table(['Behaviour', 'Design'], [
    ('Main navigation', 'Header: Explore, Report (lost / found), Home, About, Help, language switch, account. Workspace menu for each role.'),
    ('Role-specific navigation', 'After sign-in the user lands in their workspace: customer desk (/dashboard), Operations Desk (/staff) or Control Center (/admin); administrator menu items depend on the level.'),
    ('Buttons and links', 'A card\'s whole surface opens the report; primary actions are filled, secondary outlined; destructive actions ask first.'),
    ('Form submission', 'Each step validated before moving on; submit disabled while saving and offline; success page states what happens next.'),
    ('Validation and errors', 'Messages beside the field, focus on the first problem; server errors in plain language with a way to retry.'),
    ('Confirmations and notifications', 'Dialogs for delete, discard, suspend, not approve; in-app notifications with an unread badge.'),
    ('Restricted access', 'A customer who types /admin sees "Not authorised" and the API answers 403; a signed-out visitor is sent to sign in and returned afterwards; an ended session shows its reason.'),
], [1.8, 4.9], first_bold=True)
h2('Web application considerations')
p('Browser compatibility (current Chrome, Edge, Firefox, Safari); responsive layouts; web forms with native controls; page transitions that fade (and do not move for reduced motion); browser security through HTTPS, HttpOnly SameSite cookies, CSRF tokens and a service worker that never caches API data.')

# ================================================================ 12
h1('12. Wireframes')
p('Seven low-fidelity wireframes of the major screens. Numbered markers are explained under each.')
for wid, title in [('w-home', 'Wireframe 1. Home'), ('w-explore', 'Wireframe 2. Explore'), ('w-form', 'Wireframe 3. Report form'), ('w-detail', 'Wireframe 4. Report detail'),
                   ('w-dash', 'Wireframe 5. Customer dashboard'), ('w-staff', 'Wireframe 6. Pet Coordinator review queue'), ('w-admin', 'Wireframe 7. Administrator users and roles')]:
    figure(PNG(wid), title, width=6.5)

# ================================================================ 13
h1('13. High-Fidelity Prototype')
p('The high-fidelity design is the working application itself (built with React and Tailwind CSS). The screens below are captured from it with fictional demonstration data; the running system will be demonstrated live and is navigable end to end. They show the colour scheme and typography, buttons, forms and controls, navigation, consistent elements, visual feedback and error messages, and responsive layouts.')
shots = [('home', 'Home (desktop)'), ('explore', 'Explore with filters and map'), ('gate', 'Report page for a signed-out visitor'), ('detail', 'Report detail (signed in)'),
         ('detail-story', 'Report detail: story and "Where this case is" tracker'), ('form-photos', 'Report form, step 1 (Photos)'), ('form-validation', 'Report form: validation messages'),
         ('form-confirm', 'Report form: confirmation before continuing without a photo'), ('login', 'Sign in'), ('dashboard', 'Customer dashboard'), ('my-reports', 'My Reports'),
         ('matches', 'Possible Matches with score and reasons'), ('staff-desk', 'Pet Coordinator Operations Desk'), ('staff-review-empty', 'Empty review queue ("all caught up")'),
         ('staff-matches', 'Match Queue'), ('admin-overview', 'Administrator Control Center'), ('admin-users', 'Users & roles'), ('admin-analytics', 'Reports & analytics'), ('help', 'Help')]
for i, (name, cap) in enumerate(shots, 1):
    figure(SHOT(name), f'Screen {i}. {cap}', width=6.4)
h3('Responsive layout (phone, 390 px)')
t = doc.add_table(rows=2, cols=3)
for i, (name, cap) in enumerate([('home-phone', 'Home'), ('explore-phone', 'Explore'), ('detail-phone', 'Report detail')]):
    cell = t.rows[0].cells[i]
    cell.paragraphs[0].add_run().add_picture(SHOT(name), width=Inches(2.0))
    t.rows[1].cells[i].text = cap
doc.add_paragraph()

# ================================================================ 14
h1('14. System Behavior and Control Design')
p('How the main controls behave: their default state, the interaction, the response, validation, errors, and when they are disabled or hidden.')
table(['Control', 'Default state', 'User action', 'Expected response', 'Validation', 'Error / exception', 'Disabled / hidden'], C.CONTROLS, [0.9, 0.9, 0.9, 1.1, 0.9, 1.1, 0.9], size=7.5, first_bold=True)
h3('Handling of unexpected situations')
table(['Situation', 'Behaviour'], C.EXCEPTIONS, [1.8, 4.9], first_bold=True)

# ================================================================ 15
h1('15. Security and Access Control Design')
table(['Area', 'Design'], C.SECURITY, [1.6, 5.1], first_bold=True)
h2('15.1 Role-based access control matrix')
p('What the server allows each role (and administrator level) to do. Hiding a button is never the control: every row is enforced by the API.')
table(['Function', 'Guest', 'Customer', 'Pet Coordinator', 'Admin: Moderator', 'Admin: Manager', 'Super Admin'], C.RBAC, [1.9, 0.6, 0.9, 0.9, 0.8, 0.8, 0.8], size=8)
h3('Why each role has its permissions')
table(['Role', 'Reason'], C.RBAC_WHY, [1.6, 5.1], first_bold=True)

# ================================================================ 16
h1('16. API and External System Integration')
p('Paws&Found exposes its own REST API to its interface and uses five outside services.')
figure(PNG('d-api'), 'Figure 15. API and external integration diagram')
for it in C.INTEGRATIONS:
    h3(it['name'])
    kv([('API / Service Name', it['name']), ('Purpose', it['purpose']), ('Data Sent', it['sent']), ('Data Received', it['received']),
        ('Communication Method', it['method']), ('Security', it['sec']), ('Expected Result', it['result']), ('Status', it['status'])])

# ================================================================ 17
h1('17. Emerging Technology Design')
p('The primary emerging technology is Artificial Intelligence, built into the report form, matching, coordinator review and analytics.')
figure(PNG('d-emerging'), 'Figure 16. Emerging technology integration: AI assistance')
table(['Item', 'Design'], C.EMERGING, [1.6, 5.1], first_bold=True)
h3('Interaction between users, the AI service and the application')
table(['AI feature', 'Information submitted', 'Expected response', 'Where it appears', 'Status'], [
    ('Report suggestions', 'Photo (WebP, no metadata) and/or description', 'Species, colours, size, markings, date, each with its source', 'Report form panel; ticked values only', 'Implemented (live AI)'),
    ('Visual similarity', 'Published photos of candidates that passed the rules', 'Visual similarity N% and the comparison method', 'Report page and match comparison', 'Implemented (local comparison until a Voyage key is set)'),
    ('Review hints', 'A pending report', 'Hints with reasons (missing details, quality, reused photo, strong match)', 'Coordinator review screen', 'Implemented'),
    ('Ask Paws Data', 'Staff question (≤ 300 characters)', 'Sentence plus facts table, or a reasoned decline', 'Reports & analytics', 'Implemented (live AI)'),
    ('Voice input', 'Speech (browser recognition, fil-PH or en-PH)', 'Editable text in the description box', 'Report form', 'Implemented'),
    ('Help assistant', 'Help question with the closest Help passages', 'Short answer citing Help sections', 'Help page', 'Implemented (live AI)'),
    ('Search by meaning', 'A sentence describing a pet', 'Explore filters as removable chips', 'Explore', 'Implemented (live AI)'),
    ('Pet detection', 'The main report photo, read on the device', '"Looks like a dog" with the detected box', 'Report form, photo step', 'Implemented (on device)'),
    ('Ask Paws (on-site assistant)', 'A member\'s message', 'A Help answer, Explore results or report status, with links', 'Public and customer pages', 'Implemented'),
], [1.1, 1.5, 1.6, 1.4, 1.1], size=8.5)

# ================================================================ 18
h1('18. Technology Stack and Development Environment')
h2('18.1 Technology stack')
table(['Component', 'Selected technology', 'Purpose and reason'], C.STACK, [1.2, 2.2, 3.3], first_bold=True)
h2('18.2 Development environment')
table(['Requirement', 'Specification'], C.ENVIRONMENT, [1.6, 5.1], first_bold=True)

# ================================================================ 19
h1('19. Testing and Validation Design')
p('Testing is automated where possible. scripts/gate.py runs about 40 focused suites (PHP, Python and browser tests with Puppeteer and axe-core) against a freshly seeded local database. Because most of the system exists, many cases already have results; the Actual Result column records the suite that covers each one.')
h2('19.1 Test cases')
table(['Test Case ID', 'Related Requirement', 'Test Scenario', 'Test Data', 'Expected Result', 'Actual Result / Status'], C.TEST_CASES, [0.6, 0.7, 1.4, 1.3, 1.6, 1.1], size=8)
h2('19.2 Testing types')
table(['Testing type', 'How it is applied'], C.TEST_TYPES, [1.6, 5.1], first_bold=True)
h2('19.3 Preliminary test plan')
table(['Item', 'Plan'], [
    ('Scope', 'All functional requirements FR-01 to FR-17 and the non-functional requirements in LE1 section 10.'),
    ('Environment', 'Docker Compose locally with seeded fictional data; the deployed Railway site for final acceptance.'),
    ('Entry criteria', 'Feature merged on the V2 branch; lint and build pass.'),
    ('Exit criteria', 'All gate suites pass; no open High security findings; UAT tasks completed.'),
    ('Responsibilities', 'QA (Raphael Lian Agapito) owns the plan and results; developers fix failures in their area; the Project Manager signs off.'),
    ('Pending items', 'Live AI quality evaluation (consented photo set, held-out Taglish set); production checks at the Pre-Release Gate.'),
], [1.6, 5.1], first_bold=True)

# ================================================================ 20
h1('20. Member Contributions')
p('Draft based on each member\'s role. To be confirmed by the team before submission.', italic=True)
table(['Member', 'Role', 'Contribution to this document'], C.CONTRIBUTIONS, [1.7, 1.3, 3.7], first_bold=True)

doc.save(OUT)
print('saved', OUT)
