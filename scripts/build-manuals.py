from pathlib import Path
import hashlib
import json
import re
import datetime
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
import arabic_reshaper
from bidi.algorithm import get_display

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'docs' / 'manuals-sources'
PDF = ROOT / 'public' / 'manuals'
PDF.mkdir(parents=True, exist_ok=True)

for name, file in [('Cairo', 'cairo-2.ttf'), ('CairoBold', 'cairo-4.ttf')]:
  pdfmetrics.registerFont(TTFont(name, str(ROOT / 'public' / 'fonts' / file)))

W, H = A4
INK = HexColor('#202338')
MUTED = HexColor('#596176')
ACCENT = HexColor('#7C3AED')
# Every number below comes from the published release record - the same files the download
# links and the APK bytes are served from, and the same files app/lib/app-versions.ts reads for
# the site. A record that cannot be read stops the build instead of falling back to a number typed
# here: the fallbacks that used to sit in this file ('1.1.14', '1.1.13') would have printed an
# app two dozen builds old if the downloads folder were ever empty.
def record_version(name):
  path = ROOT / 'public' / 'downloads' / name
  try:
    version = str(json.loads(path.read_text(encoding='utf-8')).get('version') or '').strip()
  except (OSError, ValueError) as error:
    raise SystemExit(f'build-manuals: cannot read the release record {name} ({error})')
  if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version):
    raise SystemExit(f'build-manuals: {name} carries no usable version')
  return version

def windows_record_version():
  # The record written by the release workflow when the installer is published. It is what the
  # site serves and what the installer route streams, so it is what a manual may name.
  path = ROOT / 'app' / 'lib' / 'windows-release-record.ts'
  try:
    text = path.read_text(encoding='utf-8')
  except OSError as error:
    raise SystemExit(f'build-manuals: cannot read {path.name} ({error})')
  match = re.search(r'"version":\s*"([0-9]+\.[0-9]+\.[0-9]+)"', text)
  if not match:
    raise SystemExit('build-manuals: the Windows release record carries no version')
  return match.group(1)

MANAGER_VERSION = record_version('gymeg-management-android.json')
MEMBERS_VERSION = record_version('gymeg-members-android.json')
SUPPORT_VERSION = record_version('support-android.json')
WINDOWS_VERSION = windows_record_version()
windows_release = (ROOT / 'app' / 'lib' / 'windows-release.ts').read_text(encoding='utf-8')
installer_match = re.search(r"windowsInstallerName\s*=\s*\(version:string\)\s*=>\s*`([^`]+)`", windows_release)
if not installer_match:
  raise SystemExit('build-manuals: cannot read the Windows installer name template from app/lib/windows-release.ts')
WINDOWS_INSTALLER = installer_match.group(1).replace('${version}', WINDOWS_VERSION)

# Versions are read from the builds the site actually serves, so a manual cannot
# quote an older app than the download page hands out.
RELEASE_DATE = datetime.date.today().strftime('%-d %b %Y') + ' (Cairo)'
VERSION_LINE = f'Android Management {MANAGER_VERSION} | Members {MEMBERS_VERSION} | Support {SUPPORT_VERSION} | Windows {WINDOWS_VERSION}'

reshaper = arabic_reshaper.ArabicReshaper(configuration={'use_unshaped_instead_of_isolated': True})
def ar(s): return get_display(reshaper.reshape(s))

def wrap(s, width, font, size, rtl=False):
  result = []
  line = ''
  for word in s.split():
    test = (line + ' ' + word).strip()
    if pdfmetrics.stringWidth(ar(test) if rtl else test, font, size) > width and line:
      result.append(line)
      line = word
    else:
      line = test
  if line:
    result.append(line)
  return result

def paragraph(c, s, y, rtl, size=11.4, leading=19):
  c.setFont('Cairo', size)
  c.setFillColor(INK)
  for line in wrap(s, W - (124 if rtl else 94), 'Cairo', size, rtl):
    if y < 58:
      raise ValueError('Overflow: ' + s[:50])
    if rtl:
      c.drawRightString(W - 46, y, ar(line))
    else:
      c.drawString(46, y, line)
    y -= leading
  return y

def header(c, role, page):
  c.setFillColor(ACCENT)
  c.rect(0, H - 12, W, 12, fill=1, stroke=0)
  c.setFillColor(MUTED)
  c.setFont('CairoBold', 9)
  c.drawString(38, H - 39, 'GymEG / OPERATIONS HANDBOOK')
  c.setFont('Cairo', 8)
  c.drawRightString(W - 38, H - 39, ar(role))
  c.setStrokeColor(HexColor('#dedfea'))
  c.line(38, 37, W - 38, 37)
  c.drawString(38, 23, f'© Ahmed Morgan 2026 | {RELEASE_DATE} | {VERSION_LINE}')
  c.drawRightString(W - 38, 23, str(page))

