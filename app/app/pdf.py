#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مولّد PDF عربي مصمم لميسرة.
يقرأ مواصفات JSON من ملف أو stdin ويكتب PDF.

الاستخدام:
  python3 pdf.py spec.json out.pdf
  python3 pdf.py --demo /tmp/demo.pdf
"""
import json
import os
import sys
import tempfile
import urllib.request

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT, TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, Image, KeepTogether,
                                PageTemplate, Paragraph, Spacer, Table, TableStyle)

import glob

FONT_DIR = os.environ.get('PDF_FONT_DIR') or ''


def find_font(names):
    dirs = [FONT_DIR, '/srv/app/fonts', '/usr/share/fonts/truetype/noto',
            '/usr/share/fonts/truetype/dejavu']
    for d in dirs:
        if not d:
            continue
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return p
    for n in names:
        hits = sorted(glob.glob('/usr/share/fonts/**/' + n, recursive=True))
        if hits:
            return hits[0]
    return ''


AR_REG = find_font(['NotoSansArabic-Regular.ttf', 'NotoNaskhArabic-Regular.ttf', 'NotoSansArabicUI-Regular.ttf'])
AR_BOLD = find_font(['NotoSansArabic-Bold.ttf', 'NotoNaskhArabic-Bold.ttf', 'NotoSansArabicUI-Bold.ttf'])
DJ_REG = find_font(['DejaVuSans.ttf', 'NotoSans-Regular.ttf', 'LiberationSans-Regular.ttf'])
FONT_FILES = {'AR': AR_REG, 'AR-B': AR_BOLD or AR_REG}

NAVY = colors.HexColor('#152238')
ACCENT = colors.HexColor('#2b6cf6')
GOLD = colors.HexColor('#c9a227')
INK = colors.HexColor('#1d2433')
MUTED = colors.HexColor('#6b7484')
ROW_ALT = colors.HexColor('#f2f5fb')
LINE = colors.HexColor('#dde3ee')

_pdfmetrics_done = False


def register_fonts():
    global _pdfmetrics_done
    if _pdfmetrics_done:
        return
    for name, path in FONT_FILES.items():
        if path and os.path.exists(path):
            pdfmetrics.registerFont(TTFont(name, path))
        else:
            raise RuntimeError('font missing for ' + name + ' (AR=' + str(AR_REG) + ')')
    try:
        pdfmetrics.registerFontFamily('AR', normal='AR', bold='AR-B', italic='AR', boldItalic='AR-B')
    except Exception:
        pass
    if DJ_REG and os.path.exists(DJ_REG):
        pdfmetrics.registerFont(TTFont('DJ', DJ_REG))
    else:
        pdfmetrics.registerFont(TTFont('DJ', AR_REG))
    _pdfmetrics_done = True


def ar(text):
    """تشكيل الحروف العربية + ترتيب bidi للسطر."""
    s = '' if text is None else str(text)
    if not s.strip():
        return ''
    out = get_display(arabic_reshaper.reshape(s))
    # بعض الحروف الزخرفية (أقواس) مش موجودة في خط عربي عادي - نرجّعها أقواس عادية
    return out.replace('\ufd3e', '(').replace('\ufd3f', ')').replace('\u2022', '-')


AR_SAFE = set(' \n\t.,-0123456789\u060c\u061b\u061f\u066b\u066c')


def _ar_safe(ch):
    o = ord(ch)
    if ch in AR_SAFE:
        return True
    if 0x0600 <= o <= 0x06FF or 0x0750 <= o <= 0x077F or 0xFB50 <= o <= 0xFDFF or 0xFE70 <= o <= 0xFEFF:
        return True
    return False


def mix(html):
    """يخلّي الحروف اللي مش في الخط العربي (لاتيني/رموز) تتكتب بخط DejaVu."""
    if not html:
        return ''
    out, buf, cur = [], '', None
    for ch in html:
        want = 'AR' if _ar_safe(ch) else 'DJ'
        if want != cur:
            if buf:
                out.append(buf if cur == 'AR' else '<font name="DJ">' + buf + '</font>')
            buf, cur = '', want
        buf += ch
    if buf:
        out.append(buf if cur == 'AR' else '<font name="DJ">' + buf + '</font>')
    return ''.join(out)


def esc(text):
    return (str(text or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'))


def p(text, style):
    return Paragraph(esc(ar(text)).replace('\n', '<br/>'), style)


def rtl_lines(text, style, max_w):
    """تقسيم السطر يدويًا حسب العرض ثم تشكيل كل سطر لوحده (bidi لكل سطر)."""
    words = str(text or '').split()
    lines, cur = [], ''
    for w in words:
        trial = (cur + ' ' + w).strip()
        if not cur or pdfmetrics.stringWidth(ar(trial), style.fontName, style.fontSize) <= max_w - 2:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def paras(text, style, max_w):
    out = []
    for l in rtl_lines(text, style, max_w):
        bullet = l.startswith('•')
        body = l.lstrip('• ').strip() if bullet else l
        html = mix(esc(ar(body)))
        if bullet:
            html = html + ' <font name="DJ">&#9679;</font>'
        out.append(Paragraph(html, style))
    return out


def build(spec, out_path):
    register_fonts()
    page_w, page_h = A4
    margin = 18 * mm
    header_h = 34 * mm

    title = spec.get('title') or 'مستند'
    subtitle = spec.get('subtitle') or ''
    meta = spec.get('meta') or ''
    brand = spec.get('brand') or 'ميسرة: المساعد الشخصي لمحمد'

    st_title = ParagraphStyle('t', fontName='AR-B', fontSize=24, leading=32, textColor=colors.white, alignment=TA_RIGHT)
    st_sub = ParagraphStyle('s', fontName='AR', fontSize=12, leading=18, textColor=colors.HexColor('#c8d3ea'), alignment=TA_RIGHT)
    st_meta = ParagraphStyle('m', fontName='AR', fontSize=9, leading=14, textColor=colors.HexColor('#9fb0d0'), alignment=TA_RIGHT)
    st_h = ParagraphStyle('h', fontName='AR-B', fontSize=15, leading=22, textColor=NAVY, alignment=TA_RIGHT, spaceBefore=2, spaceAfter=2)
    st_body = ParagraphStyle('b', fontName='AR', fontSize=11.5, leading=20, textColor=INK, alignment=TA_RIGHT, spaceAfter=4)
    st_bullet = ParagraphStyle('bu', parent=st_body, rightIndent=2, spaceAfter=2)
    st_cap = ParagraphStyle('c', fontName='AR', fontSize=9, leading=13, textColor=MUTED, alignment=TA_CENTER)
    st_cell = ParagraphStyle('ce', fontName='AR', fontSize=10.5, leading=16, textColor=INK, alignment=TA_RIGHT)
    st_cell_h = ParagraphStyle('ceh', fontName='AR-B', fontSize=10.5, leading=16, textColor=colors.white, alignment=TA_RIGHT)

    story = []
    text_w = page_w - 2 * margin

    def header_footer(canv, doc):
        canv.saveState()
        canv.setFillColor(NAVY)
        canv.rect(0, page_h - header_h, page_w, header_h, stroke=0, fill=1)
        canv.setFillColor(ACCENT)
        canv.rect(0, page_h - header_h - 3, page_w, 3, stroke=0, fill=1)
        canv.setFillColor(GOLD)
        canv.rect(page_w - margin - 26 * mm, page_h - header_h + 6 * mm, 26 * mm, 2.2, stroke=0, fill=1)
        canv.setFont('AR-B', 17)
        canv.setFillColor(colors.white)
        canv.drawRightString(page_w - margin, page_h - 15 * mm, ar(title)[:70])
        if subtitle:
            canv.setFont('AR', 9.5)
            canv.setFillColor(colors.HexColor('#c8d3ea'))
            canv.drawRightString(page_w - margin, page_h - 21.5 * mm, ar(subtitle)[:90])
        if meta:
            canv.setFont('AR', 8.5)
            canv.setFillColor(colors.HexColor('#9fb0d0'))
            canv.drawString(margin, page_h - 21.5 * mm, ar(meta)[:80])
        canv.setFillColor(MUTED)
        canv.setFont('AR', 8)
        canv.drawString(margin, 10 * mm, ar(brand)[:60])
        canv.drawRightString(page_w - margin, 10 * mm, ar('صفحة %d' % doc.page))
        canv.setStrokeColor(LINE)
        canv.setLineWidth(0.6)
        canv.line(margin, 14 * mm, page_w - margin, 14 * mm)
        canv.restoreState()

    frame = Frame(margin, 18 * mm, page_w - 2 * margin, page_h - header_h - 26 * mm, id='f', showBoundary=0,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc = BaseDocTemplate(out_path, pagesize=A4, leftMargin=margin, rightMargin=margin,
                          topMargin=header_h + 6 * mm, bottomMargin=18 * mm,
                          title=title, author='ميسرة')
    doc.addPageTemplates([PageTemplate(id='main', frames=[frame], onPage=header_footer)])

    for sec in spec.get('sections') or []:
        if sec.get('h'):
            head = Table([[p(sec['h'], st_h)]], colWidths=[page_w - 2 * margin])
            head.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#eef3ff')),
                ('LINEBEFORE', (0, 0), (0, -1), 3, ACCENT),
                ('LEFTPADDING', (0, 0), (-1, -1), 8),
                ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ('TOPPADDING', (0, 0), (-1, -1), 5),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ]))
            story.append(Spacer(1, 5 * mm))
            story.append(KeepTogether([head, Spacer(1, 2.5 * mm)]))
        for para in sec.get('p') or []:
            story.extend(paras(para, st_body, text_w))
            story.append(Spacer(1, 1.6 * mm))
        for b in sec.get('bullets') or []:
            story.extend(paras('•  ' + b, st_bullet, text_w - 3 * mm))

    tbl = spec.get('table')
    if tbl and tbl.get('rows'):
        cols = tbl.get('cols') or []
        width = page_w - 2 * margin
        ncols0 = max(1, len(cols) or max(len(r) for r in tbl['rows']))
        cell_w = width / ncols0 - 16
        head_row = [paras(c, st_cell_h, cell_w) for c in cols]
        data = [head_row] + [[paras(c, st_cell, cell_w) for c in r] for r in tbl['rows']]
        ncols = max(len(r) for r in data)
        data = [r + [[p('', st_cell)]] * (ncols - len(r)) for r in data]
        cw = [width / ncols] * ncols
        t = Table(data, colWidths=cw, repeatRows=1)
        style = [
            ('BACKGROUND', (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.4, LINE),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('LEFTPADDING', (0, 0), (-1, -1), 7),
            ('RIGHTPADDING', (0, 0), (-1, -1), 7),
            ('TOPPADDING', (0, 0), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ]
        for i in range(1, len(data)):
            if i % 2 == 0:
                style.append(('BACKGROUND', (0, i), (-1, i), ROW_ALT))
        t.setStyle(TableStyle(style))
        story.append(Spacer(1, 6 * mm))
        if tbl.get('caption'):
            story.extend(paras(tbl['caption'], st_h, text_w))
            story.append(Spacer(1, 2 * mm))
        story.append(t)

    img = spec.get('image')
    if img:
        src = img.get('path') or img.get('url')
        local = src
        if img.get('url') and not os.path.exists(src):
            fd, local = tempfile.mkstemp(suffix='.img')
            os.close(fd)
            req = urllib.request.Request(src, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=25) as r, open(local, 'wb') as f:
                f.write(r.read())
        if local and os.path.exists(local):
            max_w = page_w - 2 * margin - 6 * mm
            im = Image(local)
            ratio = max_w / float(im.imageWidth)
            if ratio < 1:
                im.drawWidth = max_w
                im.drawHeight = im.imageHeight * ratio
            max_h = 70 * mm
            if im.drawHeight > max_h:
                im.drawHeight = max_h
                im.drawWidth = im.imageWidth * (max_h / float(im.imageHeight))
            im.hAlign = 'CENTER'
            box = Table([[im]], colWidths=[page_w - 2 * margin])
            box.setStyle(TableStyle([
                ('BOX', (0, 0), (-1, -1), 0.8, LINE),
                ('BACKGROUND', (0, 0), (-1, -1), colors.white),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(Spacer(1, 6 * mm))
            story.append(box)
            if img.get('caption'):
                story.append(Spacer(1, 2 * mm))
                story.append(p(img['caption'], st_cap))

    if spec.get('note'):
        story.append(Spacer(1, 6 * mm))
        note = Table([[paras(spec['note'], st_cap, text_w - 12)]], colWidths=[page_w - 2 * margin])
        note.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#fff8e6')),
            ('BOX', (0, 0), (-1, -1), 0.6, GOLD),
            ('TOPPADDING', (0, 0), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ]))
        story.append(note)

    doc.build(story)
    return out_path


DEMO = {
    'title': 'خطة الأسبوع الدراسي',
    'subtitle': 'ملخص منظم لمهام الأسبوع مع مواعيد المراجعة',
    'meta': '10 ديسمبر 2026',
    'sections': [
        {'h': 'نظرة عامة',
         'p': ['الأسبوع ده فيه ثلاث مواد أساسية ومشروع واحد، والوقت المتاح حوالي 22 ساعة. الخطة دي بتوزّع الوقت على أيام الأسبوع بحيث يفضل يوم راحة كامل قبل الامتحان.',
               'الأولوية للفهم العميق للموضوعات اللي اتأجلت من الأسبوع اللي فات، وبعدها حل نماذج الامتحانات القديمة.'],
         'bullets': ['مراجعة الفصل الثالث والرابع في الرياضيات',
                     'كتابة مقدمة مشروع التخرج (صفحة إلى صفحتين)',
                     'حل 30 سؤال في مادة الشبكات']},
        {'h': 'توزيع الوقت',
         'p': ['الجدول التالي بيوضح عدد الساعات المخصصة لكل مادة على مدار الأسبوع، ومجموع الساعات 22 ساعة.']},
    ],
    'table': {'caption': 'الجدول الزمني المقترح',
              'cols': ['المادة', 'الساعات', 'الأيام', 'الأولوية'],
              'rows': [['الرياضيات', '8', 'السبت والاثنين', 'عالية'],
                       ['الشبكات', '6', 'الأحد والثلاثاء', 'عالية'],
                       ['مشروع التخرج', '5', 'الأربعاء', 'متوسطة'],
                       ['لغة إنجليزية', '3', 'الخميس', 'منخفضة']]},
    'image': {'url': 'https://image.pollinations.ai/prompt/desk%20with%20books%20and%20laptop%20warm%20light?width=900&height=400&nologo=true',
              'caption': 'صورة توضيحية: مكتب الدراسة'},
    'note': 'ملاحظة: الخطة قابلة للتعديل، لو حصل أي ظرف طارئ بنعيد التوزيع من غير ما نضغط على يوم الراحة.',
}


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == '--demo':
        out = sys.argv[2] if len(sys.argv) > 2 else '/tmp/demo.pdf'
        build(DEMO, out)
        print(json.dumps({'ok': True, 'path': out, 'bytes': os.path.getsize(out)}))
        sys.exit(0)
    if len(sys.argv) < 3:
        print(json.dumps({'ok': False, 'error': 'usage: pdf.py spec.json out.pdf'}))
        sys.exit(2)
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        spec = json.load(f)
    build(spec, sys.argv[2])
    print(json.dumps({'ok': True, 'path': sys.argv[2], 'bytes': os.path.getsize(sys.argv[2])}))
