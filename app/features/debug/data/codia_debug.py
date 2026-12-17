"""Debugger für Codia (Feature „debug“): führt ein Programm mit Haltepunkten aus, Schritt für Schritt wie in VS Code.

Aufruf: codia_debug.py <programm.py> <haltepunkte als JSON>
Meldungen an Codia: Zeilen \x1e{json}\n auf stdout. Befehle von Codia: Zeilen auf stdin, die mit \x1f beginnen
(c = Fortsetzen, n = Prozedurschritt, s = Einzelschritt, r = Rücksprung, b <json> = Haltepunkte, w <json> = Überwachen,
f <n> = Frame für Variablen/Überwachen wählen). Alle anderen Zeilen sind Eingaben für input().
"""
import bdb
import json
import os
import queue
import sys
import threading
import traceback
import types

REAL_OUT = sys.stdout
PROG = os.path.abspath(sys.argv[1])
CMDS = queue.Queue()
INPUT = queue.Queue()


def send(obj):
    try:
        sys.stdout.flush()
    except Exception:
        pass
    REAL_OUT.write("\x1e" + json.dumps(obj, ensure_ascii=False, default=str) + "\n")
    REAL_OUT.flush()


def reader():
    raw = sys.__stdin__.buffer
    while True:
        b = raw.readline()
        if not b:
            CMDS.put(("c", None))
            INPUT.put(None)
            return
        t = b.decode("utf-8", "replace")
        if t.startswith("\x1f"):
            cmd, _, arg = t[1:].rstrip("\r\n").partition(" ")
            CMDS.put((cmd, arg))
        else:
            INPUT.put(t)


class Stdin:
    """stdin des Programms: Eingaben aus Codia (ohne die Befehle an den Debugger)"""
    encoding = "utf-8"

    def readline(self, size=-1):
        send({"t": "input"})
        t = INPUT.get()
        return "" if t is None else t

    def read(self, size=-1):
        return self.readline()

    def __iter__(self):
        return self

    def __next__(self):
        line = self.readline()
        if not line:
            raise StopIteration
        return line

    def isatty(self):
        return False

    def fileno(self):
        raise OSError("keine Datei")


# ---------- Werte für die Anzeige ----------
SKIP_TYPES = (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type, types.MethodType)


def short(v, n=200):
    try:
        r = repr(v)
    except Exception as e:
        r = "<" + type(e).__name__ + ">"
    return r if len(r) <= n else r[: n - 1] + "…"


def children(v):
    try:
        if isinstance(v, dict):
            return [{"n": short(k, 60), "v": short(x), "t": type(x).__name__} for k, x in list(v.items())[:100]]
        if isinstance(v, (list, tuple)):
            return [{"n": "[%d]" % i, "v": short(x), "t": type(x).__name__} for i, x in enumerate(v[:100])]
        if isinstance(v, (set, frozenset)):
            return [{"n": "·", "v": short(x), "t": type(x).__name__} for x in list(v)[:100]]
        d = getattr(v, "__dict__", None)
        if isinstance(d, dict) and not isinstance(v, SKIP_TYPES):
            return [{"n": k, "v": short(x), "t": type(x).__name__} for k, x in list(d.items())[:100]]
    except Exception:
        pass
    return None


def var(name, v):
    o = {"n": name, "v": short(v), "t": type(v).__name__}
    c = children(v)
    if c is not None:
        o["c"] = c
        try:
            o["len"] = len(v)
        except Exception:
            pass
    return o


def scope(d, is_global):
    out = []
    for k, v in d.items():
        if k.startswith("__") and k.endswith("__"):
            continue
        if is_global and isinstance(v, SKIP_TYPES):
            continue
        out.append(var(k, v))
    return out


