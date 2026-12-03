# Codia-Simulation: Ablaufdiagramm aus dem Programm erzeugen und das Programm Schritt für Schritt ausführen.
#   python -u codia_sim.py flow  <programm.py>   Ablaufdiagramm als JSON
#   python -u codia_sim.py trace <programm.py>   Programm ausführen; jede Zeile wird gemeldet und wartet auf "go"
# Nachrichten an Codia: eine JSON-Zeile je Nachricht nach dem Zeichen \x1e auf stdout.
# Nachrichten von Codia (stdin, JSON-Zeilen): {"t":"go"}, {"t":"free"}, {"t":"step"}, {"t":"in","s":"..."}, {"t":"stop"}
import ast, builtins, json, os, sys, traceback, types

MARK = "\x1e"
_real_out = sys.__stdout__
_real_in = sys.__stdin__


def send(msg):
    _real_out.write(MARK + json.dumps(msg, ensure_ascii=False) + "\n")
    _real_out.flush()


# ---------------------------------------------------------------- Ablaufdiagramm
def short(t, n=46):
    t = " ".join(str(t).split())
    return t if len(t) <= n else t[: n - 1] + "…"


def seg(src, node):
    try:
        s = ast.get_source_segment(src, node)
    except Exception:
        s = None
    return s if s is not None else ast.dump(node)[:40]


def lines_of(node):
    return list(range(node.lineno, (getattr(node, "end_lineno", None) or node.lineno) + 1))


