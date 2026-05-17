from io import BytesIO
from pathlib import Path
from uuid import uuid4

from django.core.files.base import ContentFile
from rest_framework import serializers

from PIL import Image, ImageOps, UnidentifiedImageError


def compressed_image_upload(uploaded_file, *, max_size=(1600, 1600), quality=86, prefix="image"):
    try:
        with Image.open(uploaded_file) as image:
            image = ImageOps.exif_transpose(image)
            image.thumbnail(max_size, Image.Resampling.LANCZOS)

            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA" if "A" in image.getbands() else "RGB")

            buffer = BytesIO()
            image.save(buffer, "WEBP", quality=quality, method=6, optimize=True)
    except (UnidentifiedImageError, OSError) as exc:
        raise serializers.ValidationError("Upload a valid image file.") from exc
    finally:
        if hasattr(uploaded_file, "seek"):
            uploaded_file.seek(0)

    stem = Path(getattr(uploaded_file, "name", prefix)).stem[:48] or prefix
    filename = f"{prefix}-{stem}-{uuid4().hex[:12]}.webp"
    return ContentFile(buffer.getvalue(), name=filename)


def absolute_file_url(request, file_field):
    if not file_field:
        return ""

    try:
        url = file_field.url
    except ValueError:
        return ""

    if request and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url
