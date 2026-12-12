"""pytest plugin for `npm run t` (scripts/fast/t.mjs): write down every file each engine test file opens or lists.

Loaded with `-p pytest_trace` only when HUBRICON_TRACE names a folder. Python's audit hook sees every open,
including the source of each module imported, so the record holds the code a test ran and the data it read.
Opens during collection count for the module being collected; opens during a test count for that test's file.
A module already imported by an earlier test file opens nothing the second time, so each test module also
records every module of this repo it reaches through its names, followed transitively (`_reach`).
A node process the test starts is traced too (scripts/fast/node-trace.mjs), under the same test file.
"""

import builtins
import importlib.util
import inspect
import os
import sys

_dir = os.environ.get("HUBRICON_TRACE")
_current = [None]
_seen = set()
_out = [None]


def _note(kind, p):
    cur = _current[0]
    if cur is None or p is None:
        return
    try:
        p = os.fsdecode(p) if isinstance(p, (bytes, os.PathLike)) else p
        if not isinstance(p, str):
            return
        p = os.path.abspath(p)
    except Exception:
        return
    key = (cur, kind, p)
    if key in _seen:
        return
    _seen.add(key)
    _out[0].write(f"{kind}\t{p}\t{cur}\n")


def _owner(p):
    """A data file opened from a module of this repo: name that module, so a later test that reaches the module
    (already imported, so it opens nothing again) still counts the data the module read at import."""
    if _out[0] is None or not isinstance(p, str) or p.endswith((".py", ".pyc")):
        return
    f = sys._getframe(2)
    while f is not None:
        src = f.f_code.co_filename
        if src.startswith(_ROOT) and "/.venv/" not in src and "/tests/" not in src and src != __file__:
            key = ("owns", p, src)
            if key not in _seen:
                _seen.add(key)
                _out[0].write(f"owns\t{os.path.abspath(p)}\t{src}\n")
            return
        f = f.f_back


def _hook(event, args):
    if event == "open":
        _note("read", args[0])
        try:
            _owner(os.fsdecode(args[0]) if isinstance(args[0], (bytes, os.PathLike)) else args[0])
        except Exception:
            pass
    elif event in ("os.listdir", "os.scandir"):
        _note("list", args[0] if args and args[0] is not None else ".")


def _set(path):
    path = os.path.abspath(str(path))
    _current[0] = path
    os.environ["HUBRICON_TRACE_TEST"] = path


def pytest_configure(config):
    if not _dir:
        return
    worker = os.environ.get("PYTEST_XDIST_WORKER", "main")
    _out[0] = open(os.path.join(_dir, f"py-{worker}-{os.getpid()}.txt"), "a", buffering=1)
    sys.addaudithook(_hook)
    builtins.__import__ = _import


_real_import = builtins.__import__
_imported = set()


def _import(name, globals=None, locals=None, fromlist=(), level=0):
    """An import inside a test function of a module an earlier test already imported opens nothing, so the audit
    hook misses it: note the module (and every repo module it reaches) for the test running now."""
    m = _real_import(name, globals, locals, fromlist, level)
    test = _current[0]
    if test is None:
        return m
    try:
        full = importlib.util.resolve_name("." * level + name, (globals or {}).get("__package__")) if level else name
        targets = [sys.modules.get(full)] + [getattr(sys.modules.get(full), f, None) for f in (fromlist or ())]
        for t in targets:
            if inspect.ismodule(t) and (test, id(t)) not in _imported:
                _imported.add((test, id(t)))
                _reach(t, test)
    except Exception:
        pass
    return m


_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
_reached = set()


def _reach(mod, test):
    """Every module inside the repo that `mod` reaches through its globals, followed transitively."""
    seen, stack = set(), [mod]
    while stack:
        m = stack.pop()
        if id(m) in seen:
            continue
        seen.add(id(m))
        f = getattr(m, "__file__", None)
        if not f or not os.path.abspath(f).startswith(_ROOT) or "/.venv/" in f:
            continue
        _current[0] = test
        _note("read", f)
        for v in list(vars(m).values()):
            if inspect.ismodule(v):
                stack.append(v)
            else:
                name = getattr(v, "__module__", None)
                if isinstance(name, str) and name in sys.modules:
                    stack.append(sys.modules[name])


def pytest_itemcollected(item):
    mod = getattr(item, "module", None)
    if _dir and mod is not None and id(mod) not in _reached:
        _reached.add(id(mod))
        _reach(mod, os.path.abspath(str(item.path)))


def pytest_collectstart(collector):
    if _dir and getattr(collector, "path", None) and str(collector.path).endswith(".py"):
        _set(collector.path)


def pytest_runtest_setup(item):
    if _dir:
        _set(item.path)
