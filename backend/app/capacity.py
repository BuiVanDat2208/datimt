"""Queue expensive jobs without consuming the worker threads needed by short requests."""

import asyncio
import re

from fastapi import Request
from fastapi.responses import JSONResponse

PHOTO = re.compile(
    r"/api/(?:ops/(?:loan|money|[a-f0-9]+/return)|attendance/capture|docs/[^/]+/(?:scan|orientation|detect/[0-9]+))/?"
)
PASSWORD = re.compile(r"/api/(?:login|setup|password|people(?:/[^/]+)?)/?")


class Capacity:
    def __init__(self):
        self.report = asyncio.Semaphore(1)
        self.photo = asyncio.Semaphore(2)
        self.stamp = asyncio.Semaphore(2)
        self.password = asyncio.Semaphore(3)

    def queue(self, req: Request):
        if req.url.path.startswith("/api/project-reports/") or (
            req.method == "POST" and req.url.path.endswith("/reports")
        ):
            return self.report
        if (
            req.method == "GET"
            and re.fullmatch(r"/api/attendance/[^/]+/photo/?", req.url.path)
            and "stamp" in req.query_params
        ):
            return self.stamp
        if req.method not in ("POST", "PATCH"):
            return None
        if PHOTO.fullmatch(req.url.path):
            return self.photo
        if PASSWORD.fullmatch(req.url.path):
            return self.password
        return None

    async def dispatch(self, req, handler):
        queue = self.queue(req)
        if queue is None:
            return await handler(req)
        try:
            await asyncio.wait_for(queue.acquire(), timeout=45)
        except asyncio.TimeoutError:
            return JSONResponse(
                {
                    "detail": "Hệ thống đang bận. Yêu cầu chưa được xử lý, vui lòng thử lại."
                },
                503,
                headers={"Retry-After": "5"},
            )
        try:
            return await handler(req)
        finally:
            queue.release()
