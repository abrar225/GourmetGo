from rest_framework import status
from rest_framework.exceptions import ErrorDetail
from rest_framework.views import exception_handler as drf_exception_handler


def _normalize_details(value):
    if isinstance(value, ErrorDetail):
        return str(value)
    if isinstance(value, list):
        return [_normalize_details(item) for item in value]
    if isinstance(value, dict):
        return {key: _normalize_details(item) for key, item in value.items()}
    return value


def api_exception_handler(exc, context):
    response = drf_exception_handler(exc, context)
    if response is None:
        return response

    request = context.get("request")
    request_id = getattr(request, "request_id", "")
    details = _normalize_details(response.data)
    message = "Request failed."
    if isinstance(details, dict):
        if "detail" in details and isinstance(details["detail"], str):
            message = details["detail"]
        else:
            first_value = next(iter(details.values()), "")
            if isinstance(first_value, list) and first_value:
                message = str(first_value[0])
            elif isinstance(first_value, str):
                message = first_value
    elif isinstance(details, list) and details:
        message = str(details[0])

    response.data = {
        "error": {
            "code": f"http_{response.status_code}",
            "message": message,
            "details": details,
            "request_id": request_id,
        }
    }
    return response