def manual(name, role_ar, role_en, topics, audience, download_url, qr_rel):
  target = PDF / name
  c = canvas.Canvas(str(target), pagesize=A4)
  c.setTitle('GymEG | ' + role_en + ' | Arabic & English')
  c.setAuthor('Ahmed Morgan')
  c.setFillColor(HexColor('#12101C'))
  c.rect(0, 0, W, H, fill=1, stroke=0)
  c.setFillColor(ACCENT)
  c.circle(W - 18, H - 80, 175, fill=1, stroke=0)
  c.setFillColor(white)
  c.setFont('CairoBold', 40)
  c.drawString(44, H - 125, 'GymEG')
  c.drawImage(str(ROOT / 'public/icons/icon-192.png'), 44, H - 220, 64, 64, mask='auto')
  c.setFont('CairoBold', 25)
  c.drawRightString(W - 44, H - 215, ar(role_ar))
  c.setFont('CairoBold', 23)
  c.drawString(44, H - 270, role_en)
  c.setFont('Cairo', 14)
  c.drawRightString(W - 44, H - 330, ar('دليل الاستخدام بالعربية والإنجليزية'))
  c.drawString(44, H - 367, 'Arabic & English operating guide')
  c.setFillColor(HexColor('#ddd7f5'))
  c.setFont('Cairo', 11)
  for i, line in enumerate(wrap(audience, W - 200, 'Cairo', 11, True)):
    c.drawRightString(W - 44, 300 - i * 22, ar(line))

  # Embedded QR code + clickable download link on cover
  qr_path = ROOT / qr_rel
  if qr_path.exists():
    c.setFillColor(white)
    c.roundRect(44, 170, 108, 108, 8, fill=1, stroke=0)
    c.drawImage(str(qr_path), 50, 176, 96, 96)
    c.linkURL(download_url, (44, 170, 152, 278), relative=0)

  c.setFillColor(HexColor('#ddd7f5'))
  c.setFont('Cairo', 9.5)
  c.drawString(44, 146, f'{VERSION_LINE} | {RELEASE_DATE}')
  c.setFillColor(white)
  c.drawString(44, 118, download_url)
  c.linkURL(download_url, (44, 114, 420, 132), relative=0)
  c.setFillColor(HexColor('#ddd7f5'))
  c.drawString(44, 86, 'https://gymeg.com/ | © Ahmed Morgan 2026')
  c.linkURL('https://gymeg.com/', (44, 82, 240, 100), relative=0)
  c.showPage()

  chunks = (len(topics) + 14) // 15
  first = 2 + chunks
  for chunk in range(chunks):
    header(c, role_ar, 2 + chunk)
    c.setFillColor(INK)
    c.setFont('CairoBold', 23)
    c.drawRightString(W - 40, H - 85, ar('المحتويات'))
    c.drawString(40, H - 120, 'Contents')
    y = H - 165
    for n, t in list(enumerate(topics))[chunk * 15:(chunk + 1) * 15]:
      c.setFont('CairoBold', 11)
      c.drawRightString(W - 42, y, ar(t[0]))
      c.setFont('Cairo', 9)
      c.drawString(42, y - 17, f'{n + 1:02d}. {t[1]}')
      c.drawRightString(W - 42, y - 17, str(first + n))
      y -= 40
    c.showPage()

  for n, t in enumerate(topics):
    header(c, role_ar, first + n)
    c.bookmarkPage('t' + str(n))
    c.addOutlineEntry(t[1], 't' + str(n), 0)
    c.setFillColor(ACCENT)
    c.setFont('CairoBold', 11)
    c.drawString(40, H - 75, f'{n + 1:02d} / {len(topics):02d}')
    c.setFillColor(INK)
    c.setFont('CairoBold', 19)
    c.drawRightString(W - 42, H - 106, ar(t[0]))
    c.setFont('CairoBold', 15)
    c.drawString(42, H - 140, t[1])
    y = H - 180
    for i, pair in enumerate(t[2]):
      c.setFillColor(HexColor('#f1edfb'))
      c.roundRect(37, y - 4, 20, 20, 5, fill=1, stroke=0)
      c.setFillColor(ACCENT)
      c.setFont('CairoBold', 10)
      c.drawCentredString(47, y + 2, str(i + 1))
      y = paragraph(c, pair[0], y, True)
      y -= 5
      y = paragraph(c, pair[1], y, False, 10.2, 18)
      y -= 20
    c.showPage()

  c.save()
  return {'file': name, 'pages': 1 + chunks + len(topics), 'topics': len(topics), 'url': download_url}

TOKENS = {
  '{{WINDOWS}}': WINDOWS_VERSION,
  '{{MANAGER}}': MANAGER_VERSION,
  '{{MEMBERS}}': MEMBERS_VERSION,
  '{{SUPPORT}}': SUPPORT_VERSION,
  '{{WINDOWS_INSTALLER}}': WINDOWS_INSTALLER,
  '{{SUPPORT_APK}}': f'GymEG-Support-Android-{SUPPORT_VERSION}.apk',
}

