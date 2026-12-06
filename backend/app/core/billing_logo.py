from base64 import b64decode
from binascii import Error
from io import BytesIO

from PIL import Image

MAX_LOGO_BYTES = 1024 * 1024
LOGO_FORMATS = {"data:image/png;base64": "PNG", "data:image/jpeg;base64": "JPEG"}


def decode_billing_logo(value: object) -> BytesIO | None:
    if not isinstance(value, str) or len(value) > ((MAX_LOGO_BYTES + 2) // 3) * 4 + 32:
        return None
    prefix, separator, encoded = value.partition(",")
    if not separator or prefix not in LOGO_FORMATS:
        return None
    try:
        data = b64decode(encoded, validate=True)
        if len(data) > MAX_LOGO_BYTES:
            return None
        stream = BytesIO(data)
        with Image.open(stream) as image:
            if image.format != LOGO_FORMATS[prefix] or max(image.size) > 2048:
                return None
            image.load()
        return BytesIO(data)
    except (Error, OSError, ValueError, Image.DecompressionBombError):
        return None
