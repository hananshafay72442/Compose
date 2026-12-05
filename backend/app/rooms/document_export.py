"""Export a saved shared document without exposing its collaboration state."""
from io import BytesIO
from urllib.parse import urlsplit

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Cm, Pt, RGBColor


def xml_text(value):
    return ''.join(c for c in str(value or '') if c in '\t\n\r' or
                   0x20 <= ord(c) <= 0xD7FF or 0xE000 <= ord(c) <= 0xFFFD or 0x10000 <= ord(c) <= 0x10FFFF)


def hyperlink(paragraph, value):
    try:
        url = urlsplit(value)
        valid = url.scheme in ('https', 'http') and bool(url.hostname) and not any(ord(c) < 32 for c in value)
    except ValueError:
        valid = False
    if not valid:
        paragraph.add_run(xml_text(value))
        return
    link = OxmlElement('w:hyperlink')
    link.set(qn('r:id'), paragraph.part.relate_to(value, RT.HYPERLINK, is_external=True))
    run, properties, text = OxmlElement('w:r'), OxmlElement('w:rPr'), OxmlElement('w:t')
    color, underline = OxmlElement('w:color'), OxmlElement('w:u')
    color.set(qn('w:val'), '4059A8')
    underline.set(qn('w:val'), 'single')
    properties.extend([color, underline])
    text.text = xml_text(value)
    run.extend([properties, text])
    link.append(run)
    paragraph._p.append(link)


HIGHLIGHT_COLORS = {'#ffff00': WD_COLOR_INDEX.YELLOW, '#00ff00': WD_COLOR_INDEX.BRIGHT_GREEN,
                    '#00ffff': WD_COLOR_INDEX.TURQUOISE, '#ff00ff': WD_COLOR_INDEX.PINK,
                    '#ff0000': WD_COLOR_INDEX.RED, '#c0c0c0': WD_COLOR_INDEX.GRAY_25}


def formatted_paragraph(paragraph, block, runs):
    paragraph.alignment = {'left': WD_ALIGN_PARAGRAPH.LEFT, 'center': WD_ALIGN_PARAGRAPH.CENTER,
                           'right': WD_ALIGN_PARAGRAPH.RIGHT, 'justify': WD_ALIGN_PARAGRAPH.JUSTIFY}.get(block.get('align','left'), WD_ALIGN_PARAGRAPH.LEFT)
    for part in runs:
        run = paragraph.add_run(xml_text(part['text']))
        for mark in ('bold','italic','underline'):
            if part.get(mark) is True: setattr(run, mark, True)
        size=part.get('fontSize')
        if type(size) is int and 8 <= size <= 72: run.font.size=Pt(size)
        color=part.get('color')
        if isinstance(color,str) and len(color)==7 and color.startswith('#'):
            try: run.font.color.rgb=RGBColor.from_string(color[1:].upper())
            except ValueError: pass
        highlight=part.get('highlight')
        if isinstance(highlight,str) and highlight in HIGHLIGHT_COLORS:
            run.font.highlight_color=HIGHLIGHT_COLORS[highlight]
            if not color: run.font.color.rgb=RGBColor.from_string('20242E')
    return paragraph

def formatted_lines(runs):
    lines=[[]]
    for run in runs:
        for i, part in enumerate(run['text'].split('\n')):
            if i: lines.append([])
            if part: lines[-1].append({**run,'text':part})
    return lines

def table_rows(value):
    """Read structured Compose tables and older pipe-delimited documents."""
    try:
        import json
        payload = json.loads(value)
        if (isinstance(payload, dict) and payload.get('type') == 'compose-table'
                and payload.get('version') == 1 and isinstance(payload.get('rows'), list)):
            source_rows = payload['rows']
            width = max(1, max((len(row) for row in source_rows if isinstance(row, list)), default=1))
            return [[xml_text(row[index]) if isinstance(row, list) and index < len(row) else ''
                     for index in range(width)] for row in source_rows]
    except (TypeError, ValueError):
        pass

    # Backwards-compatible parser for older pipe-delimited documents.
    rows = []
    for line in str(value or '').replace(r'\n', '\n').splitlines():
        cells, cell, escaped = [], [], False
        for char in line:
            if escaped:
                cell.append(char)
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == '|':
                cells.append(''.join(cell))
                cell = []
            else:
                cell.append(char)
        if escaped:
            cell.append('\\')
        cells.append(''.join(cell))
        cells = [(value[1:] if index > 0 and value.startswith(' ') else value)
                 for index, value in enumerate(cells)]
        cells = [(value[:-1] if index < len(cells) - 1 and value.endswith(' ') else value)
                 for index, value in enumerate(cells)]
        rows.append(cells)
    width = max(1, max((len(row) for row in rows), default=1))
    return [row + [''] * (width - len(row)) for row in rows]


def word_document(saved, author='Compose'):
    document = Document()
    section = document.sections[0]
    section.page_width, section.page_height = Cm(21), Cm(29.7)
    section.top_margin = section.bottom_margin = Cm(2.2)
    section.left_margin = section.right_margin = Cm(2.3)
    normal = document.styles['Normal']
    normal.font.name, normal.font.size = 'Arial', Pt(11)
    normal.paragraph_format.space_after = Pt(8)
    normal.paragraph_format.line_spacing = 1.2
    for name, size in [('Title', 24), ('Heading 1', 17), ('Heading 2', 14)]:
        style = document.styles[name]
        style.font.name, style.font.size = 'Arial', Pt(size)
        style.font.color.rgb = RGBColor.from_string('20242E')
    document.core_properties.title = xml_text(saved.title)
    document.core_properties.subject = xml_text(saved.topic)
    document.core_properties.author = xml_text(author)
    document.core_properties.modified = saved.updated_at
    document.add_heading(xml_text(saved.title), 0)
    if saved.topic:
        document.add_paragraph(xml_text(saved.topic), 'Subtitle')
    for block in saved.blocks:
        kind, value = block.get('kind'), xml_text(block.get('text'))
        runs = block.get('runs') or [{'text':value}]
        if kind == 'heading':
            formatted_paragraph(document.add_heading('', 1), block, runs)
        elif kind == 'list':
            for line in formatted_lines(runs):
                if ''.join(run['text'] for run in line).strip():
                    formatted_paragraph(document.add_paragraph(style='List Bullet'), block, line)
        elif kind == 'table':
            rows = table_rows(value)
            columns = max(map(len, rows), default=1)
            # Keep unusually large pasted tables readable without expanding thousands of cells.
            if columns > 20 or len(rows) > 300:
                document.add_paragraph(value)
                continue
            table = document.add_table(rows=0, cols=columns)
            table.style = 'Table Grid'
            for index, row in enumerate(rows):
                cells = table.add_row().cells
                for column, cell in enumerate(cells):
                    cell.text = row[column] if column < len(row) else ''
                    if index == 0:
                        for run in cell.paragraphs[0].runs:
                            run.bold = True
            document.add_paragraph()
        elif kind == 'link':
            hyperlink(document.add_paragraph(), value.strip())
        else:
            formatted_paragraph(document.add_paragraph(), block, runs)
    page = section.footer.paragraphs[0]
    page.alignment = 2
    field = OxmlElement('w:fldSimple')
    field.set(qn('w:instr'), 'PAGE')
    page._p.append(field)
    output = BytesIO()
    document.save(output)
    output.seek(0)
    return output