class Flow:
    def __init__(self, src):
        self.src = src
        self.funcs = []
        self.user_funcs = set()

    def kind(self, st):
        if isinstance(st, ast.Expr) and isinstance(st.value, ast.Call):
            f = st.value.func
            name = f.id if isinstance(f, ast.Name) else (f.attr if isinstance(f, ast.Attribute) else "")
            if name in ("print", "input"):
                return "io"
            if name in self.user_funcs:
                return "call"
            return "other"
        if isinstance(st, (ast.Assign, ast.AugAssign, ast.AnnAssign)):
            v = st.value
            if isinstance(v, ast.Call):
                f = v.func
                name = f.id if isinstance(f, ast.Name) else ""
                if name == "input" or (isinstance(v.args, list) and any(isinstance(a, ast.Call) and isinstance(a.func, ast.Name) and a.func.id == "input" for a in v.args)):
                    return "io"
                if name in self.user_funcs:
                    return "call"
            return "assign"
        if isinstance(st, ast.Return):
            return "return"
        if isinstance(st, (ast.Import, ast.ImportFrom)):
            return "import"
        if isinstance(st, ast.Break):
            return "break"
        if isinstance(st, ast.Continue):
            return "continue"
        if isinstance(st, ast.Raise):
            return "raise"
        if isinstance(st, ast.Pass):
            return "pass"
        return "other"

    def seq(self, body, owner="", top=False):
        out = []
        for st in body:
            n = self.node(st, owner)
            if n is None:
                continue
            # aufeinanderfolgende einfache Zuweisungen zu einem Kasten zusammenfassen (übersichtlicher)
            if top and out and n["k"] == "stmt" and n["kind"] == "assign" and out[-1]["k"] == "stmt" and out[-1]["kind"] == "assign" and len(out[-1]["texts"]) < 3:
                out[-1]["texts"] += n["texts"]
                out[-1]["lines"] += n["lines"]
                continue
            out.append(n)
        return out

    def node(self, st, owner):
        S = self.src
        if isinstance(st, (ast.FunctionDef, ast.AsyncFunctionDef)):
            args = [a.arg for a in st.args.args]
            name = (owner + "." if owner else "") + st.name
            self.funcs.append({"name": st.name, "qual": name, "line": st.lineno, "end": st.end_lineno, "title": "def " + st.name + "(" + ", ".join(args) + ")", "body": self.seq(st.body, owner, top=True)})
            return {"k": "stmt", "kind": "def", "texts": ["Funktion " + st.name + "(" + ", ".join(args) + ") festlegen"], "lines": [st.lineno]}
        if isinstance(st, ast.ClassDef):
            for b in st.body:
                if isinstance(b, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    self.node(b, st.name)
            return {"k": "stmt", "kind": "def", "texts": ["Klasse " + st.name + " festlegen"], "lines": [st.lineno]}
        if isinstance(st, ast.If):
            n = {"k": "if", "line": st.lineno, "text": short(seg(S, st.test)) + " ?", "then": self.seq(st.body, owner), "else": self.seq(st.orelse, owner)}
            if len(st.orelse) == 1 and isinstance(st.orelse[0], ast.If) and S.splitlines()[st.orelse[0].lineno - 1].lstrip().startswith("elif"):
                n["elif"] = True
            return n
        if isinstance(st, (ast.For, ast.AsyncFor)):
            return {"k": "loop", "kind": "for", "line": st.lineno, "text": short("für " + seg(S, st.target) + " in " + seg(S, st.iter)), "body": self.seq(st.body, owner), "else": self.seq(st.orelse, owner)}
        if isinstance(st, ast.While):
            return {"k": "loop", "kind": "while", "line": st.lineno, "text": short(seg(S, st.test)) + " ?", "body": self.seq(st.body, owner), "else": self.seq(st.orelse, owner)}
        if isinstance(st, ast.Try) or type(st).__name__ == "TryStar":
            return {"k": "try", "line": st.lineno, "body": self.seq(st.body, owner),
                    "handlers": [{"line": h.lineno, "text": "Fehler" + (": " + short(seg(S, h.type), 30) if h.type is not None else ""), "body": self.seq(h.body, owner)} for h in st.handlers],
                    "else": self.seq(st.orelse, owner), "final": self.seq(st.finalbody, owner)}
        if isinstance(st, (ast.With, ast.AsyncWith)):
            return {"k": "with", "line": st.lineno, "text": short("mit " + ", ".join(seg(S, i) for i in st.items)), "body": self.seq(st.body, owner)}
        if type(st).__name__ == "Match":
            cases = []
            for c in st.cases:
                cases.append({"line": c.pattern.lineno, "text": short("case " + seg(S, c.pattern), 30), "body": self.seq(c.body, owner)})
            return {"k": "match", "line": st.lineno, "text": short(seg(S, st.subject)) + " ?", "cases": cases}
        text = seg(S, st)
        first = text.splitlines()[0] if text else ""
        if text.count("\n"):
            first += " …"
        return {"k": "stmt", "kind": self.kind(st), "texts": [short(first)], "lines": lines_of(st)}


def flow(path):
    with open(path, encoding="utf-8") as f:
        src = f.read()
    try:
        tree = ast.parse(src, path)
    except SyntaxError as e:
        send({"t": "flow", "error": {"line": e.lineno, "msg": e.msg, "text": (e.text or "").rstrip()}})
        return
    fl = Flow(src)
    for n in ast.walk(tree):
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            fl.user_funcs.add(n.name)
    main = fl.seq(tree.body, top=True)
    send({"t": "flow", "main": {"name": "<module>", "title": "Hauptprogramm", "body": main}, "funcs": fl.funcs})


# ---------------------------------------------------------------- Ausführen mit Ablaufverfolgung
class Writer:
    def __init__(self, kind):
        self.kind = kind
        self.encoding = "utf-8"

    def write(self, s):
        if s:
            send({"t": self.kind, "s": str(s)})
        return len(s)

    def flush(self):
        pass

    def isatty(self):
        return False


class Stop(BaseException):
    pass


class Tracer:
    def __init__(self, path):
        self.path = os.path.abspath(path)
        self.free = False
        self.n = 0
        self.prev = {}

    def read(self):
        line = _real_in.readline()
        if not line:
            raise Stop()
        try:
            return json.loads(line)
        except Exception:
            return {"t": "go"}

    def wait(self):
        while True:
            m = self.read()
            t = m.get("t")
            if t == "go":
                return
            if t == "free":
                self.free = True
                return
            if t == "stop":
                raise Stop()

    def input(self, prompt=""):
        if prompt:
            send({"t": "out", "s": str(prompt)})
        send({"t": "input", "prompt": str(prompt)})
        while True:
            m = self.read()
            if m.get("t") == "in":
                s = str(m.get("s", ""))
                send({"t": "echo", "s": s + "\n"})
                return s
            if m.get("t") == "stop":
                raise Stop()
            if m.get("t") == "free":
                self.free = True

    def show(self, v):
        try:
            if isinstance(v, (types.FunctionType, types.BuiltinFunctionType)):
                return {"r": "Funktion " + v.__name__, "t": "function", "f": 1}
            if isinstance(v, type):
                return {"r": "Klasse " + v.__name__, "t": "class", "f": 1}
            if isinstance(v, types.ModuleType):
                return {"r": "Modul " + v.__name__, "t": "module", "f": 1}
            r = repr(v)
        except Exception as e:
            r = "<" + type(v).__name__ + ">"
        if len(r) > 160:
            r = r[:159] + "…"
        d = {"r": r, "t": type(v).__name__}
        try:
            if isinstance(v, (list, tuple, set, dict, str)):
                d["n"] = len(v)
            if isinstance(v, (list, tuple)) and len(v) <= 30 and all(isinstance(x, (int, float, str, bool)) or x is None for x in v):
                d["items"] = [repr(x)[:40] for x in v]
        except Exception:
            pass
        return d

    def scope(self, ns):
        out = {}
        for k, v in list(ns.items()):
            if k.startswith("__") or k in ("input",):
                continue
            out[k] = self.show(v)
        return out

    def stack(self, frame):
        st = []
        f = frame
        while f is not None:
            if os.path.abspath(f.f_code.co_filename) == self.path:
                st.append({"func": f.f_code.co_name, "line": f.f_lineno})
            f = f.f_back
        return list(reversed(st))

    def report(self, frame, event, arg=None):
        self.n += 1
        if self.free and self.n % 500:
            return
        code = frame.f_code
        fn = code.co_name
        loc = self.scope(frame.f_locals) if fn != "<module>" else {}
        glob = self.scope(frame.f_globals)
        msg = {"t": "step", "n": self.n, "event": event, "line": frame.f_lineno, "func": fn, "qual": getattr(code, "co_qualname", fn),
               "locals": loc, "globals": glob, "stack": self.stack(frame)}
        if event == "return":
            msg["ret"] = self.show(arg)
        send(msg)
        if not self.free:
            self.wait()

    def trace(self, frame, event, arg):
        if os.path.abspath(frame.f_code.co_filename) != self.path:
            return None
        if event in ("line", "return") or (event == "call" and frame.f_code.co_name != "<module>"):
            self.report(frame, event, arg)
        return self.trace

    def run(self):
        with open(self.path, encoding="utf-8") as f:
            src = f.read()
        sys.stdout = Writer("out")
        sys.stderr = Writer("err")
        builtins.input = self.input
        sys.argv = [self.path]
        sys.path.insert(0, os.path.dirname(self.path))
        ns = {"__name__": "__main__", "__file__": self.path, "__builtins__": builtins}
        try:
            code = compile(src, self.path, "exec")
        except SyntaxError as e:
            send({"t": "error", "line": e.lineno or 0, "type": "SyntaxError", "msg": e.msg, "func": "<module>", "stack": [], "locals": {}, "globals": {}})
            return
        self.wait()   # erst loslaufen, wenn Codia bereit ist
        sys.settrace(self.trace)
        try:
            exec(code, ns)
            sys.settrace(None)
            send({"t": "done", "n": self.n, "globals": self.scope(ns)})
        except Stop:
            sys.settrace(None)
            send({"t": "stopped"})
        except SystemExit as e:
            sys.settrace(None)
            send({"t": "done", "n": self.n, "exit": str(e.code) if e.code not in (None, 0) else None, "globals": self.scope(ns)})
        except BaseException as e:
            sys.settrace(None)
            tb = e.__traceback__
            last = None
            frames = []
            while tb is not None:
                if os.path.abspath(tb.tb_frame.f_code.co_filename) == self.path:
                    last = tb
                    frames.append({"func": tb.tb_frame.f_code.co_name, "line": tb.tb_lineno})
                tb = tb.tb_next
            fr = last.tb_frame if last else None
            send({"t": "error", "line": last.tb_lineno if last else 0, "type": type(e).__name__, "msg": str(e),
                  "func": fr.f_code.co_name if fr else "<module>", "stack": frames,
                  "locals": self.scope(fr.f_locals) if fr is not None and fr.f_code.co_name != "<module>" else {},
                  "globals": self.scope(ns), "text": "".join(traceback.format_exception_only(type(e), e)).strip()})


if __name__ == "__main__":
    mode, path = sys.argv[1], sys.argv[2]
    if mode == "flow":
        flow(path)
    else:
        try:
            Tracer(path).run()
        finally:
            sys.settrace(None)
