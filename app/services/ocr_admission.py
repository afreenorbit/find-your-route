"""Bound the number of uploads waiting for the single OCR reader."""

from contextlib import asynccontextmanager
from time import perf_counter

from anyio import Semaphore, WouldBlock, fail_after


class OcrBusy(Exception):
    def __init__(self, reason: str, wait_seconds: float):
        super().__init__(reason)
        self.reason = reason
        self.wait_seconds = wait_seconds


class OcrAdmission:
    def __init__(self, max_waiting: int, wait_seconds: float):
        if max_waiting < 0 or wait_seconds <= 0:
            raise ValueError("OCR queue size must be nonnegative and its deadline positive.")
        self.max_waiting = max_waiting
        self.wait_seconds = wait_seconds
        self.waiting = 0
        self.reader = Semaphore(1, max_value=1, fast_acquire=True)

    @asynccontextmanager
    async def slot(self):
        started = perf_counter()
        try:
            self.reader.acquire_nowait()
        except WouldBlock:
            if self.waiting >= self.max_waiting:
                raise OcrBusy("queue_full", perf_counter() - started) from None
            self.waiting += 1
            try:
                with fail_after(self.wait_seconds):
                    await self.reader.acquire()
            except TimeoutError:
                raise OcrBusy("queue_timeout", perf_counter() - started) from None
            finally:
                self.waiting -= 1

        try:
            yield perf_counter() - started
        finally:
            self.reader.release()