class Debugger(bdb.Bdb):
    def __init__(self):
        super().__init__()
        self.watch = []
        self.sel = 0
        self.frames = []
        self.started = False

    def mine(self, frame):
        return os.path.abspath(frame.f_code.co_filename) == PROG

    # --- Haltepunkte ---
    def set_bps(self, lines):
        self.clear_all_breaks()
        for l in lines:
            self.set_break(PROG, int(l))

    # --- Halt: Zustand schicken und auf Befehl warten ---
    def user_line(self, frame):
        if not self.mine(frame):
            return  # in Bibliotheken nicht anhalten, beim Einzelschritt weiterlaufen
        if not self.started:
            self.started = True
            if not self.get_breaks(PROG, frame.f_lineno) and not self.go_first:
                self.set_continue()
                return
        reason = "breakpoint" if self.get_breaks(PROG, frame.f_lineno) and self.last != "step" else "step"
        self.pause(frame, reason)

    def user_return(self, frame, value):
        pass

    def stack_of(self, frame):
        st = []
        f = frame
        while f is not None:
            if self.mine(f):
                st.append(f)
            f = f.f_back
        return st

    def state(self, reason, frame, exc=None):
        st = self.frames
        sel = st[min(self.sel, len(st) - 1)] if st else frame
        loc = None if sel.f_code.co_name == "<module>" else scope(sel.f_locals, False)
        watch = []
        for w in self.watch:
            try:
                watch.append(dict(var(w, eval(w, sel.f_globals, sel.f_locals)), n=w))
            except Exception as e:
                watch.append({"n": w, "v": type(e).__name__ + ": " + str(e), "err": True})
        return {"t": "pause", "reason": reason, "line": frame.f_lineno, "func": frame.f_code.co_name, "exc": exc,
                "stack": [{"name": f.f_code.co_name if f.f_code.co_name != "<module>" else "Hauptprogramm", "line": f.f_lineno} for f in st],
                "sel": self.sel, "locals": loc, "globals": scope(sel.f_globals, True), "watch": watch}

    def pause(self, frame, reason, exc=None):
        self.frames = self.stack_of(frame)
        self.sel = 0
        send(self.state(reason, frame, exc))
        while True:
            cmd, arg = CMDS.get()
            if cmd == "b":
                self.set_bps(json.loads(arg or "[]"))
                continue
            if cmd == "w":
                self.watch = [w for w in json.loads(arg or "[]") if w.strip()]
                send(self.state(reason, frame, exc))
                continue
            if cmd == "f":
                self.sel = max(0, min(int(arg or 0), len(self.frames) - 1))
                send(self.state(reason, frame, exc))
                continue
            self.last = {"s": "step"}.get(cmd, cmd)
            send({"t": "running"})
            if exc is not None:
                return
            if cmd == "n":
                self.set_next(frame)
            elif cmd == "s":
                self.set_step()
            elif cmd == "r":
                # Rücksprung: im Hauptprogramm wie Fortsetzen
                self.set_return(frame) if frame.f_code.co_name != "<module>" else self.set_continue()
            else:
                self.set_continue()
            return


def main():
    threading.Thread(target=reader, daemon=True).start()
    bps = json.loads(sys.argv[2]) if len(sys.argv) > 2 else []
    first = len(sys.argv) > 3 and sys.argv[3] == "stop"
    sys.stdin = Stdin()
    sys.argv = [PROG]
    sys.path.insert(0, os.getcwd())
    src = open(PROG, encoding="utf-8").read()
    try:
        code = compile(src, PROG, "exec")
    except SyntaxError as e:
        traceback.print_exception(type(e), e, None)
        send({"t": "end", "code": 1})
        return
    d = Debugger()
    d.go_first = first
    d.last = "c"
    d.set_bps(bps)
    g = {"__name__": "__main__", "__file__": PROG, "__builtins__": __builtins__}
    code_rc = 0
    try:
        d.run(code, g)
    except SystemExit as e:
        code_rc = e.code if isinstance(e.code, int) else 0
    except BaseException as e:
        # nicht abgefangener Fehler: an der Fehlerstelle anhalten (wie VS Code), danach Traceback ausgeben
        tb = e.__traceback__
        first = last = None
        while tb is not None:
            if os.path.abspath(tb.tb_frame.f_code.co_filename) == PROG:
                first = first or tb
                last = tb
            tb = tb.tb_next
        sys.settrace(None)
        if last is not None and not isinstance(e, KeyboardInterrupt):
            d.pause(last.tb_frame, "exception", {"type": type(e).__name__, "msg": str(e), "line": last.tb_lineno})
        traceback.print_exception(type(e), e, first or e.__traceback__)
        code_rc = 1
    finally:
        sys.settrace(None)
    send({"t": "end", "code": code_rc})
    try:
        sys.stderr.flush()
    except Exception:
        pass
    os._exit(code_rc if isinstance(code_rc, int) else 1)   # der Lesefaden hängt an stdin


if __name__ == "__main__":
    main()
