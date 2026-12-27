"""Runs one command that can only touch the folders it's given.

LaTeX can read any file its process can, and other people's resumes may be on the same machine for a moment.
Landlock is a Linux feature that a normal user can switch on for its own process. It can't be switched off again.
"""

import ctypes
import os
import resource
import sys

CREATE_RULESET, ADD_RULE, RESTRICT_SELF = 444, 445, 446  # the same numbers on every processor
PR_SET_NO_NEW_PRIVS = 38
EXECUTE, READ_FILE, READ_DIR = 1 << 0, 1 << 2, 1 << 3
EVERYTHING = (1 << 13) - 1  # all the file permissions in the first Landlock version

libc = ctypes.CDLL(None, use_errno=True)


class Ruleset(ctypes.Structure):
    _fields_ = [("access_fs", ctypes.c_uint64)]


class PathRule(ctypes.Structure):
    _pack_ = 1
    _layout_ = "ms"
    _fields_ = [("allowed", ctypes.c_uint64), ("folder", ctypes.c_int32)]


def _call(number: int, *args) -> int:
    result = libc.syscall(ctypes.c_long(number), *args)
    if result < 0:
        raise OSError(ctypes.get_errno(), "This system can't confine LaTeX (Landlock is needed, Linux 5.13 or later)")
    return result


def available() -> bool:
    return libc.syscall(ctypes.c_long(CREATE_RULESET), None, ctypes.c_size_t(0), ctypes.c_uint32(1)) >= 1


def confine(writable: list[str], readable: list[str], programs: list[str]) -> None:
    ruleset = _call(CREATE_RULESET, ctypes.byref(Ruleset(EVERYTHING)), ctypes.c_size_t(8), ctypes.c_uint32(0))
    for paths, allowed in ((writable, EVERYTHING & ~EXECUTE), (readable, READ_FILE | READ_DIR), (programs, READ_FILE | EXECUTE)):
        for path in paths:
            opened = os.open(path, os.O_PATH | os.O_CLOEXEC)
            rule = PathRule(allowed, opened)
            _call(ADD_RULE, ctypes.c_int(ruleset), ctypes.c_int(1), ctypes.byref(rule), ctypes.c_uint32(0))
            os.close(opened)
    if libc.prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "prctl failed")
    _call(RESTRICT_SELF, ctypes.c_int(ruleset), ctypes.c_uint32(0))


if __name__ == "__main__":
    folder, cache, seconds, max_bytes, program, *arguments = sys.argv[1:]
    resource.setrlimit(resource.RLIMIT_CPU, (int(seconds), int(seconds)))
    resource.setrlimit(resource.RLIMIT_FSIZE, (int(max_bytes), int(max_bytes)))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    confine([folder], [cache], [program])
    os.execv(program, [program, *arguments])
