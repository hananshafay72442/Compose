"""Bounded file-type checks shared by chat and the resource library.

These checks detect mismatched formats; they are not malware scanning.
"""
from codecs import getincrementaldecoder
from zipfile import ZipFile, BadZipFile

MAX_BYTES = 10 * 1024 * 1024
CODE_FILE_EXTENSIONS = frozenset(
    "c cc cpp cxx h hh hpp hxx py js mjs cjs jsx ts tsx java cs go rs rb swift kt kts sql asm s inc sh css html htm json xml yaml yml".split()
)


class UploadTooLarge(ValueError):
    pass


def decode_upload_text(data, *, final=True):
    encoding = 'utf-16' if data.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
    try:
        return getincrementaldecoder(encoding)().decode(data, final=final)
    except UnicodeError:
        return data.decode('cp1252')


def validate_upload(stream, extension):
    try:
        stream.seek(0, 2)
        size = stream.tell()
        stream.seek(0)
        if size > MAX_BYTES:
            raise UploadTooLarge('Files must be 10 MB or smaller.')
        if not size:
            raise ValueError('The file is empty.')
        header = stream.read(512)
        valid = True
        if extension == 'pdf':
            valid = header.startswith(b'%PDF')
        elif extension == 'png':
            valid = header.startswith(b'\x89PNG\r\n\x1a\n') and header[12:16] == b'IHDR'
        elif extension in ('jpg', 'jpeg'):
            valid = header.startswith(b'\xff\xd8\xff')
        elif extension in ('doc', 'xls', 'ppt'):
            valid = header.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1')
        elif extension in ('docx', 'xlsx', 'pptx'):
            stream.seek(0)
            with ZipFile(stream) as archive:
                entries = archive.infolist()
                names = {entry.filename for entry in entries}
                required = {'docx': 'word/document.xml', 'xlsx': 'xl/workbook.xml', 'pptx': 'ppt/presentation.xml'}[extension]
                valid = '[Content_Types].xml' in names and required in names
                valid = valid and len(entries) <= 2000 and sum(e.file_size for e in entries) <= 100*1024*1024
                valid = valid and not any(e.flag_bits & 1 or e.filename.lower().endswith('vbaproject.bin') for e in entries)
        elif extension in ('txt', 'csv') or extension in CODE_FILE_EXTENSIONS:
            stream.seek(0)
            data = stream.read(MAX_BYTES+1)
            text = decode_upload_text(data)
            valid = not any(ord(c) < 32 and c not in '\t\r\n\f' for c in text)
        else:
            valid = False
        if not valid:
            raise ValueError('The file contents do not match the selected file type.')
    except (BadZipFile, UnicodeError, OSError) as error:
        raise ValueError('The file is damaged or does not match its file type.') from error
    finally:
        stream.seek(0)
