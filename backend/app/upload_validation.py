"""Bounded file-type checks shared by chat and the resource library.

These checks detect mismatched formats; they are not malware scanning.
"""
from codecs import getincrementaldecoder
import re
from zipfile import ZipFile, BadZipFile

MAX_FILE_MB = 25
MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024
MAX_UPLOAD_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024  # multipart boundaries, caption and metadata
UPLOAD_SIZE_ERROR = f'Files must be {MAX_FILE_MB} MB or smaller.'
_CONTROL_CHAR = re.compile(r'[\x00-\x08\x0b\x0e-\x1f]')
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


def valid_text(stream, header):
    # Validate incrementally so a large text file doesn't require a second full copy.
    encoding = 'utf-16' if header.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
    for codec in (encoding, 'cp1252'):
        stream.seek(0)
        decoder = getincrementaldecoder(codec)()
        try:
            while block := stream.read(64 * 1024):
                if _CONTROL_CHAR.search(decoder.decode(block)):
                    return False
            return not _CONTROL_CHAR.search(decoder.decode(b'', final=True))
        except UnicodeError:
            if codec == 'cp1252':
                raise


def validate_upload(stream, extension):
    try:
        stream.seek(0, 2)
        size = stream.tell()
        stream.seek(0)
        if size > MAX_FILE_BYTES:
            raise UploadTooLarge(UPLOAD_SIZE_ERROR)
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
            valid = valid_text(stream, header)
        else:
            valid = False
        if not valid:
            raise ValueError('The file contents do not match the selected file type.')
        return size
    except (BadZipFile, UnicodeError, OSError) as error:
        raise ValueError('The file is damaged or does not match its file type.') from error
    finally:
        stream.seek(0)