def fill(text):
  """Versions come from the release the site serves, never from the prose."""
  for token, value in TOKENS.items():
    text = text.replace(token, value)
  return text

def read_topics(name):
  """The guide text with its {{VERSION}} tokens still in place.

  The tokens are filled for the PDFs (fill_tokens below) and left alone for
  app/lib/guides-data.json, where the site fills them at render from the release records. A number
  written into the JSON would be a copy that goes stale the next time a release ships, which is
  exactly how the guides came to quote an older build than the download card.
  """
  topics = []
  for line in (SRC / name).read_text(encoding='utf-8').splitlines():
    line = re.sub(r'<!--.*?-->', '', line)
    if line.startswith('## '):
      a, e = line[3:].split('|', 1)
      topics.append([a, e, []])
    elif line.strip():
      a, e = line.split('|', 1)
      topics[-1][2].append([a, e])
  return topics


def fill_topics(topics):
  return [[fill(a), fill(e), [[fill(pa), fill(pe)] for pa, pe in pairs]] for a, e, pairs in topics]

content = [
  dict(file='GymEG_Club_Manager_AR_EN.pdf', ar='مدير ومالك النادي', en='Club Manager (Android {{MANAGER}})',
       audience='دليل التشغيل والإعداد والباقات والحضور ومدة البقاء والإشعارات والنسخ الاحتياطي.',
       topics=read_topics('manager.txt'), url='https://gymeg.com/management-install', qr='public/downloads/gymeg-management-qr.png'),
  dict(file='GymEG_Members_Mobile_AR_EN.pdf', ar='أعضاء النادي', en='Members App (Android {{MEMBERS}})',
       audience='دليل تطبيق الأعضاء: تسجيل الدخول، كارت الحضور، مدة البقاء، البرامج، والتنبيهات.',
       topics=read_topics('members.txt'), url='https://gymeg.com/member-install', qr='public/downloads/gymeg-member-qr.png'),
  dict(file='GymEG_Support_Mobile_AR_EN.pdf', ar='تطبيق الدعم الفني', en='Support App (Android {{SUPPORT}})',
       audience='دليل تطبيق الدعم الفني: جلسات الدعم المؤقتة، طلبات الدعم الخاصة، وإشعارات الدعم.',
       topics=read_topics('support.txt'), url='https://gymeg.com/support-install', qr='public/downloads/support-mobile-qr.png'),
  dict(file='GymEG_Windows_Desktop_AR_EN.pdf', ar='تطبيق Windows لسطح المكتب', en='Windows Desktop ({{WINDOWS}})',
       audience='دليل تشغيل {{WINDOWS_INSTALLER}}، تسجيل الدخول، اسم النافذة، وحالة التوقيع.',
       topics=read_topics('windows.txt'), url='https://gymeg.com/downloads/windows', qr='public/downloads/gymeg-windows-qr.png'),
  dict(file='GymEG_Platform_Owner_AR_EN.pdf', ar='صاحب التطبيق والمنصة', en='Platform Owner',
       audience='دليل داخلي لإدارة التراخيص والتفعيل وطلبات الدعم وتسليم العملاء.',
       topics=read_topics('owner.txt'), url='https://gymeg.com/platform', qr='public/downloads/support-mobile-qr.png'),
  dict(file='GymEG_Employees_AR_EN.pdf', ar='الموظفون ومستخدمو النظام', en='Employees',
       audience='دليل فريق العمل، يفرق بين الاستقبال والأدمن المخول ويشرح المهام اليومية.',
       topics=read_topics('employees.txt'), url='https://gymeg.com/management-install', qr='public/downloads/gymeg-management-qr.png'),
]

def filled(d):
  return dict(d, ar=fill(d['ar']), en=fill(d['en']), audience=fill(d['audience']), topics=fill_topics(d['topics']))

result = [manual(d['file'], d['ar'], d['en'], d['topics'], d['audience'], d['url'], d['qr']) for d in map(filled, content)]
(ROOT/'app'/'lib'/'guides-data.json').write_text(json.dumps([dict(file=d['file'],ar=d['ar'],en=d['en'],audience=d['audience'],topics=d['topics']) for d in content],ensure_ascii=False),encoding='utf-8')
(PDF / 'manuals-manifest.json').write_text(json.dumps({'versionLine': VERSION_LINE, 'manuals': result}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
# The fingerprint is what makes a stale manual visible: the manifest line can be edited by hand
# (1.1.37 shipped manuals that still said 1.1.36 and named the 1.1.36 installer), but the hashes
# below can only come from the run that wrote these PDFs.
fingerprint = {'versionLine': VERSION_LINE, 'files': {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(PDF.glob('*.pdf'))}}
(PDF / 'manuals-fingerprint.json').write_text(json.dumps(fingerprint, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(result, ensure_ascii=False, indent=2))
